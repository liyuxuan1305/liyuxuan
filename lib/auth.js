import { createHmac, randomBytes, pbkdf2Sync, timingSafeEqual } from "node:crypto";
import { USER_QUOTA_BYTES } from "./config.js";
import { query } from "./db.js";
import { hashToken, newId } from "./ids.js";
import { storageReady } from "./ready.js";

const COOKIE = "nina_session";
const SESSION_MS = 7 * 24 * 60 * 60 * 1000;

export function parseCookies(request) {
  const header = request.headers.get("cookie") || "";
  const out = {};
  header.split(";").forEach((part) => {
    const index = part.indexOf("=");
    if (index === -1) return;
    const key = part.slice(0, index).trim();
    const value = part.slice(index + 1).trim();
    if (key) out[key] = decodeURIComponent(value);
  });
  return out;
}

function hashPassword(password, salt) {
  return pbkdf2Sync(String(password), salt, 8000, 32, "sha256").toString("hex");
}

function safeEqual(a, b) {
  const left = Buffer.from(String(a));
  const right = Buffer.from(String(b));
  return left.length === right.length && timingSafeEqual(left, right);
}

async function sessionSecret() {
  if (process.env.SESSION_SECRET) return process.env.SESSION_SECRET;
  const existing = await query("SELECT value FROM app_secrets WHERE name = $1", ["session_secret"]);
  if (existing.rows[0]) return existing.rows[0].value;
  const generated = randomBytes(32).toString("hex");
  await query(
    "INSERT INTO app_secrets (name, value) VALUES ($1, $2) ON CONFLICT (name) DO NOTHING",
    ["session_secret", generated]
  );
  const again = await query("SELECT value FROM app_secrets WHERE name = $1", ["session_secret"]);
  return again.rows[0].value;
}

async function signToken(token) {
  const secret = await sessionSecret();
  return createHmac("sha256", secret).update(token).digest("hex");
}

export async function userCount() {
  if (!(await storageReady())) return 0;
  const result = await query("SELECT COUNT(*)::int AS n FROM users");
  return result.rows[0].n;
}

export async function createUser(username, password) {
  const name = String(username || "").trim();
  if (!/^[A-Za-z0-9_]{3,32}$/.test(name)) {
    return { error: "用户名须为 3 至 32 位字母、数字或下划线。" };
  }
  if (String(password || "").length < 6) {
    return { error: "密码至少 6 位。" };
  }
  const taken = await query("SELECT 1 FROM users WHERE username = $1", [name]);
  if (taken.rows[0]) return { error: "用户名已存在。" };
  const salt = randomBytes(16).toString("hex");
  const id = newId();
  await query(
    "INSERT INTO users (id, username, salt, password_hash, quota_bytes) VALUES ($1, $2, $3, $4, $5)",
    [id, name, salt, hashPassword(password, salt), USER_QUOTA_BYTES]
  );
  return { user: name, id };
}

export async function verifyUser(username, password) {
  const name = String(username || "").trim();
  const result = await query("SELECT id, username, salt, password_hash FROM users WHERE username = $1", [name]);
  const record = result.rows[0];
  if (!record) return null;
  const actual = hashPassword(password, record.salt);
  if (!safeEqual(actual, record.password_hash)) return null;
  return { id: record.id, username: record.username };
}

export async function createSession(user) {
  const token = newId() + newId();
  const signature = await signToken(token);
  await query(
    "INSERT INTO sessions (token_hash, user_id, expires_at) VALUES ($1, $2, NOW() + ($3::int * INTERVAL '1 millisecond'))",
    [hashToken(token), user.id, SESSION_MS]
  );
  return `${token}.${signature}`;
}

export async function readSession(request) {
  if (!(await storageReady())) return null;
  const raw = parseCookies(request)[COOKIE];
  if (!raw || raw.indexOf(".") === -1) return null;
  const token = raw.slice(0, raw.lastIndexOf("."));
  const signature = raw.slice(raw.lastIndexOf(".") + 1);
  const expected = await signToken(token);
  if (!safeEqual(signature, expected)) return null;
  const result = await query(
    `SELECT users.id, users.username
     FROM sessions
     JOIN users ON users.id = sessions.user_id
     WHERE sessions.token_hash = $1 AND sessions.expires_at > NOW()`,
    [hashToken(token)]
  );
  if (!result.rows[0]) return null;
  return { token, user: result.rows[0].username, userId: result.rows[0].id };
}

export async function destroySession(request) {
  const raw = parseCookies(request)[COOKIE];
  if (!raw || !(await storageReady())) return;
  const token = raw.slice(0, raw.lastIndexOf("."));
  if (token) await query("DELETE FROM sessions WHERE token_hash = $1", [hashToken(token)]);
}

export function sessionCookie(token, request) {
  const proto = (request.headers.get("x-forwarded-proto") || "").split(",")[0].trim();
  const secure = proto === "https" ? "; Secure" : "";
  return `${COOKIE}=${encodeURIComponent(token)}; Path=/; HttpOnly; SameSite=Lax${secure}`;
}

export function clearCookie(request) {
  const proto = (request.headers.get("x-forwarded-proto") || "").split(",")[0].trim();
  const secure = proto === "https" ? "; Secure" : "";
  return `${COOKIE}=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0${secure}`;
}
