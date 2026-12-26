import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import pg from "pg";

const { Pool } = pg;
let pool = null;
let schemaReady = false;

export function isVercelRuntime() {
  return Boolean(process.env.VERCEL);
}

export function databaseUrl() {
  return String(process.env.DATABASE_URL || "").trim();
}

export function databaseConfigured() {
  return Boolean(databaseUrl());
}

export function getPool() {
  if (!databaseConfigured()) {
    const error = new Error("DATABASE_MISSING");
    error.code = "DATABASE_MISSING";
    throw error;
  }
  if (!pool) {
    pool = new Pool({
      connectionString: databaseUrl(),
      max: isVercelRuntime() ? 1 : 4,
      idleTimeoutMillis: 10_000,
      ssl: databaseUrl().includes("localhost") || databaseUrl().includes("127.0.0.1")
        ? false
        : { rejectUnauthorized: false },
    });
  }
  return pool;
}

export async function query(text, params = []) {
  await ensureSchema();
  return getPool().query(text, params);
}

export async function withClient(run) {
  await ensureSchema();
  const client = await getPool().connect();
  try {
    return await run(client);
  } finally {
    client.release();
  }
}

export async function ensureSchema() {
  if (schemaReady) return;
  if (!databaseConfigured()) {
    const error = new Error("DATABASE_MISSING");
    error.code = "DATABASE_MISSING";
    throw error;
  }
  let sql = "";
  try {
    sql = await readFile(fileURLToPath(new URL("../migrations/001_init.sql", import.meta.url)), "utf8");
  } catch {
    sql = "";
  }
  if (!sql.trim()) {
    const error = new Error("SCHEMA_MISSING");
    error.code = "SCHEMA_MISSING";
    throw error;
  }
  await getPool().query(sql);
  schemaReady = true;
}

export async function pingDatabase() {
  if (!databaseConfigured()) return false;
  try {
    await getPool().query("SELECT 1");
    await ensureSchema();
    return true;
  } catch {
    return false;
  }
}
