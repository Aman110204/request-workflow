// Usage: DATABASE_URL=postgres://... npm run db:migrate
// Applies every SQL file in supabase/migrations in name order. The files are idempotent.
import { readdir, readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import pg from "pg";

const url = process.env.DATABASE_URL;
if (!url) {
  console.error("DATABASE_URL is not set.");
  process.exit(1);
}

const dir = path.join(path.dirname(fileURLToPath(import.meta.url)), "..", "supabase", "migrations");
const files = (await readdir(dir)).filter((f) => f.endsWith(".sql")).sort();

const local = /@(localhost|127\.0\.0\.1)[:/]/.test(url);
const client = new pg.Client({
  connectionString: url.replace(/[?&]sslmode=[^&]*/g, ""),
  ssl: local || process.env.DATABASE_SSL === "false" ? false : { rejectUnauthorized: false },
});

await client.connect();
try {
  for (const file of files) {
    await client.query(await readFile(path.join(dir, file), "utf8"));
    console.log(`applied ${file}`);
  }
} finally {
  await client.end();
}
