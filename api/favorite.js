import { ID_PATTERN } from "../lib/config.js";
import { readSession } from "../lib/auth.js";
import { drivePath, readMeta } from "../lib/drive.js";
import { setFavorite } from "../lib/files.js";
import { redirect } from "../lib/page.js";
import { storageReady } from "../lib/ready.js";

export async function GET(request) {
  const url = new URL(request.url);
  const skin = url.searchParams.get("skin") === "classic" ? "classic" : "modern";
  if (!(await storageReady())) return redirect(drivePath(skin, { err: "存储尚未配置。" }));
  const session = await readSession(request);
  if (!session) return redirect(drivePath(skin, { err: "请先登录。" }));
  const id = url.searchParams.get("id") || "";
  const item = ID_PATTERN.test(id) ? await readMeta(id) : null;
  if (!item || item.ownerId !== session.userId) return redirect(drivePath(skin, { err: "找不到这个项目。" }));
  await setFavorite(session.userId, id, !item.favorite);
  return redirect(drivePath(skin, { folder: item.parentId || "", ok: item.favorite ? "已取消收藏。" : "已收藏。" }));
}
