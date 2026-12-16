import "server-only";
import { asc, count, eq, max, sql } from "drizzle-orm";
import { diningTables, orders } from "@/db/schema";
import { runInTenant, type AnyDatabase } from "@/db/tenant";
import { newToken } from "@/lib/tokens";
import { MAX_TABLES } from "@/lib/validation/tables";
import { audit } from "@/server/audit";

type Actor = { restaurantId: string; userId: string };

export type TableRow = { id: string; label: string; seats: number | null; isActive: boolean; qrToken: string; hasOrders: boolean };

export async function listTables(db: AnyDatabase, restaurantId: string): Promise<TableRow[]> {
  return runInTenant(db, restaurantId, (tx) =>
    tx
      .select({
        id: diningTables.id,
        label: diningTables.label,
        seats: diningTables.seats,
        isActive: diningTables.isActive,
        qrToken: diningTables.qrToken,
        hasOrders: sql<boolean>`exists (select 1 from ${orders} where ${orders}.table_id = ${diningTables}.id)`,
      })
      .from(diningTables)
      .orderBy(asc(diningTables.sortOrder), asc(diningTables.createdAt)),
  );
}

/** Natural order for labels like T2 < T10. */
const naturalNumber = (label: string, prefix: string) => {
  if (!label.startsWith(prefix)) return null;
  const n = Number(label.slice(prefix.length).trim());
  return Number.isInteger(n) && n > 0 ? n : null;
};

/**
 * Adds `count` tables named prefix+N, continuing after the highest existing
 * number ("T9" exists → T10, T11…). Each gets its own unguessable QR token.
 */
export async function addTables(db: AnyDatabase, a: Actor, prefix: string, howMany: number) {
  return runInTenant(db, a.restaurantId, async (tx) => {
    const [{ n }] = await tx.select({ n: count() }).from(diningTables);
    if (n + howMany > MAX_TABLES) return { ok: false as const, reason: "limit" as const };
    const existing = await tx.select({ label: diningTables.label }).from(diningTables);
    const taken = new Set(existing.map((r) => r.label.toLowerCase()));
    let next = Math.max(0, ...existing.map((r) => naturalNumber(r.label, prefix) ?? 0)) + 1;
    const [{ top }] = await tx.select({ top: max(diningTables.sortOrder) }).from(diningTables);
    const rows = [];
    for (let i = 0; i < howMany; i++) {
      while (taken.has(`${prefix}${next}`.toLowerCase())) next++;
      const label = `${prefix}${next++}`;
      taken.add(label.toLowerCase());
      rows.push({ restaurantId: a.restaurantId, label, qrToken: newToken(), sortOrder: (top ?? -1) + 1 + i });
    }
    const created = await tx.insert(diningTables).values(rows).returning({ id: diningTables.id, label: diningTables.label });
    await audit(tx, { restaurantId: a.restaurantId, actorUserId: a.userId, action: "tables.add", entity: "dining_table", meta: { labels: created.map((c) => c.label) } });
    return { ok: true as const, created };
  });
}

export async function updateTable(db: AnyDatabase, a: Actor, id: string, patch: { label?: string; seats?: number | null; isActive?: boolean }) {
  return runInTenant(db, a.restaurantId, async (tx) => {
    if (patch.label) {
      const clash = await tx.select({ id: diningTables.id }).from(diningTables).where(eq(diningTables.label, patch.label));
      if (clash.some((c) => c.id !== id)) return { ok: false as const, reason: "label_taken" as const };
    }
    const rows = await tx.update(diningTables).set(patch).where(eq(diningTables.id, id)).returning({ id: diningTables.id });
    if (!rows.length) return { ok: false as const, reason: "not_found" as const };
    await audit(tx, { restaurantId: a.restaurantId, actorUserId: a.userId, action: "table.update", entity: "dining_table", entityId: id, meta: patch });
    return { ok: true as const };
  });
}

/** New QR token: the old printed code stops working at once (lost/stolen sticker, abuse). */
export async function rotateTableToken(db: AnyDatabase, a: Actor, id: string) {
  return runInTenant(db, a.restaurantId, async (tx) => {
    const rows = await tx.update(diningTables).set({ qrToken: newToken() }).where(eq(diningTables.id, id)).returning({ id: diningTables.id });
    if (rows.length) await audit(tx, { restaurantId: a.restaurantId, actorUserId: a.userId, action: "table.qr_rotate", entity: "dining_table", entityId: id });
    return rows.length > 0;
  });
}

/** A table with orders is kept (pause it instead): past orders and bills still name it. */
export async function deleteTable(db: AnyDatabase, a: Actor, id: string) {
  return runInTenant(db, a.restaurantId, async (tx) => {
    if ((await tx.select({ id: orders.id }).from(orders).where(eq(orders.tableId, id)).limit(1)).length) return false;
    const rows = await tx.delete(diningTables).where(eq(diningTables.id, id)).returning({ label: diningTables.label });
    if (rows.length) await audit(tx, { restaurantId: a.restaurantId, actorUserId: a.userId, action: "table.delete", entity: "dining_table", entityId: id, meta: { label: rows[0].label } });
    return rows.length > 0;
  });
}
