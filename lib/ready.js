import { databaseConfigured, pingDatabase } from "./db.js";
import { objectMode, objectsReady } from "./objects.js";

export function isVercelRuntime() {
  return Boolean(process.env.VERCEL);
}

export async function storageStatus() {
  const database = databaseConfigured() ? (await pingDatabase() ? "ready" : "error") : "missing";
  const objects = objectMode();
  const ready = database === "ready" && objectsReady();
  return {
    ok: true,
    storageReady: ready,
    storage: ready ? objects : "missing",
    database,
    objects,
  };
}

export async function storageReady() {
  const status = await storageStatus();
  return status.storageReady;
}

export function missingStorageMessage() {
  return "存储尚未配置，文件无法保存。请先接上 Cloudflare R2 和数据库。";
}
