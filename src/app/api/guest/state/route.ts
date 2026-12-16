import { cookies } from "next/headers";
import { GUEST_COOKIE, guestClaims } from "@/server/guest-cookie";
import { visitSnapshot } from "@/server/live/hub";

/**
 * Backup for the guest's live socket (ADR-018): asked only while it is disconnected
 * and something is in progress. Cookie-only (no ids from the client), from memory.
 */
export async function GET() {
  const c = guestClaims.decode((await cookies()).get(GUEST_COOKIE)?.value);
  const headers = { "Cache-Control": "no-store" };
  const view = c && (await visitSnapshot(c.r, c.s));
  if (!view || view.ended) return Response.json({ ended: true }, { status: 401, headers });
  return Response.json(view, { headers });
}
