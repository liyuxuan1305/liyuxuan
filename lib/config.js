export const APP_VERSION = "1.1.0";
export const STORAGE_QUOTA_BYTES = 1024 * 1024 * 1024;
export const MAX_FILE_BYTES = 4 * 1024 * 1024;
export const MAX_UPLOADS_PER_WINDOW = 20;
export const RATE_WINDOW_MS = 10 * 60 * 1000;
export const ID_PATTERN = /^[A-Za-z0-9_-]{22}$/;

export const BLOCKED_EXTENSIONS = new Set([
  "exe", "dll", "com", "bat", "cmd", "msi", "scr", "pif", "cpl", "sys", "drv",
  "ocx", "vbs", "vbe", "js", "jse", "mjs", "cjs", "wsf", "wsh", "ps1", "psd1",
  "psm1", "sh", "bash", "zsh", "apk", "jar", "war", "ear", "msc", "gadget",
  "application", "app", "dmg", "pkg", "deb", "rpm", "run", "bin", "elf", "so",
  "dylib", "html", "htm", "shtml", "xhtml", "svg", "xml", "hta", "lnk", "reg",
  "iso", "img", "action", "command", "workflow", "ipa",
]);

export const INLINE_TYPES = new Set([
  "image/jpeg",
  "image/png",
  "image/gif",
  "image/webp",
  "application/pdf",
  "text/plain",
  "audio/mpeg",
  "audio/wav",
  "audio/ogg",
  "audio/webm",
  "video/mp4",
  "video/webm",
  "video/ogg",
]);

export function json(data, status = 200, extraHeaders = {}) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "no-store",
      "X-Content-Type-Options": "nosniff",
      ...extraHeaders,
    },
  });
}

export function clientIp(request) {
  const forwarded = request.headers.get("x-forwarded-for");
  if (forwarded) return forwarded.split(",")[0].trim();
  return request.headers.get("x-real-ip") || "unknown";
}
