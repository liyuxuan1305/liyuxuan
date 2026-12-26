import { readSession } from "../lib/auth.js";
import { createFolder, drivePath, nameTaken } from "../lib/drive.js";
import { redirect } from "../lib/page.js";
import { storageReady } from "../lib/ready.js";
import { sanitizeFilename } from "../lib/validate.js";

export async function POST(request) {
  const form = await request.formData();
  const skin = String(form.get("skin") || "") === "classic" ? "classic" : "modern";
  const folder = String(form.get("folder") || "");
  const rawName = String(form.get("name") || "").trim();
  const name = sanitizeFilename(rawName);
  const back = (key, message) => redirect(drivePath(skin, { folder, [key]: message }));

  if (!(await storageReady())) return back("err", "存储尚未配置，无法新建文件夹。");
  const session = await readSession(request);
  if (!session) return back("err", "请先登录。");
  if (!rawName) return back("err", "请输入文件夹名称。");
  if (await nameTaken(session.userId, folder, name)) return back("err", "当前目录已有同名项目。");
  await createFolder(session.userId, folder, name);
  return back("ok", "文件夹已创建。");
}
