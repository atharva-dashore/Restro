import "server-only";
import { and, desc, eq, inArray, isNull, ne, sql } from "drizzle-orm";
import {
  diningTables,
  feedback,
  guestSessions,
  menuCategories,
  menuItems,
  menuItemVariants,
  orderItems,
  orders,
  restaurants,
  serviceRequests,
} from "@/db/schema";
import { runInTenant, type AnyDatabase, type TenantTx } from "@/db/tenant";
import type { OrderStatus } from "@/components/ui/status-track";
import type { LiveCall, LiveOrder } from "@/lib/live-state";
import type { Diet } from "@/components/ui/diet-mark";
import { MAX_LINE_QTY } from "@/lib/orders";
import type { PlaceOrderInput } from "@/lib/validation/guest";

/* ------------------------------------------------------------------ QR */

export type TableContext = {
  restaurant: { id: string; slug: string; name: string; locality: string | null; accentColor: string | null; active: boolean };
  table: { id: string; label: string; sort: number; active: boolean };
};

/**
 * QR token → restaurant + table. The one guest read that runs before a tenant is
 * known, so it uses the owner connection (ADR-003), keyed by an unguessable token.
 */
export async function resolveTable(db: AnyDatabase, token: string): Promise<TableContext | null> {
  if (!/^[A-Za-z0-9_-]{16,64}$/.test(token)) return null;
  const [row] = await db
    .select({
      rid: restaurants.id,
      slug: restaurants.slug,
      name: restaurants.name,
      locality: restaurants.locality,
      accentColor: restaurants.accentColor,
      status: restaurants.status,
      tid: diningTables.id,
      label: diningTables.label,
      sort: diningTables.sortOrder,
      tableActive: diningTables.isActive,
    })
    .from(diningTables)
    .innerJoin(restaurants, eq(restaurants.id, diningTables.restaurantId))
    .where(eq(diningTables.qrToken, token))
    .limit(1);
  if (!row) return null;
  return {
    restaurant: { id: row.rid, slug: row.slug, name: row.name, locality: row.locality, accentColor: row.accentColor, active: row.status === "active" },
    table: { id: row.tid, label: row.label, sort: row.sort, active: row.tableActive },
  };
}

/* ---------------------------------------------------------------- menu */

export type GuestItem = {
  id: string;
  name: string;
  description: string | null;
  diet: Diet | null;
  pricePaise: number;
  available: boolean;
  variants: { id: string; name: string; pricePaise: number }[];
};
export type GuestCategory = { id: string; name: string; items: GuestItem[] };

/** The guest menu: visible categories that have items, in the owner's order. */
export async function getGuestMenu(db: AnyDatabase, restaurantId: string): Promise<GuestCategory[]> {
  return runInTenant(db, restaurantId, async (tx) => {
    const [cats, items, variants] = await Promise.all([
      tx.select({ id: menuCategories.id, name: menuCategories.name }).from(menuCategories).where(eq(menuCategories.isActive, true)).orderBy(menuCategories.sortOrder, menuCategories.createdAt),
      tx.select().from(menuItems).orderBy(menuItems.sortOrder, menuItems.createdAt),
      tx.select().from(menuItemVariants).orderBy(menuItemVariants.sortOrder),
    ]);
    const vByItem = Map.groupBy(variants, (v) => v.menuItemId);
    const iByCat = Map.groupBy(items, (i) => i.categoryId);
    return cats
      .map((c) => ({
        id: c.id,
        name: c.name,
        items: (iByCat.get(c.id) ?? []).map((i) => ({
          id: i.id,
          name: i.name,
          description: i.description,
          diet: i.diet,
          pricePaise: i.priceMinor,
          available: i.isAvailable,
          variants: (vByItem.get(i.id) ?? []).map((v) => ({ id: v.id, name: v.name, pricePaise: v.priceMinor })),
        })),
      }))
      .filter((c) => c.items.length > 0);
  });
}

/* ------------------------------------------------------------- session */

export type Guest = { restaurantId: string; tableId: string; sessionId: string };

export async function startGuestSession(db: AnyDatabase, restaurantId: string, tableId: string, name: string) {
  return runInTenant(db, restaurantId, async (tx) => {
    const [s] = await tx.insert(guestSessions).values({ restaurantId, tableId, guestName: name }).returning({ id: guestSessions.id });
    return s.id;
  });
}

/** The visit whether or not it has ended: for saying goodbye and taking feedback. */
const anySession = (tx: TenantTx, g: Guest) =>
  tx
    .select({ name: guestSessions.guestName, endedAt: guestSessions.endedAt })
    .from(guestSessions)
    .where(and(eq(guestSessions.id, g.sessionId), eq(guestSessions.tableId, g.tableId)))
    .limit(1);

const openSession = (tx: TenantTx, g: Guest) =>
  tx
    .select({ id: guestSessions.id, name: guestSessions.guestName })
    .from(guestSessions)
    .where(and(eq(guestSessions.id, g.sessionId), eq(guestSessions.tableId, g.tableId), isNull(guestSessions.endedAt)))
    .limit(1);

