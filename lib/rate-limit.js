import { MAX_UPLOADS_PER_WINDOW, RATE_WINDOW_MS } from "./config.js";

const hits = new Map();

export function allowUpload(ip) {
  const now = Date.now();
  const recent = (hits.get(ip) || []).filter((stamp) => now - stamp < RATE_WINDOW_MS);
  if (recent.length >= MAX_UPLOADS_PER_WINDOW) {
    hits.set(ip, recent);
    return false;
  }
  recent.push(now);
  hits.set(ip, recent);
  return true;
}
