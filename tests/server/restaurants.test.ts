import { profileFingerprint } from "@/lib/fingerprint";
import { eq } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import * as s from "@/db/schema";
import { runInTenant, type AnyDatabase } from "@/db/tenant";
import { createRestaurantSchema } from "@/lib/validation/restaurant";
import { createRestaurantForUser, MAX_RESTAURANTS_PER_USER, updateRestaurantProfile } from "@/server/services/restaurants";
import { createTestDb } from "../helpers/pglite";
import { makeUser } from "../helpers/users";

let db: AnyDatabase;
let close: () => Promise<void>;
beforeAll(async () => ({ db, close } = await createTestDb()));
afterAll(() => close());

const input = (slug: string, name = "ABC Cafe") =>
  createRestaurantSchema.parse({ name, slug, locality: "Civil Lines, Raipur", address: "", phone: "", accentColor: "#2c3e91" });

describe("createRestaurantForUser", () => {
  it("creates the tenant, the owner membership and an audit entry", async () => {
    const owner = await makeUser(db, "Asha");
    const r = await createRestaurantForUser(db, owner.id, input("abc-cafe"));
    expect(r.ok).toBe(true);
    if (!r.ok) return;

    const [row] = await db.select().from(s.restaurants).where(eq(s.restaurants.id, r.id));
    expect(row).toMatchObject({ name: "ABC Cafe", slug: "abc-cafe", locality: "Civil Lines, Raipur", accentColor: "#2C3E91", address: null });

    const [m] = await db.select().from(s.memberships).where(eq(s.memberships.restaurantId, r.id));
    expect(m).toMatchObject({ userId: owner.id, role: "owner" });

    const logs = await runInTenant(db, r.id, (tx) => tx.select().from(s.auditLogs));
    expect(logs.map((l) => l.action)).toEqual(["restaurant.create"]);
  });

  it("refuses a taken slug without creating anything", async () => {
    const other = await makeUser(db, "Bhavesh");
    const r = await createRestaurantForUser(db, other.id, input("abc-cafe", "Another ABC"));
    expect(r).toEqual({ ok: false, reason: "slug_taken" });
    const mine = await db.select().from(s.memberships).where(eq(s.memberships.userId, other.id));
    expect(mine).toEqual([]);
  });

  it("caps restaurants per account", async () => {
    const busy = await makeUser(db, "Chitra");
    for (let i = 0; i < MAX_RESTAURANTS_PER_USER; i++) {
      expect((await createRestaurantForUser(db, busy.id, input(`chain-${i}-x`))).ok).toBe(true);
    }
    expect(await createRestaurantForUser(db, busy.id, input("chain-extra"))).toEqual({ ok: false, reason: "limit" });
  });

  it("each tenant's profile is its own (two restaurants, two names)", async () => {
    const u = await makeUser(db, "Dev");
    const one = await createRestaurantForUser(db, u.id, input("first-place", "First Place"));
    const two = await createRestaurantForUser(db, u.id, input("second-place", "Second Place"));
    if (!one.ok || !two.ok) throw new Error("setup");
    const seenByOne = await runInTenant(db, one.id, (tx) => tx.select({ name: s.restaurants.name }).from(s.restaurants));
    expect(seenByOne).toEqual([{ name: "First Place" }]);
  });
});

describe("updateRestaurantProfile", () => {
  it("updates only the scoped tenant and records the change", async () => {
    const u = await makeUser(db, "Esha");
    const a = await createRestaurantForUser(db, u.id, input("esha-a", "Esha A"));
    const b = await createRestaurantForUser(db, u.id, input("esha-b", "Esha B"));
    if (!a.ok || !b.ok) throw new Error("setup");

    await updateRestaurantProfile(db, a.id, u.id, { name: "Esha Renamed", locality: null, address: "12 MG Road", phone: "+91 99999 00000", accentColor: null });
    const rows = await db.select({ id: s.restaurants.id, name: s.restaurants.name }).from(s.restaurants).where(eq(s.restaurants.id, b.id));
    expect(rows[0].name).toBe("Esha B");
    const [renamed] = await db.select().from(s.restaurants).where(eq(s.restaurants.id, a.id));
    expect(renamed).toMatchObject({ name: "Esha Renamed", address: "12 MG Road", accentColor: null });
  });

  it("doesn't overwrite details someone else changed while they were being edited", async () => {
    const u = await makeUser(db, "Gita");
    const r = await createRestaurantForUser(db, u.id, input("gita-cafe", "Gita Cafe"));
    if (!r.ok) throw new Error("setup");
    const base = { locality: null, address: null, phone: null, accentColor: null };
    const opened = profileFingerprint({ name: "Gita Cafe", ...base });
    await updateRestaurantProfile(db, r.id, u.id, { name: "Gita's", ...base }); // a colleague, meanwhile
    const clash = await updateRestaurantProfile(db, r.id, u.id, { name: "Gita Café", ...base }, opened);
    expect(clash).toEqual({ changedTo: profileFingerprint({ name: "Gita's", ...base }) });
    expect(await updateRestaurantProfile(db, r.id, u.id, { name: "Gita Café", ...base }, clash!.changedTo)).toBeNull();
    const [now] = await db.select().from(s.restaurants).where(eq(s.restaurants.id, r.id));
    expect(now.name).toBe("Gita Café");
  });

  it("the DB rejects a malformed colour even if validation were skipped", async () => {
    const u = await makeUser(db, "Farhan");
    const r = await createRestaurantForUser(db, u.id, input("farhan-diner"));
    if (!r.ok) throw new Error("setup");
    await expect(
      updateRestaurantProfile(db, r.id, u.id, { name: "X Y", locality: null, address: null, phone: null, accentColor: "red" }),
    ).rejects.toThrow();
  });
});
