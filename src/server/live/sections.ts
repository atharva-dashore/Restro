import "server-only";
import { systemDb } from "@/db/client";
import type { Snapshot } from "@/lib/snapshot";
import { menuVersion, toGuestMenu, type GuestMenuPush } from "@/lib/guest-menu";
import { eq } from "drizzle-orm";
import { restaurants } from "@/db/schema";
import { runInTenant } from "@/db/tenant";
import type { RestaurantProfile } from "@/server/session";
import { getMenu, type MenuCategory } from "@/server/services/menu";
import { profileColumns } from "@/server/services/restaurants";
import { getFeedback } from "@/server/services/live";
import { listTables, type TableRow } from "@/server/services/tables";
import { getTeam } from "@/server/services/team";
import type { Role } from "@/lib/permissions";
import { hub, rooms, roomSize } from "./hub";
import { sectionStore } from "./section-store";

/**
 * Staff data that every open dashboard holds a copy of (ADR-023). To add a tab: give it a
 * reader here, call `sectionChanged` after each commit that touches it, and read it in the
 * browser with `useSection`.
 */
// Times are epoch milliseconds: the same over a socket (JSON) and in the page (RSC).
export type TeamData = {
  members: { membershipId: string; userId: string; name: string; email: string; role: Role }[];
  invites: { id: string; role: Role; createdAt: number; expiresAt: number }[];
};
export type FeedbackData = { count: number; average: number | null; recent: { id: string; rating: number; comment: string | null; at: number; guest: string; table: string }[] };
export type SectionData = { menu: MenuCategory[]; tables: TableRow[]; team: TeamData; restaurant: RestaurantProfile; feedback: FeedbackData };
export type SectionName = keyof SectionData;
export type Section<K extends SectionName = SectionName> = Snapshot<SectionData[K]>;
export type SectionPush = { [K in SectionName]: { name: K } & Section<K> }[SectionName];

const SECTIONS = ["menu", "tables", "team", "restaurant", "feedback"] as const satisfies readonly SectionName[];

type Extra<K extends SectionName> = { watched?: (id: string) => boolean; push?: (id: string, snapshot: Section<K>) => void };
function create<K extends SectionName>(name: K, read: (restaurantId: string) => Promise<SectionData[K]>, extra: Extra<K> = {}) {
  return sectionStore<SectionData[K]>({
    origin: hub.origin,
    read,
    watched: (id) => roomSize(rooms.staff(id)) > 0 || (extra.watched?.(id) ?? false),
    push: (id, snapshot) => {
      if (roomSize(rooms.staff(id))) hub.io?.to(rooms.staff(id)).emit("section", { name, ...snapshot });
      extra.push?.(id, snapshot);
    },
  });
}

/** The guests' view of each menu snapshot, worked out once per snapshot, not once per phone. */
const guestViews = new WeakMap<Section<"menu">, { push: GuestMenuPush; version: string }>();
function guestView(s: Section<"menu">) {
  let v = guestViews.get(s);
  if (!v) {
    const data = toGuestMenu(s.data);
    guestViews.set(s, (v = { push: { data, origin: s.origin, seq: s.seq, at: s.at }, version: menuVersion(data) }));
  }
  return v;
}
/** The last version each restaurant's guests were sent: a staff-only change (a hidden category's dish) sends nothing. */
const guestsHave = new Map<string, string>();
const guestsWatching = (id: string) => roomSize(rooms.guests(id)) > 0;
function pushToGuests(id: string, s: Section<"menu">) {
  if (!guestsWatching(id)) return void guestsHave.delete(id);
  const v = guestView(s);
  if (guestsHave.get(id) === v.version) return;
  guestsHave.set(id, v.version);
  hub.io?.to(rooms.guests(id)).emit("menu", v.push);
}
const build = () => ({
  menu: create("menu", (id) => getMenu(systemDb, id), { watched: guestsWatching, push: pushToGuests }),
  tables: create("tables", (id) => listTables(systemDb, id)),
  team: create("team", async (id) => {
    const t = await getTeam(systemDb, id);
    return {
      members: t.members.map((m) => ({ membershipId: m.membershipId, userId: m.userId, name: m.name, email: m.email, role: m.role })),
      invites: t.invites.map((i) => ({ ...i, createdAt: i.createdAt.getTime(), expiresAt: i.expiresAt.getTime() })),
    };
  }),
  restaurant: create("restaurant", (id) =>
    runInTenant(systemDb, id, async (tx) => {
      const [r] = await tx.select(profileColumns).from(restaurants).where(eq(restaurants.id, id));
      if (!r) throw new Error("restaurant not found");
      return r;
    }),
  ),
  feedback: create("feedback", async (id) => {
    const f = await getFeedback(systemDb, id);
    return { ...f, recent: f.recent.map((r) => ({ ...r, at: r.at.getTime() })) };
  }),
});

// Server Actions, pages and instrumentation are bundled separately: share one copy per process.
const shared = globalThis as unknown as { __restroSections?: ReturnType<typeof build> };
const stores = (shared.__restroSections ??= build());

export const readSection = <K extends SectionName>(name: K, restaurantId: string): Promise<Section<K>> => stores[name].get(restaurantId) as Promise<Section<K>>;

/** The page's sign-in check has just read the restaurant: keep that instead of reading it again. */
export const primeRestaurant = (profile: RestaurantProfile): Section<"restaurant"> => stores.restaurant.prime(profile.id, profile);

/** A table's first order hides its Delete button. Re-read only then, not on every order. */
export async function tableGotOrder(restaurantId: string, tableId: string) {
  const known = stores.tables.peek(restaurantId)?.find((t) => t.id === tableId);
  if (known && !known.hasOrders) await sectionChanged("tables", restaurantId);
}

/**
 * For a guest phone that connects: the menu, if this server holds one newer than the phone's.
 * Never reads the database; with no copy kept, the phone's menu came from the same data.
 */
export function guestMenuSince(restaurantId: string, have: unknown): GuestMenuPush | null {
  const kept = stores.menu.kept(restaurantId);
  if (!kept) return null;
  const v = guestView(kept as Section<"menu">);
  return v.version === have ? null : v.push;
}

/** What a screen must be sent, given the versions it says it already has. */
export async function sectionsSince(restaurantId: string, have: unknown): Promise<SectionPush[]> {
  const known = (have ?? {}) as Partial<Record<SectionName, unknown>>;
  const all = await Promise.all(SECTIONS.map(async (name) => ({ name, ...(await readSection(name, restaurantId)) })));
  return (all as SectionPush[]).filter((s) => known[s.name] !== `${s.origin}.${s.seq}`);
}

/** Tells every open dashboard. Call after the database commit. */
export async function sectionChanged(name: SectionName, restaurantId: string) {
  hub.bus?.send({ kind: "section", restaurantId, name });
  await stores[name].changed(restaurantId);
}
/** The same, for a change another server made. */
export const sectionChangedHere = (name: SectionName, restaurantId: string) => stores[name].changed(restaurantId);
/** After a gap in messages between servers: re-read everything this one remembers. */
export const reloadSectionsHere = () => Promise.all(SECTIONS.flatMap((name) => stores[name].ids().map((id) => stores[name].changed(id))));
