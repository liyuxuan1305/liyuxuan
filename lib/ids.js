import { createHash, randomBytes, timingSafeEqual } from "node:crypto";

export function newId() {
  return randomBytes(16).toString("base64url");
}

export function newShareToken() {
  return randomBytes(24).toString("base64url");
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
  if (actual.length !== expected.length) return false;
  return timingSafeEqual(actual, expected);
}

export function newStorageKey() {
  return `objects/${randomBytes(16).toString("hex")}`;
}
