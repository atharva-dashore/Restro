import "server-only";
import { and, eq } from "drizzle-orm";
import { systemDb } from "@/db/client";
import { memberships, restaurants } from "@/db/schema";

const profileColumns = {
  id: restaurants.id,
  slug: restaurants.slug,
  name: restaurants.name,
  locality: restaurants.locality,
  address: restaurants.address,
  phone: restaurants.phone,
  accentColor: restaurants.accentColor,
  logoUrl: restaurants.logoUrl,
  timezone: restaurants.timezone,
  status: restaurants.status,
};

/**
 * One person's membership of one restaurant, with its profile. Null = unknown slug,
 * not a member, or suspended. systemDb: membership lookup (ADR-003). No Next.js
 * imports, so sockets use it as well as pages.
 */
export async function findMembership(userId: string, slug: string) {
  const [row] = await systemDb
    .select({ ...profileColumns, role: memberships.role })
    .from(memberships)
    .innerJoin(restaurants, eq(restaurants.id, memberships.restaurantId))
    .where(and(eq(memberships.userId, userId), eq(restaurants.slug, slug)))
    .limit(1);
  return row?.status === "active" ? row : null;
}
