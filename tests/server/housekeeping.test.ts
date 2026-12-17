import { afterAll, beforeAll, expect, it } from "vitest";
import * as s from "@/db/schema";
import { seedDemo } from "@/db/seed/demo";
import type { AnyDatabase } from "@/db/tenant";
import { hit } from "@/server/rate-limit";
import { sweep } from "@/server/housekeeping";
import { createTestDb } from "../helpers/pglite";
import { makeUser } from "../helpers/users";

let db: AnyDatabase;
let close: () => Promise<void>;
beforeAll(async () => {
  ({ db, close } = await createTestDb());
});
afterAll(() => close());

it("removes only expired counters and sign-ins", async () => {
  await seedDemo(db, "sweep-demo", "Sweep");
  const tables = await db.select().from(s.diningTables);
  const u = await makeUser(db, "Sweep");
  const now = new Date("2026-12-17T12:00:00Z");
  const ago = (h: number) => new Date(now.getTime() - h * 3_600_000);
  const rule = { limit: 5, windowMs: 60_000 };
  await hit(db, "old", rule, ago(30));
  await hit(db, "new", rule, ago(1));
  await db.insert(s.rateLimit).values([{ id: "a", key: "a", count: 1, lastRequest: ago(30).getTime() }, { id: "b", key: "b", count: 1, lastRequest: ago(1).getTime() }]);
  await db.insert(s.session).values([{ id: "x", token: "x", userId: u.id, expiresAt: ago(1) }, { id: "y", token: "y", userId: u.id, expiresAt: ago(-1) }]);

  await sweep(db, now);

  expect((await db.select().from(s.requestLimits)).map((r) => r.key)).toEqual(["new"]);
  expect((await db.select().from(s.rateLimit)).map((r) => r.key)).toEqual(["b"]);
  expect((await db.select().from(s.session)).map((r) => r.id)).toEqual(["y"]);
  expect(await db.select().from(s.diningTables)).toHaveLength(tables.length);
});
