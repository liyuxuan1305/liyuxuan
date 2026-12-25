import { ID_PATTERN } from "../lib/config.js";
import { readSession } from "../lib/auth.js";
import { readFileStream, readMeta, storageReady } from "../lib/storage.js";
import { canInline, contentDisposition } from "../lib/validate.js";

function text(message, status) {
  return new Response(message, {
    status,
    headers: { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "no-store" },
  });
}

export async function GET(request) {
  if (!storageReady()) return text("存储尚未配置。", 503);
  const session = await readSession(request);
  if (!session) return text("请先登录。", 401);

  const url = new URL(request.url);
  const id = url.searchParams.get("id") || "";
  if (!ID_PATTERN.test(id)) return text("找不到这个文件。", 404);

  const meta = await readMeta(id);
  if (!meta || meta.owner !== session.user || meta.kind === "folder") return text("找不到这个文件。", 404);
  const file = await readFileStream(id);
  if (!file) return text("找不到这个文件。", 404);

  const forceDownload = url.searchParams.get("download") === "1";
  const inline = !forceDownload && canInline(meta.contentType);
  const headers = {
    "Content-Type": inline ? meta.contentType : "application/octet-stream",
    "Content-Disposition": contentDisposition(meta.name, inline),
    "X-Content-Type-Options": "nosniff",
    "Cache-Control": "private, max-age=0, must-revalidate",
    "X-Frame-Options": "SAMEORIGIN",
  };
  if (file.size != null) headers["Content-Length"] = String(file.size);
  return new Response(file.stream, { status: 200, headers });
}