export type GuestOrder = {
  id: string;
  number: number;
  status: OrderStatus;
  subtotalPaise: number;
  createdAt: Date;
  lines: { name: string; variant: string | null; qty: number; unitPaise: number }[];
};

async function ordersFor(tx: TenantTx, sessionId: string): Promise<GuestOrder[]> {
  const list = await tx
    .select({ id: orders.id, number: orders.number, status: orders.status, subtotalPaise: orders.subtotalMinor, createdAt: orders.createdAt })
    .from(orders)
    .where(eq(orders.guestSessionId, sessionId))
    .orderBy(desc(orders.createdAt))
    .limit(20);
  if (!list.length) return [];
  const lines = await tx
    .select({ orderId: orderItems.orderId, name: orderItems.nameSnapshot, variant: orderItems.variantSnapshot, qty: orderItems.quantity, unitPaise: orderItems.unitPriceMinor })
    .from(orderItems)
    .where(inArray(orderItems.orderId, list.map((o) => o.id)));
  const byOrder = Map.groupBy(lines, (l) => l.orderId);
  return list.map((o) => ({ ...o, lines: (byOrder.get(o.id) ?? []).map((l) => ({ name: l.name, variant: l.variant, qty: l.qty, unitPaise: l.unitPaise })) }));
}

export type GuestState = { name: string; ended: boolean; orders: GuestOrder[]; callOpen: boolean; feedbackGiven: boolean };

/**
 * Everything the guest page shows, in one tenant transaction. `ended`: staff closed
 * the table, so the page says goodbye. Null when the cookie names no visit at this table.
 */
export async function getGuestState(db: AnyDatabase, g: Guest): Promise<GuestState | null> {
  return runInTenant(db, g.restaurantId, async (tx) => {
    const [[session], list, calls, fb] = await Promise.all([
      anySession(tx, g),
      ordersFor(tx, g.sessionId),
      tx
        .select({ id: serviceRequests.id })
        .from(serviceRequests)
        .where(and(eq(serviceRequests.tableId, g.tableId), eq(serviceRequests.type, "waiter"), ne(serviceRequests.status, "resolved")))
        .limit(1),
      tx.select({ id: feedback.id }).from(feedback).where(eq(feedback.guestSessionId, g.sessionId)).limit(1),
    ]);
    if (!session) return null;
    return { name: session.name, ended: session.endedAt !== null, orders: list, callOpen: calls.length > 0, feedbackGiven: fb.length > 0 };
  });
}

/* --------------------------------------------------------------- order */

export type PlaceOrderResult =
  /** `live` is set for a new order: what the staff board needs, to be announced after commit. */
  | { ok: true; order: GuestOrder; replay: boolean; live?: LiveOrder }
  | { ok: false; reason: "session" | "table_paused" }
  | { ok: false; reason: "unavailable"; items: string[] };

/**
 * Places an order. Idempotent on `idempotencyKey` (a retried tap or a flaky
 * network returns the same order). Every price comes from the database; items
 * that are sold out, hidden, or from another restaurant are refused.
 */
