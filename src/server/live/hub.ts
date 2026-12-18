import "server-only";
import { randomUUID } from "node:crypto";
import type { Server } from "socket.io";
import { systemDb } from "@/db/client";
import { GUEST_TTL_S } from "@/lib/guest-claims";
import { applyChange, viewBoard, viewVisit, visitsTouched, type Board, type Change, type LiveState, type VisitView } from "@/lib/live-state";
import { loadLiveState } from "@/server/services/live";
import type { LiveBus } from "./bus";

/**
 * The live hub (ADR-018). Each restaurant's board is read from the database once,
 * kept in this process's memory, updated by the changes our own writes produce, and
 * pushed to sockets. Reading the board therefore costs no database query.
 *
 * The database stays the source of truth: changes are announced only after commit,
 * and a restart, a gap or a conflict just reloads.
 */

/** Safety net for writes made outside the app (a script, the SQL console). */
const REFRESH_MS = 10 * 60_000;
const IDLE_MS = 60 * 60_000;

type Entry = { state: LiveState; loadedAt: number; seq: number };
type Hub = {
  /** Identifies this process; `seq` values are only comparable within one `origin`. */
  origin: string;
  seq: number;
  boards: Map<string, Entry>;
  loading: Map<string, { done: Promise<Entry>; missed: Change[] }>;
  pushing: Set<string>;
  /** Rooms whose people lost access in the last minute, for sockets that were just being let in. */
  dropped: Map<string, number>;
  io: Server | null;
  bus: LiveBus | null;
};
// Server Actions, route handlers and instrumentation are bundled separately: share one hub per process.
const store = globalThis as unknown as { __restroHub?: Hub };
export const hub: Hub = (store.__restroHub ??= { origin: randomUUID(), seq: 0, boards: new Map(), loading: new Map(), pushing: new Set(), dropped: new Map(), io: null, bus: null });

export const rooms = {
  staff: (restaurantId: string) => `staff:${restaurantId}`,
  member: (restaurantId: string, userId: string) => `member:${restaurantId}:${userId}`,
  visit: (visitId: string) => `visit:${visitId}`,
  /** Every guest phone of a restaurant, for menu changes. */
  guests: (restaurantId: string) => `guests:${restaurantId}`,
  session: (sessionId: string) => `session:${sessionId}`,
};
export const roomSize = (room: string) => hub.io?.of("/").adapter.rooms.get(room)?.size ?? 0;

/** Reads the restaurant once, however many ask at the same time. Changes that land meanwhile are replayed on top. */
function load(restaurantId: string): Promise<Entry> {
  const running = hub.loading.get(restaurantId);
  if (running) return running.done;
  const missed: Change[] = [];
  const done = loadLiveState(systemDb, restaurantId)
    .then((state) => {
      for (const c of missed) applyChange(state, c);
      const entry = { state, loadedAt: Date.now(), seq: ++hub.seq };
      hub.boards.set(restaurantId, entry);
      for (const [id, e] of hub.boards) if (entry.loadedAt - e.loadedAt > IDLE_MS && !roomSize(rooms.staff(id))) hub.boards.delete(id);
      return entry;
    })
    .finally(() => hub.loading.delete(restaurantId));
  hub.loading.set(restaurantId, { done, missed });
  return done;
}

async function current(restaurantId: string): Promise<Entry> {
  const e = hub.boards.get(restaurantId);
  return e && Date.now() - e.loadedAt < REFRESH_MS ? e : load(restaurantId);
}

/* --------------------------------------------------------------- reading */

/** `now` corrects wrong device clocks. `origin` + `seq` let a screen ignore an older board. */
export type LiveSnapshot = { board: Board; now: number; origin: string; seq: number };

const snapshotOf = (e: Entry): LiveSnapshot => {
  const now = Date.now();
  return { board: viewBoard(e.state, now - GUEST_TTL_S * 1000), now, origin: hub.origin, seq: e.seq };
};
export const liveSnapshot = async (restaurantId: string) => snapshotOf(await current(restaurantId));

