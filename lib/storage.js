import { createHash, randomBytes, timingSafeEqual } from "node:crypto";
import { mkdir, readFile, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { del, get, list, put } from "@vercel/blob";

const localRoot = fileURLToPath(new URL("../.data/", import.meta.url));
let detectedAccess = process.env.BLOB_ACCESS === "public" || process.env.BLOB_ACCESS === "private"
  ? process.env.BLOB_ACCESS
  : "";

export function isVercelRuntime() {
  return Boolean(process.env.VERCEL);
}

export function blobConfigured() {
  return Boolean(process.env.BLOB_READ_WRITE_TOKEN || process.env.BLOB_STORE_ID);
}

export function storageMode() {
  if (blobConfigured()) return "blob";
  if (!isVercelRuntime()) return "local";
  return "missing";
}

export function storageReady() {
  return storageMode() !== "missing";
}

export function newId() {
  return randomBytes(16).toString("base64url");
}

export function newDeleteToken() {
  return randomBytes(24).toString("base64url");
}

export function hashToken(token) {
  return createHash("sha256").update(String(token)).digest("hex");
}

export function tokensMatch(token, expectedHash) {
  if (!token || !expectedHash) return false;
  const actual = Buffer.from(hashToken(token), "hex");
  const expected = Buffer.from(String(expectedHash), "hex");
  return actual.length === expected.length && timingSafeEqual(actual, expected);
}

function metaPath(id) {
  return `meta/${id}.json`;
}

function filePath(id) {
  return `files/${id}`;
}

function localMetaFile(id) {
  return path.join(localRoot, "meta", `${id}.json`);
}

function localDataFile(id) {
  return path.join(localRoot, "files", id);
}

async function ensureLocalDirs() {
  await mkdir(path.join(localRoot, "meta"), { recursive: true });
  await mkdir(path.join(localRoot, "files"), { recursive: true });
}

function accessCandidates() {
  if (detectedAccess) return [detectedAccess];
  return ["private", "public"];
}

function isAccessMismatch(error) {
  const message = String(error?.message || error || "").toLowerCase();
  return message.includes("access") && (message.includes("private") || message.includes("public") || message.includes("store"));
}

async function withBlobAccess(run) {
  const candidates = accessCandidates();
  let lastError;
  for (const access of candidates) {
    try {
      const result = await run(access);
      detectedAccess = access;
      return result;
    } catch (error) {
      lastError = error;
      if (!isAccessMismatch(error) || candidates.length === 1) throw error;
    }
  }
  throw lastError;
}

async function blobPut(pathname, body, contentType, allowOverwrite = false) {
  return withBlobAccess((access) => put(pathname, body, {
    access,
    addRandomSuffix: false,
    allowOverwrite,
    contentType,
    cacheControlMaxAge: 60,
  }));
}

async function blobGet(pathname) {
  return withBlobAccess((access) => get(pathname, { access, useCache: false }));
}

async function blobDel(pathname) {
  await del(pathname);
}

export async function saveUpload({ id, bytes, meta }) {
  const mode = storageMode();
  if (mode === "missing") {
    const error = new Error("STORAGE_MISSING");
    error.code = "STORAGE_MISSING";
    throw error;
  }
  if (mode === "local") {
    await ensureLocalDirs();
    await writeFile(localDataFile(id), bytes);
    await writeFile(localMetaFile(id), JSON.stringify(meta));
    return;
  }
  await blobPut(filePath(id), bytes, meta.contentType);
  await blobPut(metaPath(id), JSON.stringify(meta), "application/json; charset=utf-8");
}

export async function readMeta(id) {
  const mode = storageMode();
  if (mode === "missing") return null;
  if (mode === "local") {
    try {
      return JSON.parse(await readFile(localMetaFile(id), "utf8"));
    } catch {
      return null;
    }
  }
  const result = await blobGet(metaPath(id));
  if (!result || result.statusCode !== 200 || !result.stream) return null;
  const text = await new Response(result.stream).text();
  return JSON.parse(text);
}

export async function readFileStream(id) {
  const mode = storageMode();
  if (mode === "missing") return null;
  if (mode === "local") {
    try {
      const bytes = await readFile(localDataFile(id));
      return { stream: new Blob([bytes]).stream(), size: bytes.length };
    } catch {
      return null;
    }
  }
  const result = await blobGet(filePath(id));
  if (!result || result.statusCode !== 200 || !result.stream) return null;
  return { stream: result.stream, size: result.blob?.size ?? null };
}

async function readTextBlob(pathname) {
  const mode = storageMode();
  if (mode === "missing") return null;
  if (mode === "local") {
    try {
      return await readFile(path.join(localRoot, pathname), "utf8");
    } catch {
      return null;
    }
  }
  const result = await blobGet(pathname);
  if (!result || result.statusCode !== 200 || !result.stream) return null;
  return await new Response(result.stream).text();
}

async function writeTextBlob(pathname, text, contentType = "application/json; charset=utf-8") {
  const mode = storageMode();
  if (mode === "missing") {
    const error = new Error("STORAGE_MISSING");
    error.code = "STORAGE_MISSING";
    throw error;
  }
  if (mode === "local") {
    const target = path.join(localRoot, pathname);
    await mkdir(path.dirname(target), { recursive: true });
    await writeFile(target, text);
    return;
  }
  await blobPut(pathname, text, contentType, true);
}

async function deleteBlobPath(pathname) {
  const mode = storageMode();
  if (mode === "missing") return;
  if (mode === "local") {
    await rm(path.join(localRoot, pathname), { force: true });
    return;
  }
  await blobDel(pathname);
}

export async function readJson(pathname) {
  const text = await readTextBlob(pathname);
  if (!text) return null;
  try {
    return JSON.parse(text);
  } catch {
    return null;
  }
}

export async function writeJson(pathname, value) {
  await writeTextBlob(pathname, JSON.stringify(value));
}

export async function deleteJson(pathname) {
  await deleteBlobPath(pathname);
}

export async function listMeta() {
  const mode = storageMode();
  if (mode === "missing") return [];
  if (mode === "local") {
    const dir = path.join(localRoot, "meta");
    try {
      const { readdir } = await import("node:fs/promises");
      const names = await readdir(dir);
      const items = [];
      for (const name of names) {
        if (!name.endsWith(".json")) continue;
        try {
          items.push(JSON.parse(await readFile(path.join(dir, name), "utf8")));
        } catch {
          // Skip unreadable metadata.
        }
      }
      return items;
    } catch {
      return [];
    }
  }
  const items = [];
  let cursor;
  do {
    const page = await list({ prefix: "meta/", cursor });
    for (const blob of page.blobs || []) {
      const text = await readTextBlob(blob.pathname);
      if (!text) continue;
      try {
        items.push(JSON.parse(text));
      } catch {
        // Skip unreadable metadata.
      }
    }
    cursor = page.cursor;
    if (!page.hasMore) break;
  } while (cursor);
  return items;
}

export async function writeMeta(meta) {
  const mode = storageMode();
  if (mode === "missing") {
    const error = new Error("STORAGE_MISSING");
    error.code = "STORAGE_MISSING";
    throw error;
  }
  if (mode === "local") {
    await ensureLocalDirs();
    await writeFile(localMetaFile(meta.id), JSON.stringify(meta));
    return;
  }
  await blobPut(metaPath(meta.id), JSON.stringify(meta), "application/json; charset=utf-8", true);
}

export async function deleteUpload(id) {
  const mode = storageMode();
  if (mode === "missing") return;
  if (mode === "local") {
    await rm(localDataFile(id), { force: true });
    await rm(localMetaFile(id), { force: true });
    return;
  }
  await blobDel(filePath(id));
  await blobDel(metaPath(id));
}
