import "server-only";
import { env } from "@/lib/env";
import { guestCodec, GUEST_TTL_S } from "@/lib/guest-claims";

/**
 * The guest's visit, as an httpOnly signed cookie (ADR-010). It names the guest
 * session, restaurant and table; the signature means it can't be forged or moved
 * to another table. No account; only the first name is kept, in the DB.
 */
export const GUEST_COOKIE = "restro_guest";

export const guestClaims = guestCodec(env.BETTER_AUTH_SECRET, GUEST_TTL_S);

export const guestCookieOptions = {
  httpOnly: true,
  secure: env.NODE_ENV === "production",
  sameSite: "lax" as const,
  path: "/",
  maxAge: GUEST_TTL_S,
};
