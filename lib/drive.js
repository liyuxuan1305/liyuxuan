import { SITE_QUOTA_BYTES, USER_QUOTA_BYTES } from "./config.js";
import { query } from "./db.js";
import { newId } from "./ids.js";
import { escapeHtml, formatSize } from "./page.js";
import { storageReady } from "./ready.js";

export function drivePath(skin, params) {
  const base = skin === "modern" ? "/" : "/lite";
  const query = new URLSearchParams();
  Object.keys(params || {}).forEach((key) => {
    if (params[key] !== undefined && params[key] !== null && params[key] !== "") query.set(key, params[key]);
  });
  const text = query.toString();
  return text ? `${base}?${text}` : base;
}

export function formatDate(value) {
  const date = new Date(value || Date.now());
  if (Number.isNaN(date.getTime())) return "";
  const local = new Date(date.getTime() + 8 * 60 * 60 * 1000);
  const pad = (n) => (n < 10 ? `0${n}` : String(n));
  return `${local.getUTCFullYear()}-${pad(local.getUTCMonth() + 1)}-${pad(local.getUTCDate())} ${pad(local.getUTCHours())}:${pad(local.getUTCMinutes())}`;
}

export function typeLabel(item) {
  if (item.kind === "folder") return "文件夹";
  const name = String(item.name || "");
  const dot = name.lastIndexOf(".");
  if (dot > 0 && dot < name.length - 1) return name.slice(dot + 1).toUpperCase();
  return item.contentType || item.mime || "文件";
}

function mapFolder(row) {
  return {
    id: row.id,
    kind: "folder",
    name: row.name,
    parentId: row.parent_id || "",
    ownerId: row.owner_id,
    size: 0,
    favorite: row.favorite,
    trashedAt: row.trashed_at,
    mtime: row.mtime,
    uploadedAt: row.created_at,
  };
}

function mapFile(row) {
  return {
    id: row.id,
    kind: "file",
    name: row.name,
    parentId: row.folder_id || "",
    ownerId: row.owner_id,
    size: Number(row.size_bytes || 0),
    contentType: row.mime,
    mime: row.mime,
    storageKey: row.storage_key,
    sha256: row.sha256,
    status: row.status,
    favorite: row.favorite,
    trashedAt: row.trashed_at,
    mtime: row.mtime,
    uploadedAt: row.uploaded_at,
    shareToken: row.share_token || "",
  };
}

export async function readFolder(id) {
  const result = await query("SELECT * FROM folders WHERE id = $1", [id]);
  return result.rows[0] ? mapFolder(result.rows[0]) : null;
}

export async function readFileRecord(id) {
  const result = await query(
    `SELECT files.*, shares.token AS share_token
     FROM files
     LEFT JOIN shares ON shares.file_id = files.id
     WHERE files.id = $1`,
    [id]
  );
  return result.rows[0] ? mapFile(result.rows[0]) : null;
}

export async function readMeta(id) {
  return (await readFolder(id)) || (await readFileRecord(id));
}

export async function folderChain(folderId) {
  const chain = [];
  let current = folderId || "";
  const seen = {};
  while (current) {
    if (seen[current]) break;
    seen[current] = true;
    const folder = await readFolder(current);
    if (!folder) break;
    chain.unshift(folder);
    current = folder.parentId || "";
  }
  return chain;
}

export async function listDirectory(ownerId, folderId, { trash = false } = {}) {
  const folders = await query(
    `SELECT * FROM folders
     WHERE owner_id = $1
       AND (($2::boolean AND trashed_at IS NOT NULL) OR (NOT $2::boolean AND trashed_at IS NULL AND COALESCE(parent_id, '') = $3))
     ORDER BY name`,
    [ownerId, trash, folderId || ""]
  );
  const files = await query(
    `SELECT files.*, shares.token AS share_token
     FROM files
     LEFT JOIN shares ON shares.file_id = files.id
     WHERE files.owner_id = $1
       AND files.status = 'ready'
       AND (($2::boolean AND files.trashed_at IS NOT NULL) OR (NOT $2::boolean AND files.trashed_at IS NULL AND COALESCE(files.folder_id, '') = $3))
     ORDER BY files.name`,
    [ownerId, trash, folderId || ""]
  );
  return folders.rows.map(mapFolder).concat(files.rows.map(mapFile));
}

