/**
 * Demo tenant for local development and tests. Runs on the owner connection (bypasses RLS),
 * which is correct for seeding. Idempotent: re-running replaces the demo restaurant.
 */
import { eq } from "drizzle-orm";
import { newToken } from "../../lib/tokens";
import * as s from "../schema";
import type { AnyDatabase } from "../tenant";

type Diet = "veg" | "non_veg" | "egg" | "vegan";
/** Price is the single price, or the "from" price when variants are given as [name, rupees]. */
type Item = [name: string, priceRupees: number, diet: Diet, description: string, variants?: [string, number][]];

const MENU: Record<string, Item[]> = {
  Starters: [
    ["Charred Corn Chaat", 240, "veg", "Smoked sweetcorn, lime, chaat masala, pomegranate."],
    ["Tandoori Paneer Tikka", 320, "veg", "Hung-curd marinade, charred peppers, mint chutney."],
    ["Chicken Malai Kebab", 380, "non_veg", "Cream and cardamom marinade, cooked over charcoal."],
  ],
  Mains: [
    ["Dal Makhani", 290, "veg", "Black lentils slow-cooked overnight, white butter."],
    ["Butter Chicken", 420, "non_veg", "Tandoori chicken in a tomato-fenugreek gravy."],
    ["Kerala Vegetable Stew", 310, "vegan", "Coconut milk, curry leaves, seasonal vegetables."],
  ],
  Breads: [
    ["Butter Naan", 70, "veg", "Leavened, tandoor-baked, brushed with butter."],
    ["Garlic Kulcha", 90, "veg", "Stuffed with roasted garlic and coriander."],
  ],
  Desserts: [
    ["Gulab Jamun", 150, "veg", "Two warm dumplings, saffron syrup."],
    ["Egg Caramel Custard", 170, "egg", "Baked, set, burnt-sugar top."],
  ],
  Drinks: [
    ["Masala Chaas", 90, "veg", "Spiced buttermilk, roasted cumin."],
    ["Fresh Lime Soda", 110, "vegan", "Sweet, salted or mixed."],
    ["Cold Coffee", 100, "veg", "Blended with ice cream.", [["Small", 100], ["Large", 160]]],
  ],
};

export const DEMO_SLUG = "demo-bistro";

export async function seedDemo(db: AnyDatabase, slug = DEMO_SLUG, name = "Demo Bistro") {
  await db.delete(s.restaurants).where(eq(s.restaurants.slug, slug));

  const [restaurant] = await db.insert(s.restaurants).values({ slug, name }).returning();

  const tables = await db
    .insert(s.diningTables)
    .values(
      Array.from({ length: 8 }, (_, i) => ({
        restaurantId: restaurant.id,
        label: `T${i + 1}`,
        qrToken: newToken(),
        seats: i < 4 ? 2 : 4,
        sortOrder: i,
      })),
    )
    .returning();

  let catOrder = 0;
  for (const [categoryName, items] of Object.entries(MENU)) {
    const [category] = await db
      .insert(s.menuCategories)
      .values({ restaurantId: restaurant.id, name: categoryName, sortOrder: catOrder++ })
      .returning();
    const inserted = await db
      .insert(s.menuItems)
      .values(
        items.map(([itemName, rupees, diet, description], i) => ({
          restaurantId: restaurant.id,
          categoryId: category.id,
          name: itemName,
          description,
          priceMinor: rupees * 100,
          diet,
          sortOrder: i,
        })),
      )
      .returning({ id: s.menuItems.id });
    const variants = items.flatMap(([, , , , v], i) =>
      (v ?? []).map(([variantName, rupees], j) => ({
        restaurantId: restaurant.id,
        menuItemId: inserted[i].id,
        name: variantName,
        priceMinor: rupees * 100,
        sortOrder: j,
      })),
    );
    if (variants.length) await db.insert(s.menuItemVariants).values(variants);
  }

  return { restaurant, tables };
}
