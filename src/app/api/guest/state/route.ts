import { cookies } from "next/headers";
import { GUEST_COOKIE, guestClaims } from "@/server/guest-cookie";
import { visitSnapshot } from "@/server/live/hub";
import { guestMenuSince } from "@/server/live/sections";

/**
 * Backup for the guest's live socket (ADR-018): asked only while it is disconnected
 * and something is in progress. Cookie-only (no ids from the client), from memory.
 */
export async function GET(req: Request) {
  const c = guestClaims.decode((await cookies()).get(GUEST_COOKIE)?.value);
  const headers = { "Cache-Control": "no-store" };
  const view = c && (await visitSnapshot(c.r, c.s));
  if (!view || view.ended) return Response.json({ ended: true }, { status: 401, headers });
  const menu = guestMenuSince(c.r, new URL(req.url).searchParams.get("menu"));
  return Response.json(menu ? { ...view, menu } : view, { headers });
}
