import { APP_VERSION, ID_PATTERN, STORAGE_QUOTA_BYTES } from "./config.js";
import { escapeHtml, formatSize } from "./page.js";
import { listMeta, readMeta, storageReady, writeMeta, newId, deleteUpload } from "./storage.js";

export function drivePath(skin, params) {
  const base = skin === "modern" ? "/modern" : "/";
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
  return item.contentType || "文件";
}

export async function folderChain(folderId) {
  const chain = [];
  let current = folderId || "";
  const seen = {};
  while (current) {
    if (seen[current]) break;
    seen[current] = true;
    const meta = await readMeta(current);
    if (!meta || meta.kind !== "folder") break;
    chain.unshift(meta);
    current = meta.parentId || "";
  }
  return chain;
}

export async function listDirectory(owner, folderId) {
  const items = await listMeta();
  return items.filter((item) => (item.owner || "") === owner && (item.parentId || "") === (folderId || ""));
}

export async function searchFiles(owner, query) {
  const q = String(query || "").trim().toLowerCase();
  if (!q) return [];
  const items = await listMeta();
  return items.filter((item) => (item.owner || "") === owner && String(item.name || "").toLowerCase().indexOf(q) !== -1);
}

export function sortItems(items, sort, dir) {
  const key = sort || "name";
  const reverse = dir === "desc" ? -1 : 1;
  return items.slice().sort((a, b) => {
    if ((a.kind === "folder") !== (b.kind === "folder")) return a.kind === "folder" ? -1 : 1;
    let left = a[key];
    let right = b[key];
    if (key === "size") {
      left = Number(a.size || 0);
      right = Number(b.size || 0);
      return (left - right) * reverse;
    }
    if (key === "mtime") {
      left = String(a.mtime || a.uploadedAt || "");
      right = String(b.mtime || b.uploadedAt || "");
      return left.localeCompare(right) * reverse;
    }
    if (key === "type") {
      return typeLabel(a).localeCompare(typeLabel(b), "zh") * reverse;
    }
    return String(a.name || "").localeCompare(String(b.name || ""), "zh") * reverse;
  });
}

export async function storageUsage(owner) {
  if (!storageReady()) return { ready: false, used: 0, remaining: 0 };
  const items = await listMeta();
  let used = 0;
  items.forEach((item) => {
    if ((item.owner || "") === owner && item.kind !== "folder") used += Number(item.size || 0);
  });
  return { ready: true, used, remaining: Math.max(0, STORAGE_QUOTA_BYTES - used) };
}

export async function nameTaken(owner, parentId, name, exceptId) {
  const items = await listDirectory(owner, parentId);
  return items.some((item) => item.name === name && item.id !== exceptId);
}

export async function createFolder(owner, parentId, name) {
  const meta = {
    id: newId(),
    kind: "folder",
    name,
    parentId: parentId || "",
    owner,
    size: 0,
    mtime: new Date().toISOString(),
  };
  await writeMeta(meta);
  return meta;
}

export async function collectDescendants(owner, id) {
  const items = await listMeta();
  const owned = items.filter((item) => (item.owner || "") === owner);
  const out = [];
  const walk = (parent) => {
    owned.forEach((item) => {
      if ((item.parentId || "") === parent) {
        out.push(item);
        if (item.kind === "folder") walk(item.id);
      }
    });
  };
  const self = owned.find((item) => item.id === id);
  if (self) out.push(self);
  if (self && self.kind === "folder") walk(self.id);
  return out;
}

export async function deleteOwned(owner, id) {
  if (!ID_PATTERN.test(id)) return;
  const items = await collectDescendants(owner, id);
  for (const item of items) {
    if (item.kind === "folder") {
      const { deleteJson } = await import("./storage.js");
      await deleteJson(`meta/${item.id}.json`);
    } else {
      await deleteUpload(item.id);
    }
  }
}

export function sortLink(skin, state, key, label) {
  const nextDir = state.sort === key && state.dir !== "desc" ? "desc" : "asc";
  const href = drivePath(skin, { folder: state.folder, q: state.q, sort: key, dir: nextDir });
  return `<a href="${escapeHtml(href)}">${escapeHtml(label)}</a>`;
}

export { APP_VERSION, formatSize };
