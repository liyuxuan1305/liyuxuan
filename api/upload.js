import { clientIp, COMPAT_MAX_FILE_BYTES, MULTIPART_PART_BYTES, MULTIPART_THRESHOLD_BYTES, json, maxFileBytes } from "../lib/config.js";
import { readSession } from "../lib/auth.js";
import { drivePath, nameTaken, readFileRecord } from "../lib/drive.js";
import { assertQuota, createPendingFile, finishDirectUpload, saveCompatUpload } from "../lib/files.js";
import { redirect } from "../lib/page.js";
import { allowUpload } from "../lib/rate-limit.js";
import { missingStorageMessage, storageReady } from "../lib/ready.js";
import { createMultipart, objectMode, presignPart, presignPut, r2HostShape, storageErrorCode } from "../lib/objects.js";
import { query } from "../lib/db.js";
import { sanitizeFilename, validateUpload } from "../lib/validate.js";

function back(skin, folder, key, message) {
  return redirect(drivePath(skin, { folder, [key]: message }));
}

async function rememberUploadError(error) {
  const code = storageErrorCode(error);
  const status = error && error.$metadata && error.$metadata.httpStatusCode
    ? String(error.$metadata.httpStatusCode)
    : "";
  const value = `${status ? `${code}:${status}` : code} ${r2HostShape()}`;
  try {
    await query(
      `INSERT INTO app_secrets (name, value) VALUES ('last_upload_error', $1)
       ON CONFLICT (name) DO UPDATE SET value = EXCLUDED.value, created_at = NOW()`,
      [value]
    );
  } catch {
    // Diagnosis must not hide the original save failure.
  }
  return code;
}

async function startDirectUpload(request) {
  if (!(await storageReady())) return json({ error: missingStorageMessage() }, 503);
  if (!(await allowUpload(clientIp(request)))) return json({ error: "上传太频繁，请稍后再试。" }, 429);
  const body = await request.json().catch(() => ({}));
  const session = await readSession(request);
  const filename = sanitizeFilename(body.filename || "");
  const size = Number(body.size || 0);
  const folder = String(body.folder || "");
  const problem = validateUpload({ filename, size, maxBytes: maxFileBytes(Boolean(session)) });
  if (problem) return json({ error: problem }, 400);
  const quotaProblem = await assertQuota(session ? session.userId : null, size);
  if (quotaProblem) return json({ error: quotaProblem }, 400);
  if (session && await nameTaken(session.userId, folder, filename)) {
    return json({ error: "当前目录已有同名文件。" }, 400);
  }
  const file = await createPendingFile({
    ownerId: session ? session.userId : null,
    folderId: session ? folder : null,
    name: filename,
    size,
    mime: String(body.type || "application/octet-stream"),
  });
  if (objectMode() !== "r2") {
    return json({ id: file.id, mode: "compat", maxCompatBytes: COMPAT_MAX_FILE_BYTES });
  }
  if (size >= MULTIPART_THRESHOLD_BYTES) {
    const uploadId = await createMultipart(file.storageKey, file.mime);
    const parts = [];
    const count = Math.ceil(size / MULTIPART_PART_BYTES);
    for (let i = 1; i <= count; i += 1) {
      parts.push({ partNumber: i, url: await presignPart(file.storageKey, uploadId, i) });
    }
    return json({ id: file.id, mode: "multipart", uploadId, partSize: MULTIPART_PART_BYTES, parts });
  }
  return json({ id: file.id, mode: "put", url: await presignPut(file.storageKey, file.mime) });
}

export async function PUT(request) {
  if (!(await storageReady())) return json({ error: missingStorageMessage() }, 503);
  const body = await request.json().catch(() => ({}));
  const file = await readFileRecord(String(body.id || ""));
  if (!file || file.status !== "pending") return json({ error: "找不到待完成的上传。" }, 404);
  if (body.uploadId && Array.isArray(body.parts)) {
    const { completeMultipart } = await import("../lib/objects.js");
    await completeMultipart(file.storageKey, body.uploadId, body.parts);
  }
  const finished = await finishDirectUpload(file, String(body.sha256 || ""));
  if (finished.error) return json({ error: finished.error }, 400);
  return json({
    ok: true,
    share: `/f/${finished.share.token}`,
    deleteToken: finished.share.deleteToken || "",
  });
}

export async function POST(request) {
  const url = new URL(request.url);
  const contentType = request.headers.get("content-type") || "";
  if (url.searchParams.get("direct") === "1" || contentType.indexOf("application/json") !== -1) {
    return startDirectUpload(request);
  }
  const form = await request.formData();
  const skin = String(form.get("skin") || "") === "classic" ? "classic" : "modern";
  const folder = String(form.get("folder") || "");

  if (!(await storageReady())) return back(skin, folder, "err", missingStorageMessage());
  if (!(await allowUpload(clientIp(request)))) return back(skin, folder, "err", "上传太频繁，请稍后再试。");

  const session = await readSession(request);
  const file = form.get("file");
  if (!file || typeof file === "string" || typeof file.arrayBuffer !== "function") {
    return back(skin, folder, "err", "请选择要上传的文件。");
  }

  const filename = sanitizeFilename(file.name);
  const bytes = Buffer.from(await file.arrayBuffer());
  if (bytes.length > COMPAT_MAX_FILE_BYTES) {
    return back(skin, folder, "err", `这个浏览器的表单上传最大 ${Math.floor(COMPAT_MAX_FILE_BYTES / (1024 * 1024))} MB。更大的文件请使用支持直传的浏览器。`);
  }
  if (bytes.length > maxFileBytes(Boolean(session))) {
    return back(skin, folder, "err", "文件太大。");
  }
  if (session && await nameTaken(session.userId, folder, filename)) {
    return back(skin, folder, "err", "当前目录已有同名文件。");
  }

  try {
    const saved = await saveCompatUpload({
      ownerId: session ? session.userId : null,
      folderId: session ? folder : null,
      filename,
      bytes,
      declaredType: typeof file.type === "string" ? file.type : "",
    });
    if (saved.error) return back(skin, folder, "err", saved.error);
    const tokenQuery = saved.share.deleteToken ? `&deleteToken=${encodeURIComponent(saved.share.deleteToken)}` : "";
    return redirect(`/f/${saved.share.token}?ok=${encodeURIComponent("上传完成。")}${tokenQuery}`);
  } catch (error) {
    if (error && error.code === "STORAGE_MISSING") return back(skin, folder, "err", missingStorageMessage());
    const code = await rememberUploadError(error);
    console.error("upload failed", code, error && error.$metadata && error.$metadata.httpStatusCode);
    return back(skin, folder, "err", `保存失败，请稍后重试。（${code}）`);
  }
}
