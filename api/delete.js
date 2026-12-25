import { ID_PATTERN } from "../lib/config.js";
import { readSession } from "../lib/auth.js";
import { deleteOwned, drivePath } from "../lib/drive.js";
import { htmlResponse, redirect } from "../lib/page.js";
import { renderConfirm } from "../lib/render.js";
import { readMeta, storageReady } from "../lib/storage.js";

async function collectIds(request) {
  const url = new URL(request.url);
  if (request.method === "GET") {
    return {
      ids: url.searchParams.get("id") ? [url.searchParams.get("id")] : [],
      folder: url.searchParams.get("folder") || "",
      skin: url.searchParams.get("skin") === "modern" ? "modern" : "classic",
      confirm: false,
    };
  }
  const form = await request.formData();
  const ids = form.getAll("id").map((value) => String(value)).filter((id) => ID_PATTERN.test(id));
  return {
    ids,
    folder: String(form.get("folder") || ""),
    skin: String(form.get("skin") || "") === "modern" ? "modern" : "classic",
    confirm: String(form.get("confirm") || "") === "1",
  };
}

async function handle(request) {
  const fields = await collectIds(request);
  const back = (key, message) => redirect(drivePath(fields.skin, { folder: fields.folder, [key]: message }));
  if (!storageReady()) return back("err", "存储尚未配置，无法删除。");
  const session = await readSession(request);
  if (!session) return back("err", "请先登录。");
  if (!fields.ids.length) return back("err", "请先选择要删除的项目。");

  for (const id of fields.ids) {
    const meta = await readMeta(id);
    if (!meta || meta.owner !== session.user) return back("err", "找不到要删除的项目。");
  }

  if (!fields.confirm) {
    return htmlResponse(renderConfirm({
      user: session.user,
      skin: fields.skin,
      folder: fields.folder,
      ids: fields.ids,
    }));
  }

  for (const id of fields.ids) await deleteOwned(session.user, id);
  return back("ok", "已删除选中项目。");
}

export async function GET(request) {
  return handle(request);
}

export async function POST(request) {
  return handle(request);
}
