import { ID_PATTERN, json } from "../lib/config.js";
import { deleteUpload, readMeta, storageReady, tokensMatch } from "../lib/storage.js";

export async function POST(request) {
  if (!storageReady()) {
    return json({ error: "存储尚未配置。", code: "STORAGE_MISSING" }, 503);
  }

  let body;
  try {
    body = await request.json();
  } catch {
    return json({ error: "无法读取请求。" }, 400);
  }

  const id = String(body?.id || "");
  const deleteToken = String(body?.deleteToken || "");
  if (!ID_PATTERN.test(id) || !deleteToken) return json({ error: "删除信息不完整。" }, 400);

  const meta = await readMeta(id);
  if (!meta) return json({ error: "找不到这个文件。" }, 404);
  if (!tokensMatch(deleteToken, meta.deleteTokenHash)) return json({ error: "没有权限删除这个文件。" }, 403);

  await deleteUpload(id);
  return json({ ok: true });
}
