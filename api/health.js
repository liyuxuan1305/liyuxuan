import { json } from "../lib/config.js";
import { storageStatus } from "../lib/ready.js";

export async function GET() {
  return json(await storageStatus());
}
