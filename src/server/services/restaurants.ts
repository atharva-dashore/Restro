import "server-only";
import { count, eq } from "drizzle-orm";
import { memberships, restaurants } from "@/db/schema";
import { runInTenant, type AnyDatabase } from "@/db/tenant";
import type { z } from "zod";
import type { createRestaurantSchema, restaurantProfileSchema } from "@/lib/validation/restaurant";
import { audit } from "@/server/audit";

export const MAX_RESTAURANTS_PER_USER = 10;

type CreateInput = z.output<typeof createRestaurantSchema>;
type ProfileInput = z.output<typeof restaurantProfileSchema>;

/**
 * Creates a tenant and its owner membership atomically. Runs on the owner
 * connection (ADR-003 exception: no tenant exists yet). Pure DB logic, so it is
 * tested on PGlite; the Server Action adds auth, validation and redirect.
 */
export async function createRestaurantForUser(
  db: AnyDatabase,
  userId: string,
  input: CreateInput,
): Promise<{ ok: true; id: string; slug: string } | { ok: false; reason: "limit" | "slug_taken" }> {
  const [{ n }] = await db.select({ n: count() }).from(memberships).where(eq(memberships.userId, userId));
  if (n >= MAX_RESTAURANTS_PER_USER) return { ok: false, reason: "limit" };

  const { slug, ...profile } = input;
  return db.transaction(async (tx) => {
    const [r] = await tx
      .insert(restaurants)
      .values({ slug, ...profile })
      .onConflictDoNothing({ target: restaurants.slug })
      .returning({ id: restaurants.id, slug: restaurants.slug });
    if (!r) return { ok: false as const, reason: "slug_taken" as const };
    await tx.insert(memberships).values({ restaurantId: r.id, userId, role: "owner" });
    await audit(tx, { restaurantId: r.id, actorUserId: userId, action: "restaurant.create", entity: "restaurant", entityId: r.id });
    return { ok: true as const, ...r };
  });
}

/** Profile update inside the tenant's RLS scope. */
export async function updateRestaurantProfile(db: AnyDatabase, restaurantId: string, actorUserId: string, input: ProfileInput) {
  await runInTenant(db, restaurantId, async (tx) => {
    await tx.update(restaurants).set(input).where(eq(restaurants.id, restaurantId));
    await audit(tx, {
      restaurantId,
      actorUserId,
      action: "restaurant.update",
      entity: "restaurant",
      entityId: restaurantId,
      meta: { fields: Object.keys(input) },
    });
  });
}
