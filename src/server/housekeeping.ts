import "server-only";
import { lt } from "drizzle-orm";
import { rateLimit, requestLimits, session, verification } from "@/db/schema";
import type { AnyDatabase } from "@/db/tenant";

const DAY_MS = 24 * 60 * 60_000;

/** Removes expired counters (they hold visitor addresses) and sign-ins. Never touches orders, guests or menus. */
export async function sweep(db: AnyDatabase, now = new Date()) {
  const yesterday = new Date(now.getTime() - DAY_MS);
  await db.delete(requestLimits).where(lt(requestLimits.windowStart, yesterday));
  await db.delete(rateLimit).where(lt(rateLimit.lastRequest, yesterday.getTime()));
  await db.delete(session).where(lt(session.expiresAt, now));
  await db.delete(verification).where(lt(verification.expiresAt, now));
}

/** Shortly after start, then daily. */
export function scheduleSweeps(db: AnyDatabase) {
  const run = () => void sweep(db).catch((err) => console.error("clean-up failed; will try again tomorrow", err));
  setTimeout(run, 60_000).unref();
  setInterval(run, DAY_MS).unref();
}
