import { eq } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import * as s from "@/db/schema";
import { seedDemo } from "@/db/seed/demo";
import type { AnyDatabase } from "@/db/tenant";
import { applyChange, viewBoard, viewVisit, visitsTouched, type Change } from "@/lib/live-state";
import { canMove, type Stage } from "@/lib/orders";
import * as guest from "@/server/services/guest";
import * as live from "@/server/services/live";
import { deleteTable, listTables } from "@/server/services/tables";
import { createTestDb } from "../helpers/pglite";
import { makeUser } from "../helpers/users";

let db: AnyDatabase;
let close: () => Promise<void>;
let A: Awaited<ReturnType<typeof seedDemo>>;
let B: Awaited<ReturnType<typeof seedDemo>>;
let actor: { restaurantId: string; userId: string };
let itemId: string;

async function seat(table: number, name: string): Promise<guest.Guest> {
  const t = A.tables[table];
  return { restaurantId: A.restaurant.id, tableId: t.id, sessionId: await guest.startGuestSession(db, A.restaurant.id, t.id, name) };
}
async function order(g: guest.Guest, note?: string) {
  const r = await guest.placeOrder(db, g, { idempotencyKey: `k-${crypto.randomUUID()}`, note, lines: [{ itemId, qty: 2 }] });
  if (!r.ok) throw new Error(r.reason);
  return r.order;
}

const move = (id: string, from: Stage, to: Stage | "cancelled", who = actor) => live.moveOrders(db, who, [id], from, to);
const getBoard = async (restaurantId: string) => viewBoard(await live.loadLiveState(db, restaurantId), 0);

beforeAll(async () => {
  ({ db, close } = await createTestDb());
  A = await seedDemo(db, "live-a", "Live A");
  B = await seedDemo(db, "live-b", "Live B");
  actor = { restaurantId: A.restaurant.id, userId: (await makeUser(db, "live")).id };
  const sized = new Set((await db.select().from(s.menuItemVariants)).map((v) => v.menuItemId));
  itemId = (await db.select().from(s.menuItems).where(eq(s.menuItems.restaurantId, A.restaurant.id))).find((i) => !sized.has(i.id))!.id;
});
afterAll(() => close());

describe("order rules", () => {
  it("allows one step forward, one back, and cancelling only while live", () => {
    expect(canMove("placed", "preparing")).toBe(true);
    expect(canMove("preparing", "ready")).toBe(true);
    expect(canMove("served", "ready")).toBe(true);
    expect(canMove("preparing", "cancelled")).toBe(true);
    expect(canMove("placed", "ready")).toBe(false);
    expect(canMove("served", "cancelled")).toBe(false);
  });
});

