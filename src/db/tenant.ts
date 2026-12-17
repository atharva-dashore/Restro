import { sql } from "drizzle-orm";
import type { PgDatabase, PgQueryResultHKT, PgTransaction } from "drizzle-orm/pg-core";
import type { ExtractTablesWithRelations } from "drizzle-orm";
import type * as schema from "./schema";

type Schema = typeof schema;
export type AnyDatabase = PgDatabase<PgQueryResultHKT, Schema>;
export type TenantTx = PgTransaction<PgQueryResultHKT, Schema, ExtractTablesWithRelations<Schema>>;

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * Runs `fn` in a transaction where Row-Level Security restricts every query to one restaurant.
 *
 * This is the ONLY way tenant data should be read or written. The role switch and the
 * setting are both transaction-local, so nothing leaks to the next user of the pooled
 * connection. Repository functions take the `tx` it provides.
 */
export async function runInTenant<T>(
  db: AnyDatabase,
  restaurantId: string,
  fn: (tx: TenantTx) => Promise<T>,
): Promise<T> {
  if (!UUID_RE.test(restaurantId)) throw new Error("runInTenant: invalid restaurant id");
  return db.transaction(async (tx) => {
    // The timeout (15 s) stops a stuck query from holding a pooled connection.
    // One round trip: set_config('role', …, true) is equivalent to SET LOCAL ROLE.
    await tx.execute(
      sql`select set_config('role', 'restro_app', true), set_config('app.restaurant_id', ${restaurantId}, true), set_config('statement_timeout', '15000', true)`,
    );
    return fn(tx as TenantTx);
  });
}
