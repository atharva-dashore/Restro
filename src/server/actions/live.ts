"use server";

import { z } from "zod";
import { systemDb } from "@/db/client";
import { moveOrdersSchema } from "@/lib/validation/live";
import { announce, announceReload, liveSnapshot, type LiveSnapshot } from "@/server/live/hub";
import * as live from "@/server/services/live";
import { authorize } from "@/server/session";

/** Live board actions, open to every staff role. Each writes, announces the change to everyone, and returns the board. */

export type LiveResponse = { ok: boolean; message?: string; live?: LiveSnapshot };

const PROBLEM = {
  changed: "Someone else already updated this.",
  not_allowed: "That order can’t be changed that way.",
  new_orders: "A new order just came in from this table. Accept or cancel it first.",
};
const DENIED: LiveResponse = { ok: false, message: "You can’t change orders here." };

async function run(slug: string, change: (a: { restaurantId: string; userId: string }) => Promise<live.LiveResult>): Promise<LiveResponse> {
  const ctx = await authorize(slug, "orders.handle");
  if (!ctx) return DENIED;
  const id = ctx.restaurant.id;
  const r = await change({ restaurantId: id, userId: ctx.user.id });
  if (r.ok) await announce(id, r.change);
  else if (r.problem !== "not_allowed") await announceReload(id); // this screen was behind: make sure nobody else is
  return { ok: r.ok, live: await liveSnapshot(id), message: r.ok ? undefined : PROBLEM[r.problem] };
}

export async function moveOrdersAction(slug: string, raw: unknown): Promise<LiveResponse> {
  const p = moveOrdersSchema.safeParse(raw);
  return p.success ? run(slug, (a) => live.moveOrders(systemDb, a, [...new Set(p.data.orderIds)], p.data.from, p.data.to)) : DENIED;
}

export async function answerCallAction(slug: string, callId: unknown): Promise<LiveResponse> {
  const p = z.uuid().safeParse(callId);
  return p.success ? run(slug, (a) => live.answerCall(systemDb, a, p.data)) : DENIED;
}

export async function closeTableAction(slug: string, tableId: unknown): Promise<LiveResponse> {
  const p = z.uuid().safeParse(tableId);
  return p.success ? run(slug, (a) => live.closeTable(systemDb, a, p.data)) : DENIED;
}
