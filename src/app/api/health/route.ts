import { sql } from "drizzle-orm";
import { connection } from "next/server";
import { systemDb } from "@/db/client";

/**
 * Liveness + database readiness probe for uptime monitors and deploy checks.
 * Exposes no data beyond ok/latency.
 */
export async function GET() {
  await connection(); // always run at request time; never touch the DB during build
  const started = performance.now();
  try {
    await systemDb.execute(sql`select 1`);
    return Response.json(
      { ok: true, db: "up", latencyMs: Math.round(performance.now() - started) },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch {
    return Response.json({ ok: false, db: "down" }, { status: 503, headers: { "Cache-Control": "no-store" } });
  }
}
