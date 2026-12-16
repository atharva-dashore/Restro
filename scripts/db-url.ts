/**
 * Connection URL for tooling (migrations, seed). Prefers DATABASE_URL_DIRECT; otherwise
 * derives Neon's direct endpoint from the pooled one by dropping "-pooler" from the host.
 * Migrations take session-level locks, which pgbouncer transaction pooling doesn't support.
 */
import { existsSync } from "node:fs";

export function loadEnv() {
  for (const f of [".env.local", ".env"]) if (existsSync(f)) process.loadEnvFile(f);
}

export function directUrl(pooled: string): string {
  const url = new URL(pooled);
  url.hostname = url.hostname.replace("-pooler.", ".");
  return url.toString();
}

export function toolingDbUrl(): string {
  loadEnv();
  if (process.env.DATABASE_URL_DIRECT) return process.env.DATABASE_URL_DIRECT;
  if (!process.env.DATABASE_URL) throw new Error("DATABASE_URL is not set (see .env.example)");
  return directUrl(process.env.DATABASE_URL);
}
