import { ID_PATTERN } from "../lib/config.js";
import { readSession } from "../lib/auth.js";
import { drivePath, nameTaken } from "../lib/drive.js";
import { htmlResponse, redirect } from "../lib/page.js";
import { renderRename } from "../lib/render.js";
import { readMeta, storageReady, writeMeta } from "../lib/storage.js";
import { sanitizeFilename } from "../lib/validate.js";

export async function GET(request) {
  const url = new URL(request.url);
  const skin = url.searchParams.get("skin") === "modern" ? "modern" : "classic";
  if (!storageReady()) return redirect(drivePath(skin, { err: "存储尚未配置，无法重命名。" }));
  const session = await readSession(request);
  if (!session) return redirect(drivePath(skin, { err: "请先登录。" }));
  const id = url.searchParams.get("id") || "";
  if (!ID_PATTERN.test(id)) return redirect(drivePath(skin, { err: "链接无效。" }));
  const item = await readMeta(id);
  if (!item || item.owner !== session.user) return redirect(drivePath(skin, { err: "找不到这个项目。" }));
  return htmlResponse(renderRename({ user: session.user, skin, item, error: "" }));
}

export async function POST(request) {
  const form = await request.formData();
  const skin = String(form.get("skin") || "") === "modern" ? "modern" : "classic";
  if (!storageReady()) return redirect(drivePath(skin, { err: "存储尚未配置，无法重命名。" }));
  const session = await readSession(request);
  if (!session) return redirect(drivePath(skin, { err: "请先登录。" }));
  const id = String(form.get("id") || "");
  const item = ID_PATTERN.test(id) ? await readMeta(id) : null;
  if (!item || item.owner !== session.user) return redirect(drivePath(skin, { err: "找不到这个项目。" }));
  const name = sanitizeFilename(form.get("name") || "");
  if (!name) {
    return htmlResponse(renderRename({ user: session.user, skin, item, error: "请输入新名称。" }), 400);
  }
  if (await nameTaken(session.user, item.parentId || "", name, item.id)) {
    return htmlResponse(renderRename({ user: session.user, skin, item, error: "当前目录已有同名项目。" }), 400);
  }
  item.name = name;
  item.mtime = new Date().toISOString();
  await writeMeta(item);
  return redirect(drivePath(skin, { folder: item.parentId || "", ok: "已重命名。" }));
}
