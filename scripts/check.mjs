import { readFile, access } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import assert from "node:assert/strict";

const root = new URL("../public/", import.meta.url);

async function checkHtml(name) {
  const html = await readFile(new URL(name, root), "utf8");
  const ids = [...html.matchAll(/\bid="([^"]+)"/g)].map((match) => match[1]);
  assert.equal(ids.length, new Set(ids).size, `Duplicate HTML IDs in ${name}`);
  for (const match of html.matchAll(/(?:src|href)="([^"]+)"/g)) {
    const ref = match[1];
    if (ref.startsWith("#") || ref.startsWith("/")) {
      if (ref.startsWith("/") && !ref.startsWith("//") && ref !== "/") {
        const local = ref.split("?")[0];
        if (local.endsWith(".css") || local.endsWith(".js") || local.endsWith(".html")) {
          await access(new URL(`.${local}`, root));
        }
      }
      continue;
    }
    if (!/^[a-z]+:/i.test(ref)) await access(new URL(ref, root));
  }
  assert.ok(!/<(?:script|link|img)\b[^>]*(?:src|href)="https?:/i.test(html), "Keep initial assets local");
  assert.match(html, /lang="zh-CN"/);
}

await checkHtml("index.html");
await checkHtml("share.html");
await access(new URL("../api/upload.js", import.meta.url));
await access(new URL("../api/file.js", import.meta.url));
await access(new URL("../lib/storage.js", import.meta.url));
console.log("Passed: file-sharing pages, local assets, and API files.");
console.log(`Ready to serve: ${fileURLToPath(root)}`);
