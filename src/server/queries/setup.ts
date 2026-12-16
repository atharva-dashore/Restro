import "server-only";
import { cacheLife, cacheTag } from "next/cache";
import { count, eq } from "drizzle-orm";
import { withTenant } from "@/db/client";
import { diningTables, memberships, menuCategories, menuItems } from "@/db/schema";
import { menuTag, tablesTag, teamTag } from "@/server/tags";

/** Counts for the setup checklist. Cached: the staff home page shows them on every visit. */
export async function getSetupCounts(restaurantId: string) {
  "use cache";
  cacheTag(menuTag(restaurantId), tablesTag(restaurantId), teamTag(restaurantId));
  cacheLife("hours");
  return withTenant(restaurantId, async (tx) => {
    const one = async (table: typeof menuCategories | typeof menuItems | typeof diningTables | typeof memberships) =>
      (await tx.select({ n: count() }).from(table).where(eq(table.restaurantId, restaurantId)))[0].n;
    const [categories, items, tables, members] = await Promise.all([one(menuCategories), one(menuItems), one(diningTables), one(memberships)]);
    return { categories, items, tables, members };
  });
}
