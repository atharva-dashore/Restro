import "server-only";
import { betterAuth } from "better-auth";
import { APIError, createAuthMiddleware } from "better-auth/api";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { nextCookies } from "better-auth/next-js";
import { systemDb } from "@/db/client";
import { account, rateLimit, session, user, verification } from "@/db/schema";
import { env } from "@/lib/env";
import { hashToken } from "@/lib/tokens";
import { tooCommon } from "@/lib/validation/password";
import { hit, LIMITS } from "@/server/rate-limit";
import { IP_HEADER } from "../../server/guard.mjs";
import { testOrigins } from "../../server/test-origins.mjs";

/**
 * Staff authentication (ADR-008). Identity lives in our Postgres via systemDb —
 * an audited systemDb use (ADR-003): auth tables are not tenant-scoped.
 */
export const auth = betterAuth({
  appName: "Restro",
  baseURL: env.APP_URL,
  trustedOrigins: testOrigins(),
  secret: env.BETTER_AUTH_SECRET,
  database: drizzleAdapter(systemDb, {
    provider: "pg",
    schema: { user, session, account, verification, rateLimit },
  }),
  emailAndPassword: {
    enabled: true,
    minPasswordLength: 8,
    maxPasswordLength: 128,
    autoSignIn: true,
    // Email verification + password reset need an email provider (phase 7).
    requireEmailVerification: false,
  },
  session: {
    expiresIn: 60 * 60 * 24 * 30, // 30 days: staff stay signed in on the counter tablet
    updateAge: 60 * 60 * 24, // refresh expiry at most daily (one write per day per session)
    // Signed cookie cache: most requests verify the session without a DB round trip.
    cookieCache: { enabled: true, maxAge: 5 * 60 },
  },
  rateLimit: {
    enabled: true, // on in every environment, not only production
    storage: "database", // shared across server instances
    window: 60,
    max: 100,
    customRules: {
      "/sign-in/email": { window: 60, max: 10 }, // per address; a team can share one Wi-Fi
      "/sign-up/email": { window: 60 * 60, max: 10 },
    },
  },
  advanced: { ipAddress: { ipAddressHeaders: [IP_HEADER] } }, // set by our server, can't be made up
  disabledPaths: ["/update-user"], // not used by any screen
  hooks: {
    before: createAuthMiddleware(async (ctx) => {
      const { email, password } = (ctx.body ?? {}) as { email?: unknown; password?: unknown };
      if (typeof email !== "string" || typeof password !== "string") return; // Better Auth refuses these itself
      // Per email as well as per address: guessing one account from many addresses. Hashed, so no emails are kept here.
      if (ctx.path === "/sign-in/email" && !(await hit(systemDb, `signin:${hashToken(email.trim().toLowerCase())}`, LIMITS.signIn)))
        throw new APIError("TOO_MANY_REQUESTS", { message: "Too many attempts. Please wait 15 minutes and try again." });
      if (ctx.path === "/sign-up/email" && tooCommon(password, email))
        throw new APIError("BAD_REQUEST", { code: "PASSWORD_TOO_COMMON", message: "That password is too easy to guess." });
    }),
  },
  databaseHooks: {
    user: {
      create: {
        // The form limits the name too, but the endpoint can be called without it.
        before: async (u) => ({ data: { ...u, name: u.name.trim().slice(0, 60) || "Staff" } }),
      },
    },
  },
  plugins: [nextCookies()], // lets Server Actions set auth cookies; must stay last
});
