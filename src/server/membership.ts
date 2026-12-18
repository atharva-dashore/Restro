import "server-only";
import { and, eq } from "drizzle-orm";
import { systemDb } from "@/db/client";
import { profileColumns } from "@/server/services/restaurants";
import { memberships, restaurants } from "@/db/schema";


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
