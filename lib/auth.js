import { randomBytes, pbkdf2Sync, timingSafeEqual } from "node:crypto";
import { deleteJson, newId, readJson, storageReady, writeJson } from "./storage.js";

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

export async function userCount() {
  if (!storageReady()) return 0;
  const index = await readJson("users/index.json");
  return index && Array.isArray(index.users) ? index.users.length : 0;
}

export async function createUser(username, password) {
  const name = String(username || "").trim();
  if (!/^[A-Za-z0-9_]{3,32}$/.test(name)) {
    return { error: "用户名须为 3 至 32 位字母、数字或下划线。" };
  }
  if (String(password || "").length < 6) {
    return { error: "密码至少 6 位。" };
  }
  const index = (await readJson("users/index.json")) || { users: [] };
  if (index.users.indexOf(name) !== -1) return { error: "用户名已存在。" };
  const salt = randomBytes(16).toString("hex");
  await writeJson(`users/${name}.json`, {
    name,
    salt,
    hash: hashPassword(password, salt),
    createdAt: new Date().toISOString(),
  });
  index.users.push(name);
  await writeJson("users/index.json", index);
  return { user: name };
}

export async function verifyUser(username, password) {
  const name = String(username || "").trim();
  const record = await readJson(`users/${name}.json`);
  if (!record) return null;
  const actual = hashPassword(password, record.salt);
  if (!safeEqual(actual, record.hash)) return null;
  return record.name;
}

export async function createSession(username) {
  const token = newId() + newId();
  await writeJson(`sessions/${token}.json`, {
    user: username,
    expiresAt: Date.now() + SESSION_MS,
  });
  return token;
}

export async function readSession(request) {
  if (!storageReady()) return null;
  const token = parseCookies(request)[COOKIE];
  if (!token) return null;
  const session = await readJson(`sessions/${token}.json`);
  if (!session || !session.user || session.expiresAt < Date.now()) return null;
  return { token, user: session.user };
}

export async function destroySession(request) {
  const token = parseCookies(request)[COOKIE];
  if (token && storageReady()) await deleteJson(`sessions/${token}.json`);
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
