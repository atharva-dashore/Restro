import "server-only";
import { drizzle } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import { env } from "@/lib/env";
import * as schema from "./schema";
import { runInTenant, type TenantTx } from "./tenant";

/**
 * One client per server instance, reused across hot reloads in dev so we don't
 * exhaust connections.
 */
const globalForDb = globalThis as unknown as { pg?: ReturnType<typeof postgres> };

/**
 * Drizzle asks postgres.js for unprepared queries, which cost two round trips each
 * (learn the parameter types, then run). Prepared ones cost one after first use, and
 * Neon's pooler supports them. Applied to the client and to every transaction on it.
 */
function alwaysPrepare<T extends postgres.ISql>(client: T): T {
  const unsafe = client.unsafe.bind(client);
  client.unsafe = ((text: string, args: never[] = [], options: postgres.UnsafeQueryOptions = {}) => unsafe(text, args, { ...options, prepare: args.length > 0 })) as typeof client.unsafe;
  return client;
}
function connect() {
  const client = alwaysPrepare(postgres(env.DATABASE_URL, {
    max: env.DATABASE_POOL_MAX,
    idle_timeout: 60,
    connect_timeout: 10,
  }));
  const begin = client.begin.bind(client) as (...args: unknown[]) => Promise<unknown>;
  client.begin = ((...args: unknown[]) => {
    const work = args.pop() as (tx: postgres.TransactionSql) => unknown;
    return begin(...args, (tx: postgres.TransactionSql) => work(alwaysPrepare(tx)));
  }) as typeof client.begin;
  return client;
}

const pg = globalForDb.pg ?? connect();
if (env.NODE_ENV !== "production") globalForDb.pg = pg;

/**
 * Owner-level client. Bypasses RLS — use ONLY for cross-tenant system work that happens
 * before a tenant is known: auth, resolving a QR token, onboarding a new restaurant.
 * Everything else goes through `withTenant`.
 */
export const systemDb = drizzle(pg, { schema, casing: "snake_case" });

export function withTenant<T>(restaurantId: string, fn: (tx: TenantTx) => Promise<T>) {
  return runInTenant(systemDb, restaurantId, fn);
}

export type { TenantTx };
