import "server-only";
import { auditLogs } from "@/db/schema";
import type { AnyDatabase, TenantTx } from "@/db/tenant";

/** Append-only audit trail (RLS allows insert, never update/delete). Call inside the mutation's transaction. */
export async function audit(
  tx: TenantTx | AnyDatabase,
  entry: { restaurantId: string; actorUserId: string; action: string; entity: string; entityId?: string; meta?: Record<string, unknown> },
) {
  await tx.insert(auditLogs).values(entry);
}
