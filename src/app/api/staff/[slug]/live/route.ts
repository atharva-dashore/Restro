import { liveSnapshot } from "@/server/live/hub";
import { staffForApi } from "@/server/session";

/**
 * Backup for the live socket (ADR-018): the dashboard asks here only while it is
 * disconnected. Answers from memory. `?v=` is what the screen already shows.
 */
export async function GET(request: Request, { params }: RouteContext<"/api/staff/[slug]/live">) {
  const { slug } = await params;
  const headers = { "Cache-Control": "no-store" };
  const staff = await staffForApi(slug);
  if (typeof staff === "number") return Response.json({ error: "no_access" }, { status: staff, headers });
  const live = await liveSnapshot(staff.restaurant.id);
  const same = new URL(request.url).searchParams.get("v") === `${live.origin}.${live.seq}`;
  return Response.json(same ? { now: live.now } : { now: live.now, live }, { headers });
}
