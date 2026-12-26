import { createHash } from "node:crypto";
import { mkdir, readFile, rm, writeFile, stat } from "node:fs/promises";
import https from "node:https";
import tls from "node:tls";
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
import { FetchHttpHandler } from "@smithy/fetch-http-handler";
import { NodeHttpHandler } from "@smithy/node-http-handler";
import { PRESIGN_EXPIRES_SECONDS } from "./config.js";
import { isVercelRuntime } from "./db.js";

const localRoot = fileURLToPath(new URL("../.data/objects/", import.meta.url));
let fetchClient = null;
let nodeClient = null;
let resolvedHost = "";
const CONTROL_R2_HOST = "c750fa237ebdda7242ecb25ef0fcc370.r2.cloudflarestorage.com";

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

function r2AccountId() {
  const raw = envValue("S3_ENDPOINT");
  if (/^[a-f0-9]{32}$/i.test(raw)) return raw.toLowerCase();
  const match = raw.match(/(?:^|\/\/|\.)([a-f0-9]{32})\.(?:(?:eu|us|fedramp)\.)?r2\.cloudflarestorage\.com/i);
  return match ? match[1].toLowerCase() : "";
}

function r2JurisdictionPrefix() {
  const raw = envValue("S3_ENDPOINT").toLowerCase();
  if (raw.includes(".eu.r2.cloudflarestorage.com")) return "eu.";
  if (raw.includes(".us.r2.cloudflarestorage.com")) return "us.";
  if (raw.includes(".fedramp.r2.cloudflarestorage.com")) return "fedramp.";
  return "";
}

