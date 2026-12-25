import { readFile, access } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import assert from "node:assert/strict";

const root = new URL("../public/", import.meta.url);
const css = await readFile(new URL("style.css", root), "utf8");
const js = await readFile(new URL("app.js", root), "utf8");

assert.match(css, /#FFFFFF/);
assert.match(css, /#F0F0F0/);
assert.match(css, /#E6E6E6/);
assert.match(css, /#B0B0B0/);
assert.match(css, /#0000CC/);
assert.match(css, /#551A8B/);
assert.match(css, /#DCE8F5/);
assert.match(css, /#CC0000/);
assert.match(css, /#008000/);
assert.ok(!/var\(--|display:\s*flex|display:\s*grid|\bgap:|linear-gradient|radial-gradient/.test(css), "Classic CSS must stay old-browser safe");
assert.ok(!/\b(const|let|=>|fetch\()\b/.test(js), "Client script must stay ES5");
await access(new URL("app.js", root));
await access(new URL("modern.css", root));
await access(new URL("favicon.ico", root));
await access(new URL("../api/drive.js", import.meta.url));
await access(new URL("../api/upload.js", import.meta.url));
await access(new URL("../lib/storage.js", import.meta.url));
console.log("Passed: NINA Drive Lite assets and compatibility checks.");
console.log(`Ready to serve: ${fileURLToPath(root)}`);
