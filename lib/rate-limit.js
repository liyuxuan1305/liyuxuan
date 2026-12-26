import { MAX_UPLOADS_PER_WINDOW, RATE_WINDOW_MS } from "./config.js";
import { query } from "./db.js";

export async function allowUpload(ip) {
  const windowStart = new Date(Math.floor(Date.now() / RATE_WINDOW_MS) * RATE_WINDOW_MS).toISOString();
  const result = await query(
    `INSERT INTO rate_limits (ip, window_start, hits)
     VALUES ($1, $2, 1)
     ON CONFLICT (ip, window_start)
     DO UPDATE SET hits = rate_limits.hits + 1
     RETURNING hits`,
    [String(ip || "unknown"), windowStart]
  );
  await query("DELETE FROM rate_limits WHERE window_start < NOW() - INTERVAL '1 day'");
  return Number(result.rows[0].hits) <= MAX_UPLOADS_PER_WINDOW;
}
