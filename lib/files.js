import { createHash } from "node:crypto";
import { COMPAT_MAX_FILE_BYTES, SITE_QUOTA_BYTES, maxFileBytes } from "./config.js";
import { query } from "./db.js";
import { readFileRecord, readFolder, siteUsage, storageUsage } from "./drive.js";
import { hashToken, newDeleteToken, newId, newShareToken, newStorageKey, tokensMatch } from "./ids.js";
import { deleteObject, getObjectBytes, headObject, putObject, sha256Object } from "./objects.js";
import { sniffContentType, validateUpload } from "./validate.js";

export async function assertQuota(ownerId, size) {
  const site = await siteUsage();
  if (site.used + size > SITE_QUOTA_BYTES) return "全站存储空间不足。";
  if (ownerId) {
    const usage = await storageUsage(ownerId);
    if (usage.remaining < size) return "账户存储空间不足。";
  }
  return "";
}

export async function createPendingFile({ ownerId, folderId, name, size, mime }) {
  const id = newId();
  const storageKey = newStorageKey();
  await query(
    `INSERT INTO files (id, owner_id, folder_id, name, size_bytes, mime, storage_key, status)
     VALUES ($1, $2, $3, $4, $5, $6, $7, 'pending')`,
    [id, ownerId || null, folderId || null, name, size, mime || "application/octet-stream", storageKey]
  );
  return readFileRecord(id);
}

export async function createShare(fileId) {
  const token = newShareToken();
  const deleteToken = newDeleteToken();
  await query(
    "INSERT INTO shares (token, file_id, delete_token_hash) VALUES ($1, $2, $3)",
    [token, fileId, hashToken(deleteToken)]
  );
  return { token, deleteToken };
}

export async function readShare(token) {
  const result = await query(
    `SELECT shares.token, shares.delete_token_hash, files.*
     FROM shares
     JOIN files ON files.id = shares.file_id
     WHERE shares.token = $1`,
    [token]
  );
  return result.rows[0] || null;
}

export async function markReady(file, { size, mime, sha256 }) {
  await query(
    `UPDATE files
     SET status = 'ready', size_bytes = $2, mime = $3, sha256 = $4, mtime = NOW()
     WHERE id = $1`,
    [file.id, size, mime, sha256 || null]
  );
  return readFileRecord(file.id);
}

export async function saveCompatUpload({ ownerId, folderId, filename, bytes, declaredType }) {
  const problem = validateUpload({
    filename,
    size: bytes.length,
    buffer: bytes,
    maxBytes: Math.min(COMPAT_MAX_FILE_BYTES, maxFileBytes(Boolean(ownerId))),
  });
  if (problem) return { error: problem };
  const quotaProblem = await assertQuota(ownerId, bytes.length);
  if (quotaProblem) return { error: quotaProblem };
  const mime = sniffContentType(bytes, declaredType, filename);
  let targetFolder = folderId || null;
  if (targetFolder) {
    const folder = await readFolder(targetFolder);
    if (!folder || folder.trashedAt) targetFolder = null;
  }
  const file = await createPendingFile({
    ownerId,
    folderId: targetFolder,
    name: filename,
    size: bytes.length,
    mime,
  });
  if (!file) {
    const error = new Error("PENDING_FILE_MISSING");
    error.code = "PENDING_FILE_MISSING";
    throw error;
  }
  try {
    await putObject(file.storageKey, bytes, mime);
    const sha256 = createHash("sha256").update(bytes).digest("hex");
    const ready = await markReady(file, { size: bytes.length, mime, sha256 });
    const share = await createShare(ready.id);
    return { file: ready, share };
  } catch (error) {
    await deleteObject(file.storageKey).catch(() => {});
    await query("DELETE FROM files WHERE id = $1 AND status = 'pending'", [file.id]);
    throw error;
  }
}

