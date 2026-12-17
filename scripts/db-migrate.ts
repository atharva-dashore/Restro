/**
 * Applies new migrations. `npm run db:migrate`, before every deploy starts.
 * Uses only runtime dependencies. A lock makes two deploys at once take turns.
 */
import { drizzle } from "drizzle-orm/postgres-js";
import { migrate } from "drizzle-orm/postgres-js/migrator";
import postgres from "postgres";
import { toolingDbUrl } from "./db-url.ts";

const LOCK = 72_677_001;

const sql = postgres(toolingDbUrl(), { max: 1, connect_timeout: 30, onnotice: () => {} });
try {
  await sql`select pg_advisory_lock(${LOCK})`;
  await migrate(drizzle(sql), { migrationsFolder: "./drizzle" });
  console.log("Database is up to date.");
} catch (err) {
  console.error("Migration failed:", err instanceof Error ? err.message : err);
  process.exitCode = 1;
} finally {
  await sql.end();
}
