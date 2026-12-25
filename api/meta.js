import { ID_PATTERN, json } from "../lib/config.js";
import { readMeta, storageReady } from "../lib/storage.js";
import { canInline } from "../lib/validate.js";

export async function GET(request) {
  if (!storageReady()) {
    return json({ error: "存储尚未配置。", code: "STORAGE_MISSING" }, 503);
  }
  const id = new URL(request.url).searchParams.get("id") || "";
  if (!ID_PATTERN.test(id)) return json({ error: "链接无效。" }, 400);
  const meta = await readMeta(id);
  if (!meta) return json({ error: "找不到这个文件，链接可能已失效。" }, 404);
  return json({
    id: meta.id,
    name: meta.name,
    size: meta.size,
    contentType: meta.contentType,
    uploadedAt: meta.uploadedAt,
    inline: canInline(meta.contentType),
    openPath: `/api/file?id=${encodeURIComponent(meta.id)}`,
    downloadPath: `/api/file?id=${encodeURIComponent(meta.id)}&download=1`,
  });
}
