import { eq } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import * as s from "@/db/schema";
import { seedDemo } from "@/db/seed/demo";
import { runInTenant, type AnyDatabase } from "@/db/tenant";
import { parseRupees } from "@/lib/money";
import { itemSchema } from "@/lib/validation/menu";
import { itemFingerprint } from "@/lib/fingerprint";
import * as menu from "@/server/services/menu";
import { createTestDb } from "../helpers/pglite";
import { makeUser } from "../helpers/users";

let db: AnyDatabase;
let close: () => Promise<void>;
let A: { restaurantId: string; userId: string };
let B: { restaurantId: string; userId: string };

beforeAll(async () => {
  ({ db, close } = await createTestDb());
  const ua = await makeUser(db, "Owner A");
  const ub = await makeUser(db, "Owner B");
  const a = await seedDemo(db, "menu-a", "Menu A");
  const b = await seedDemo(db, "menu-b", "Menu B");
  A = { restaurantId: a.restaurant.id, userId: ua.id };
  B = { restaurantId: b.restaurant.id, userId: ub.id };
});
afterAll(() => close());

const item = (categoryId: string, over: Record<string, unknown> = {}) =>
  itemSchema.parse({ categoryId, name: "Cold Coffee", description: "", diet: "veg", isAvailable: true, hasVariants: false, price: "120", variants: [], ...over });

describe("rupees", () => {
  it("parses owner input to paise", () => {
    expect(parseRupees("160")).toBe(16000);
    expect(parseRupees("99.5")).toBe(9950);
    expect(parseRupees("₹ 1,250.00")).toBe(125000);
    expect(parseRupees("12.345")).toBeNull();
    expect(parseRupees("-5")).toBeNull();
    expect(parseRupees("")).toBeNull();
  });
});

describe("item schema", () => {
  it("uses the lowest size as the 'from' price", () => {
    const v = item("00000000-0000-4000-8000-000000000000", {
      hasVariants: true,
      variants: [{ name: "Large", priceMinor: "160" }, { name: "Small", priceMinor: "100" }],
    });
    expect(v.priceMinor).toBe(10000);
    expect(v.variants.map((x) => x.priceMinor)).toEqual([16000, 10000]);
  });
  it("needs two distinct sizes when sizes are on", () => {
    const one = itemSchema.safeParse({ categoryId: "00000000-0000-4000-8000-000000000000", name: "X", description: "", diet: "veg", isAvailable: true, hasVariants: true, price: "", variants: [{ name: "Large", priceMinor: "1" }] });
    expect(one.success).toBe(false);
  });
});

