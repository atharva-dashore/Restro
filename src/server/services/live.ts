import "server-only";
import { and, avg, count, desc, eq, gt, inArray, isNull, ne, or, sql } from "drizzle-orm";
import type { PgColumn } from "drizzle-orm/pg-core";
import { diningTables, feedback, guestSessions, orderItems, orders, serviceRequests } from "@/db/schema";
import { runInTenant, type AnyDatabase } from "@/db/tenant";
import { GUEST_TTL_S } from "@/lib/guest-claims";
import type { Change, LiveState, TicketLine } from "@/lib/live-state";
import { canMove, KITCHEN_STATUSES, LIVE_STATUSES, statusesIn, type Stage } from "@/lib/orders";
import { audit } from "@/server/audit";

/**
 * Service while guests are in: the one read that fills the live state, and the writes
 * that change it. A write returns the `change` it made; the caller announces it after
 * commit (src/server/live/hub.ts), so no write needs to re-read the board.
 */

type Actor = { restaurantId: string; userId: string };

// Lines come with the order: one query, one round trip.
const lines = sql<TicketLine[]>`(
  select coalesce(json_agg(json_build_object('name', ${orderItems.nameSnapshot}, 'variant', ${orderItems.variantSnapshot}, 'qty', ${orderItems.quantity}) order by ${orderItems.nameSnapshot}), '[]'::json)
  from ${orderItems} where ${orderItems.orderId} = ${orders.id}
)`;

/** Database clock, and always later than the row's last change: `rev` can't go backwards or tie. */
const nextRev = (updatedAt: PgColumn) => sql`greatest(now(), ${updatedAt} + interval '1 millisecond')`;

/** Every table in use, seated guests with all their orders, every unfinished order, every open call. */
export async function loadLiveState(db: AnyDatabase, restaurantId: string): Promise<LiveState> {
  const since = new Date(Date.now() - GUEST_TTL_S * 1000); // older visits have no valid cookie left
  const seated = and(isNull(guestSessions.endedAt), gt(guestSessions.startedAt, since));
  const visitColumns = {
    id: guestSessions.id,
    tableId: guestSessions.tableId,
    table: diningTables.label,
    sort: diningTables.sortOrder,
    guest: guestSessions.guestName,
    startedAt: guestSessions.startedAt,
    endedAt: guestSessions.endedAt,
  };
  return runInTenant(db, restaurantId, async (tx) => {
    const orderRows = (which: "seated" | "unfinished") =>
      tx
        .select({ id: orders.id, rev: orders.updatedAt, number: orders.number, status: orders.status, note: orders.note, totalPaise: orders.subtotalMinor, placedAt: orders.createdAt, lines, visit: visitColumns })
        .from(orders)
        .innerJoin(guestSessions, eq(guestSessions.id, orders.guestSessionId))
        .innerJoin(diningTables, eq(diningTables.id, orders.tableId))
        .where(and(eq(orders.restaurantId, restaurantId), which === "seated" ? seated : inArray(orders.status, [...LIVE_STATUSES])));
    // Two order reads, not one OR: each uses its own index.
    const [tables, visits, ofSeated, unfinished, calls] = await Promise.all([
      tx.select({ id: diningTables.id, label: diningTables.label, sort: diningTables.sortOrder }).from(diningTables).where(and(eq(diningTables.restaurantId, restaurantId), eq(diningTables.isActive, true))),
      tx.select(visitColumns).from(guestSessions).innerJoin(diningTables, eq(diningTables.id, guestSessions.tableId)).where(and(eq(guestSessions.restaurantId, restaurantId), seated)),
      orderRows("seated"),
      orderRows("unfinished"),
      tx
        .select({ id: serviceRequests.id, rev: serviceRequests.updatedAt, type: serviceRequests.type, status: serviceRequests.status, tableId: serviceRequests.tableId, visitId: serviceRequests.guestSessionId, at: serviceRequests.createdAt, visit: visitColumns })
        .from(serviceRequests)
        .leftJoin(guestSessions, eq(guestSessions.id, serviceRequests.guestSessionId))
        .innerJoin(diningTables, eq(diningTables.id, serviceRequests.tableId))
        .where(and(eq(serviceRequests.restaurantId, restaurantId), or(eq(serviceRequests.status, "open"), eq(serviceRequests.status, "acknowledged")))),
    ]);

    const state: LiveState = { tables, visits: new Map(), orders: new Map(), calls: new Map() };
    const addVisit = ({ endedAt, startedAt, ...v }: (typeof visits)[number]) => state.visits.set(v.id, { ...v, startedAt: startedAt.getTime(), ended: endedAt !== null });
    visits.forEach(addVisit);
    for (const { visit, rev, placedAt, ...o } of [...ofSeated, ...unfinished]) {
      addVisit(visit);
      state.orders.set(o.id, { ...o, visitId: visit.id, rev: rev.getTime(), placedAt: placedAt.getTime() });
    }
    for (const { visit, rev, at, ...c } of calls) {
      if (visit?.id) addVisit(visit as (typeof visits)[number]);
      state.calls.set(c.id, { ...c, rev: rev.getTime(), at: at.getTime() });
    }
    return state;
  });
}

export type LiveResult = { ok: true; change: Change } | { ok: false; problem: "changed" | "not_allowed" | "new_orders" };

/**
 * Moves orders one step, all in one transaction: one order, or everything new at a
 * table. Compare-and-swap on `from`: an order a colleague already moved stays as it
 * is. Repeating a move is a no-op.
 */
