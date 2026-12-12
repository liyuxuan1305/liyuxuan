import { readFile, access } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import vm from "node:vm";
import assert from "node:assert/strict";

const root = new URL("../public/", import.meta.url);
const html = await readFile(new URL("index.html", root), "utf8");
const contentSource = await readFile(new URL("content.js", root), "utf8");
const context = { window: {} };
vm.runInNewContext(contentSource, context);
const content = context.window.SITE_CONTENT;
assert.ok(content.name && content.intro && Array.isArray(content.about));
assert.ok(Array.isArray(content.projects));
for (const project of content.projects) {
  assert.ok(project.title && project.description && project.label);
  assert.ok(["design", "life", "experiment"].includes(project.category));
  assert.equal(typeof project.sample, "boolean");
  for (const field of ["url", "image"]) {
    if (project[field]) assert.ok(["https:", "http:"].includes(new URL(project[field], "https://ninaiseri.asia/").protocol));
    if (project[field] && !/^https?:/.test(project[field]) && field === "image") await access(new URL(project[field], root));
  }
}
new vm.Script(await readFile(new URL("app.js", root), "utf8"));
const ids = [...html.matchAll(/\bid="([^"]+)"/g)].map((match) => match[1]);
assert.equal(ids.length, new Set(ids).size, "Duplicate HTML IDs");
for (const match of html.matchAll(/(?:src|href)="([^"]+)"/g)) {
  const ref = match[1];
  if (ref.startsWith("#")) assert.ok(ids.includes(ref.slice(1)), `Missing anchor: ${ref}`);
  else if (!/^[a-z]+:/i.test(ref)) await access(new URL(ref, root));
}
assert.ok(!/<(?:script|link|img)\b[^>]*(?:src|href)="https?:/i.test(html), "Keep initial assets local");
console.log(`Passed: JavaScript syntax, ${content.projects.length} projects, HTML anchors, local assets and content URLs.`);
console.log(`Ready to serve: ${fileURLToPath(root)}`);
