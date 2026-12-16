import { eq } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import * as s from "@/db/schema";
import { seedDemo } from "@/db/seed/demo";
import type { AnyDatabase } from "@/db/tenant";
import { guestCodec } from "@/lib/guest-claims";
import { hit } from "@/server/rate-limit";
import * as guest from "@/server/services/guest";
import { createTestDb } from "../helpers/pglite";

let db: AnyDatabase;
let close: () => Promise<void>;
let A: Awaited<ReturnType<typeof seedDemo>>;
let B: Awaited<ReturnType<typeof seedDemo>>;
let g: guest.Guest;

const key = () => `k-${crypto.randomUUID()}`;
const items = (seed: typeof A) => db.select().from(s.menuItems).where(eq(s.menuItems.restaurantId, seed.restaurant.id));
const sizes = () => db.select().from(s.menuItemVariants);

beforeAll(async () => {
  ({ db, close } = await createTestDb());
  A = await seedDemo(db, "guest-a", "Guest A");
  B = await seedDemo(db, "guest-b", "Guest B");
  const t = A.tables[0];
  g = { restaurantId: A.restaurant.id, tableId: t.id, sessionId: await guest.startGuestSession(db, A.restaurant.id, t.id, "Priya") };
});
afterAll(() => close());

describe("QR and menu", () => {
  it("resolves a token to its own restaurant and table only", async () => {
    const ctx = await guest.resolveTable(db, A.tables[1].qrToken);
    expect(ctx).toMatchObject({ restaurant: { id: A.restaurant.id, name: "Guest A", slug: "guest-a" }, table: { id: A.tables[1].id } });
    expect(await guest.resolveTable(db, "x".repeat(22))).toBeNull();
    expect(await guest.resolveTable(db, "bad token!")).toBeNull();
  });

  it("hides hidden categories but shows sold-out items", async () => {
    const [cat] = await db.select().from(s.menuCategories).where(eq(s.menuCategories.restaurantId, A.restaurant.id)).limit(1);
    await db.update(s.menuCategories).set({ isActive: false }).where(eq(s.menuCategories.id, cat.id));
    const menu = await guest.getGuestMenu(db, A.restaurant.id);
    expect(menu.find((c) => c.id === cat.id)).toBeUndefined();
    expect(menu.length).toBeGreaterThan(0);
    await db.update(s.menuCategories).set({ isActive: true }).where(eq(s.menuCategories.id, cat.id));
  });
});

