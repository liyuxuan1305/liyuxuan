import { createHash } from "node:crypto";
import { mkdir, readFile, rm, writeFile, stat } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
  DeleteObjectCommand,
  GetObjectCommand,
  HeadObjectCommand,
  PutObjectCommand,
  S3Client,
  CreateMultipartUploadCommand,
  UploadPartCommand,
  CompleteMultipartUploadCommand,
  AbortMultipartUploadCommand,
} from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";
import { PRESIGN_EXPIRES_SECONDS } from "./config.js";
import { isVercelRuntime } from "./db.js";

const localRoot = fileURLToPath(new URL("../.data/objects/", import.meta.url));
let client = null;

function envValue(name) {
  let value = String(process.env[name] || "").trim();
  if (
    (value.startsWith('"') && value.endsWith('"')) ||
    (value.startsWith("'") && value.endsWith("'"))
  ) {
    value = value.slice(1, -1).trim();
  }
  return value;
}

function r2Bucket() {
  return envValue("S3_BUCKET") || "ninaiseri";
}

function r2Endpoint() {
  let value = envValue("S3_ENDPOINT");
  if (!value) return "";
  if (!/^https?:\/\//i.test(value)) value = `https://${value}`;
  try {
    const url = new URL(value);
    const bucket = r2Bucket();
    if (url.hostname.startsWith(`${bucket}.`) && url.hostname.endsWith(".r2.cloudflarestorage.com")) {
      url.hostname = url.hostname.slice(bucket.length + 1);
    }
    if (url.pathname.replace(/\/+$/, "") === `/${bucket}`) url.pathname = "/";
    url.search = "";
    url.hash = "";
    return url.toString().replace(/\/+$/, "");
  } catch {
    return value.replace(/\/+$/, "");
  }
}

function r2Region() {
  if (r2Endpoint().includes("r2.cloudflarestorage.com")) return "auto";
  return envValue("S3_REGION") || "auto";
}

export function r2Configured() {
  return Boolean(
    r2Endpoint() &&
    envValue("S3_ACCESS_KEY_ID") &&
    envValue("S3_SECRET_ACCESS_KEY") &&
    r2Bucket()
  );
}

export function objectMode() {
  if (r2Configured()) return "r2";
  if (!isVercelRuntime()) return "local";
  return "missing";
}

export function objectsReady() {
  return objectMode() !== "missing";
}

function bucket() {
  return r2Bucket();
}

function stripR2ChecksumHeaders(headers) {
  if (!headers) return;
  for (const key of Object.keys(headers)) {
    const lower = key.toLowerCase();
    if (
      lower === "x-amz-sdk-checksum-algorithm" ||
      lower === "x-amz-checksum-algorithm" ||
      lower === "x-amz-trailer" ||
      lower.startsWith("x-amz-checksum-")
    ) {
      delete headers[key];
    }
  }
}

function s3() {
  if (!client) {
    client = new S3Client({
      region: r2Region(),
      endpoint: r2Endpoint(),
      credentials: {
        accessKeyId: envValue("S3_ACCESS_KEY_ID"),
        secretAccessKey: envValue("S3_SECRET_ACCESS_KEY"),
      },
      forcePathStyle: true,
      // AWS SDK v3 adds CRC32 checksum headers by default. R2 rejects those with 501.
      requestChecksumCalculation: "WHEN_REQUIRED",
      responseChecksumValidation: "WHEN_REQUIRED",
    });
    client.middlewareStack.add(
      (next) => async (args) => {
        stripR2ChecksumHeaders(args.request && args.request.headers);
        return next(args);
      },
      { step: "finalizeRequest", name: "stripR2ChecksumHeaders", priority: "high" }
    );
  }
  return client;
}

function localPath(key) {
  return path.join(localRoot, key);
}

async function ensureLocal() {
  await mkdir(localRoot, { recursive: true });
}

export async function putObject(key, bytes, contentType) {
  const mode = objectMode();
  if (mode === "missing") {
    const error = new Error("STORAGE_MISSING");
    error.code = "STORAGE_MISSING";
    throw error;
  }
  if (mode === "local") {
    await ensureLocal();
    const target = localPath(key);
    await mkdir(path.dirname(target), { recursive: true });
    await writeFile(target, bytes);
    return;
  }
  const body = Buffer.isBuffer(bytes) ? bytes : Buffer.from(bytes);
  await s3().send(new PutObjectCommand({
    Bucket: bucket(),
    Key: key,
    Body: body,
    ContentLength: body.length,
    ContentType: contentType || "application/octet-stream",
  }));
}

export async function headObject(key) {
  const mode = objectMode();
  if (mode === "missing") return null;
  if (mode === "local") {
    try {
      const info = await stat(localPath(key));
      return { size: info.size, contentType: "application/octet-stream" };
    } catch {
      return null;
    }
  }
  try {
    const result = await s3().send(new HeadObjectCommand({ Bucket: bucket(), Key: key }));
    return {
      size: Number(result.ContentLength || 0),
      contentType: result.ContentType || "application/octet-stream",
    };
  } catch {
    return null;
  }
}

export async function getObjectStream(key) {
  const mode = objectMode();
  if (mode === "missing") return null;
  if (mode === "local") {
    try {
      const bytes = await readFile(localPath(key));
      return { stream: new Blob([bytes]).stream(), size: bytes.length };
    } catch {
      return null;
    }
  }
  const result = await s3().send(new GetObjectCommand({ Bucket: bucket(), Key: key }));
  if (!result.Body) return null;
  return {
    stream: result.Body.transformToWebStream ? result.Body.transformToWebStream() : result.Body,
    size: result.ContentLength == null ? null : Number(result.ContentLength),
  };
}

export async function getObjectBytes(key) {
  const file = await getObjectStream(key);
  if (!file) return null;
  const reader = file.stream.getReader();
  const chunks = [];
  while (true) {
    const step = await reader.read();
    if (step.done) break;
    chunks.push(Buffer.from(step.value));
  }
  return Buffer.concat(chunks);
}

export async function deleteObject(key) {
  const mode = objectMode();
  if (mode === "missing" || !key) return;
  if (mode === "local") {
    await rm(localPath(key), { force: true });
    return;
  }
  await s3().send(new DeleteObjectCommand({ Bucket: bucket(), Key: key }));
}

export async function sha256Object(key) {
  const bytes = await getObjectBytes(key);
  if (!bytes) return "";
  return createHash("sha256").update(bytes).digest("hex");
}

export async function presignPut(key, contentType) {
  if (objectMode() !== "r2") return null;
  return getSignedUrl(s3(), new PutObjectCommand({
    Bucket: bucket(),
    Key: key,
    ContentType: contentType || "application/octet-stream",
  }), { expiresIn: PRESIGN_EXPIRES_SECONDS });
}

export async function presignGet(key, filename, download) {
  if (objectMode() !== "r2") return null;
  return getSignedUrl(s3(), new GetObjectCommand({
    Bucket: bucket(),
    Key: key,
    ResponseContentDisposition: `${download ? "attachment" : "inline"}; filename="${String(filename || "file").replace(/["\\]/g, "_")}"`,
  }), { expiresIn: PRESIGN_EXPIRES_SECONDS });
}

export async function createMultipart(key, contentType) {
  if (objectMode() !== "r2") return null;
  const result = await s3().send(new CreateMultipartUploadCommand({
    Bucket: bucket(),
    Key: key,
    ContentType: contentType || "application/octet-stream",
  }));
  return result.UploadId;
}

export async function presignPart(key, uploadId, partNumber) {
  if (objectMode() !== "r2") return null;
  return getSignedUrl(s3(), new UploadPartCommand({
    Bucket: bucket(),
    Key: key,
    UploadId: uploadId,
    PartNumber: partNumber,
  }), { expiresIn: PRESIGN_EXPIRES_SECONDS });
}

export async function completeMultipart(key, uploadId, parts) {
  if (objectMode() !== "r2") return;
  await s3().send(new CompleteMultipartUploadCommand({
    Bucket: bucket(),
    Key: key,
    UploadId: uploadId,
    MultipartUpload: {
      Parts: parts.map((part) => ({ ETag: part.etag, PartNumber: part.partNumber })),
    },
  }));
}

export async function abortMultipart(key, uploadId) {
  if (objectMode() !== "r2" || !uploadId) return;
  await s3().send(new AbortMultipartUploadCommand({
    Bucket: bucket(),
    Key: key,
    UploadId: uploadId,
  }));
}

export function r2Origin() {
  try {
    return r2Endpoint() ? new URL(r2Endpoint()).origin : "";
  } catch {
    return "";
  }
}

export function storageErrorCode(error) {
  const raw = String(
    (error && (error.Code || error.code || error.name)) || "Error"
  );
  const cleaned = raw.replace(/[^A-Za-z0-9_.:-]/g, "").slice(0, 40);
  return cleaned || "Error";
}
