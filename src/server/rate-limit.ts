import "server-only";
import { sql } from "drizzle-orm";
import { requestLimits } from "@/db/schema";
import type { AnyDatabase } from "@/db/tenant";

export type Limit = { limit: number; windowMs: number };

/** Presets for guest endpoints. Generous for a real table, tight for scripts. */
export const LIMITS = {
  startSession: { limit: 120, windowMs: 10 * 60_000 }, // per address: a whole restaurant can share one Wi-Fi
  tableSessions: { limit: 30, windowMs: 10 * 60_000 }, // per table, whatever the address
  order: { limit: 12, windowMs: 10 * 60_000 }, // per guest visit
  tableOrders: { limit: 40, windowMs: 10 * 60_000 }, // per table: new visits don't reset it
  call: { limit: 10, windowMs: 10 * 60_000 }, // per guest visit
  feedback: { limit: 5, windowMs: 10 * 60_000 }, // per guest visit
  signIn: { limit: 10, windowMs: 15 * 60_000 }, // per email, against guessing from many addresses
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
