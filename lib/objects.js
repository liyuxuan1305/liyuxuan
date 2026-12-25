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

export function r2Configured() {
  return Boolean(
    process.env.S3_ENDPOINT &&
    process.env.S3_ACCESS_KEY_ID &&
    process.env.S3_SECRET_ACCESS_KEY &&
    process.env.S3_BUCKET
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
  return process.env.S3_BUCKET || "ninaiseri";
}

function s3() {
  if (!client) {
    client = new S3Client({
      region: process.env.S3_REGION || "auto",
      endpoint: process.env.S3_ENDPOINT,
      credentials: {
        accessKeyId: process.env.S3_ACCESS_KEY_ID,
        secretAccessKey: process.env.S3_SECRET_ACCESS_KEY,
      },
      forcePathStyle: true,
      // AWS SDK v3 adds CRC32 checksum headers by default. R2 rejects those with 501.
      requestChecksumCalculation: "WHEN_REQUIRED",
      responseChecksumValidation: "WHEN_REQUIRED",
    });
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
  await s3().send(new PutObjectCommand({
    Bucket: bucket(),
    Key: key,
    Body: bytes,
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
    return process.env.S3_ENDPOINT ? new URL(process.env.S3_ENDPOINT).origin : "";
  } catch {
    return "";
  }
}
