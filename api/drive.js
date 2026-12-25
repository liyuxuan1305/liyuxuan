import { readSession, userCount } from "../lib/auth.js";
import { STORAGE_QUOTA_BYTES } from "../lib/config.js";
import { folderChain, listDirectory, searchFiles, sortItems, storageUsage } from "../lib/drive.js";
import { htmlResponse } from "../lib/page.js";
import { renderDrive } from "../lib/render.js";
import { readMeta, storageReady } from "../lib/storage.js";

function skinOf(url) {
  return url.searchParams.get("skin") === "modern" || url.pathname === "/modern" ? "modern" : "classic";
}

export async function GET(request) {
  const url = new URL(request.url);
  const skin = skinOf(url);
  const folder = url.searchParams.get("folder") || "";
  const q = url.searchParams.get("q") || "";
  const sort = url.searchParams.get("sort") || "name";
  const dir = url.searchParams.get("dir") === "desc" ? "desc" : "asc";
  const error = url.searchParams.get("err") || "";
  const success = url.searchParams.get("ok") || "";
  const ready = storageReady();
  const session = ready ? await readSession(request) : null;
  const user = session ? session.user : "";

  let items = [];
  let chain = [];
  if (user && ready) {
    if (folder) {
      const current = await readMeta(folder);
      if (!current || current.kind !== "folder" || current.owner !== user) {
        return htmlResponse(renderDrive({
          skin, user, error: "找不到这个文件夹。", success: "", items: [], chain: [], folder: "", q, sort, dir,
          fileCount: 0, dirSize: 0, usage: await storageUsage(user), needsSetup: false,
        }), 404);
      }
    }
    chain = await folderChain(folder);
    items = q ? await searchFiles(user, q) : await listDirectory(user, folder);
    items = sortItems(items, sort, dir);
  }

  let pageError = error;
  if (!ready) {
    pageError = pageError || "存储尚未配置，文件无法保存，也无法登录。请先为站点接上持久化存储。";
  }

  const usage = !ready
    ? { ready: false, used: 0, remaining: 0 }
    : user
      ? await storageUsage(user)
      : { ready: true, used: 0, remaining: STORAGE_QUOTA_BYTES };
  const fileCount = items.length;
  const dirSize = items.reduce((sum, item) => sum + (item.kind === "folder" ? 0 : Number(item.size || 0)), 0);
  const needsSetup = ready && !user && (await userCount()) === 0;

  return htmlResponse(renderDrive({
    skin,
    user,
    error: pageError,
    success,
    items,
    chain,
    folder,
    q,
    sort,
    dir,
    fileCount,
    dirSize,
    usage: ready ? usage : { ready: false, used: 0, remaining: 0 },
    needsSetup,
  }));
}
