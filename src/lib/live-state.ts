import type { OrderStatus } from "@/components/ui/status-track";
import { isLive, stageOf, type Stage } from "./orders";

/**
 * One restaurant's live service as plain data: who is seated, what they ordered,
 * who is calling. Pure (no I/O), so it can be loaded from the database once and then
 * kept current by applying the same changes everywhere (ADR-018).
 *
 * Every order and call carries `rev` (its database `updated_at`, always increasing).
 * Changes may arrive twice or out of order; an older `rev` never wins.
 */

export type TicketLine = { name: string; variant: string | null; qty: number };
export type CallStatus = "open" | "acknowledged" | "resolved";

export type LiveVisit = { id: string; tableId: string; table: string; sort: number; guest: string; startedAt: number; ended: boolean };
export type LiveOrder = { id: string; rev: number; visitId: string; number: number; status: OrderStatus; note: string | null; totalPaise: number; placedAt: number; lines: TicketLine[] };
export type LiveCall = { id: string; rev: number; type: string; status: CallStatus; tableId: string; visitId: string | null; at: number };

export type LiveTable = { id: string; label: string; sort: number };

/** `tables`: every table in use, free ones too. Editing tables reloads the state, so no change carries them. */
export type LiveState = { tables: LiveTable[]; visits: Map<string, LiveVisit>; orders: Map<string, LiveOrder>; calls: Map<string, LiveCall> };

/** What one committed database change did. JSON-safe: also sent between servers. */
export type Change = {
  visits?: LiveVisit[];
  orders?: LiveOrder[];
  moves?: { id: string; rev: number; status: OrderStatus }[];
  calls?: LiveCall[];
  callMoves?: { id: string; rev: number; status: CallStatus }[];
  ended?: string[];
};

/** Applies a change in place. False = it refers to something this copy has never seen: reload from the database. */
export function applyChange(s: LiveState, c: Change): boolean {
  let complete = true;
  for (const v of c.visits ?? []) s.visits.set(v.id, { ...v, ended: v.ended || (s.visits.get(v.id)?.ended ?? false) });
  for (const o of c.orders ?? []) {
    if ((s.orders.get(o.id)?.rev ?? -1) <= o.rev) s.orders.set(o.id, o);
    if (!s.visits.has(o.visitId)) complete = false;
  }
  for (const m of c.moves ?? []) {
    const o = s.orders.get(m.id);
    if (!o) complete = false;
    else if (o.rev <= m.rev) s.orders.set(m.id, { ...o, rev: m.rev, status: m.status });
  }
  for (const k of c.calls ?? []) {
    if ((s.calls.get(k.id)?.rev ?? -1) <= k.rev) s.calls.set(k.id, k);
    if (k.visitId && !s.visits.has(k.visitId)) complete = false;
  }
  for (const m of c.callMoves ?? []) {
    const k = s.calls.get(m.id);
    if (!k) complete &&= m.status === "resolved";
    else if (k.rev <= m.rev) s.calls.set(m.id, { ...k, rev: m.rev, status: m.status });
  }
  for (const id of c.ended ?? []) {
    const v = s.visits.get(id);
    if (v) s.visits.set(id, { ...v, ended: true });
  }
  return complete;
}

/** The visits whose guests should hear about a change. A call belongs to the whole table. */
export function visitsTouched(s: LiveState, c: Change): Set<string> {
  const out = new Set<string>(c.ended);
  for (const { id } of [...(c.orders ?? []), ...(c.moves ?? [])]) {
    const o = s.orders.get(id);
    if (o) out.add(o.visitId);
  }
  const tables = new Set([...(c.calls ?? []), ...(c.callMoves ?? [])].map(({ id }) => s.calls.get(id)?.tableId));
  if (tables.size) for (const v of s.visits.values()) if (!v.ended && tables.has(v.tableId)) out.add(v.id);
  return out;
}

/* ------------------------------------------------------------ what people see */

