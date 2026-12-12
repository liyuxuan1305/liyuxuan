import { cp, mkdir } from "node:fs/promises";
await import("./check.mjs");
const source = new URL("../public/", import.meta.url);
const target = new URL("../dist/", import.meta.url);
await mkdir(target, { recursive: true });
await cp(source, target, { recursive: true });
console.log("Static site copied from public/ to dist/.");
