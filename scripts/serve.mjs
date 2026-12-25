import { createServer } from "node:http";
import { readFile, stat } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import path from "node:path";
import { GET as healthGet } from "../api/health.js";
import { GET as driveGet, HEAD as driveHead } from "../api/drive.js";
import { POST as loginPost } from "../api/login.js";
import { POST as setupPost } from "../api/setup.js";
import { GET as logoutGet, POST as logoutPost } from "../api/logout.js";
import { POST as uploadPost } from "../api/upload.js";
import { POST as uploadsPost, PUT as uploadsPut } from "../api/uploads.js";
import { POST as mkdirPost } from "../api/mkdir.js";
import { GET as deleteGet, POST as deletePost } from "../api/delete.js";
import { GET as renameGet, POST as renamePost } from "../api/rename.js";
import { GET as favoriteGet } from "../api/favorite.js";
import { GET as restoreGet } from "../api/restore.js";
import { GET as openGet } from "../api/open.js";
import { GET as fileGet, HEAD as fileHead } from "../api/file.js";
import { GET as shareGet } from "../api/share.js";
import { POST as shareDeletePost } from "../api/share-delete.js";

const root = fileURLToPath(new URL("../public/", import.meta.url));
const port = Number(process.env.PORT || 4173);
const types = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".ico": "image/x-icon",
  ".png": "image/png",
  ".txt": "text/plain; charset=utf-8",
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
  res.end(Buffer.from(await response.arrayBuffer()));
}

async function routeApp(req, res) {
  const request = await toRequest(req);
  const pathname = new URL(request.url).pathname;
  let response = null;
  if ((pathname === "/" || pathname === "/modern" || pathname === "/lite" || pathname === "/api/drive") && req.method === "GET") {
    response = await driveGet(request);
  } else if ((pathname === "/" || pathname === "/lite" || pathname === "/api/drive") && req.method === "HEAD") {
    response = await driveHead(request);
  } else if ((pathname === "/login" || pathname === "/api/login") && req.method === "POST") response = await loginPost(request);
  else if ((pathname === "/setup" || pathname === "/api/setup") && req.method === "POST") response = await setupPost(request);
  else if ((pathname === "/logout" || pathname === "/api/logout") && (req.method === "GET" || req.method === "POST")) {
    response = req.method === "POST" ? await logoutPost(request) : await logoutGet(request);
  } else if ((pathname === "/upload" || pathname === "/api/upload") && req.method === "POST") response = await uploadPost(request);
  else if (pathname === "/api/uploads" && req.method === "POST") response = await uploadsPost(request);
  else if (pathname === "/api/uploads" && req.method === "PUT") response = await uploadsPut(request);
  else if ((pathname === "/mkdir" || pathname === "/api/mkdir") && req.method === "POST") response = await mkdirPost(request);
  else if ((pathname === "/delete" || pathname === "/api/delete") && req.method === "GET") response = await deleteGet(request);
  else if ((pathname === "/delete" || pathname === "/api/delete") && req.method === "POST") response = await deletePost(request);
  else if ((pathname === "/rename" || pathname === "/api/rename") && req.method === "GET") response = await renameGet(request);
  else if ((pathname === "/rename" || pathname === "/api/rename") && req.method === "POST") response = await renamePost(request);
  else if ((pathname === "/favorite" || pathname === "/api/favorite") && req.method === "GET") response = await favoriteGet(request);
  else if ((pathname === "/restore" || pathname === "/api/restore") && req.method === "GET") response = await restoreGet(request);
  else if ((pathname === "/open" || pathname === "/api/open") && req.method === "GET") response = await openGet(request);
  else if (pathname === "/api/file" && req.method === "GET") response = await fileGet(request);
  else if (pathname === "/api/file" && req.method === "HEAD") response = await fileHead(request);
  else if ((pathname.startsWith("/f/") || pathname === "/api/share") && req.method === "GET") response = await shareGet(request);
  else if (pathname === "/api/share-delete" && req.method === "POST") response = await shareDeletePost(request);
  else if (pathname === "/api/health" && req.method === "GET") response = await healthGet(request);
  if (!response) return false;
  await sendWebResponse(res, response, req.method === "HEAD");
  return true;
}

const server = createServer(async (req, res) => {
  try {
    if (await routeApp(req, res)) return;
    if (!["GET", "HEAD"].includes(req.method)) {
      res.writeHead(405, { Allow: "GET, HEAD" });
      res.end();
      return;
    }
    const pathname = decodeURIComponent(new URL(req.url, "http://localhost").pathname);
    if (pathname.includes("\\") || pathname.split("/").some((part) => part.startsWith("."))) {
      res.writeHead(403);
      res.end("Forbidden");
      return;
    }
    const target = path.resolve(root, `.${pathname}`);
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
