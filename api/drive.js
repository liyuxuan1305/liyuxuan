import { readSession, userCount } from "../lib/auth.js";
import { folderChain, listDirectory, listFavorites, searchFiles, sortItems, storageUsage } from "../lib/drive.js";
import { htmlResponse } from "../lib/page.js";
import { missingStorageMessage, storageReady } from "../lib/ready.js";
import { renderDrive } from "../lib/render.js";
import { readFolder } from "../lib/drive.js";

function skinOf(url) {
  if (url.searchParams.get("skin") === "classic" || url.pathname === "/lite" || url.pathname === "/api/drive" && url.searchParams.get("skin") === "classic") {
    return "classic";
  }
  if (url.pathname === "/lite") return "classic";
  if (url.searchParams.get("skin") === "modern") return "modern";
  return url.pathname === "/lite" ? "classic" : "modern";
}

export async function GET(request) {
  const url = new URL(request.url);
  const skin = url.pathname === "/lite" || url.searchParams.get("skin") === "classic" ? "classic" : "modern";
  const folder = url.searchParams.get("folder") || "";
  const q = url.searchParams.get("q") || "";
  const sort = url.searchParams.get("sort") || "name";
  const dir = url.searchParams.get("dir") === "desc" ? "desc" : "asc";
  const view = url.searchParams.get("view") || "";
  const error = url.searchParams.get("err") || "";
  const success = url.searchParams.get("ok") || "";
  const ready = await storageReady();
  const session = ready ? await readSession(request) : null;
  const user = session ? session.user : "";

  let items = [];
  let chain = [];
  if (user && ready) {
    if (folder && view !== "trash" && view !== "favorites") {
      const current = await readFolder(folder);
      if (!current || current.ownerId !== session.userId || current.trashedAt) {
        return htmlResponse(renderDrive({
          skin, user, ready, error: "找不到这个文件夹。", success: "", items: [], chain: [], folder: "", q, sort, dir, view,
          fileCount: 0, dirSize: 0, usage: await storageUsage(session.userId), needsSetup: false,
        }), 404);
      }
    }
    chain = folder ? await folderChain(folder) : [];
    if (view === "trash") items = await listDirectory(session.userId, "", { trash: true });
    else if (view === "favorites") items = await listFavorites(session.userId);
    else items = q ? await searchFiles(session.userId, q) : await listDirectory(session.userId, folder);
    items = sortItems(items, sort, dir);
  }

  let pageError = error;
  if (!ready) pageError = pageError || missingStorageMessage();

  const usage = !ready
    ? { ready: false, used: 0, remaining: 0 }
    : await storageUsage(session ? session.userId : "");
  const fileCount = items.length;
  const dirSize = items.reduce((sum, item) => sum + (item.kind === "folder" ? 0 : Number(item.size || 0)), 0);
  const needsSetup = ready && !user && (await userCount()) === 0;

  return htmlResponse(renderDrive({
    skin, user, ready, error: pageError, success, items, chain, folder, q, sort, dir, view,
    fileCount, dirSize, usage, needsSetup,
  }));
}

export async function HEAD(request) {
  const response = await GET(request);
  return new Response(null, { status: response.status, headers: response.headers });
}
