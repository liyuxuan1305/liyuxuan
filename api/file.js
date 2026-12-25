import { ID_PATTERN, SHARE_PATTERN } from "../lib/config.js";
import { readSession } from "../lib/auth.js";
import { readFileRecord } from "../lib/drive.js";
import { readShare } from "../lib/files.js";
import { getObjectStream, objectMode, presignGet } from "../lib/objects.js";
import { storageReady } from "../lib/ready.js";
import { canInline, contentDisposition } from "../lib/validate.js";

function text(message, status) {
  return new Response(message, {
    status,
    headers: { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "no-store" },
  });
}

async function loadAllowed(request) {
  const url = new URL(request.url);
  const shareToken = url.searchParams.get("share") || "";
  const id = url.searchParams.get("id") || "";
  if (shareToken) {
    if (!SHARE_PATTERN.test(shareToken)) return null;
    const share = await readShare(shareToken);
    if (!share || share.status !== "ready" || share.trashed_at) return null;
    return {
      name: share.name,
      mime: share.mime,
      size: Number(share.size_bytes),
      storageKey: share.storage_key,
    };
  }
  if (!ID_PATTERN.test(id)) return null;
  const session = await readSession(request);
  const file = await readFileRecord(id);
  if (!file || file.status !== "ready" || file.trashedAt) return null;
  if (!session || file.ownerId !== session.userId) return null;
  return { name: file.name, mime: file.mime, size: file.size, storageKey: file.storageKey };
}

export async function GET(request) {
  if (!(await storageReady())) return text("存储尚未配置。", 503);
  const file = await loadAllowed(request);
  if (!file) return text("找不到这个文件。", 404);
  const url = new URL(request.url);
  const forceDownload = url.searchParams.get("download") === "1";
  const compat = url.searchParams.get("compat") === "1" || objectMode() !== "r2";
  if (!compat && objectMode() === "r2") {
    const signed = await presignGet(file.storageKey, file.name, forceDownload || !canInline(file.mime));
    if (signed) return Response.redirect(signed, 302);
  }
  const stream = await getObjectStream(file.storageKey);
  if (!stream) return text("找不到这个文件。", 404);
  const inline = !forceDownload && canInline(file.mime);
  const headers = {
    "Content-Type": inline ? file.mime : "application/octet-stream",
    "Content-Disposition": contentDisposition(file.name, inline),
    "X-Content-Type-Options": "nosniff",
    "Cache-Control": "private, max-age=0, must-revalidate",
  };
  if (stream.size != null) headers["Content-Length"] = String(stream.size);
  return new Response(stream.stream, { status: 200, headers });
}

export async function HEAD(request) {
  const response = await GET(request);
  return new Response(null, { status: response.status, headers: response.headers });
}
