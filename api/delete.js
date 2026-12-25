import { ID_PATTERN } from "../lib/config.js";
import { readSession } from "../lib/auth.js";
import { drivePath, readMeta } from "../lib/drive.js";
import { purgeOwned, trashOwned } from "../lib/files.js";
import { htmlResponse, redirect } from "../lib/page.js";
import { renderConfirm } from "../lib/render.js";
import { storageReady } from "../lib/ready.js";

async function collectIds(request) {
  const url = new URL(request.url);
  if (request.method === "GET") {
    return {
      ids: url.searchParams.get("id") ? [url.searchParams.get("id")] : [],
      folder: url.searchParams.get("folder") || "",
      skin: url.searchParams.get("skin") === "classic" ? "classic" : "modern",
      confirm: false,
      purge: url.searchParams.get("purge") === "1",
    };
  }
  const form = await request.formData();
  const ids = form.getAll("id").map((value) => String(value)).filter((id) => ID_PATTERN.test(id));
  return {
    ids,
    folder: String(form.get("folder") || ""),
    skin: String(form.get("skin") || "") === "classic" ? "classic" : "modern",
    confirm: String(form.get("confirm") || "") === "1",
    purge: String(form.get("purge") || "") === "1",
  };
}

async function handle(request) {
  const fields = await collectIds(request);
  const back = (key, message) => redirect(drivePath(fields.skin, { folder: fields.folder, [key]: message }));
  if (!(await storageReady())) return back("err", "存储尚未配置，无法删除。");
  const session = await readSession(request);
  if (!session) return back("err", "请先登录。");
  if (!fields.ids.length) return back("err", "请先选择要删除的项目。");

  for (const id of fields.ids) {
    const meta = await readMeta(id);
    if (!meta || meta.ownerId !== session.userId) return back("err", "找不到要删除的项目。");
  }

  if (!fields.confirm) {
    return htmlResponse(renderConfirm({
      user: session.user,
      skin: fields.skin,
      folder: fields.folder,
      ids: fields.ids,
      purge: fields.purge,
    }));
  }

  for (const id of fields.ids) {
    if (fields.purge) await purgeOwned(session.userId, id);
    else await trashOwned(session.userId, id);
  }
  return back("ok", fields.purge ? "已彻底删除。" : "已移入回收站。");
}

export async function GET(request) {
  return handle(request);
}

export async function POST(request) {
  return handle(request);
}
