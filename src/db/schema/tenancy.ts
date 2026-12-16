/**
 * Tenancy: a restaurant is the tenant. Every tenant-owned row carries `restaurant_id`
 * and is protected by Row-Level Security (see drizzle/0001_rls.sql).
 */
import { sql } from "drizzle-orm";
import {
  boolean,
  check,
  index,
  integer,
  jsonb,
  pgEnum,
  pgTable,
  text,
  timestamp,
  unique,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";
import { id, timestamps } from "./_shared";
import { user } from "./auth";

export const restaurantStatus = pgEnum("restaurant_status", ["active", "suspended"]);
export const memberRole = pgEnum("member_role", ["owner", "manager", "staff"]);

export const restaurants = pgTable("restaurants", {
  id: id(),
  /** Public, URL-safe handle used in guest links: /r/{slug}/t/{token}. */
  slug: text().notNull().unique(),
  name: text().notNull(),
  /** Short place line under the name on guest screens: "Transport Nagar, Korba". */
  locality: text(),
  /** Full postal address (bills, legal pages). */
  address: text(),
  /** Public contact number, E.164-ish digits as entered. */
  phone: text(),
  /** Brand colour (#RRGGBB). Becomes the guest UI's spot ink, contrast-corrected (ADR-012). */
  accentColor: text(),
  logoUrl: text(),
  currency: text().notNull().default("INR"),
  timezone: text().notNull().default("Asia/Kolkata"),
  status: restaurantStatus().notNull().default("active"),
  /** Monotonic counter for human-friendly order numbers (#1042). Bumped atomically. */
  orderCounter: integer().notNull().default(0),
  ...timestamps,
}, (t) => [
  check("restaurants_accent_hex", sql`${t.accentColor} IS NULL OR ${t.accentColor} ~ '^#[0-9A-Fa-f]{6}$'`),
  check("restaurants_slug_format", sql`${t.slug} ~ '^[a-z0-9][a-z0-9-]{1,38}[a-z0-9]$'`),
]);

/** Tenant reference used by every tenant-owned table. */
export const restaurantRef = () =>
  uuid()
    .notNull()
    .references(() => restaurants.id, { onDelete: "cascade" });

export const memberships = pgTable(
  "memberships",
  {
    id: id(),
    restaurantId: restaurantRef(),
    userId: text()
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    role: memberRole().notNull().default("staff"),
    ...timestamps,
  },
  (t) => [
    uniqueIndex("memberships_restaurant_user_uq").on(t.restaurantId, t.userId),
    index("memberships_user_idx").on(t.userId),
  ],
);

export const diningTables = pgTable(
  "dining_tables",
  {
    id: id(),
    restaurantId: restaurantRef(),
    /** What guests and staff see: "T4", "Patio 2". */
    label: text().notNull(),
    /** Opaque, unguessable token printed in the QR. Rotatable without reprinting labels. */
    qrToken: text().notNull().unique(),
    seats: integer(),
    isActive: boolean().notNull().default(true),
    sortOrder: integer().notNull().default(0),
    ...timestamps,
  },
  (t) => [
    uniqueIndex("dining_tables_restaurant_label_uq").on(t.restaurantId, t.label),
    // Composite FK target so guest sessions/orders can't point at another tenant's table.
    unique("dining_tables_id_restaurant_uq").on(t.id, t.restaurantId),
  ],
);

export const auditLogs = pgTable(
  "audit_logs",
  {
    id: id(),
    restaurantId: restaurantRef(),
    actorUserId: text().references(() => user.id, { onDelete: "set null" }),
    action: text().notNull(),
    entity: text().notNull(),
    entityId: text(),
    meta: jsonb().$type<Record<string, unknown>>(),
    createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("audit_logs_restaurant_created_idx").on(t.restaurantId, t.createdAt.desc())],
);

/**
 * Team invitations, shared as a link (WhatsApp, SMS) — no email provider needed.
 * Only a SHA-256 of the token is stored, so a DB leak can't be replayed as invites.
 * Single use; expires after 7 days; owners can revoke. Accepting resolves the token
 * across tenants with systemDb (audited exception, like QR resolution — ADR-003).
 */
export const invitations = pgTable(
  "invitations",
  {
    id: id(),
    restaurantId: restaurantRef(),
    role: memberRole().notNull().default("staff"),
    tokenHash: text().notNull().unique(),
    createdBy: text().references(() => user.id, { onDelete: "set null" }),
    expiresAt: timestamp({ withTimezone: true }).notNull(),
    acceptedBy: text().references(() => user.id, { onDelete: "set null" }),
    acceptedAt: timestamp({ withTimezone: true }),
    revokedAt: timestamp({ withTimezone: true }),
    createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("invitations_restaurant_created_idx").on(t.restaurantId, t.createdAt.desc())],
);
