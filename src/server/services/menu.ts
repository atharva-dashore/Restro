import "server-only";
import { and, asc, count, eq, inArray, max, notInArray, sql } from "drizzle-orm";
import { menuCategories, menuItems, menuItemVariants } from "@/db/schema";
import { runInTenant, type AnyDatabase, type TenantTx } from "@/db/tenant";
import { itemFingerprint } from "@/lib/fingerprint";
import { MAX_CATEGORIES, MAX_ITEMS, type ItemInput } from "@/lib/validation/menu";
import { audit } from "@/server/audit";

/**
 * Menu reads and writes. Every function runs inside the tenant's RLS scope
 * (runInTenant), so an id from another restaurant matches nothing.
 * Ids from the client are only ever used *within* that scope.
 */

export type MenuVariant = { id: string; name: string; priceMinor: number };
export type MenuItem = {
  id: string;
  categoryId: string;
  name: string;
  description: string | null;
  diet: "veg" | "non_veg" | "egg" | "vegan" | null;
  priceMinor: number;
  isAvailable: boolean;
  variants: MenuVariant[];
};
export type MenuCategory = { id: string; name: string; isActive: boolean; items: MenuItem[] };

/** Whole menu in 3 indexed queries (categories, items, variants), assembled in memory. */
export async function getMenu(db: AnyDatabase, restaurantId: string): Promise<MenuCategory[]> {
  return runInTenant(db, restaurantId, async (tx) => {
    const [cats, items, variants] = await Promise.all([
      tx.select().from(menuCategories).orderBy(asc(menuCategories.sortOrder), asc(menuCategories.createdAt)),
      tx.select().from(menuItems).orderBy(asc(menuItems.sortOrder), asc(menuItems.createdAt)),
      tx.select().from(menuItemVariants).orderBy(asc(menuItemVariants.sortOrder)),
    ]);
    const byItem = new Map<string, MenuVariant[]>();
    for (const v of variants) {
      const list = byItem.get(v.menuItemId) ?? [];
      list.push({ id: v.id, name: v.name, priceMinor: v.priceMinor });
      byItem.set(v.menuItemId, list);
    }
    const byCat = new Map<string, MenuItem[]>();
    for (const i of items) {
      const list = byCat.get(i.categoryId) ?? [];
      list.push({
        id: i.id,
        categoryId: i.categoryId,
        name: i.name,
        description: i.description,
        diet: i.diet,
        priceMinor: i.priceMinor,
        isAvailable: i.isAvailable,
        variants: byItem.get(i.id) ?? [],
      });
      byCat.set(i.categoryId, list);
    }
    return cats.map((c) => ({ id: c.id, name: c.name, isActive: c.isActive, items: byCat.get(c.id) ?? [] }));
  });
}

export const MENU_FULL = "full";

type Actor = { restaurantId: string; userId: string };
const log = (tx: TenantTx, a: Actor, action: string, entity: string, entityId?: string, meta?: Record<string, unknown>) =>
  audit(tx, { restaurantId: a.restaurantId, actorUserId: a.userId, action, entity, entityId, meta });

/** Null when the menu is full. */
export async function createCategory(db: AnyDatabase, a: Actor, name: string) {
  return runInTenant(db, a.restaurantId, async (tx) => {
    const [{ top, n }] = await tx.select({ top: max(menuCategories.sortOrder), n: count() }).from(menuCategories);
    if (n >= MAX_CATEGORIES) return null;
    const [c] = await tx
      .insert(menuCategories)
      .values({ restaurantId: a.restaurantId, name, sortOrder: (top ?? -1) + 1 })
      .returning({ id: menuCategories.id });
    await log(tx, a, "menu.category.create", "menu_category", c.id, { name });
    return c.id;
  });
}

export async function updateCategory(db: AnyDatabase, a: Actor, id: string, patch: { name?: string; isActive?: boolean }) {
  return runInTenant(db, a.restaurantId, async (tx) => {
    const rows = await tx.update(menuCategories).set(patch).where(eq(menuCategories.id, id)).returning({ id: menuCategories.id });
    if (rows.length) await log(tx, a, "menu.category.update", "menu_category", id, patch);
    return rows.length > 0;
  });
}

export async function deleteCategory(db: AnyDatabase, a: Actor, id: string) {
  return runInTenant(db, a.restaurantId, async (tx) => {
    const rows = await tx.delete(menuCategories).where(eq(menuCategories.id, id)).returning({ name: menuCategories.name });
    if (rows.length) await log(tx, a, "menu.category.delete", "menu_category", id, { name: rows[0].name });
    return rows.length > 0;
  });
}

/** Swap sort position with the neighbour above/below (within the same category for items). */
async function swapWithNeighbour(
  tx: TenantTx,
  table: typeof menuCategories | typeof menuItems,
  id: string,
  direction: "up" | "down",
  scope?: { categoryId: string },
) {
  const all = await tx
    .select({ id: table.id, sortOrder: table.sortOrder })
    .from(table)
    .where(scope && "categoryId" in table ? eq((table as typeof menuItems).categoryId, scope.categoryId) : undefined)
    .orderBy(asc(table.sortOrder), asc(table.createdAt));
  const i = all.findIndex((r) => r.id === id);
  const j = direction === "up" ? i - 1 : i + 1;
  if (i < 0 || j < 0 || j >= all.length) return false;
  // Renumber densely so equal sortOrders (legacy/imports) can't make a swap a no-op.
  const order = all.map((r) => r.id);
  [order[i], order[j]] = [order[j], order[i]];
  await Promise.all(order.map((rid, idx) => tx.update(table).set({ sortOrder: idx }).where(eq(table.id, rid))));
  return true;
}

