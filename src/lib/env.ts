import "server-only";
import { z } from "zod";

/**
 * Validated server environment. Fails fast at boot with a readable message instead of
 * surfacing as a cryptic runtime error deep in a request.
 */
const schema = z.object({
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
  /** Pooled connection string used by the app (Neon: the "-pooler" host). */
  DATABASE_URL: z.url(),
  /** Max connections per server instance. Keep small on serverless; the pooler fans in. */
  DATABASE_POOL_MAX: z.coerce.number().int().min(1).max(50).default(5),
  /** Only needed with more than one server process: carries live updates between them (ADR-018). */
  REDIS_URL: z.preprocess((v) => v || undefined, z.url().optional()),
  /** Signs session cookies. 32+ random bytes; rotating it signs everyone out. */
  BETTER_AUTH_SECRET: z.string().min(32),
  /** Public base URL: auth callbacks, QR codes, invite links. */
  APP_URL: z.url().default("http://localhost:3000"),
});

export const env = schema.parse(process.env);
export type Env = z.infer<typeof schema>;
