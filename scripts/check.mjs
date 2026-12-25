import { readFile, access } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import assert from "node:assert/strict";

const root = new URL("../public/", import.meta.url);
const html = await readFile(new URL("index.html", root), "utf8");
const ids = [...html.matchAll(/\bid="([^"]+)"/g)].map((match) => match[1]);
assert.equal(ids.length, new Set(ids).size, "Duplicate HTML IDs");
for (const match of html.matchAll(/(?:src|href)="([^"]+)"/g)) {
  const ref = match[1];
  if (ref.startsWith("#")) assert.ok(ids.includes(ref.slice(1)), `Missing anchor: ${ref}`);
  else if (!/^[a-z]+:/i.test(ref)) await access(new URL(ref, root));
}
assert.ok(!/<(?:script|link|img)\b[^>]*(?:src|href)="https?:/i.test(html), "Keep initial assets local");
console.log("Passed: blank page HTML anchors and local assets.");
console.log(`Ready to serve: ${fileURLToPath(root)}`);