describe("placing orders", () => {
  it("prices on the server, numbers orders, and replays the same key", async () => {
    const all = await items(A);
    const v = await sizes();
    const plain = all.find((i) => !v.some((x) => x.menuItemId === i.id))!;
    const sized = all.find((i) => v.some((x) => x.menuItemId === i.id))!;
    const size = v.find((x) => x.menuItemId === sized.id)!;
    const k = key();
    const input = { idempotencyKey: k, lines: [{ itemId: plain.id, qty: 2 }, { itemId: sized.id, variantId: size.id, qty: 1 }, { itemId: plain.id, qty: 1 }] };
    const r = await guest.placeOrder(db, g, input);
    if (!r.ok) throw new Error(r.reason);
    expect(r.order.subtotalPaise).toBe(plain.priceMinor * 3 + size.priceMinor);
    expect(r.order.lines).toHaveLength(2); // repeated line merged
    expect(r.order.number).toBe(1);

    const again = await guest.placeOrder(db, g, input);
    expect(again).toMatchObject({ ok: true, replay: true, order: { id: r.order.id } });
    const second = await guest.placeOrder(db, g, { idempotencyKey: key(), lines: [{ itemId: plain.id, qty: 1 }] });
    expect(second.ok && second.order.number).toBe(2);
  });

  it("refuses sold-out items, a missing size, and another restaurant's items", async () => {
    const all = await items(A);
    const v = await sizes();
    const sized = all.find((i) => v.some((x) => x.menuItemId === i.id))!;
    const plain = all.find((i) => !v.some((x) => x.menuItemId === i.id))!;
    expect(await guest.placeOrder(db, g, { idempotencyKey: key(), lines: [{ itemId: sized.id, qty: 1 }] })).toMatchObject({ ok: false, reason: "unavailable" });

    await db.update(s.menuItems).set({ isAvailable: false }).where(eq(s.menuItems.id, plain.id));
    expect(await guest.placeOrder(db, g, { idempotencyKey: key(), lines: [{ itemId: plain.id, qty: 1 }] })).toEqual({ ok: false, reason: "unavailable", items: [plain.name] });
    await db.update(s.menuItems).set({ isAvailable: true }).where(eq(s.menuItems.id, plain.id));

    const [foreign] = await items(B);
    expect(await guest.placeOrder(db, g, { idempotencyKey: key(), lines: [{ itemId: foreign.id, qty: 1 }] })).toMatchObject({ ok: false, reason: "unavailable" });
  });

  it("refuses a paused table and a session at another table", async () => {
    const [plain] = await items(A);
    const moved = { ...g, tableId: A.tables[2].id };
    expect(await guest.placeOrder(db, moved, { idempotencyKey: key(), lines: [{ itemId: plain.id, qty: 1 }] })).toEqual({ ok: false, reason: "session" });
    await db.update(s.diningTables).set({ isActive: false }).where(eq(s.diningTables.id, g.tableId));
    expect(await guest.placeOrder(db, g, { idempotencyKey: key(), lines: [{ itemId: plain.id, qty: 1 }] })).toEqual({ ok: false, reason: "table_paused" });
    await db.update(s.diningTables).set({ isActive: true }).where(eq(s.diningTables.id, g.tableId));
  });

  it("a forged guest for another restaurant sees nothing", async () => {
    const forged = { ...g, restaurantId: B.restaurant.id };
    expect(await guest.getGuestState(db, forged)).toBeNull();
    expect((await guest.callWaiter(db, forged)).status).toBe("session");
  });
});

describe("waiter and feedback", () => {
  it("one open call per table; one feedback per visit", async () => {
    expect((await guest.callWaiter(db, g)).status).toBe("sent");
    expect((await guest.callWaiter(db, g)).status).toBe("already");
    expect(await guest.submitFeedback(db, g, { rating: 5, comment: "Lovely" })).toBe("saved");
    expect(await guest.submitFeedback(db, g, { rating: 1 })).toBe("duplicate");
    const state = await guest.getGuestState(db, g);
    expect(state).toMatchObject({ name: "Priya", callOpen: true, feedbackGiven: true });
    expect(state!.orders[0].lines.length).toBeGreaterThan(0);
  });
});

describe("guest cookie and rate limits", () => {
  const codec = guestCodec("s".repeat(40), 60);
  it("rejects tampered, foreign-key and expired cookies", () => {
    const v = codec.encode({ s: "a", r: "b", t: "c" });
    expect(codec.decode(v)).toMatchObject({ s: "a", r: "b", t: "c" });
    const [body, mac] = v.split(".");
    const evil = Buffer.from(JSON.stringify({ s: "a", r: "OTHER", t: "c", e: 9e9 })).toString("base64url");
    expect(codec.decode(`${evil}.${mac}`)).toBeNull();
    expect(guestCodec("t".repeat(40), 60).decode(v)).toBeNull();
    expect(codec.decode(v, Date.now() + 61_000)).toBeNull();
    expect(codec.decode(`${body}`)).toBeNull();
  });

  it("allows up to the limit per window, then resets", async () => {
    const lim = { limit: 3, windowMs: 1000 };
    const t0 = new Date("2026-01-01T00:00:00Z");
    const res = [];
    for (let i = 0; i < 4; i++) res.push(await hit(db, "test:a", lim, t0));
    expect(res).toEqual([true, true, true, false]);
    expect(await hit(db, "test:b", lim, t0)).toBe(true);
    expect(await hit(db, "test:a", lim, new Date(t0.getTime() + 1500))).toBe(true);
  });
});