describe("menu services", () => {
  it("creates categories in order and items with sizes", async () => {
    const before = await menu.getMenu(db, A.restaurantId);
    const catId = (await menu.createCategory(db, A, "Shakes"))!;
    const id = await menu.saveItem(
      db,
      A,
      item(catId, { hasVariants: true, variants: [{ name: "Large", priceMinor: "160" }, { name: "Small", priceMinor: "100" }] }),
    );
    const after = await menu.getMenu(db, A.restaurantId);
    expect(after.length).toBe(before.length + 1);
    const shakes = after.at(-1)!;
    expect(shakes.name).toBe("Shakes");
    expect(shakes.items[0]).toMatchObject({ id, name: "Cold Coffee", priceMinor: 10000 });
    expect(shakes.items[0].variants.map((v) => v.name)).toEqual(["Large", "Small"]);
  });

  it("editing sizes keeps ids of kept sizes and removes dropped ones", async () => {
    const catId = (await menu.createCategory(db, A, "Pizza"))!;
    const id = (await menu.saveItem(db, A, item(catId, { name: "Margherita", hasVariants: true, variants: [{ name: "Half", priceMinor: "150" }, { name: "Full", priceMinor: "250" }, { name: "Family", priceMinor: "400" }] })))!;
    const first = (await menu.getItem(db, A.restaurantId, id))!;
    const half = first.variants[0];
    await menu.saveItem(
      db,
      A,
      item(catId, { name: "Margherita", hasVariants: true, variants: [{ id: half.id, name: "Half", priceMinor: "160" }, { name: "Full", priceMinor: "260" }] }),
      id,
    );
    const next = (await menu.getItem(db, A.restaurantId, id))!;
    expect(next.variants.map((v) => [v.name, v.priceMinor])).toEqual([["Half", 16000], ["Full", 26000]]);
    expect(next.variants[0].id).toBe(half.id);
    expect(next.priceMinor).toBe(16000);
  });

  it("doesn't overwrite a dish someone else changed while it was being edited", async () => {
    const catId = (await menu.createCategory(db, A, "Conflicts"))!;
    const id = (await menu.saveItem(db, A, item(catId, { name: "Dal" })))!;
    const opened = itemFingerprint((await menu.getItem(db, A.restaurantId, id))!);
    await menu.setItemAvailability(db, A, id, false); // a colleague, meanwhile
    const r = await menu.saveItem(db, A, item(catId, { name: "Dal Fry" }), id, opened);
    expect(r).toEqual({ changedTo: expect.any(String) });
    expect(await menu.getItem(db, A.restaurantId, id)).toMatchObject({ name: "Dal", isAvailable: false });
    // Saving again, knowing about the change, goes through.
    expect(await menu.saveItem(db, A, item(catId, { name: "Dal Fry" }), id, (r as { changedTo: string }).changedTo)).toBe(id);
    expect((await menu.getItem(db, A.restaurantId, id))!.name).toBe("Dal Fry");
  });

  it("another restaurant can't edit, hide, move or delete my items or categories", async () => {
    const catId = (await menu.createCategory(db, A, "Private"))!;
    const id = (await menu.saveItem(db, A, item(catId, { name: "Secret Dish" })))!;
    expect(await menu.saveItem(db, B, item(catId, { name: "Hijacked" }), id)).toBeNull();
    expect(await menu.setItemAvailability(db, B, id, false)).toBe(false);
    expect(await menu.deleteItem(db, B, id)).toBe(false);
    expect(await menu.updateCategory(db, B, catId, { name: "Hijacked" })).toBe(false);
    expect(await menu.deleteCategory(db, B, catId)).toBe(false);
    expect(await menu.moveCategory(db, B, catId, "up")).toBe(false);
    // B also can't attach a new item to A's category (composite FK).
    await expect(menu.saveItem(db, B, item(catId, { name: "Planted" }))).rejects.toThrow();
    const still = (await menu.getItem(db, A.restaurantId, id))!;
    expect(still).toMatchObject({ name: "Secret Dish", isAvailable: true });
  });

  it("moves categories and items, marks sold out, deletes with cascade, and audits", async () => {
    const x = (await menu.createCategory(db, A, "X-cat"))!;
    const y = (await menu.createCategory(db, A, "Y-cat"))!;
    expect(await menu.moveCategory(db, A, y, "up")).toBe(true);
    const names = (await menu.getMenu(db, A.restaurantId)).map((c) => c.name);
    expect(names.indexOf("Y-cat")).toBe(names.indexOf("X-cat") - 1);

    const i1 = (await menu.saveItem(db, A, item(x, { name: "First" })))!;
    const i2 = (await menu.saveItem(db, A, item(x, { name: "Second" })))!;
    expect(await menu.moveItem(db, A, i2, "up")).toBe(true);
    expect((await menu.getMenu(db, A.restaurantId)).find((c) => c.id === x)!.items.map((i) => i.name)).toEqual(["Second", "First"]);
    expect(await menu.moveItem(db, A, i2, "up")).toBe(false); // already first

    expect(await menu.setItemAvailability(db, A, i1, false)).toBe(true);
    expect((await menu.getItem(db, A.restaurantId, i1))!.isAvailable).toBe(false);

    expect(await menu.deleteCategory(db, A, x)).toBe(true);
    expect(await menu.getItem(db, A.restaurantId, i1)).toBeNull();

    const actions = await runInTenant(db, A.restaurantId, (tx) =>
      tx.select({ action: s.auditLogs.action }).from(s.auditLogs).where(eq(s.auditLogs.entityId, x)),
    );
    expect(actions.map((r) => r.action)).toEqual(expect.arrayContaining(["menu.category.create", "menu.category.delete"]));
  });
});