export async function moveCategory(db: AnyDatabase, a: Actor, id: string, direction: "up" | "down") {
  return runInTenant(db, a.restaurantId, (tx) => swapWithNeighbour(tx, menuCategories, id, direction));
}

export async function moveItem(db: AnyDatabase, a: Actor, id: string, direction: "up" | "down") {
  return runInTenant(db, a.restaurantId, async (tx) => {
    const [item] = await tx.select({ categoryId: menuItems.categoryId }).from(menuItems).where(eq(menuItems.id, id));
    if (!item) return false;
    return swapWithNeighbour(tx, menuItems, id, direction, { categoryId: item.categoryId });
  });
}

/**
 * Create or update an item and replace its sizes in one transaction.
 * Variants keep their ids when edited, so history and carts stay stable.
 * `seen` is the fingerprint of the dish the editor started from: if the dish has changed
 * since, nothing is saved and the current fingerprint comes back.
 */
export async function saveItem(db: AnyDatabase, a: Actor, input: ItemInput, itemId?: string): Promise<string | null>;
export async function saveItem(db: AnyDatabase, a: Actor, input: ItemInput, itemId?: string, seen?: string): Promise<string | null | { changedTo: string }>;
export async function saveItem(db: AnyDatabase, a: Actor, input: ItemInput, itemId?: string, seen?: string) {
  return runInTenant(db, a.restaurantId, async (tx) => {
    const { variants, ...fields } = input;
    let id = itemId;
    if (id) {
      if (seen !== undefined) {
        await tx.select({ id: menuItems.id }).from(menuItems).where(eq(menuItems.id, id)).for("update"); // two saves at once take turns
        const current = await readItem(tx, id);
        if (!current) return null;
        const changedTo = itemFingerprint(current);
        if (changedTo !== seen) return { changedTo };
      }
      const rows = await tx.update(menuItems).set(fields).where(eq(menuItems.id, id)).returning({ id: menuItems.id });
      if (!rows.length) return null; // not this tenant's item
    } else {
      if ((await tx.select({ n: count() }).from(menuItems))[0].n >= MAX_ITEMS) return MENU_FULL;
      const [{ top }] = await tx
        .select({ top: max(menuItems.sortOrder) })
        .from(menuItems)
        .where(eq(menuItems.categoryId, fields.categoryId));
      const [row] = await tx
        .insert(menuItems)
        .values({ ...fields, restaurantId: a.restaurantId, sortOrder: (top ?? -1) + 1 })
        .returning({ id: menuItems.id });
      id = row.id;
    }

    const keep = variants.filter((v) => v.id).map((v) => v.id as string);
    await tx
      .delete(menuItemVariants)
      .where(and(eq(menuItemVariants.menuItemId, id), keep.length ? notInArray(menuItemVariants.id, keep) : sql`true`));
    for (const [idx, v] of variants.entries()) {
      const values = { name: v.name, priceMinor: v.priceMinor, sortOrder: idx };
      const updated = v.id
        ? await tx
            .update(menuItemVariants)
            .set(values)
            .where(and(eq(menuItemVariants.id, v.id), eq(menuItemVariants.menuItemId, id)))
            .returning({ id: menuItemVariants.id })
        : [];
      // An id that isn't this item's (stale form, tampering) is treated as a new size.
      if (!updated.length) await tx.insert(menuItemVariants).values({ ...values, restaurantId: a.restaurantId, menuItemId: id });
    }
    await log(tx, a, itemId ? "menu.item.update" : "menu.item.create", "menu_item", id, { name: fields.name });
    return id;
  });
}

export async function setItemAvailability(db: AnyDatabase, a: Actor, id: string, isAvailable: boolean) {
  return runInTenant(db, a.restaurantId, async (tx) => {
    const rows = await tx.update(menuItems).set({ isAvailable }).where(eq(menuItems.id, id)).returning({ id: menuItems.id });
    if (rows.length) await log(tx, a, isAvailable ? "menu.item.available" : "menu.item.sold_out", "menu_item", id);
    return rows.length > 0;
  });
}

export async function deleteItem(db: AnyDatabase, a: Actor, id: string) {
  return runInTenant(db, a.restaurantId, async (tx) => {
    const rows = await tx.delete(menuItems).where(eq(menuItems.id, id)).returning({ name: menuItems.name });
    if (rows.length) await log(tx, a, "menu.item.delete", "menu_item", id, { name: rows[0].name });
    return rows.length > 0;
  });
}

export const getItem = (db: AnyDatabase, restaurantId: string, id: string) => runInTenant(db, restaurantId, (tx) => readItem(tx, id));

async function readItem(tx: TenantTx, id: string): Promise<MenuItem | null> {
  const [i] = await tx.select().from(menuItems).where(eq(menuItems.id, id));
  if (!i) return null;
  const vs = await tx
    .select({ id: menuItemVariants.id, name: menuItemVariants.name, priceMinor: menuItemVariants.priceMinor })
    .from(menuItemVariants)
    .where(inArray(menuItemVariants.menuItemId, [id]))
    .orderBy(asc(menuItemVariants.sortOrder));
  return { id: i.id, categoryId: i.categoryId, name: i.name, description: i.description, diet: i.diet, priceMinor: i.priceMinor, isAvailable: i.isAvailable, variants: vs };
}
