import { ID_PATTERN } from "../lib/config.js";
import { readSession } from "../lib/auth.js";
import { drivePath } from "../lib/drive.js";
import { htmlResponse, redirect } from "../lib/page.js";
import { renderOpen } from "../lib/render.js";
import { readFileStream, readMeta, storageReady } from "../lib/storage.js";
import { canInline } from "../lib/validate.js";

async function readStreamText(stream) {
  const reader = stream.getReader();
  const chunks = [];
  while (true) {
    const step = await reader.read();
    if (step.done) break;
    chunks.push(Buffer.from(step.value));
  }
  return Buffer.concat(chunks).toString("utf8");
}

export async function GET(request) {
  const url = new URL(request.url);
  const skin = url.searchParams.get("skin") === "modern" ? "modern" : "classic";
  if (!storageReady()) return redirect(drivePath(skin, { err: "存储尚未配置，暂时无法打开文件。" }));
  const session = await readSession(request);
  if (!session) return redirect(drivePath(skin, { err: "请先登录。" }));
  const id = url.searchParams.get("id") || "";
  if (!ID_PATTERN.test(id)) return redirect(drivePath(skin, { err: "链接无效。" }));
  const item = await readMeta(id);
  if (!item || item.owner !== session.user || item.kind === "folder") {
    return redirect(drivePath(skin, { err: "找不到这个文件。" }));
  }
  let text = "";
  if (item.contentType === "text/plain") {
    const file = await readFileStream(id);
    if (file) text = await readStreamText(file.stream);
  }
  return htmlResponse(renderOpen({
    user: session.user,
    skin,
    item,
    inline: canInline(item.contentType),
    text,
  }));
}