export async function moveOrders(db: AnyDatabase, a: Actor, orderIds: string[], from: Stage, to: Stage | "cancelled"): Promise<LiveResult> {
  if (!canMove(from, to)) return { ok: false, problem: "not_allowed" };
  return runInTenant(db, a.restaurantId, async (tx) => {
    const columns = { id: orders.id, number: orders.number, status: orders.status, rev: orders.updatedAt };
    const moved = await tx
      .update(orders)
      .set({ status: to, updatedAt: nextRev(orders.updatedAt) })
      .where(and(inArray(orders.id, orderIds), inArray(orders.status, statusesIn(from))))
      .returning(columns);
    const rest = orderIds.filter((id) => !moved.some((o) => o.id === id));
    const [others] = await Promise.all([
      rest.length ? tx.select(columns).from(orders).where(inArray(orders.id, rest)) : [],
      ...moved.map((o) => audit(tx, { restaurantId: a.restaurantId, actorUserId: a.userId, action: "order.move", entity: "order", entityId: o.id, meta: { number: o.number, from, to } })),
    ]);
    if (others.length < rest.length || others.some((o) => o.status !== to)) return { ok: false, problem: "changed" };
    return { ok: true, change: { moves: [...moved, ...others].map((o) => ({ id: o.id, rev: o.rev.getTime(), status: o.status })) } };
  });
}

/** Someone is going to the table. Already answered by a colleague counts as done. */
export async function answerCall(db: AnyDatabase, a: Actor, callId: string): Promise<LiveResult> {
  return runInTenant(db, a.restaurantId, async (tx) => {
    const rows = await tx
      .update(serviceRequests)
      .set({ status: "resolved", updatedAt: nextRev(serviceRequests.updatedAt), resolvedBy: a.userId, resolvedAt: new Date() })
      .where(and(eq(serviceRequests.id, callId), ne(serviceRequests.status, "resolved")))
      .returning({ id: serviceRequests.id, rev: serviceRequests.updatedAt });
    if (rows.length) await audit(tx, { restaurantId: a.restaurantId, actorUserId: a.userId, action: "request.resolved", entity: "service_request", entityId: callId });
    return { ok: true, change: { callMoves: rows.map((r) => ({ id: r.id, rev: r.rev.getTime(), status: "resolved" as const })) } };
  });
}

/**
 * Guests have left: ends every visit at the table (their phones can no longer order),
 * marks what was in the kitchen as served, and clears its calls. Refused while an
 * order is new: nobody has looked at it yet.
 */
export async function closeTable(db: AnyDatabase, a: Actor, tableId: string): Promise<LiveResult> {
  return runInTenant(db, a.restaurantId, async (tx) => {
    const here = and(eq(guestSessions.tableId, tableId), isNull(guestSessions.endedAt));
    // Waits for an order being placed right now (placeOrder locks its visit too).
    await tx.select({ id: guestSessions.id }).from(guestSessions).where(here).orderBy(guestSessions.id).for("update");
    const fresh = await tx.select({ id: orders.id }).from(orders).where(and(eq(orders.tableId, tableId), eq(orders.status, "placed"))).limit(1);
    if (fresh.length) return { ok: false, problem: "new_orders" };
    const now = new Date();
    const [served, ended, calls] = await Promise.all([
      tx
        .update(orders)
        .set({ status: "served", updatedAt: nextRev(orders.updatedAt) })
        .where(and(eq(orders.tableId, tableId), inArray(orders.status, [...KITCHEN_STATUSES])))
        .returning({ id: orders.id, rev: orders.updatedAt }),
      tx.update(guestSessions).set({ endedAt: now }).where(here).returning({ id: guestSessions.id }),
      tx
        .update(serviceRequests)
        .set({ status: "resolved", resolvedBy: a.userId, resolvedAt: now, updatedAt: nextRev(serviceRequests.updatedAt) })
        .where(and(eq(serviceRequests.tableId, tableId), ne(serviceRequests.status, "resolved")))
        .returning({ id: serviceRequests.id, rev: serviceRequests.updatedAt }),
    ]);
    if (ended.length || served.length)
      await audit(tx, { restaurantId: a.restaurantId, actorUserId: a.userId, action: "table.close", entity: "dining_table", entityId: tableId, meta: { visits: ended.length, served: served.length } });
    return {
      ok: true,
      change: {
        moves: served.map((o) => ({ id: o.id, rev: o.rev.getTime(), status: "served" as const })),
        ended: ended.map((v) => v.id),
        callMoves: calls.map((c) => ({ id: c.id, rev: c.rev.getTime(), status: "resolved" as const })),
      },
    };
  });
}

/* ------------------------------------------------------------------ feedback */

export async function getFeedback(db: AnyDatabase, restaurantId: string) {
  return runInTenant(db, restaurantId, async (tx) => {
    const [[sum], recent] = await Promise.all([
      tx.select({ n: count(), average: avg(feedback.rating).mapWith(Number) }).from(feedback).where(eq(feedback.restaurantId, restaurantId)),
      tx
        .select({ id: feedback.id, rating: feedback.rating, comment: feedback.comment, at: feedback.createdAt, guest: guestSessions.guestName, table: diningTables.label })
        .from(feedback)
        .innerJoin(guestSessions, eq(guestSessions.id, feedback.guestSessionId))
        .innerJoin(diningTables, eq(diningTables.id, guestSessions.tableId))
        .where(eq(feedback.restaurantId, restaurantId))
        .orderBy(desc(feedback.createdAt))
        .limit(50),
    ]);
    return { count: sum.n, average: sum.average, recent };
  });
}