export async function finishDirectUpload(file, expectedSha256) {
  const head = await headObject(file.storageKey);
  if (!head) return { error: "云端没有找到这个文件，上传未完成。" };
  if (Number(file.size) && head.size !== Number(file.size)) {
    await deleteObject(file.storageKey);
    await query("DELETE FROM files WHERE id = $1", [file.id]);
    return { error: "上传大小与登记不符，文件未保存。" };
  }
  const bytes = head.size <= COMPAT_MAX_FILE_BYTES ? await getObjectBytes(file.storageKey) : null;
  if (bytes) {
    const problem = validateUpload({
      filename: file.name,
      size: bytes.length,
      buffer: bytes,
      maxBytes: maxFileBytes(Boolean(file.ownerId)),
    });
    if (problem) {
      await deleteObject(file.storageKey);
      await query("DELETE FROM files WHERE id = $1", [file.id]);
      return { error: problem };
    }
  }
  let sha256 = expectedSha256 || "";
  if (!sha256 && head.size <= 32 * 1024 * 1024) sha256 = await sha256Object(file.storageKey);
  if (expectedSha256 && sha256 && expectedSha256 !== sha256) {
    await deleteObject(file.storageKey);
    await query("DELETE FROM files WHERE id = $1", [file.id]);
    return { error: "文件校验失败，未保存。" };
  }
  const mime = bytes ? sniffContentType(bytes, file.mime, file.name) : file.mime;
  const ready = await markReady(file, { size: head.size, mime, sha256 });
  const existing = await query("SELECT token FROM shares WHERE file_id = $1", [ready.id]);
  const share = existing.rows[0] ? { token: existing.rows[0].token, deleteToken: "" } : await createShare(ready.id);
  return { file: ready, share };
}

export async function trashOwned(ownerId, id) {
  await query("UPDATE folders SET trashed_at = NOW(), mtime = NOW() WHERE id = $1 AND owner_id = $2", [id, ownerId]);
  await query("UPDATE files SET trashed_at = NOW(), mtime = NOW() WHERE id = $1 AND owner_id = $2", [id, ownerId]);
}

export async function restoreOwned(ownerId, id) {
  await query("UPDATE folders SET trashed_at = NULL, mtime = NOW() WHERE id = $1 AND owner_id = $2", [id, ownerId]);
  await query("UPDATE files SET trashed_at = NULL, mtime = NOW() WHERE id = $1 AND owner_id = $2", [id, ownerId]);
}

export async function purgeOwned(ownerId, id) {
  const file = await readFileRecord(id);
  if (file && file.ownerId === ownerId) {
    await deleteObject(file.storageKey);
    await query("DELETE FROM files WHERE id = $1 AND owner_id = $2", [id, ownerId]);
    return;
  }
  const children = await query("SELECT id FROM folders WHERE parent_id = $1 AND owner_id = $2", [id, ownerId]);
  for (const child of children.rows) await purgeOwned(ownerId, child.id);
  const files = await query("SELECT id FROM files WHERE folder_id = $1 AND owner_id = $2", [id, ownerId]);
  for (const child of files.rows) await purgeOwned(ownerId, child.id);
  await query("DELETE FROM folders WHERE id = $1 AND owner_id = $2", [id, ownerId]);
}

export async function deleteByShareToken(token, deleteToken) {
  const share = await readShare(token);
  if (!share) return { error: "找不到这个分享。" };
  if (!tokensMatch(deleteToken, share.delete_token_hash)) return { error: "删除口令不正确。" };
  await deleteObject(share.storage_key);
  await query("DELETE FROM files WHERE id = $1", [share.id]);
  return { ok: true };
}

export async function setFavorite(ownerId, id, favorite) {
  await query("UPDATE folders SET favorite = $3 WHERE id = $1 AND owner_id = $2", [id, ownerId, favorite]);
  await query("UPDATE files SET favorite = $3 WHERE id = $1 AND owner_id = $2", [id, ownerId, favorite]);
}