describe("live board", () => {
  it("shows orders, calls and tables of its own restaurant only", async () => {
    const g = await seat(0, "Asha");
    const o = await order(g, "Less spicy");
    await guest.callWaiter(db, g);
    const board = await getBoard(A.restaurant.id);
    expect(board.orders).toHaveLength(1);
    expect(board.orders[0]).toMatchObject({ id: o.id, number: o.number, status: "placed", note: "Less spicy", table: A.tables[0].label, guest: "Asha", totalPaise: o.subtotalPaise });
    expect(board.orders[0].lines).toEqual([{ name: o.lines[0].name, variant: null, qty: 2 }]);
    expect(board.calls).toMatchObject([{ type: "waiter", tableId: g.tableId, guest: "Asha" }]);
    expect(board.tables).toHaveLength(A.tables.length); // free tables too
    expect(board.tables[0]).toMatchObject({ label: A.tables[0].label, guests: ["Asha"], totalPaise: o.subtotalPaise });
    const other = await getBoard(B.restaurant.id);
    expect(other).toMatchObject({ orders: [], calls: [] });
    expect(other.tables.every((t) => t.since === null)).toBe(true);
  });

  it("moves an order once when two people tap, and tells the one who is behind", async () => {
    const o = await order(await seat(1, "Ravi"));
    expect(await move(o.id, "placed", "preparing")).toMatchObject({ ok: true });
    expect(await move(o.id, "placed", "preparing")).toMatchObject({ ok: true }); // same tap, same result
    const late = await move(o.id, "placed", "cancelled");
    expect(late).toMatchObject({ ok: false, problem: "changed" });
    expect((await getBoard(A.restaurant.id)).orders.find((x) => x.id === o.id)?.status).toBe("preparing");
    expect(await move(o.id, "preparing", "preparing")).toMatchObject({ ok: false, problem: "not_allowed" });
    const trail = await db.select().from(s.auditLogs).where(eq(s.auditLogs.entityId, o.id));
    expect(trail).toHaveLength(1);
  });

  it("takes all of a table's new orders in one tap", async () => {
    const g = await seat(7, "Tara");
    const ids = [(await order(g)).id, (await order(g)).id];
    expect(await live.moveOrders(db, actor, ids, "placed", "preparing")).toMatchObject({ ok: true });
    const mine = (await getBoard(A.restaurant.id)).orders.filter((o) => ids.includes(o.id));
    expect(mine.map((o) => o.status)).toEqual(["preparing", "preparing"]);
    // Orders left in the older "accepted" status count as "in the kitchen".
    await db.update(s.orders).set({ status: "accepted" }).where(eq(s.orders.id, ids[0]));
    expect(await live.moveOrders(db, actor, ids, "preparing", "ready")).toMatchObject({ ok: true });
    expect((await live.closeTable(db, actor, g.tableId)).ok).toBe(true);
  });

  it("cannot touch another restaurant's order, call or table", async () => {
    const g = await seat(2, "Meera");
    const o = await order(g);
    await guest.callWaiter(db, g);
    const call = (await getBoard(A.restaurant.id)).calls.find((c) => c.guest === "Meera")!;
    const intruder = { ...actor, restaurantId: B.restaurant.id };
    expect(await move(o.id, "placed", "cancelled", intruder)).toMatchObject({ ok: false });
    await live.answerCall(db, intruder, call.id);
    await live.closeTable(db, intruder, g.tableId);
    const board = await getBoard(A.restaurant.id);
    expect(board.orders.find((x) => x.id === o.id)?.status).toBe("placed");
    expect(board.calls.some((c) => c.id === call.id)).toBe(true);
    expect(board.tables.find((t) => t.id === g.tableId)?.guests).toEqual(["Meera"]);
  });

  it("answers a call, and the guest can call again", async () => {
    const g = await seat(3, "Kabir");
    await guest.callWaiter(db, g);
    const call = (await getBoard(A.restaurant.id)).calls.find((c) => c.guest === "Kabir")!;
    expect((await guest.callWaiter(db, g)).status).toBe("already");
    await live.answerCall(db, actor, call.id);
    expect((await getBoard(A.restaurant.id)).calls.some((c) => c.id === call.id)).toBe(false);
    expect((await guest.callWaiter(db, g)).status).toBe("sent");
  });

  it("closing a table serves what was cooking and ends the visits, but never skips a new order", async () => {
    const g = await seat(4, "Zoya");
    const o = await order(g);
    const cancelled = await order(g);
    await move(cancelled.id, "placed", "cancelled");
    expect(await live.closeTable(db, actor, g.tableId)).toMatchObject({ ok: false, problem: "new_orders" });
    await move(o.id, "placed", "preparing");
    const table = async () => (await getBoard(A.restaurant.id)).tables.find((t) => t.id === g.tableId)!;
    expect(await table()).toMatchObject({ guests: ["Zoya"], totalPaise: o.subtotalPaise }); // cancelled order isn't billed
    expect((await live.closeTable(db, actor, g.tableId)).ok).toBe(true);
    expect(await table()).toMatchObject({ since: null, guests: [], totalPaise: 0 });
    const after = await guest.getGuestState(db, g);
    expect(after).toMatchObject({ ended: true, feedbackGiven: false });
    expect(after!.orders.find((x) => x.id === o.id)?.status).toBe("served");
    expect((await guest.callWaiter(db, g)).status).toBe("session");
    // Feedback is asked now: once.
    expect(await guest.submitFeedback(db, g, { rating: 4 })).toBe("saved");
    expect(await guest.submitFeedback(db, g, { rating: 1 })).toBe("duplicate");
  });

  it("a copy kept in memory by changes alone matches the database after every step", async () => {
    const memory = await live.loadLiveState(db, A.restaurant.id);
    const t = A.tables[6];
    const apply = async (change?: Change) => {
      expect(applyChange(memory, change!)).toBe(true);
      applyChange(memory, structuredClone(change!)); // the same message twice changes nothing
      expect(viewBoard(memory, 0)).toEqual(await getBoard(A.restaurant.id));
    };
    const g = await seat(6, "Noor");
    const [{ startedAt }] = await db.select().from(s.guestSessions).where(eq(s.guestSessions.id, g.sessionId));
    await apply({ visits: [{ id: g.sessionId, tableId: t.id, table: t.label, sort: t.sortOrder, guest: "Noor", startedAt: startedAt.getTime(), ended: false }] });
    const placed = await guest.placeOrder(db, g, { idempotencyKey: `k-${crypto.randomUUID()}`, note: "No onion", lines: [{ itemId, qty: 3 }] });
    if (!placed.ok) throw new Error(placed.reason);
    const before: Change = { orders: [placed.live!] };
    await apply(before);
    const { call } = await guest.callWaiter(db, g);
    await apply({ calls: [call!] });
    expect(visitsTouched(memory, { calls: [call!] }).has(g.sessionId)).toBe(true);

    const answered = await live.answerCall(db, actor, call!.id);
    if (answered.ok) await apply(answered.change);
    for (const [from, to] of [["placed", "preparing"], ["preparing", "placed"], ["placed", "preparing"], ["preparing", "ready"], ["ready", "preparing"]] as const) {
      const r = await move(placed.order.id, from, to);
      if (!r.ok) throw new Error(r.problem);
      await apply(r.change);
    }
    applyChange(memory, before); // a late, older message doesn't reopen the order
    expect(viewVisit(memory, g.sessionId)).toEqual({ ended: false, orders: [{ id: placed.order.id, status: "preparing" }], callOpen: false });

    const closed = await live.closeTable(db, actor, t.id);
    if (!closed.ok) throw new Error(closed.problem);
    await apply(closed.change);
    expect(viewVisit(memory, g.sessionId).ended).toBe(true);
  });

  it("notices when a change refers to something it never loaded", async () => {
    const memory = await live.loadLiveState(db, B.restaurant.id);
    expect(applyChange(memory, { moves: [{ id: crypto.randomUUID(), rev: 1, status: "ready" }] })).toBe(false);
  });

  it("averages feedback per restaurant", async () => {
    await guest.submitFeedback(db, await seat(5, "Ira"), { rating: 5, comment: "Lovely" });
    await guest.submitFeedback(db, await seat(5, "Dev"), { rating: 2 });
    const f = await live.getFeedback(db, A.restaurant.id);
    expect(f.count).toBe(3);
    expect(f.average).toBeCloseTo(11 / 3);
    expect(await live.getFeedback(db, B.restaurant.id)).toMatchObject({ count: 0, recent: [] });
  });

  it("keeps a table that has orders, deletes one that doesn't", async () => {
    const rows = await listTables(db, A.restaurant.id);
    expect(rows[0].hasOrders).toBe(true);
    expect(rows[5].hasOrders).toBe(false);
    expect(await deleteTable(db, actor, rows[0].id)).toBe(false);
    expect(await deleteTable(db, actor, rows[5].id)).toBe(true);
  });
});
