/**
 * Moves the app to a new Postgres (another region or provider). `npm run db:move`
 *
 * 1. Put the new database's connection string in .env.local as NEW_DATABASE_URL.
 * 2. Stop the app, so nothing is written during the copy.
 * 3. Run this. It creates the tables, copies and counts every row, then makes the new
 *    database the active one. The old string is kept as OLD_DATABASE_URL; the old
 *    database is only read, never changed.
 */
import { readFileSync, writeFileSync } from "node:fs";
import { drizzle } from "drizzle-orm/postgres-js";
import { migrate } from "drizzle-orm/postgres-js/migrator";
import postgres from "postgres";
import type { AnyDatabase } from "../src/db/tenant";
import { copyData } from "./copy-data";
import { directUrl, loadEnv, toolingDbUrl } from "./db-url";

const ENV_FILE = ".env.local";

/** Renames the keys in place. Values are moved, never printed. */
export function switchEnv(text: string): string {
  return text
    .replace(/^OLD_DATABASE_URL=.*\r?\n?/m, "")
    .replace(/^DATABASE_URL_DIRECT=/m, "# DATABASE_URL_DIRECT=")
    .replace(/^DATABASE_URL=/m, "OLD_DATABASE_URL=")
    .replace(/^NEW_DATABASE_URL=/m, "DATABASE_URL=");
}

async function pingMs(q: postgres.Sql) {
  await q`select 1`;
  const t = performance.now();
  for (let i = 0; i < 5; i++) await q`select 1`;
  return Math.round((performance.now() - t) / 5);
}

async function main() {
  const oldUrl = toolingDbUrl();
  loadEnv();
  const target = process.env.NEW_DATABASE_URL;
  if (!target) throw new Error("Add NEW_DATABASE_URL=<the new connection string> to .env.local first.");
  const newUrl = directUrl(target);
  if (new URL(newUrl).host === new URL(oldUrl).host) throw new Error("NEW_DATABASE_URL points at the database already in use.");

  const a = postgres(oldUrl, { max: 1 });
  const b = postgres(newUrl, { max: 1, onnotice: () => {} });
  try {
    console.log(`Round trip: old ${await pingMs(a)} ms, new ${await pingMs(b)} ms`);
    await migrate(drizzle(b), { migrationsFolder: "./drizzle" });
    console.table(await copyData(drizzle(a) as unknown as AnyDatabase, drizzle(b) as unknown as AnyDatabase));
    writeFileSync(ENV_FILE, switchEnv(readFileSync(ENV_FILE, "utf8")));
    console.log("Done. The app now uses the new database. Start it and run `npm run db:check`.");
  } finally {
    await Promise.all([a.end(), b.end()]);
  }
}

if (process.argv[1]?.includes("db-move"))
  main().catch((err: Error) => {
    console.error(err.message);
    process.exitCode = 1;
  });
