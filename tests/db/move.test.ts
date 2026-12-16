import { sql } from "drizzle-orm";
import { expect, it } from "vitest";
import * as s from "@/db/schema";
import { seedDemo } from "@/db/seed/demo";
import { loadLiveState } from "@/server/services/live";
import { startGuestSession } from "@/server/services/guest";
import { copyData } from "../../scripts/copy-data";
import { switchEnv } from "../../scripts/db-move";
import { createTestDb } from "../helpers/pglite";
import { makeUser } from "../helpers/users";

it("copies everything exactly, once, and the app works on the copy", async () => {
  const [a, b] = [await createTestDb(), await createTestDb()];
  const demo = await seedDemo(a.db, "move-me", "Møve “me” & co");
  const { id: actorUserId } = await makeUser(a.db, "mover");
  await a.db.insert(s.auditLogs).values({ restaurantId: demo.restaurant.id, actorUserId, action: "x", entity: "y", meta: { nested: { quote: "it's \"fine\"" }, n: 1 } });
  await startGuestSession(a.db, demo.restaurant.id, demo.tables[0].id, "Asha");

  const counts = await copyData(a.db, b.db);
  expect(counts).toMatchObject({ restaurants: 1, dining_tables: 8, audit_logs: 1, user: 1, guest_sessions: 1 });
  for (const t of Object.keys(counts)) {
    const all = sql`select coalesce(json_agg(x order by x::text), '[]')::text as d from ${sql.identifier(t)} x`;
    expect(await b.db.execute(all).then((r) => (r as unknown as { rows: unknown }).rows)).toEqual(await a.db.execute(all).then((r) => (r as unknown as { rows: unknown }).rows));
  }
  expect((await loadLiveState(b.db, demo.restaurant.id)).visits.size).toBe(1); // policies and roles work there too
  await expect(copyData(a.db, b.db)).rejects.toThrow(/already has rows/);
  await Promise.all([a.close(), b.close()]);
});

it("switches the env file without losing the old connection string", () => {
  const out = switchEnv("DATABASE_URL=old\nDATABASE_URL_DIRECT=old-direct\nAPP_URL=x\nNEW_DATABASE_URL=new\n");
  expect(out).toBe("OLD_DATABASE_URL=old\n# DATABASE_URL_DIRECT=old-direct\nAPP_URL=x\nDATABASE_URL=new\n");
});
