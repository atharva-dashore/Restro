import { createHmac, timingSafeEqual } from "node:crypto";

/** How long one visit lasts. Also how far back the staff board looks for seated guests. */
export const GUEST_TTL_S = 6 * 60 * 60;

/** Claims in the guest visit cookie: session, restaurant, table, expiry (epoch s). */
export type GuestClaims = { s: string; r: string; t: string; e: number };

/** HMAC-signed claims codec. Pure (takes the secret), so it is unit-testable. */
export function guestCodec(secret: string, ttlSeconds: number) {
  // Derived key: the guest cookie never uses the auth secret directly.
  const key = createHmac("sha256", secret).update("restro.guest.v1").digest();
  const sign = (body: string) => createHmac("sha256", key).update(body).digest("base64url");

  return {
    encode(claims: Omit<GuestClaims, "e">, now = Date.now()): string {
      const body = Buffer.from(JSON.stringify({ ...claims, e: Math.floor(now / 1000) + ttlSeconds })).toString("base64url");
      return `${body}.${sign(body)}`;
    },
    decode(value: string | undefined, now = Date.now()): GuestClaims | null {
      if (!value || value.length > 512) return null;
      const [body, mac, extra] = value.split(".");
      if (!body || !mac || extra !== undefined) return null;
      const expected = Buffer.from(sign(body));
      const given = Buffer.from(mac);
      if (expected.length !== given.length || !timingSafeEqual(expected, given)) return null;
      try {
        const c = JSON.parse(Buffer.from(body, "base64url").toString()) as GuestClaims;
        if (typeof c.s !== "string" || typeof c.r !== "string" || typeof c.t !== "string" || typeof c.e !== "number") return null;
        return c.e * 1000 > now ? c : null;
      } catch {
        return null;
      }
    },
  };
}
