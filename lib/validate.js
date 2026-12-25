import { BLOCKED_EXTENSIONS, COMPAT_MAX_FILE_BYTES, INLINE_TYPES } from "./config.js";

const MAGIC = [
  { bytes: [0x4d, 0x5a], label: "windows-executable" },
  { bytes: [0x7f, 0x45, 0x4c, 0x46], label: "elf-executable" },
  { bytes: [0xfe, 0xed, 0xfa, 0xce], label: "mach-o" },
  { bytes: [0xfe, 0xed, 0xfa, 0xcf], label: "mach-o" },
  { bytes: [0xce, 0xfa, 0xed, 0xfe], label: "mach-o" },
  { bytes: [0xcf, 0xfa, 0xed, 0xfe], label: "mach-o" },
  { bytes: [0xca, 0xfe, 0xba, 0xbe], label: "mach-o-fat" },
];

export function extensionOf(filename) {
  const base = String(filename || "").split(/[/\\]/).pop() || "";
  const dot = base.lastIndexOf(".");
  if (dot <= 0 || dot === base.length - 1) return "";
  return base.slice(dot + 1).toLowerCase();
}

export function sanitizeFilename(filename) {
  const base = String(filename || "file").split(/[/\\]/).pop() || "file";
  const cleaned = base.replace(/[\u0000-\u001f\u007f]/g, "").trim() || "file";
  return cleaned.slice(0, 180);
}

export function looksLikeHtmlOrScript(buffer) {
  const head = buffer.subarray(0, 256).toString("utf8").trim().toLowerCase();
  return (
    head.startsWith("<!doctype html") ||
    head.startsWith("<html") ||
    head.startsWith("<svg") ||
    head.startsWith("<script") ||
    head.startsWith("<?xml")
  );
}

export function detectDangerousMagic(buffer) {
  for (const rule of MAGIC) {
    if (rule.bytes.every((value, index) => buffer[index] === value)) return rule.label;
  }
  return "";
}

export function sniffContentType(buffer, declared, filename) {
  if (buffer.length >= 3 && buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) return "image/jpeg";
  if (buffer.length >= 8 && buffer[0] === 0x89 && buffer[1] === 0x50 && buffer[2] === 0x4e && buffer[3] === 0x47) return "image/png";
  if (buffer.length >= 6 && buffer[0] === 0x47 && buffer[1] === 0x49 && buffer[2] === 0x46) return "image/gif";
  if (
    buffer.length >= 12 &&
    buffer[0] === 0x52 && buffer[1] === 0x49 && buffer[2] === 0x46 && buffer[3] === 0x46 &&
    buffer[8] === 0x57 && buffer[9] === 0x45 && buffer[10] === 0x42 && buffer[11] === 0x50
  ) return "image/webp";
  if (buffer.length >= 5 && buffer.subarray(0, 5).toString("ascii") === "%PDF-") return "application/pdf";
  if (buffer.length >= 3 && buffer[0] === 0x49 && buffer[1] === 0x44 && buffer[2] === 0x33) return "audio/mpeg";
  if (buffer.length >= 2 && buffer[0] === 0xff && (buffer[1] & 0xe0) === 0xe0) return "audio/mpeg";
  if (buffer.length >= 12 && buffer.subarray(0, 4).toString("ascii") === "RIFF" && buffer.subarray(8, 12).toString("ascii") === "WAVE") return "audio/wav";
  if (buffer.length >= 4 && buffer.subarray(0, 4).toString("ascii") === "OggS") return "audio/ogg";
  if (buffer.length >= 12 && buffer.subarray(4, 8).toString("ascii") === "ftyp") return "video/mp4";
  if (buffer.length >= 4 && buffer[0] === 0x1a && buffer[1] === 0x45 && buffer[2] === 0xdf && buffer[3] === 0xa3) {
    const ext = extensionOf(filename);
    if (ext === "webm") return declared === "audio/webm" ? "audio/webm" : "video/webm";
  }

  const ext = extensionOf(filename);
  if (ext === "txt" || ext === "md" || ext === "csv" || ext === "json" || ext === "log") return "text/plain";
  if (declared && INLINE_TYPES.has(declared) && declared !== "text/plain") return "application/octet-stream";
  if (declared && /^text\/plain\b/i.test(declared)) return "text/plain";
  return "application/octet-stream";
}

export function validateUpload({ filename, size, buffer, maxBytes }) {
  const limit = Number(maxBytes || COMPAT_MAX_FILE_BYTES);
  if (!filename) return "请选择要上传的文件。";
  if (!Number.isFinite(size) || size <= 0) return "文件是空的，无法上传。";
  if (size > limit) return `文件太大。最大允许 ${Math.floor(limit / (1024 * 1024))} MB。`;
  if (!buffer) {
    const ext = extensionOf(filename);
    if (ext && BLOCKED_EXTENSIONS.has(ext)) return "出于安全考虑，不接受这类可执行或网页文件。";
    return "";
  }
  const ext = extensionOf(filename);
  if (ext && BLOCKED_EXTENSIONS.has(ext)) return "出于安全考虑，不接受这类可执行或网页文件。";
  if (detectDangerousMagic(buffer)) return "出于安全考虑，不接受可执行文件。";
  if (looksLikeHtmlOrScript(buffer)) return "出于安全考虑，不接受网页或脚本文件。";
  return "";
}

export function canInline(contentType) {
  return INLINE_TYPES.has(contentType);
}

export function contentDisposition(filename, inline) {
  const fallback = filename.replace(/[^\x20-\x7e]/g, "_").replace(/["\\]/g, "_") || "file";
  const encoded = encodeURIComponent(filename);
  const type = inline ? "inline" : "attachment";
  return `${type}; filename="${fallback}"; filename*=UTF-8''${encoded}`;
}