export async function placeOrder(db: AnyDatabase, g: Guest, input: PlaceOrderInput): Promise<PlaceOrderResult> {
  return runInTenant(db, g.restaurantId, async (tx) => {
    // Row lock: staff can't close the table halfway through an order (services/live.ts closeTable).
    const session = (await openSession(tx, g).for("update"))[0];
    if (!session) return { ok: false, reason: "session" };

    const replay = async (): Promise<PlaceOrderResult | null> => {
      const [o] = await tx.select({ id: orders.id }).from(orders).where(eq(orders.idempotencyKey, input.idempotencyKey)).limit(1);
      if (!o) return null;
      const all = await ordersFor(tx, g.sessionId);
      const order = all.find((x) => x.id === o.id);
      return order ? { ok: true, order, replay: true } : { ok: false, reason: "session" };
    };
    // Merge repeated lines (same item + size).
    const merged = new Map<string, { itemId: string; variantId: string | null; qty: number }>();
    for (const l of input.lines) {
      const k = `${l.itemId}:${l.variantId ?? ""}`;
      const prev = merged.get(k);
      merged.set(k, { itemId: l.itemId, variantId: l.variantId ?? null, qty: Math.min(MAX_LINE_QTY, (prev?.qty ?? 0) + l.qty) });
    }
    const wanted = [...merged.values()];
    const itemIds = [...new Set(wanted.map((l) => l.itemId))];

    // Sent together: one round trip for all four reads.
    const [earlier, tables, items, variants] = await Promise.all([
      replay(),
      tx.select({ active: diningTables.isActive }).from(diningTables).where(eq(diningTables.id, g.tableId)),
      tx
        .select({ id: menuItems.id, name: menuItems.name, price: menuItems.priceMinor, available: menuItems.isAvailable, catActive: menuCategories.isActive })
        .from(menuItems)
        .innerJoin(menuCategories, eq(menuCategories.id, menuItems.categoryId))
        .where(inArray(menuItems.id, itemIds)),
      tx.select().from(menuItemVariants).where(inArray(menuItemVariants.menuItemId, itemIds)),
    ]);
    if (earlier) return earlier;
    if (!tables[0]?.active) return { ok: false, reason: "table_paused" };

    const itemById = new Map(items.map((i) => [i.id, i]));
    const vByItem = Map.groupBy(variants, (v) => v.menuItemId);
    const bad: string[] = [];
    const priced = wanted.flatMap((l) => {
      const item = itemById.get(l.itemId);
      if (!item || !item.available || !item.catActive) {
        bad.push(item?.name ?? "An item");
        return [];
      }
      const sizes = vByItem.get(item.id) ?? [];
      const size = l.variantId ? sizes.find((v) => v.id === l.variantId) : undefined;
      if (sizes.length ? !size : l.variantId) {
        bad.push(item.name);
        return [];
      }
      return [{ item, size, qty: l.qty, unit: size?.priceMinor ?? item.price }];
    });
    if (bad.length) return { ok: false, reason: "unavailable", items: [...new Set(bad)] };

    const subtotal = priced.reduce((n, l) => n + l.unit * l.qty, 0);
    // Per-restaurant order number. The row lock also serialises a double-submit.
    const [{ number }] = await tx
      .update(restaurants)
      .set({ orderCounter: sql`${restaurants.orderCounter} + 1` })
      .where(eq(restaurants.id, g.restaurantId))
      .returning({ number: restaurants.orderCounter });
    const [created] = await tx
      .insert(orders)
      .values({ restaurantId: g.restaurantId, tableId: g.tableId, guestSessionId: g.sessionId, number, note: input.note || null, subtotalMinor: subtotal, idempotencyKey: input.idempotencyKey })
      .onConflictDoNothing()
      .returning({ id: orders.id, number: orders.number, status: orders.status, createdAt: orders.createdAt, rev: orders.updatedAt });
    if (!created) return (await replay()) ?? { ok: false, reason: "session" };

    await Promise.all([
      tx.insert(orderItems).values(
      priced.map((l) => ({
        restaurantId: g.restaurantId,
        orderId: created.id,
        menuItemId: l.item.id,
        nameSnapshot: l.item.name,
        variantSnapshot: l.size?.name ?? null,
        unitPriceMinor: l.unit,
        quantity: l.qty,
      })),
      ),
      tx.update(guestSessions).set({ lastSeenAt: new Date() }).where(eq(guestSessions.id, g.sessionId)),
    ]);
    const { rev, ...head } = created;
    const lines = priced.map((l) => ({ name: l.item.name, variant: l.size?.name ?? null, qty: l.qty, unitPaise: l.unit }));
    return {
      ok: true,
      replay: false,
      order: { ...head, subtotalPaise: subtotal, lines },
      live: {
        id: head.id,
        number: head.number,
        status: head.status,
        rev: rev.getTime(),
        visitId: g.sessionId,
        note: input.note || null,
        totalPaise: subtotal,
        placedAt: head.createdAt.getTime(),
        lines: lines.map(({ name, variant, qty }) => ({ name, variant, qty })),
      },
    };
  });
}

/* ------------------------------------------------------- waiter + feedback */

/** One open waiter call per table: repeated taps join the existing call. `call` is set when a new one was made. */
export async function callWaiter(db: AnyDatabase, g: Guest): Promise<{ status: "sent" | "already" | "session"; call?: LiveCall }> {
  return runInTenant(db, g.restaurantId, async (tx) => {
    if (!(await openSession(tx, g)).length) return { status: "session" };
    const rows = await tx
      .insert(serviceRequests)
      .values({ restaurantId: g.restaurantId, tableId: g.tableId, guestSessionId: g.sessionId, type: "waiter" })
      .onConflictDoNothing()
      .returning({ id: serviceRequests.id, at: serviceRequests.createdAt, rev: serviceRequests.updatedAt });
    if (!rows.length) return { status: "already" };
    const [{ id, at, rev }] = rows;
    return { status: "sent", call: { id, at: at.getTime(), rev: rev.getTime(), type: "waiter", status: "open", tableId: g.tableId, visitId: g.sessionId } };
  });
}

/** One rating per visit. Asked after staff close the table, so an ended visit is fine. */
export async function submitFeedback(db: AnyDatabase, g: Guest, input: { rating: number; comment?: string }): Promise<"saved" | "duplicate" | "session"> {
  return runInTenant(db, g.restaurantId, async (tx) => {
    if (!(await anySession(tx, g)).length) return "session";
    const rows = await tx
      .insert(feedback)
      .values({ restaurantId: g.restaurantId, guestSessionId: g.sessionId, rating: input.rating, comment: input.comment || null })
      .onConflictDoNothing()
      .returning({ id: feedback.id });
    return rows.length ? "saved" : "duplicate";
  });
}
