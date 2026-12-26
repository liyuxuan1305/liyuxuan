import { ID_PATTERN, SHARE_PATTERN } from "../lib/config.js";
import { readSession } from "../lib/auth.js";
import { drivePath, readFileRecord } from "../lib/drive.js";
import { deleteByShareToken, readShare } from "../lib/files.js";
import { htmlResponse, redirect } from "../lib/page.js";
import { missingStorageMessage, storageReady } from "../lib/ready.js";
import { renderOpen } from "../lib/render.js";
import { getObjectBytes } from "../lib/objects.js";
import { canInline } from "../lib/validate.js";

async function openOwned(request) {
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

export async function POST(request) {
  if (!(await storageReady())) return htmlResponse("存储尚未配置。", 503);
  const form = await request.formData();
  const share = String(form.get("share") || "");
  const deleteToken = String(form.get("deleteToken") || "");
  const result = await deleteByShareToken(share, deleteToken);
  if (result.error) return htmlResponse(result.error, 400);
  return redirect("/?ok=" + encodeURIComponent("文件已删除。"));
}

export async function GET(request) {
  const url = new URL(request.url);
  if (url.pathname === "/open" || url.searchParams.get("open") === "1") return openOwned(request);
  const token = url.searchParams.get("token") || url.pathname.split("/").pop() || "";
  const skin = url.searchParams.get("skin") === "classic" ? "classic" : "modern";
  if (!(await storageReady())) {
    return htmlResponse(renderOpen({
      user: "",
      skin,
      item: { name: "存储尚未配置", size: 0, contentType: "text/plain" },
      inline: false,
      text: missingStorageMessage(),
    }), 503);
  }
  if (!SHARE_PATTERN.test(token)) return htmlResponse("链接无效。", 404);
  const share = await readShare(token);
  if (!share || share.status !== "ready" || share.trashed_at) return htmlResponse("找不到这个文件。", 404);
  let text = "";
  if (share.mime === "text/plain" && Number(share.size_bytes) <= 256 * 1024) {
    const bytes = await getObjectBytes(share.storage_key);
    if (bytes) text = bytes.toString("utf8");
  }
  return htmlResponse(renderOpen({
    user: "",
    skin,
    item: {
      id: share.id,
      name: share.name,
      size: Number(share.size_bytes),
      contentType: share.mime,
      mime: share.mime,
    },
    inline: canInline(share.mime),
    text,
    shareToken: token,
    shareUrl: `${url.origin}/f/${token}`,
    deleteToken: url.searchParams.get("deleteToken") || "",
  }));
}
