import { json } from "../lib/config.js";
import { probeR2Tls } from "../lib/objects.js";
import { storageStatus } from "../lib/ready.js";

export async function GET() {
  const status = await storageStatus();
  const tls = status.objects === "r2" ? await probeR2Tls() : { r2Host: "skipped", r2Tls: "skipped" };
  return json({ ...status, r2Host: tls.r2Host, r2Tls: tls.r2Tls });
}
