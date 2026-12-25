import { clientIp, COMPAT_MAX_FILE_BYTES, maxFileBytes } from "../lib/config.js";
import { readSession } from "../lib/auth.js";
import { drivePath, nameTaken } from "../lib/drive.js";
import { saveCompatUpload } from "../lib/files.js";
import { redirect } from "../lib/page.js";
import { allowUpload } from "../lib/rate-limit.js";
import { missingStorageMessage, storageReady } from "../lib/ready.js";
import { sanitizeFilename } from "../lib/validate.js";

function back(skin, folder, key, message) {
  return redirect(drivePath(skin, { folder, [key]: message }));
}

export async function POST(request) {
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
    console.error("upload failed");
    return back(skin, folder, "err", "保存失败，请稍后重试。");
  }
}
