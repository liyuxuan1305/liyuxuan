import { createHash, randomBytes, timingSafeEqual } from "node:crypto";
import { mkdir, readFile, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { del, get, put } from "@vercel/blob";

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

async function blobPut(pathname, body, contentType) {
  return withBlobAccess((access) => put(pathname, body, {
    access,
    addRandomSuffix: false,
    allowOverwrite: false,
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
