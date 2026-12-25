import { clientIp, MAX_FILE_BYTES } from "../lib/config.js";
import { readSession } from "../lib/auth.js";
import { drivePath, nameTaken } from "../lib/drive.js";
import { redirect } from "../lib/page.js";
import { allowUpload } from "../lib/rate-limit.js";
import { newId, saveUpload, storageReady } from "../lib/storage.js";
import { sanitizeFilename, sniffContentType, validateUpload } from "../lib/validate.js";

function back(skin, folder, key, message) {
  return redirect(drivePath(skin, { folder, [key]: message }));
}

export async function POST(request) {
  const form = await request.formData();
  const skin = String(form.get("skin") || "") === "modern" ? "modern" : "classic";
  const folder = String(form.get("folder") || "");

  if (!storageReady()) {
    return back(skin, folder, "err", "存储尚未配置，文件无法保存。请先为站点接上持久化存储。");
  }
  const session = await readSession(request);
  if (!session) return back(skin, folder, "err", "请先登录。");
  if (!allowUpload(clientIp(request))) return back(skin, folder, "err", "上传太频繁，请稍后再试。");

  const file = form.get("file");
  if (!file || typeof file === "string" || typeof file.arrayBuffer !== "function") {
    return back(skin, folder, "err", "请选择要上传的文件。");
  }

  const filename = sanitizeFilename(file.name);
  const bytes = Buffer.from(await file.arrayBuffer());
  const problem = validateUpload({ filename, size: bytes.length, buffer: bytes });
  if (problem) return back(skin, folder, "err", problem);
  if (bytes.length > MAX_FILE_BYTES) return back(skin, folder, "err", "文件太大。");
  if (await nameTaken(session.user, folder, filename)) {
    return back(skin, folder, "err", "当前目录已有同名文件。");
  }

  const id = newId();
  const contentType = sniffContentType(bytes, typeof file.type === "string" ? file.type : "", filename);
  const now = new Date().toISOString();
  try {
    await saveUpload({
      id,
      bytes,
      meta: {
        id,
        kind: "file",
        name: filename,
        parentId: folder,
        owner: session.user,
        size: bytes.length,
        contentType,
        uploadedAt: now,
        mtime: now,
      },
    });
  } catch (error) {
    if (error && error.code === "STORAGE_MISSING") {
      return back(skin, folder, "err", "存储尚未配置，文件无法保存。请先为站点接上持久化存储。");
    }
    console.error("upload failed", error);
    return back(skin, folder, "err", "保存失败，请稍后重试。");
  }
  return back(skin, folder, "ok", "上传完成。");
}
