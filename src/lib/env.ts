import "server-only";
import { z } from "zod";

/**
 * Validated server environment. Fails fast at boot with a readable message instead of
 * surfacing as a cryptic runtime error deep in a request.
 */
const local = (url: string) => /^(localhost|127\.0\.0\.1|.+\.localhost)$/.test(new URL(url).hostname);

const schema = z.object({
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
  /** Pooled connection string used by the app (Neon: the "-pooler" host). */
  DATABASE_URL: z.url(),
  /** Max connections from this server to the pooler. */
  DATABASE_POOL_MAX: z.coerce.number().int().min(1).max(50).default(20),
  /** Only needed with more than one server process: carries live updates between them (ADR-018). */
  REDIS_URL: z.preprocess((v) => v || undefined, z.url().optional()),
  /** Signs session cookies. 32+ random bytes; rotating it signs everyone out. */
  BETTER_AUTH_SECRET: z.string().min(32),
  /** Public base URL: auth callbacks, QR codes, invite links. */
  APP_URL: z.url().default("http://localhost:3000"),
}).superRefine((v, ctx) => {
  if (v.NODE_ENV !== "production") return;
  const stop = (key: string, message: string) => ctx.addIssue({ code: "custom", path: [key], message });
  if (!process.env.APP_URL) stop("APP_URL", "Set the site's public address, e.g. https://example.com. It is printed in every QR code.");
  else if (!v.APP_URL.startsWith("https://") && !local(v.APP_URL)) stop("APP_URL", "Must start with https:// (sign-in cookies need it).");
  if (v.BETTER_AUTH_SECRET.startsWith("replace-with")) stop("BETTER_AUTH_SECRET", "Still the example value. Generate a new one (see .env.example).");
});

export const env = schema.parse(process.env);
export type Env = z.infer<typeof schema>;
