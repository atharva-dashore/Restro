/**
 * Live service: guest visits, orders and table requests (waiter calls etc.).
 * Hot tables — every index here serves a dashboard or guest query; see docs/Database.md.
 */
import { sql } from "drizzle-orm";
import {
  check,
  foreignKey,
  index,
  integer,
  pgEnum,
  pgTable,
  smallint,
  text,
  timestamp,
  unique,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";
import { user } from "./auth";
import { id, timestamps } from "./_shared";
import { menuItems } from "./menu";
import { diningTables, restaurantRef } from "./tenancy";

export const orderStatus = pgEnum("order_status", [
  "placed",
  "accepted",
  "preparing",
  "ready",
  "served",
  "cancelled",
]);

export const requestType = pgEnum("request_type", [
  "waiter",
  "water",
  "finger_bowl",
  "cleaning",
  "cutlery",
  "bill",
  "other",
]);

export const requestStatus = pgEnum("request_status", ["open", "acknowledged", "resolved"]);

/** One guest's visit at one table. Created when they enter their name; no account. */
export const guestSessions = pgTable(
  "guest_sessions",
  {
    id: id(),
    restaurantId: restaurantRef(),
    tableId: uuid().notNull(),
    guestName: text().notNull(),
    startedAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
    lastSeenAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
    endedAt: timestamp({ withTimezone: true }),
  },
  (t) => [
    foreignKey({
      name: "guest_sessions_table_fk",
      columns: [t.tableId, t.restaurantId],
      foreignColumns: [diningTables.id, diningTables.restaurantId],
    }).onDelete("cascade"),
    unique("guest_sessions_id_restaurant_uq").on(t.id, t.restaurantId),
    index("guest_sessions_restaurant_table_idx").on(t.restaurantId, t.tableId, t.startedAt.desc()),
    // Live board: "who is seated now". Partial, so closed visits cost nothing.
    index("guest_sessions_open_idx").on(t.restaurantId, t.startedAt.desc()).where(sql`ended_at is null`),
    check("guest_sessions_name_len", sql`char_length(${t.guestName}) between 1 and 40`),
  ],
);

export const orders = pgTable(
  "orders",
  {
    id: id(),
    restaurantId: restaurantRef(),
    tableId: uuid().notNull(),
    guestSessionId: uuid().notNull(),
    /** Per-restaurant human number from restaurants.order_counter. */
    number: integer().notNull(),
    status: orderStatus().notNull().default("placed"),
    note: text(),
    subtotalMinor: integer().notNull(),
    /** Client-generated key; a retried/double-tapped submit returns the same order. */
    idempotencyKey: text().notNull(),
    ...timestamps,
  },
  (t) => [
    foreignKey({
      name: "orders_table_fk",
      columns: [t.tableId, t.restaurantId],
      foreignColumns: [diningTables.id, diningTables.restaurantId],
    }),
    foreignKey({
      name: "orders_guest_session_fk",
      columns: [t.guestSessionId, t.restaurantId],
      foreignColumns: [guestSessions.id, guestSessions.restaurantId],
    }),
    unique("orders_id_restaurant_uq").on(t.id, t.restaurantId),
    uniqueIndex("orders_restaurant_idempotency_uq").on(t.restaurantId, t.idempotencyKey),
    uniqueIndex("orders_restaurant_number_uq").on(t.restaurantId, t.number),
    // Dashboard: "active orders for my restaurant, newest first".
    index("orders_restaurant_status_created_idx").on(t.restaurantId, t.status, t.createdAt.desc()),
    // "Has this table any orders?" (closing or deleting a table), and the table FK check.
    index("orders_table_idx").on(t.tableId),
    // Guest: "my orders this visit".
    index("orders_guest_session_idx").on(t.guestSessionId),
    check("orders_subtotal_nonnegative", sql`${t.subtotalMinor} >= 0`),
  ],
);

export const orderItems = pgTable(
  "order_items",
  {
    id: id(),
    restaurantId: restaurantRef(),
    orderId: uuid().notNull(),
    /** Nullable: the menu item may be deleted later; the snapshot below keeps the bill intact. */
    menuItemId: uuid(),
    nameSnapshot: text().notNull(),
    /** Variant chosen ("Large"), snapshotted like the name. Null for single-price items. */
    variantSnapshot: text(),
    unitPriceMinor: integer().notNull(),
    quantity: smallint().notNull(),
    note: text(),
  },
  (t) => [
    foreignKey({
      name: "order_items_order_fk",
      columns: [t.orderId, t.restaurantId],
      foreignColumns: [orders.id, orders.restaurantId],
    }).onDelete("cascade"),
    foreignKey({
      name: "order_items_menu_item_fk",
      columns: [t.menuItemId],
      foreignColumns: [menuItems.id],
    }).onDelete("set null"),
    index("order_items_order_idx").on(t.orderId),
    check("order_items_quantity_range", sql`${t.quantity} between 1 and 50`),
    check("order_items_price_nonnegative", sql`${t.unitPriceMinor} >= 0`),
  ],
);

export const serviceRequests = pgTable(
  "service_requests",
  {
    id: id(),
    restaurantId: restaurantRef(),
    tableId: uuid().notNull(),
    guestSessionId: uuid(),
    type: requestType().notNull(),
    status: requestStatus().notNull().default("open"),
    note: text(),
    resolvedBy: text().references(() => user.id, { onDelete: "set null" }),
    resolvedAt: timestamp({ withTimezone: true }),
    ...timestamps,
  },
  (t) => [
    foreignKey({
      name: "service_requests_table_fk",
      columns: [t.tableId, t.restaurantId],
      foreignColumns: [diningTables.id, diningTables.restaurantId],
    }).onDelete("cascade"),
    index("service_requests_restaurant_status_created_idx").on(
      t.restaurantId,
      t.status,
      t.createdAt.desc(),
    ),
    // At most one open request of each type per table: repeat taps collapse into one.
    uniqueIndex("service_requests_one_open_per_type_uq")
      .on(t.restaurantId, t.tableId, t.type)
      .where(sql`status <> 'resolved'`),
  ],
);

export const feedback = pgTable(
  "feedback",
  {
    id: id(),
    restaurantId: restaurantRef(),
    guestSessionId: uuid().notNull(),
    rating: smallint().notNull(),
    comment: text(),
    createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    foreignKey({
      name: "feedback_guest_session_fk",
      columns: [t.guestSessionId, t.restaurantId],
      foreignColumns: [guestSessions.id, guestSessions.restaurantId],
    }).onDelete("cascade"),
    uniqueIndex("feedback_guest_session_uq").on(t.guestSessionId),
    index("feedback_restaurant_created_idx").on(t.restaurantId, t.createdAt.desc()),
    check("feedback_rating_range", sql`${t.rating} between 1 and 5`),
  ],
);
