import { integer, pgTable, text, timestamp } from "drizzle-orm/pg-core";

/**
 * Fixed-window counters for public (guest) endpoints, shared by every server
 * instance. Not tenant data: keys are opaque ("order:<session id>", "start:<ip>").
 * Accessed only through src/server/rate-limit.ts on systemDb (ADR-003, ADR-016).
 */
export const requestLimits = pgTable("request_limits", {
  key: text().primaryKey(),
  windowStart: timestamp({ withTimezone: true }).notNull(),
  count: integer().notNull(),
});
