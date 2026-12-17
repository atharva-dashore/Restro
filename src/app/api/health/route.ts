import { sql } from "drizzle-orm";
import { connection } from "next/server";
import { systemDb } from "@/db/client";

const REMEMBER_MS = 5000;
let last: { at: number; check: Promise<number | null> } | null = null;

/** Milliseconds, or null when the database can't be reached. Shared, so many callers cost one query. */
function pingDb(): Promise<number | null> {
  const at = Date.now();
  if (last && at - last.at < REMEMBER_MS) return last.check;
  const check = systemDb.execute(sql`select 1`).then(
    () => Date.now() - at,
    () => null,
  );
  last = { at, check };
  return check;
}

/**
 * Deploy check: is this server up and can it reach the database? For an uptime monitor
 * use the home page instead: regular calls here would keep the database awake.
 */
export async function GET() {
  await connection(); // always run at request time; never touch the DB during build
  const latencyMs = await pingDb();
  const headers = { "Cache-Control": "no-store" };
  if (latencyMs === null) return Response.json({ ok: false, db: "down" }, { status: 503, headers });
  return Response.json({ ok: true, db: "up", latencyMs }, { headers });
}
