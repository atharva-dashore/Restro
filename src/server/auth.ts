import "server-only";
import { betterAuth } from "better-auth";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { nextCookies } from "better-auth/next-js";
import { systemDb } from "@/db/client";
import { account, rateLimit, session, user, verification } from "@/db/schema";
import { env } from "@/lib/env";

/**
 * Staff authentication (ADR-008). Identity lives in our Postgres via systemDb —
 * an audited systemDb use (ADR-003): auth tables are not tenant-scoped.
 */
export const auth = betterAuth({
  appName: "Restro",
  baseURL: env.APP_URL,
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
      "/sign-in/email": { window: 60, max: 5 },
      "/sign-up/email": { window: 60 * 60, max: 5 },
    },
  },
  plugins: [nextCookies()], // lets Server Actions set auth cookies; must stay last
});

export type AuthSession = typeof auth.$Infer.Session;