function r2Endpoint() {
  const accountId = r2AccountId();
  if (accountId) {
    return `https://${accountId}.${r2JurisdictionPrefix()}r2.cloudflarestorage.com`;
  }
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

export function r2HostShape() {
  try {
    const host = r2Endpoint() ? new URL(r2Endpoint()).hostname : "";
    if (!host) return "missing";
    if (/^[a-f0-9]{32}\.r2\.cloudflarestorage\.com$/.test(host)) return "account";
    if (/^[a-f0-9]{32}\.(eu|us|fedramp)\.r2\.cloudflarestorage\.com$/.test(host)) return "jurisdiction";
    if (host === "r2.cloudflarestorage.com") return "apex";
    if (host.endsWith(".r2.cloudflarestorage.com")) return "other-r2";
    return "other";
  } catch {
    return "invalid";
  }
}

export async function probeR2Tls() {
  const shape = r2HostShape();
  const commit = String(process.env.VERCEL_GIT_COMMIT_SHA || "").slice(0, 7);
  if (objectMode() !== "r2" || shape === "missing" || shape === "invalid") {
    return {
      commit,
      r2Host: shape,
      r2Tls: "skipped",
      r2TlsControl: "skipped",
      r2TlsEu: "skipped",
      r2TlsUs: "skipped",
      r2EndpointFp: "",
    };
  }
  const accountId = r2AccountId();
  const host = configuredR2Hostname();
  const [r2Tls, r2TlsControl, r2TlsEu, r2TlsUs] = await Promise.all([
    probeTlsHost(host),
    probeTlsHost(CONTROL_R2_HOST),
    accountId ? probeTlsHost(`${accountId}.eu.r2.cloudflarestorage.com`) : Promise.resolve("skipped"),
    accountId ? probeTlsHost(`${accountId}.us.r2.cloudflarestorage.com`) : Promise.resolve("skipped"),
  ]);
  await ensureR2Host();
  return {
    commit,
    r2Host: r2HostShape(),
    r2Tls,
    r2TlsControl,
    r2TlsEu,
    r2TlsUs,
    r2EndpointFp: r2EndpointFingerprint(),
    r2HostPicked: resolvedHost && resolvedHost !== host ? (resolvedHost.includes(".eu.") ? "eu" : resolvedHost.includes(".us.") ? "us" : "other") : shape,
  };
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

function r2Hostname() {
  if (resolvedHost) return resolvedHost;
  try {
    return r2Endpoint() ? new URL(r2Endpoint()).hostname : "";
  } catch {
    return "";
  }
}

function tlsStatusFromError(error) {
  return storageErrorCode(error);
}

export function probeTlsHost(host) {
  if (!host) return Promise.resolve("missing");
  return new Promise((resolve) => {
    const socket = tls.connect({ host, port: 443, servername: host, timeout: 4000 }, () => {
      const tlsStatus = socket.authorized ? "ok" : String(socket.authorizationError || "unauthorized");
      socket.end();
      resolve(tlsStatus.replace(/[^A-Za-z0-9_.:\/-]/g, "").slice(0, 48) || "unauthorized");
    });
    socket.on("error", (error) => {
      resolve(tlsStatusFromError(error));
    });
    socket.on("timeout", () => {
      socket.destroy();
      resolve("TIMEOUT");
    });
  });
}

function configuredR2Hostname() {
  try {
    return r2Endpoint() ? new URL(r2Endpoint()).hostname : "";
  } catch {
    return "";
  }
}

export function r2EndpointFingerprint() {
  const host = configuredR2Hostname();
  if (!host) return "";
  return createHash("sha256").update(host).digest("hex").slice(0, 8);
}

export async function ensureR2Host() {
  const accountId = r2AccountId();
  const current = r2Hostname();
  if (!current) return "";
  if (resolvedHost) return resolvedHost;
  const currentTls = await probeTlsHost(current);
  if (currentTls === "ok") {
    resolvedHost = current;
    return resolvedHost;
  }
  if (!accountId) return current;
  for (const prefix of ["eu.", "us."]) {
    const candidate = `${accountId}.${prefix}r2.cloudflarestorage.com`;
    if (candidate === current) continue;
    const status = await probeTlsHost(candidate);
    if (status === "ok") {
      resolvedHost = candidate;
      fetchClient = null;
      nodeClient = null;
      return resolvedHost;
    }
  }
  return current;
}

function applyR2PathStyle(request) {
  if (!request) return;
  const host = r2Hostname();
  if (!host) return;
  const bucketName = r2Bucket();
  request.hostname = host;
  if (request.headers) {
    // Compare and serve stored bytes, even for compressible types such as text/plain.
    if (request.method === "HEAD" || request.method === "GET") {
      request.headers["accept-encoding"] = "identity";
    }
    request.headers.host = host;
    delete request.headers.Host;
  }
  let reqPath = String(request.path || "/");
  const bucketPrefix = `/${bucketName}`;
  if (reqPath !== bucketPrefix && !reqPath.startsWith(`${bucketPrefix}/`)) {
    reqPath = `${bucketPrefix}${reqPath.startsWith("/") ? reqPath : `/${reqPath}`}`;
  }
  request.path = reqPath;
}

function attachR2Middleware(client) {
  client.middlewareStack.add(
    (next) => async (args) => {
      applyR2PathStyle(args.request);
      return next(args);
    },
    { step: "build", name: "forceR2PathStyle", priority: "high" }
  );
  client.middlewareStack.add(
    (next) => async (args) => {
      stripR2ChecksumHeaders(args.request && args.request.headers);
      return next(args);
    },
    { step: "finalizeRequest", name: "stripR2ChecksumHeaders", priority: "high" }
  );
  return client;
}

function makeClient(requestHandler) {
  const endpoint = resolvedHost ? `https://${resolvedHost}` : r2Endpoint();
  return attachR2Middleware(new S3Client({
    region: r2Region(),
    endpoint,
    credentials: {
      accessKeyId: envValue("S3_ACCESS_KEY_ID"),
      secretAccessKey: envValue("S3_SECRET_ACCESS_KEY"),
    },
    forcePathStyle: true,
    requestHandler,
    // AWS SDK v3 adds CRC32 checksum headers by default. R2 rejects those with 501.
    requestChecksumCalculation: "WHEN_REQUIRED",
    responseChecksumValidation: "WHEN_REQUIRED",
  }));
}

function s3(kind = "fetch") {
  if (kind === "node") {
    if (!nodeClient) {
      const host = r2Hostname();
      nodeClient = makeClient(new NodeHttpHandler({
        httpsAgent: new https.Agent({
          keepAlive: true,
          servername: host || undefined,
        }),
      }));
    }
    return nodeClient;
  }
  if (!fetchClient) {
    // fetch always sends SNI for the request URL. R2 rejects handshakes without SNI.
    fetchClient = makeClient(new FetchHttpHandler());
  }
  return fetchClient;
}

function isTlsFailure(error) {
  const code = storageErrorCode(error);
  return (
    code === "EPROTO" ||
    code === "TypeError" ||
    code === "FETCH_ERROR" ||
    code.includes("HANDSHAKE") ||
    code.includes("SSL")
  );
}

async function sendR2(command) {
  await ensureR2Host();
  // Avoid fetch transport compression and use the same representation for HEAD and GET.
  if (command instanceof HeadObjectCommand || command instanceof GetObjectCommand) {
    return s3("node").send(command);
  }
  try {
    return await s3("fetch").send(command);
  } catch (error) {
    if (!isTlsFailure(error)) throw error;
    return await s3("node").send(command);
  }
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
  await sendR2(new PutObjectCommand({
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
    const result = await sendR2(new HeadObjectCommand({ Bucket: bucket(), Key: key }));
    // Missing metadata must not be treated as a zero-byte object and trigger deletion.
    if (!Number.isSafeInteger(result.ContentLength) || result.ContentLength < 0) return null;
    return {
      size: result.ContentLength,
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
  const result = await sendR2(new GetObjectCommand({ Bucket: bucket(), Key: key }));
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
  await sendR2(new DeleteObjectCommand({ Bucket: bucket(), Key: key }));
}

export async function sha256Object(key) {
  const bytes = await getObjectBytes(key);
  if (!bytes) return "";
  return createHash("sha256").update(bytes).digest("hex");
}

export async function presignPut(key, contentType) {
  if (objectMode() !== "r2") return null;
  await ensureR2Host();
  return getSignedUrl(s3("fetch"), new PutObjectCommand({
    Bucket: bucket(),
    Key: key,
    ContentType: contentType || "application/octet-stream",
  }), { expiresIn: PRESIGN_EXPIRES_SECONDS });
}

export async function presignGet(key, filename, download) {
  if (objectMode() !== "r2") return null;
  await ensureR2Host();
  return getSignedUrl(s3("fetch"), new GetObjectCommand({
    Bucket: bucket(),
    Key: key,
    ResponseContentDisposition: `${download ? "attachment" : "inline"}; filename="${String(filename || "file").replace(/["\\]/g, "_")}"`,
  }), { expiresIn: PRESIGN_EXPIRES_SECONDS });
}

export async function createMultipart(key, contentType) {
  if (objectMode() !== "r2") return null;
  const result = await sendR2(new CreateMultipartUploadCommand({
    Bucket: bucket(),
    Key: key,
    ContentType: contentType || "application/octet-stream",
  }));
  return result.UploadId;
}

export async function presignPart(key, uploadId, partNumber) {
  if (objectMode() !== "r2") return null;
  await ensureR2Host();
  return getSignedUrl(s3("fetch"), new UploadPartCommand({
    Bucket: bucket(),
    Key: key,
    UploadId: uploadId,
    PartNumber: partNumber,
  }), { expiresIn: PRESIGN_EXPIRES_SECONDS });
}

export async function completeMultipart(key, uploadId, parts) {
  if (objectMode() !== "r2") return;
  await sendR2(new CompleteMultipartUploadCommand({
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
  await sendR2(new AbortMultipartUploadCommand({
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
  let current = error;
  for (let i = 0; i < 5 && current; i += 1) {
    const raw = current.Code || current.code;
    if (raw) {
      const cleaned = String(raw).replace(/[^A-Za-z0-9_.:-]/g, "").slice(0, 40);
      if (cleaned) return cleaned;
    }
    current = current.cause;
  }
  const fallback = String((error && error.name) || "Error").replace(/[^A-Za-z0-9_.:-]/g, "").slice(0, 40);
  return fallback || "Error";
}
