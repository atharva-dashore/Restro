import "server-only";
import { sql } from "drizzle-orm";
import { requestLimits } from "@/db/schema";
import type { AnyDatabase } from "@/db/tenant";

export type Limit = { limit: number; windowMs: number };

/** Presets for guest endpoints. Generous for a real table, tight for scripts. */
export const LIMITS = {
  startSession: { limit: 12, windowMs: 10 * 60_000 }, // per IP
  order: { limit: 12, windowMs: 10 * 60_000 }, // per guest visit
  call: { limit: 10, windowMs: 10 * 60_000 }, // per guest visit
  feedback: { limit: 5, windowMs: 10 * 60_000 }, // per guest visit
} satisfies Record<string, Limit>;

/**
 * Atomic fixed-window counter: one upsert, one round trip, correct under
 * concurrency (the row lock serialises increments of one key).
 * Returns true when the call is allowed.
 */
export async function hit(db: AnyDatabase, key: string, { limit, windowMs }: Limit, now = new Date()): Promise<boolean> {
  const cutoff = new Date(now.getTime() - windowMs);
  // ISO strings + casts: drivers differ on binding raw Date objects inside sql``.
  const expired = sql`${requestLimits.windowStart} <= ${cutoff.toISOString()}::timestamptz`;
  const rows = await db
    .insert(requestLimits)
    .values({ key, windowStart: now, count: 1 })
    .onConflictDoUpdate({
      target: requestLimits.key,
      set: {
        count: sql`case when ${expired} then 1 else ${requestLimits.count} + 1 end`,
        windowStart: sql`case when ${expired} then ${now.toISOString()}::timestamptz else ${requestLimits.windowStart} end`,
      },
    })
    .returning({ count: requestLimits.count });
  return Number(rows[0]?.count ?? 1) <= limit;
}
