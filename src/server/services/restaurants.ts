import "server-only";
import { profileFingerprint } from "@/lib/fingerprint";
import { count, eq } from "drizzle-orm";
import { memberships, restaurants } from "@/db/schema";
import { runInTenant, type AnyDatabase } from "@/db/tenant";
import type { z } from "zod";
import type { createRestaurantSchema, restaurantProfileSchema } from "@/lib/validation/restaurant";
import { audit } from "@/server/audit";

/** What every screen knows of a restaurant. */
export const profileColumns = {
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
/** `seen`: the details the form was opened with. If someone changed them since, nothing is saved and the current ones come back. */
export async function updateRestaurantProfile(db: AnyDatabase, restaurantId: string, actorUserId: string, input: ProfileInput, seen?: string) {
  return runInTenant(db, restaurantId, async (tx) => {
    if (seen !== undefined) {
      const [now] = await tx.select(profileColumns).from(restaurants).where(eq(restaurants.id, restaurantId)).for("update");
      if (now && profileFingerprint(now) !== seen) return { changedTo: profileFingerprint(now) };
    }
    await tx.update(restaurants).set(input).where(eq(restaurants.id, restaurantId));
    await audit(tx, {
      restaurantId,
      actorUserId,
      action: "restaurant.update",
      entity: "restaurant",
      entityId: restaurantId,
      meta: { fields: Object.keys(input) },
    });
    return null;
  });
}