export async function visitSnapshot(restaurantId: string, visitId: string): Promise<VisitView> {
  const e = await current(restaurantId);
  // Unknown here: it may have started on another server (also during a deploy, when two run
  // for a moment), so look again before saying goodbye. At most every 2 s, because ended
  // visits are unknown too and their phones may still ask.
  const reread = !e.state.visits.has(visitId) && Date.now() - e.loadedAt > 2000;
  return viewVisit(reread ? (await load(restaurantId)).state : e.state, visitId);
}

/* -------------------------------------------------------------- pushing */

/** Sends the board to the restaurant's screens. Several changes in the same moment go out as one. */
function pushBoard(restaurantId: string) {
  if (!hub.io || hub.pushing.has(restaurantId) || !roomSize(rooms.staff(restaurantId))) return;
  hub.pushing.add(restaurantId);
  setTimeout(() => {
    hub.pushing.delete(restaurantId);
    const e = hub.boards.get(restaurantId);
    if (e) hub.io?.to(rooms.staff(restaurantId)).emit("board", snapshotOf(e));
  }, 20);
}

function pushVisits(state: LiveState, ids: Iterable<string>) {
  for (const id of ids) if (roomSize(rooms.visit(id))) hub.io?.to(rooms.visit(id)).emit("visit", viewVisit(state, id));
}

/** Applies a change to this process's copy and tells the people connected here. */
export async function receive(restaurantId: string, change: Change) {
  hub.loading.get(restaurantId)?.missed.push(change);
  let e = hub.boards.get(restaurantId);
  if (!e) return; // nobody has asked for this board here; the next reader loads it fresh
  if (applyChange(e.state, change)) e.seq = ++hub.seq;
  else e = await load(restaurantId);
  pushBoard(restaurantId);
  pushVisits(e.state, visitsTouched(e.state, change));
}

/** Drops this process's copy, re-reads it if anyone is watching, and sends it out. */
export async function reloadHere(restaurantId: string) {
  await hub.loading.get(restaurantId)?.done.catch(() => {}); // that read may be from before the change
  hub.boards.delete(restaurantId);
  if (roomSize(rooms.staff(restaurantId))) {
    await load(restaurantId);
    pushBoard(restaurantId);
  }
}

function drop(room: string) {
  const now = Date.now();
  for (const [r, at] of hub.dropped) if (now - at > 60_000) hub.dropped.delete(r);
  hub.dropped.set(room, now);
  hub.io?.in(room).disconnectSockets(true);
}
export const droppedSince = (room: string, at: number) => (hub.dropped.get(room) ?? 0) >= at;

/** Signs a person's sockets out: they left the team, or their role changed. */
export const dropMemberHere = (restaurantId: string, userId: string) => drop(rooms.member(restaurantId, userId));

/** Closes the sockets of one sign-in. */
export const dropSessionHere = (sessionId: string) => drop(rooms.session(sessionId));
export function dropSession(sessionId: string) {
  hub.bus?.send({ kind: "signout", sessionId });
  dropSessionHere(sessionId);
}

/* ----------------------------------------------- called after a database commit */

/** Live updates must never turn a saved order into an error, so failures are logged and repaired by a reload. */
async function tell(restaurantId: string, here: () => Promise<void> | void, message: Parameters<LiveBus["send"]>[0]) {
  hub.bus?.send(message);
  try {
    await here();
  } catch (err) {
    console.error("live update failed; board will reload", err);
    hub.boards.delete(restaurantId);
  }
}
export const announce = (restaurantId: string, change: Change) => tell(restaurantId, () => receive(restaurantId, change), { kind: "change", restaurantId, change });
export const announceReload = (restaurantId: string) => tell(restaurantId, () => reloadHere(restaurantId), { kind: "reload", restaurantId });
export const dropMember = (restaurantId: string, userId: string) => tell(restaurantId, () => dropMemberHere(restaurantId, userId), { kind: "drop", restaurantId, userId });