export async function searchFiles(ownerId, queryText) {
  const q = `%${String(queryText || "").trim().toLowerCase()}%`;
  if (q === "%%") return [];
  const folders = await query(
    "SELECT * FROM folders WHERE owner_id = $1 AND trashed_at IS NULL AND LOWER(name) LIKE $2",
    [ownerId, q]
  );
  const files = await query(
    `SELECT files.*, shares.token AS share_token
     FROM files
     LEFT JOIN shares ON shares.file_id = files.id
     WHERE files.owner_id = $1 AND files.status = 'ready' AND files.trashed_at IS NULL AND LOWER(files.name) LIKE $2`,
    [ownerId, q]
  );
  return folders.rows.map(mapFolder).concat(files.rows.map(mapFile));
}

export async function listFavorites(ownerId) {
  const folders = await query(
    "SELECT * FROM folders WHERE owner_id = $1 AND favorite = TRUE AND trashed_at IS NULL",
    [ownerId]
  );
  const files = await query(
    `SELECT files.*, shares.token AS share_token
     FROM files
     LEFT JOIN shares ON shares.file_id = files.id
     WHERE files.owner_id = $1 AND files.favorite = TRUE AND files.status = 'ready' AND files.trashed_at IS NULL`,
    [ownerId]
  );
  return folders.rows.map(mapFolder).concat(files.rows.map(mapFile));
}

export function sortItems(items, sort, dir) {
  const key = sort || "name";
  const reverse = dir === "desc" ? -1 : 1;
  return items.slice().sort((a, b) => {
    if ((a.kind === "folder") !== (b.kind === "folder")) return a.kind === "folder" ? -1 : 1;
    if (key === "size") return (Number(a.size || 0) - Number(b.size || 0)) * reverse;
    if (key === "mtime") return String(a.mtime || "").localeCompare(String(b.mtime || "")) * reverse;
    if (key === "type") return typeLabel(a).localeCompare(typeLabel(b), "zh") * reverse;
    return String(a.name || "").localeCompare(String(b.name || ""), "zh") * reverse;
  });
}

export async function siteUsage() {
  if (!(await storageReady())) return { ready: false, used: 0, remaining: 0 };
  const result = await query(
    "SELECT COALESCE(SUM(size_bytes), 0)::bigint AS used FROM files WHERE status = 'ready' AND trashed_at IS NULL"
  );
  const used = Number(result.rows[0].used || 0);
  return { ready: true, used, remaining: Math.max(0, SITE_QUOTA_BYTES - used) };
}

export async function storageUsage(ownerId) {
  if (!(await storageReady())) return { ready: false, used: 0, remaining: 0 };
  if (!ownerId) return siteUsage();
  const user = await query("SELECT quota_bytes FROM users WHERE id = $1", [ownerId]);
  const quota = Number(user.rows[0]?.quota_bytes || USER_QUOTA_BYTES);
  const result = await query(
    "SELECT COALESCE(SUM(size_bytes), 0)::bigint AS used FROM files WHERE owner_id = $1 AND status = 'ready' AND trashed_at IS NULL",
    [ownerId]
  );
  const used = Number(result.rows[0].used || 0);
  const site = await siteUsage();
  return { ready: true, used, remaining: Math.max(0, Math.min(quota - used, site.remaining)) };
}

export async function nameTaken(ownerId, parentId, name, exceptId) {
  const folders = await query(
    "SELECT id FROM folders WHERE owner_id = $1 AND COALESCE(parent_id, '') = $2 AND name = $3 AND trashed_at IS NULL",
    [ownerId, parentId || "", name]
  );
  const files = await query(
    "SELECT id FROM files WHERE owner_id = $1 AND COALESCE(folder_id, '') = $2 AND name = $3 AND trashed_at IS NULL AND status = 'ready'",
    [ownerId, parentId || "", name]
  );
  return [...folders.rows, ...files.rows].some((row) => row.id !== exceptId);
}

export async function createFolder(ownerId, parentId, name) {
  const id = newId();
  await query(
    "INSERT INTO folders (id, owner_id, parent_id, name) VALUES ($1, $2, $3, $4)",
    [id, ownerId, parentId || null, name]
  );
  return readFolder(id);
}

export function sortLink(skin, state, key, label) {
  const nextDir = state.sort === key && state.dir !== "desc" ? "desc" : "asc";
  const href = drivePath(skin, { folder: state.folder, q: state.q, sort: key, dir: nextDir, view: state.view });
  return `<a href="${escapeHtml(href)}">${escapeHtml(label)}</a>`;
}

export { formatSize };
