import { liveSnapshot } from "@/server/live/hub";
import { sectionsSince } from "@/server/live/sections";
import { staffForApi } from "@/server/session";

/**
 * Backup for the live socket (ADR-018): the dashboard asks here only while it is
 * disconnected. Answers from memory. `?v=` is the board the screen already shows,
 * and each section (`?menu=`) has its own version.
 */
export async function GET(request: Request, { params }: RouteContext<"/api/staff/[slug]/live">) {
  const { slug } = await params;
  const headers = { "Cache-Control": "no-store" };
  const staff = await staffForApi(slug);
  if (typeof staff === "number") return Response.json({ error: "no_access" }, { status: staff, headers });
  const live = await liveSnapshot(staff.restaurant.id);
  const asked = new URL(request.url).searchParams;
  const sections = await sectionsSince(staff.restaurant.id, Object.fromEntries(asked));
  const same = asked.get("v") === `${live.origin}.${live.seq}`;
  return Response.json({ now: live.now, live: same ? undefined : live, sections }, { headers });
}
