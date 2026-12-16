import { sql } from "drizzle-orm";
import {
  boolean,
  check,
  foreignKey,
  index,
  integer,
  pgEnum,
  pgTable,
  text,
  unique,
  uuid,
} from "drizzle-orm/pg-core";
import { id, timestamps } from "./_shared";
import { restaurantRef } from "./tenancy";

export const dietType = pgEnum("diet_type", ["veg", "non_veg", "egg", "vegan"]);

export const menuCategories = pgTable(
  "menu_categories",
  {
    id: id(),
    restaurantId: restaurantRef(),
    name: text().notNull(),
    sortOrder: integer().notNull().default(0),
    isActive: boolean().notNull().default(true),
    ...timestamps,
  },
  (t) => [
    index("menu_categories_restaurant_sort_idx").on(t.restaurantId, t.sortOrder),
    // Target for the composite FK below: guarantees items and categories share a tenant.
    unique("menu_categories_id_restaurant_uq").on(t.id, t.restaurantId),
  ],
);

export const menuItems = pgTable(
  "menu_items",
  {
    id: id(),
    restaurantId: restaurantRef(),
    categoryId: uuid().notNull(),
    name: text().notNull(),
    description: text(),
    /** Money is always integer minor units (paise) — never floats. */
    priceMinor: integer().notNull(),
    imageUrl: text(),
    diet: dietType(),
    isAvailable: boolean().notNull().default(true),
    sortOrder: integer().notNull().default(0),
    ...timestamps,
  },
  (t) => [
    foreignKey({
      name: "menu_items_category_fk",
      columns: [t.categoryId, t.restaurantId],
      foreignColumns: [menuCategories.id, menuCategories.restaurantId],
    }).onDelete("cascade"),
    index("menu_items_restaurant_category_sort_idx").on(t.restaurantId, t.categoryId, t.sortOrder),
    unique("menu_items_id_restaurant_uq").on(t.id, t.restaurantId),
    check("menu_items_price_nonnegative", sql`${t.priceMinor} >= 0`),
  ],
);

/**
 * Optional sizes/portions for an item ("Large/Small", "Half/Full", "Plain/Butter/Garlic").
 * When an item has variants, guests must pick one and the variant price is charged;
 * `menu_items.price_minor` then acts as the "from" price shown on the menu card.
 */
export const menuItemVariants = pgTable(
  "menu_item_variants",
  {
    id: id(),
    restaurantId: restaurantRef(),
    menuItemId: uuid().notNull(),
    name: text().notNull(),
    priceMinor: integer().notNull(),
    sortOrder: integer().notNull().default(0),
    ...timestamps,
  },
  (t) => [
    foreignKey({
      name: "menu_item_variants_item_fk",
      columns: [t.menuItemId, t.restaurantId],
      foreignColumns: [menuItems.id, menuItems.restaurantId],
    }).onDelete("cascade"),
    index("menu_item_variants_item_sort_idx").on(t.menuItemId, t.sortOrder),
    check("menu_item_variants_price_nonnegative", sql`${t.priceMinor} >= 0`),
  ],
);
