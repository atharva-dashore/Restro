import "server-only";
import { cacheLife, cacheTag } from "next/cache";
import { cookies, headers } from "next/headers";
import { connection } from "next/server";
import { systemDb } from "@/db/client";
import { bucketOf, IP_HEADER } from "../../server/guard.mjs";
import { getGuestMenu, resolveTable, type Guest, type TableContext } from "@/server/services/guest";
import { GUEST_COOKIE, guestClaims } from "@/server/guest-cookie";
import { menuTag, restaurantTag, tablesTag } from "@/server/tags";

/**
 * Request-side helpers for the guest flow. The two hot reads (QR → table, the
 * menu) are cached across requests and invalidated by the staff actions that
 * change them, so a busy dinner service costs ~1 DB transaction per page view.
 */

export async function tableByToken(token: string): Promise<TableContext | null> {
  "use cache";
  const ctx = await resolveTable(systemDb, token);
  if (ctx) {
    // Pausing, renaming or rotating a table, or editing the restaurant, refreshes this.
    cacheTag(tablesTag(ctx.restaurant.id), restaurantTag(ctx.restaurant.id));
    cacheLife("hours");
  } else {
    cacheLife("minutes");
  }
  return ctx;
}

export async function guestMenu(restaurantId: string) {
  "use cache";
  cacheTag(menuTag(restaurantId));
  cacheLife("days");
  return getGuestMenu(systemDb, restaurantId);
}

/** The visit cookie, if it belongs to this restaurant and table. */
export async function guestAt(ctx: TableContext): Promise<Guest | null> {
  const value = (await cookies()).get(GUEST_COOKIE)?.value;
  await connection(); // expiry check reads the clock: request time only
  const c = guestClaims.decode(value);
  if (!c || c.r !== ctx.restaurant.id || c.t !== ctx.table.id) return null;
  return { restaurantId: c.r, tableId: c.t, sessionId: c.s };
}

/** Table + guest for an action. The slug must match the token's restaurant. */
export async function guestFor(slug: string, token: string) {
  const ctx = await tableByToken(token);
  if (!ctx || ctx.restaurant.slug !== slug) return null;
  const guest = await guestAt(ctx);
  return guest ? { ctx, guest } : null;
}

/** The visitor's address as our own server saw it; X-Forwarded-For can be made up (server/guard.mjs). */
export async function clientIp(): Promise<string> {
  return bucketOf((await headers()).get(IP_HEADER) ?? "unknown");
}
