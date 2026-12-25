import { createServer } from "node:http";
import { readFile, stat } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import path from "node:path";
import { GET as healthGet } from "../api/health.js";
import { POST as uploadPost } from "../api/upload.js";
import { GET as metaGet } from "../api/meta.js";
import { GET as fileGet } from "../api/file.js";
import { POST as deletePost } from "../api/delete.js";

const root = fileURLToPath(new URL("../public/", import.meta.url));
const port = Number(process.env.PORT || 4173);
const types = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".svg": "image/svg+xml",
  ".ico": "image/x-icon",
  ".txt": "text/plain; charset=utf-8",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".webp": "image/webp",
};

async function readBody(req) {
  const chunks = [];
  for await (const chunk of req) chunks.push(chunk);
  return Buffer.concat(chunks);
}

async function toRequest(req) {
  const host = req.headers.host || `127.0.0.1:${port}`;
  const url = `http://${host}${req.url}`;
  const headers = new Headers();
  for (const [key, value] of Object.entries(req.headers)) {
    if (value == null) continue;
    headers.set(key, Array.isArray(value) ? value.join(", ") : value);
  }
  const method = req.method || "GET";
  const init = { method, headers };
  if (!["GET", "HEAD"].includes(method)) {
    init.body = await readBody(req);
    init.duplex = "half";
  }
  return new Request(url, init);
}

async function sendWebResponse(res, response, headOnly = false) {
  const headers = {};
  response.headers.forEach((value, key) => {
    headers[key] = value;
  });
  res.writeHead(response.status, headers);
  if (headOnly || !response.body) {
    res.end();
    return;
  }
  const buffer = Buffer.from(await response.arrayBuffer());
  res.end(buffer);
}

async function handleApi(req, res) {
  const request = await toRequest(req);
  const pathname = new URL(request.url).pathname;
  let response;
  if (pathname === "/api/health" && req.method === "GET") response = await healthGet(request);
  else if (pathname === "/api/upload" && req.method === "POST") response = await uploadPost(request);
  else if (pathname === "/api/meta" && req.method === "GET") response = await metaGet(request);
  else if (pathname === "/api/file" && (req.method === "GET" || req.method === "HEAD")) response = await fileGet(request);
  else if (pathname === "/api/delete" && req.method === "POST") response = await deletePost(request);
  else {
    res.writeHead(404, { "Content-Type": "text/plain; charset=utf-8" });
    res.end("Not found");
    return;
  }
  await sendWebResponse(res, response, req.method === "HEAD");
}

const server = createServer(async (req, res) => {
  try {
    const pathname = decodeURIComponent(new URL(req.url, "http://localhost").pathname);
    if (pathname.startsWith("/api/")) {
      await handleApi(req, res);
      return;
    }
    if (!["GET", "HEAD"].includes(req.method)) {
      res.writeHead(405, { Allow: "GET, HEAD" });
      res.end();
      return;
    }
    if (pathname.includes("\\") || pathname.split("/").some((part) => part.startsWith("."))) {
      res.writeHead(403);
      res.end("Forbidden");
      return;
    }
    let relativePath = pathname === "/" ? "/index.html" : pathname;
    if (/^\/f\/[A-Za-z0-9_-]+$/.test(pathname)) relativePath = "/share.html";
    const target = path.resolve(root, `.${relativePath}`);
    const relative = path.relative(root, target);
    if (relative.startsWith("..") || path.isAbsolute(relative)) {
      res.writeHead(404);
      res.end("Not found");
      return;
    }
    let info;
    try {
      info = await stat(target);
    } catch {
      res.writeHead(404);
      res.end("Not found");
      return;
    }
    if (!info.isFile()) {
      res.writeHead(404);
      res.end("Not found");
      return;
    }
    const body = await readFile(target);
    res.writeHead(200, {
      "Content-Type": types[path.extname(target)] || "application/octet-stream",
      "X-Content-Type-Options": "nosniff",
      "Cache-Control": "no-store",
    });
    res.end(req.method === "HEAD" ? undefined : body);
  } catch (error) {
    console.error(error);
    res.writeHead(500);
    res.end("Server error");
  }
});

server.listen(port, "127.0.0.1", () => console.log(`Preview: http://127.0.0.1:${port}`));
server.on("error", (error) => {
  console.error(error.message);
  process.exitCode = 1;
});
