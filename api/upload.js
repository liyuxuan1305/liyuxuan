import { clientIp, json, MAX_FILE_BYTES } from "../lib/config.js";
import { allowUpload } from "../lib/rate-limit.js";
import { newDeleteToken, newId, hashToken, saveUpload, storageReady } from "../lib/storage.js";
import { sanitizeFilename, sniffContentType, validateUpload } from "../lib/validate.js";

export async function POST(request) {
  if (!storageReady()) {
    return json({
      error: "存储尚未配置，文件无法保存。请先为站点接上持久化存储。",
      code: "STORAGE_MISSING",
    }, 503);
  }

  if (!allowUpload(clientIp(request))) {
    return json({ error: "上传太频繁，请稍后再试。" }, 429);
  }

  let form;
  try {
    form = await request.formData();
  } catch {
    return json({ error: "无法读取上传内容。" }, 400);
  }

  const file = form.get("file");
  if (!file || typeof file === "string" || typeof file.arrayBuffer !== "function") {
    return json({ error: "请选择要上传的文件。" }, 400);
  }

  const filename = sanitizeFilename(file.name);
  const declaredType = typeof file.type === "string" ? file.type : "";
  const bytes = Buffer.from(await file.arrayBuffer());
  const problem = validateUpload({ filename, size: bytes.length, buffer: bytes });
  if (problem) return json({ error: problem }, bytes.length > MAX_FILE_BYTES ? 413 : 400);

  const id = newId();
  const deleteToken = newDeleteToken();
  const contentType = sniffContentType(bytes, declaredType, filename);
  const meta = {
    id,
    name: filename,
    size: bytes.length,
    contentType,
    uploadedAt: new Date().toISOString(),
    deleteTokenHash: hashToken(deleteToken),
  };

  try {
    await saveUpload({ id, bytes, meta });
  } catch (error) {
    if (error?.code === "STORAGE_MISSING") {
      return json({
        error: "存储尚未配置，文件无法保存。请先为站点接上持久化存储。",
        code: "STORAGE_MISSING",
      }, 503);
    }
    console.error("upload failed", error);
    return json({ error: "保存失败，请稍后重试。" }, 500);
  }

  return json({
    id,
    name: filename,
    size: bytes.length,
    contentType,
    sharePath: `/f/${id}`,
    deleteToken,
  });
}
