import { ensureSchema, pingDatabase } from "../lib/db.js";

if (!(await pingDatabase())) {
  console.error("DATABASE_URL is missing or the database is unreachable.");
  process.exit(1);
}
await ensureSchema();
console.log("Schema is ready.");
