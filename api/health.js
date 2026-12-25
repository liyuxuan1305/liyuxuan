import { json } from "../lib/config.js";
import { storageMode, storageReady } from "../lib/storage.js";

export function GET() {
  return json({
    ok: true,
    storageReady: storageReady(),
    storage: storageMode(),
  });
}
