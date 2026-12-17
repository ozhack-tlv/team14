// Same as `npm run db`, but over HTTPS (port 443) for networks that block Postgres port 5432.
import { readdirSync, readFileSync } from "node:fs";
import { neon } from "@neondatabase/serverless";
import { requireDatabaseUrl } from "./env.mjs";

const sql = neon(requireDatabaseUrl());
await sql.query("create table if not exists _migrations (name text primary key, applied_at timestamptz not null default now())");
const applied = new Set((await sql.query("select name from _migrations")).map((r) => r.name));
let count = 0;
for (const file of readdirSync("db").filter((f) => f.endsWith(".sql")).sort()) {
  if (applied.has(file)) continue;
  process.stdout.write(`▶ ${file} ... `);
  const statements = readFileSync(`db/${file}`, "utf8")
    .split(/;\s*\n/)
    .map((s) => s.replace(/^\s*--.*$/gm, "").trim())
    .filter(Boolean);
  try {
    await sql.transaction([...statements.map((s) => sql.query(s)), sql.query("insert into _migrations (name) values ($1)", [file])]);
    console.log("✅");
    count++;
  } catch (e) {
    console.log("❌\n" + e.message);
    process.exit(1);
  }
}
console.log(count ? `מסד הנתונים עודכן (${count} קבצים).` : "מסד הנתונים מעודכן.");