export type BoardOrder = { id: string; number: number; status: Stage; note: string | null; tableId: string; table: string; guest: string; totalPaise: number; placedAt: number; lines: TicketLine[] };
export type BoardCall = { id: string; type: string; tableId: string; table: string; guest: string | null; at: number };
/** `since`: when the first guest sat down; null when the table is free. */
export type BoardTable = { id: string; label: string; since: number | null; guests: string[]; totalPaise: number };
/** `orders`: everything in progress, plus what was already served to guests who are still here. */
export type Board = { orders: BoardOrder[]; calls: BoardCall[]; tables: BoardTable[] };

const byName = (a: TicketLine, b: TicketLine) => a.name.localeCompare(b.name) || (a.variant ?? "").localeCompare(b.variant ?? "");

/** The staff board. `seatedSince`: visits older than this have no valid cookie left. */
export function viewBoard(s: LiveState, seatedSince: number): Board {
  const tables = new Map<string, BoardTable & { sort: number }>(s.tables.map((t) => [t.id, { ...t, since: null, guests: [], totalPaise: 0 }]));
  const tableOf = (v: LiveVisit) => {
    // A paused table isn't in `s.tables`, but people may still be sitting there.
    const t = tables.get(v.tableId) ?? { id: v.tableId, label: v.table, sort: v.sort, since: null, guests: [], totalPaise: 0 };
    tables.set(v.tableId, t);
    return t;
  };
  const here = (v: LiveVisit) => !v.ended && v.startedAt > seatedSince;
  for (const v of [...s.visits.values()].filter(here).sort((a, b) => a.startedAt - b.startedAt)) {
    const t = tableOf(v);
    t.since ??= v.startedAt;
    t.guests.push(v.guest);
  }

  const orders: BoardOrder[] = [];
  for (const o of s.orders.values()) {
    const v = s.visits.get(o.visitId);
    if (!v || o.status === "cancelled" || !(isLive(o.status) || here(v))) continue;
    const t = tableOf(v);
    t.since ??= v.startedAt;
    t.totalPaise += o.totalPaise;
    orders.push({ id: o.id, number: o.number, status: stageOf(o.status), note: o.note, tableId: v.tableId, table: v.table, guest: v.guest, totalPaise: o.totalPaise, placedAt: o.placedAt, lines: o.lines.toSorted(byName) });
  }

  const calls: BoardCall[] = [];
  for (const c of s.calls.values()) {
    if (c.status === "resolved") continue;
    const v = c.visitId ? s.visits.get(c.visitId) : undefined;
    calls.push({ id: c.id, type: c.type, tableId: c.tableId, table: v?.table ?? tables.get(c.tableId)?.label ?? "Table", guest: v?.guest ?? null, at: c.at });
  }
  return {
    orders: orders.sort((a, b) => a.placedAt - b.placedAt || a.number - b.number),
    calls: calls.sort((a, b) => a.at - b.at),
    tables: [...tables.values()].sort((a, b) => a.sort - b.sort || a.label.localeCompare(b.label, "en", { numeric: true })).map((t) => ({ id: t.id, label: t.label, since: t.since, guests: t.guests, totalPaise: t.totalPaise })),
  };
}

export type VisitView = { ended: boolean; orders: { id: string; status: OrderStatus }[]; callOpen: boolean };

/** What one guest's phone needs: their order statuses and whether a call from their table is open. */
export function viewVisit(s: LiveState, visitId: string): VisitView {
  const v = s.visits.get(visitId);
  if (!v || v.ended) return { ended: true, orders: [], callOpen: false };
  return {
    ended: false,
    orders: [...s.orders.values()].filter((o) => o.visitId === visitId).map((o) => ({ id: o.id, status: o.status })),
    callOpen: [...s.calls.values()].some((c) => c.tableId === v.tableId && c.type === "waiter" && c.status !== "resolved"),
  };
}
