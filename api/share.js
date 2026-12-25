import { SHARE_PATTERN } from "../lib/config.js";
import { readShare } from "../lib/files.js";
import { htmlResponse } from "../lib/page.js";
import { missingStorageMessage, storageReady } from "../lib/ready.js";
import { renderOpen } from "../lib/render.js";
import { getObjectBytes } from "../lib/objects.js";
import { canInline } from "../lib/validate.js";

export async function GET(request) {
  const url = new URL(request.url);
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
    deleteToken: url.searchParams.get("deleteToken") || "",
  }));
}
