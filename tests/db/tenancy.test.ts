import { eq, sql } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import * as s from "@/db/schema";
import { seedDemo } from "@/db/seed/demo";
import { runInTenant, type AnyDatabase } from "@/db/tenant";
import { createTestDb } from "../helpers/pglite";

let db: AnyDatabase;
let close: () => Promise<void>;
let a: Awaited<ReturnType<typeof seedDemo>>;
let b: Awaited<ReturnType<typeof seedDemo>>;

beforeAll(async () => {
  ({ db, close } = await createTestDb());
  a = await seedDemo(db, "tenant-a", "Tenant A");
  b = await seedDemo(db, "tenant-b", "Tenant B");
});
afterAll(() => close());

describe("row-level security", () => {
  it("a tenant sees only its own rows", async () => {
    const tables = await runInTenant(db, a.restaurant.id, (tx) => tx.select().from(s.diningTables));
    expect(tables).toHaveLength(8);
    expect(tables.every((t) => t.restaurantId === a.restaurant.id)).toBe(true);

    const restaurants = await runInTenant(db, a.restaurant.id, (tx) => tx.select().from(s.restaurants));
    expect(restaurants.map((r) => r.id)).toEqual([a.restaurant.id]);
  });

  it("cannot read another tenant's row even by id", async () => {
    const rows = await runInTenant(db, a.restaurant.id, (tx) =>
      tx.select().from(s.diningTables).where(eq(s.diningTables.id, b.tables[0].id)),
    );
    expect(rows).toEqual([]);
  });

  it("cannot write rows into another tenant", async () => {
    await expect(
      runInTenant(db, a.restaurant.id, (tx) =>
        tx.insert(s.menuCategories).values({ restaurantId: b.restaurant.id, name: "Injected" }),
      ),
    ).rejects.toThrow();
  });

  it("cannot update another tenant's rows (silently matches nothing)", async () => {
    const updated = await runInTenant(db, a.restaurant.id, (tx) =>
      tx
        .update(s.menuItems)
        .set({ isAvailable: false })
        .where(eq(s.menuItems.restaurantId, b.restaurant.id))
        .returning(),
    );
    expect(updated).toEqual([]);
  });

  it("fails closed when no tenant is set", async () => {
    const rows = await db.transaction(async (tx) => {
      await tx.execute(sql`set local role restro_app`);
      return tx.select().from(s.menuItems);
    });
    expect(rows).toEqual([]);
  });

  it("tenant context does not leak past the transaction", async () => {
    await runInTenant(db, a.restaurant.id, async () => {});
    const res = await db.execute(sql`select current_user as role, current_setting('app.restaurant_id', true) as rid`);
    const row = (res as unknown as { rows: { role: string; rid: string | null }[] }).rows[0];
    expect(row.role).not.toBe("restro_app");
    expect(row.rid ?? "").toBe("");
  });

  it("audit log is append-only", async () => {
    await runInTenant(db, a.restaurant.id, (tx) =>
      tx.insert(s.auditLogs).values({ restaurantId: a.restaurant.id, action: "test", entity: "x" }),
    );
    await expect(
      runInTenant(db, a.restaurant.id, (tx) => tx.delete(s.auditLogs)),
    ).rejects.toThrow();
  });

  it("rejects malformed tenant ids before touching the database", async () => {
    await expect(runInTenant(db, "'; drop table orders; --", async () => 1)).rejects.toThrow(/invalid/);
  });
});

describe("data integrity", () => {
  it("menu item cannot point at another tenant's category", async () => {
    const [catB] = await db
      .select()
      .from(s.menuCategories)
      .where(eq(s.menuCategories.restaurantId, b.restaurant.id))
      .limit(1);
    await expect(
      db.insert(s.menuItems).values({
        restaurantId: a.restaurant.id,
        categoryId: catB.id,
        name: "Cross-tenant",
        priceMinor: 100,
      }),
    ).rejects.toThrow();
  });

  it("collapses repeat waiter calls into one open request per table", async () => {
    const values = { restaurantId: a.restaurant.id, tableId: a.tables[0].id, type: "waiter" as const };
    await db.insert(s.serviceRequests).values(values);
    await expect(db.insert(s.serviceRequests).values(values)).rejects.toThrow();
  });
});

describe("menu variants", () => {
  it("are seeded and tenant-scoped", async () => {
    const variants = await runInTenant(db, a.restaurant.id, (tx) => tx.select().from(s.menuItemVariants));
    expect(variants.map((v) => v.name).sort()).toEqual(["Large", "Small"]);
    expect(variants.every((v) => v.restaurantId === a.restaurant.id)).toBe(true);
  });
});
