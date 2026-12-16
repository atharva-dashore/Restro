/** Seeds the demo restaurant into DATABASE_URL and prints guest links. Dev only. */
import { drizzle } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import * as schema from "../src/db/schema";
import { seedDemo } from "../src/db/seed/demo";
import type { AnyDatabase } from "../src/db/tenant";
import { toolingDbUrl } from "./db-url";

async function main() {
  const url = toolingDbUrl();
  if (process.env.NODE_ENV === "production") throw new Error("Refusing to seed demo data in production");

  const pg = postgres(url, { max: 1, prepare: false });
  const db = drizzle(pg, { schema, casing: "snake_case" }) as unknown as AnyDatabase;

  const { restaurant, tables } = await seedDemo(db);
  const base = process.env.APP_URL ?? "http://localhost:3000";
  console.log(`Seeded "${restaurant.name}" (${restaurant.id})`);
  for (const t of tables) console.log(`  ${t.label.padEnd(4)} ${base}/r/${restaurant.slug}/t/${t.qrToken}`);
  await pg.end();
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
