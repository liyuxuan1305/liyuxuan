import { ID_PATTERN } from "../lib/config.js";
import { readSession } from "../lib/auth.js";
import { drivePath, readFileRecord } from "../lib/drive.js";
import { htmlResponse, redirect } from "../lib/page.js";
import { renderOpen } from "../lib/render.js";
import { getObjectBytes } from "../lib/objects.js";
import { storageReady } from "../lib/ready.js";
import { canInline } from "../lib/validate.js";

export async function GET(request) {
  const url = new URL(request.url);
  const skin = url.searchParams.get("skin") === "classic" ? "classic" : "modern";
  if (!(await storageReady())) return redirect(drivePath(skin, { err: "存储尚未配置，暂时无法打开文件。" }));
  const session = await readSession(request);
  if (!session) return redirect(drivePath(skin, { err: "请先登录。" }));
  const id = url.searchParams.get("id") || "";
  if (!ID_PATTERN.test(id)) return redirect(drivePath(skin, { err: "链接无效。" }));
  const item = await readFileRecord(id);
  if (!item || item.ownerId !== session.userId || item.kind === "folder") {
    return redirect(drivePath(skin, { err: "找不到这个文件。" }));
  }
  if (item.shareToken) return redirect(`/f/${item.shareToken}`);
  let text = "";
  if (item.mime === "text/plain" && item.size <= 256 * 1024) {
    const bytes = await getObjectBytes(item.storageKey);
    if (bytes) text = bytes.toString("utf8");
  }
  return htmlResponse(renderOpen({
    user: session.user,
    skin,
    item,
    inline: canInline(item.mime),
    text,
  }));
}
