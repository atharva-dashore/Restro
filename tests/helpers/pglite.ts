/**
 * Real Postgres (compiled to WASM) in-process: runs the actual migrations, so tests
 * exercise the real schema, constraints and RLS policies — no mocks, no Docker.
 */
import { PGlite } from "@electric-sql/pglite";
import { drizzle } from "drizzle-orm/pglite";
import { migrate } from "drizzle-orm/pglite/migrator";
import * as schema from "@/db/schema";
import type { AnyDatabase } from "@/db/tenant";

export async function createTestDb() {
  const client = new PGlite();
  const db = drizzle(client, { schema, casing: "snake_case" });
  await migrate(db, { migrationsFolder: "./drizzle" });
  return { db: db as unknown as AnyDatabase, close: () => client.close() };
}
