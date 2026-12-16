import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { seedDemo } from "@/db/seed/demo";
import type { AnyDatabase } from "@/db/tenant";
import * as tables from "@/server/services/tables";
import { createTestDb } from "../helpers/pglite";
import { makeUser } from "../helpers/users";

let db: AnyDatabase;
let close: () => Promise<void>;
let A: { restaurantId: string; userId: string };
let B: { restaurantId: string; userId: string };

beforeAll(async () => {
  ({ db, close } = await createTestDb());
  const ua = await makeUser(db, "Table Owner A");
  const ub = await makeUser(db, "Table Owner B");
  A = { restaurantId: (await seedDemo(db, "tables-a", "Tables A")).restaurant.id, userId: ua.id };
  B = { restaurantId: (await seedDemo(db, "tables-b", "Tables B")).restaurant.id, userId: ub.id };
});
afterAll(() => close());

describe("table services", () => {
  it("adds tables after the highest existing number, each with a unique token", async () => {
    // seed has T1–T8
    const r = await tables.addTables(db, A, "T", 3);
    expect(r.ok && r.created.map((c) => c.label)).toEqual(["T9", "T10", "T11"]);
    const all = await tables.listTables(db, A.restaurantId);
    expect(new Set(all.map((t) => t.qrToken)).size).toBe(all.length);
    expect(all.every((t) => t.qrToken.length >= 22)).toBe(true);
  });

  it("other prefixes start at 1 and labels are unique per restaurant only", async () => {
    const p = await tables.addTables(db, A, "Patio ", 2);
    expect(p.ok && p.created.map((c) => c.label)).toEqual(["Patio 1", "Patio 2"]);
    const other = await tables.addTables(db, B, "Patio ", 1);
    expect(other.ok && other.created[0].label).toBe("Patio 1");
  });

  it("rename refuses a duplicate name; rotate changes only the token", async () => {
    const [t1, t2] = await tables.listTables(db, A.restaurantId);
    expect(await tables.updateTable(db, A, t2.id, { label: t1.label })).toEqual({ ok: false, reason: "label_taken" });
    expect(await tables.rotateTableToken(db, A, t1.id)).toBe(true);
    const after = (await tables.listTables(db, A.restaurantId)).find((t) => t.id === t1.id)!;
    expect(after.label).toBe(t1.label);
    expect(after.qrToken).not.toBe(t1.qrToken);
  });

  it("another restaurant can't rename, pause, rotate or delete my tables", async () => {
    const [t] = await tables.listTables(db, A.restaurantId);
    expect(await tables.updateTable(db, B, t.id, { isActive: false })).toEqual({ ok: false, reason: "not_found" });
    expect(await tables.rotateTableToken(db, B, t.id)).toBe(false);
    expect(await tables.deleteTable(db, B, t.id)).toBe(false);
    const still = (await tables.listTables(db, A.restaurantId)).find((x) => x.id === t.id)!;
    expect(still).toMatchObject({ isActive: true, qrToken: t.qrToken });
  });

  it("caps tables per restaurant", async () => {
    expect(await tables.addTables(db, B, "X", 250)).toEqual({ ok: false, reason: "limit" });
  });
});
