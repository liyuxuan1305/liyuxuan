import { clientIp, MULTIPART_PART_BYTES, MULTIPART_THRESHOLD_BYTES, maxFileBytes } from "../lib/config.js";
import { readSession } from "../lib/auth.js";
import { nameTaken, readFileRecord } from "../lib/drive.js";
import { assertQuota, createPendingFile, finishDirectUpload } from "../lib/files.js";
import { json } from "../lib/config.js";
import { allowUpload } from "../lib/rate-limit.js";
import { missingStorageMessage, storageReady } from "../lib/ready.js";
import { createMultipart, objectMode, presignPart, presignPut } from "../lib/objects.js";
import { sanitizeFilename, validateUpload } from "../lib/validate.js";

export async function POST(request) {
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
    return json({
      id: file.id,
      mode: "compat",
      maxCompatBytes: 4 * 1024 * 1024,
    });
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

  return json({
    id: file.id,
    mode: "put",
    url: await presignPut(file.storageKey, file.mime),
  });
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
