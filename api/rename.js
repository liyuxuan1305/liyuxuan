import { ID_PATTERN } from "../lib/config.js";
import { readSession } from "../lib/auth.js";
import { drivePath, nameTaken, readMeta } from "../lib/drive.js";
import { query } from "../lib/db.js";
import { htmlResponse, redirect } from "../lib/page.js";
import { renderRename } from "../lib/render.js";
import { storageReady } from "../lib/ready.js";
import { sanitizeFilename } from "../lib/validate.js";

export async function GET(request) {
  const url = new URL(request.url);
  const skin = url.searchParams.get("skin") === "classic" ? "classic" : "modern";
  if (!(await storageReady())) return redirect(drivePath(skin, { err: "存储尚未配置，无法重命名。" }));
  const session = await readSession(request);
  if (!session) return redirect(drivePath(skin, { err: "请先登录。" }));
  const id = url.searchParams.get("id") || "";
  if (!ID_PATTERN.test(id)) return redirect(drivePath(skin, { err: "链接无效。" }));
  const item = await readMeta(id);
  if (!item || item.ownerId !== session.userId) return redirect(drivePath(skin, { err: "找不到这个项目。" }));
  return htmlResponse(renderRename({ user: session.user, skin, item, error: "" }));
}

export async function POST(request) {
  const form = await request.formData();
  const skin = String(form.get("skin") || "") === "classic" ? "classic" : "modern";
  if (!(await storageReady())) return redirect(drivePath(skin, { err: "存储尚未配置，无法重命名。" }));
  const session = await readSession(request);
  if (!session) return redirect(drivePath(skin, { err: "请先登录。" }));
  const id = String(form.get("id") || "");
  const item = ID_PATTERN.test(id) ? await readMeta(id) : null;
  if (!item || item.ownerId !== session.userId) return redirect(drivePath(skin, { err: "找不到这个项目。" }));
  const name = sanitizeFilename(form.get("name") || "");
  if (!name) {
    return htmlResponse(renderRename({ user: session.user, skin, item, error: "请输入新名称。" }), 400);
  }
  if (await nameTaken(session.userId, item.parentId || "", name, item.id)) {
    return htmlResponse(renderRename({ user: session.user, skin, item, error: "当前目录已有同名项目。" }), 400);
  }
  if (item.kind === "folder") {
    await query("UPDATE folders SET name = $2, mtime = NOW() WHERE id = $1", [item.id, name]);
  } else {
    await query("UPDATE files SET name = $2, mtime = NOW() WHERE id = $1", [item.id, name]);
  }
  return redirect(drivePath(skin, { folder: item.parentId || "", ok: "已重命名。" }));
}
