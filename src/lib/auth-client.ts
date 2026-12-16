import { createAuthClient } from "better-auth/react";

/**
 * Browser auth client. Sign-in/up go through /api/auth over HTTP, so Better Auth's
 * rate limits apply (server-side auth.api calls would bypass them).
 */
export const authClient = createAuthClient();
