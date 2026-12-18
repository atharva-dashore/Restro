"use server";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { systemDb } from "@/db/client";
import { feedbackSchema, guestNameSchema, placeOrderSchema } from "@/lib/validation/guest";
import { fieldErrors, type FormState } from "@/lib/validation/restaurant";
import { clientIp, guestFor, tableByToken } from "@/server/guest-context";
import { GUEST_COOKIE, guestClaims, guestCookieOptions } from "@/server/guest-cookie";
import { announce } from "@/server/live/hub";
import { sectionChanged, tableGotOrder } from "@/server/live/sections";
import { hit, LIMITS, type Limit } from "@/server/rate-limit";
import * as guest from "@/server/services/guest";

/**
 * Guest Server Actions. No account: identity is the signed visit cookie, checked
 * against the QR token on every call. All public, so all rate-limited.
 */

const SLOW_DOWN = "Too many tries. Please wait a minute and try again.";
const ENDED = "Your visit has ended. Scan the QR code on your table again.";

const allowed = async (...checks: [key: string, limit: Limit][]) => (await Promise.all(checks.map(([key, limit]) => hit(systemDb, key, limit)))).every(Boolean);

export async function startVisitAction(slug: string, token: string, _prev: FormState, fd: FormData): Promise<FormState> {
  const values = { name: String(fd.get("name") ?? "") };
  const parsed = guestNameSchema.safeParse(values);
  if (!parsed.success) return { errors: fieldErrors(parsed.error), values };
  const ctx = await tableByToken(token);
  if (!ctx || ctx.restaurant.slug !== slug) return { message: "This QR code isn’t working. Please ask a staff member.", values };
  if (!ctx.restaurant.active || !ctx.table.active) return { message: "This table isn’t taking orders right now. Please ask a staff member.", values };
  if (!(await allowed([`start:${await clientIp()}`, LIMITS.startSession], [`start-table:${ctx.table.id}`, LIMITS.tableSessions]))) return { message: SLOW_DOWN, values };

  const sessionId = await guest.startGuestSession(systemDb, ctx.restaurant.id, ctx.table.id, parsed.data.name);
  await announce(ctx.restaurant.id, {
    visits: [{ id: sessionId, tableId: ctx.table.id, table: ctx.table.label, sort: ctx.table.sort, guest: parsed.data.name, startedAt: Date.now(), ended: false }],
  });
  (await cookies()).set(GUEST_COOKIE, guestClaims.encode({ s: sessionId, r: ctx.restaurant.id, t: ctx.table.id }), guestCookieOptions);
  redirect(`/r/${slug}/t/${token}`);
}

export type PlaceOrderResponse =
  | { ok: true; order: guest.GuestOrder }
  | { ok: false; message: string; unavailable?: string[]; ended?: boolean };

export async function placeOrderAction(slug: string, token: string, raw: unknown): Promise<PlaceOrderResponse> {
  const at = await guestFor(slug, token);
  if (!at) return { ok: false, message: ENDED, ended: true };
  const parsed = placeOrderSchema.safeParse(raw);
  if (!parsed.success) return { ok: false, message: "Something in your order didn’t look right. Please try again." };
  if (!(await allowed([`order:${at.guest.sessionId}`, LIMITS.order], [`order-table:${at.guest.tableId}`, LIMITS.tableOrders]))) return { ok: false, message: SLOW_DOWN };

  const r = await guest.placeOrder(systemDb, at.guest, parsed.data);
  if (r.ok) {
    if (r.live) await Promise.all([announce(at.guest.restaurantId, { orders: [r.live] }), tableGotOrder(at.guest.restaurantId, at.guest.tableId)]);
    return { ok: true, order: r.order };
  }
  if (r.reason === "unavailable")
    return { ok: false, unavailable: r.items, message: `${r.items.join(", ")} ${r.items.length > 1 ? "aren’t" : "isn’t"} available right now. Remove ${r.items.length > 1 ? "them" : "it"} and send again.` };
  if (r.reason === "table_paused") return { ok: false, message: "This table isn’t taking orders right now. Please ask a staff member." };
  return { ok: false, message: ENDED, ended: true };
}

export async function callWaiterAction(slug: string, token: string): Promise<{ ok: boolean; message?: string }> {
  const at = await guestFor(slug, token);
  if (!at) return { ok: false, message: ENDED };
  if (!(await hit(systemDb, `call:${at.guest.sessionId}`, LIMITS.call))) return { ok: false, message: SLOW_DOWN };
  const r = await guest.callWaiter(systemDb, at.guest);
  if (r.call) await announce(at.guest.restaurantId, { calls: [r.call] });
  return r.status === "session" ? { ok: false, message: ENDED } : { ok: true };
}

export async function feedbackAction(slug: string, token: string, raw: unknown): Promise<{ ok: boolean; message?: string }> {
  const at = await guestFor(slug, token);
  if (!at) return { ok: false, message: ENDED };
  const parsed = feedbackSchema.safeParse(raw);
  if (!parsed.success) return { ok: false, message: "Pick a rating from 1 to 5." };
  if (!(await hit(systemDb, `feedback:${at.guest.sessionId}`, LIMITS.feedback))) return { ok: false, message: SLOW_DOWN };
  const r = await guest.submitFeedback(systemDb, at.guest, parsed.data);
  if (r === "session") return { ok: false, message: ENDED };
  if (r === "saved") await sectionChanged("feedback", at.guest.restaurantId);
  return { ok: true };
}
