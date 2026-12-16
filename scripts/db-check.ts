/**
 * Live smoke test against the real database over the POOLED url the app uses.
 * Proves: connectivity, migrations present, RLS isolation, fail-closed, no context leak.
 * Creates a throwaway tenant and deletes it afterwards.  `npm run db:check`
 */
import { eq, sql } from "drizzle-orm";
import { drizzle } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import * as s from "../src/db/schema";
import { seedDemo } from "../src/db/seed/demo";
import { runInTenant, type AnyDatabase } from "../src/db/tenant";
import { toolingDbUrl } from "./db-url";

async function main() {
  toolingDbUrl(); // loads .env.local
  const pg = postgres(process.env.DATABASE_URL!, { max: 2, prepare: false });
  const db = drizzle(pg, { schema: s, casing: "snake_case" }) as unknown as AnyDatabase;

  const check = (name: string, ok: boolean) => {
    console.log(`${ok ? "PASS" : "FAIL"}  ${name}`);
    if (!ok) process.exitCode = 1;
  };

  const t0 = performance.now();
  const [{ version }] = (await db.execute(sql`select version()`)) as unknown as { version: string }[];
  console.log(`connected in ${Math.round(performance.now() - t0)}ms — ${version.split(",")[0]}`);

  const probe = await seedDemo(db, `zz-check-${Date.now()}`, "Isolation probe");
  try {
    const [demo] = await db.select().from(s.restaurants).where(eq(s.restaurants.slug, "demo-bistro"));
    check("demo restaurant is seeded", Boolean(demo));

    const t1 = performance.now();
    const own = await runInTenant(db, probe.restaurant.id, (tx) => tx.select().from(s.diningTables));
    console.log(`      tenant query round trip ${Math.round(performance.now() - t1)}ms`);
    check("tenant sees only its own 8 tables", own.length === 8 && own.every((t) => t.restaurantId === probe.restaurant.id));

    const foreign = await runInTenant(db, probe.restaurant.id, (tx) =>
      tx.select().from(s.menuItems).where(eq(s.menuItems.restaurantId, demo.id)),
    );
    check("cannot read another tenant's menu", foreign.length === 0);

    const blocked = await runInTenant(db, probe.restaurant.id, (tx) =>
      tx.insert(s.menuCategories).values({ restaurantId: demo.id, name: "x" }),
    ).then(() => false, () => true);
    check("cannot write into another tenant", blocked);

    const closed = await db.transaction(async (tx) => {
      await tx.execute(sql`set local role restro_app`);
      return tx.select().from(s.orders);
    });
    check("no tenant set → no rows (fails closed)", closed.length === 0);

    const [after] = (await db.execute(
      sql`select current_user as role, coalesce(current_setting('app.restaurant_id', true), '') as rid`,
    )) as unknown as { role: string; rid: string }[];
    check("no role/tenant leak on pooled connection", after.role !== "restro_app" && after.rid === "");
  } finally {
    await db.delete(s.restaurants).where(eq(s.restaurants.id, probe.restaurant.id));
    await pg.end();
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
