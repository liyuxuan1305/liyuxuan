import { json } from "../lib/config.js";
import { query } from "../lib/db.js";
import { probeR2Tls } from "../lib/objects.js";
import { storageStatus } from "../lib/ready.js";

export async function GET() {
  const status = await storageStatus();
  const tls = status.objects === "r2" ? await probeR2Tls() : {
    commit: String(process.env.VERCEL_GIT_COMMIT_SHA || "").slice(0, 7),
    r2Host: "skipped",
    r2Tls: "skipped",
    r2TlsControl: "skipped",
    r2TlsEu: "skipped",
    r2TlsUs: "skipped",
    r2EndpointFp: "",
  };
  const body = { ...status, ...tls };
  try {
    await query(
      `INSERT INTO app_secrets (name, value) VALUES ('last_r2_health', $1)
       ON CONFLICT (name) DO UPDATE SET value = EXCLUDED.value, created_at = NOW()`,
      [JSON.stringify({
        commit: body.commit || "",
        r2Host: body.r2Host,
        r2Tls: body.r2Tls,
        r2TlsControl: body.r2TlsControl,
        r2TlsEu: body.r2TlsEu,
        r2TlsUs: body.r2TlsUs,
        r2EndpointFp: body.r2EndpointFp || "",
        r2HostPicked: body.r2HostPicked || "",
      })]
    );
  } catch {
    // Health must still return even if diagnosis storage fails.
  }
  return json(body);
}
