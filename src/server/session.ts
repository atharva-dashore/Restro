import "server-only";
import { cache } from "react";
import { headers } from "next/headers";
import { notFound, redirect } from "next/navigation";
import { asc, eq } from "drizzle-orm";
import { systemDb } from "@/db/client";
import { memberships, restaurants } from "@/db/schema";
import { can, type Action, type Role } from "@/lib/permissions";
import { auth } from "./auth";
import { findMembership } from "./membership";

/**
 * Data access layer for staff identity. Every staff page and action goes through
 * here; nothing trusts a restaurant id from the client (CLAUDE.md, ADR-003).
 * `cache()` dedupes the lookups within one request (layout + page + actions).
 */
export const getSession = cache(async () => auth.api.getSession({ headers: await headers() }));

export type SessionUser = { id: string; name: string; email: string };

export async function requireUser(next?: string): Promise<SessionUser> {
  const session = await getSession();
  if (!session) redirect(next ? `/sign-in?next=${encodeURIComponent(next)}` : "/sign-in");
  return { id: session.user.id, name: session.user.name, email: session.user.email };
}

export type RestaurantProfile = {
  id: string;
  slug: string;
  name: string;
  locality: string | null;
  address: string | null;
  phone: string | null;
  accentColor: string | null;
  logoUrl: string | null;
  timezone: string;
  status: "active" | "suspended";
};

/** The restaurants this user belongs to. systemDb: membership lookup (ADR-003). */
export const listMyRestaurants = cache(async (userId: string) =>
  systemDb
    .select({ id: restaurants.id, slug: restaurants.slug, name: restaurants.name, role: memberships.role })
    .from(memberships)
    .innerJoin(restaurants, eq(restaurants.id, memberships.restaurantId))
    .where(eq(memberships.userId, userId))
    .orderBy(asc(restaurants.name)),
);

export type StaffContext = { user: SessionUser; restaurant: RestaurantProfile; role: Role };

const staffContext = cache(async (user: SessionUser, slug: string): Promise<StaffContext | null> => {
  const row = await findMembership(user.id, slug);
  if (!row) return null;
  const { role, ...restaurant } = row;
  return { user, restaurant, role };
});

/**
 * Resolves `/dashboard/{slug}` to a restaurant the signed-in user is a member of.
 * Unknown slug and "not a member" both 404, so slugs can't be probed.
 */
export const requireStaff = cache(async (slug: string): Promise<StaffContext> => {
  const user = await requireUser(`/dashboard/${slug}`);
  return (await staffContext(user, slug)) ?? notFound();
});

/** For Route Handlers: a status code instead of a redirect (fetch would follow it into HTML). */
export async function staffForApi(slug: string): Promise<StaffContext | 401 | 404> {
  const session = await getSession();
  if (!session) return 401;
  const { id, name, email } = session.user;
  return (await staffContext({ id, name, email }, slug)) ?? 404;
}

/** For Server Actions: membership + permission, or a typed refusal (never a thrown 500). */
export async function authorize(slug: string, action: Action): Promise<StaffContext | null> {
  const ctx = await requireStaff(slug);
  return can(ctx.role, action) ? ctx : null;
}
