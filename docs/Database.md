# Database

Postgres. Schema source of truth: `src/db/schema/*.ts`. Migrations: `drizzle/` (generated, plus custom SQL). Column names are snake_case (Drizzle `casing: "snake_case"`); TS fields are camelCase.

## Conventions
- PK `id uuid default gen_random_uuid()`. Better Auth tables use `text` ids (the library generates them).
- `created_at` / `updated_at` are `timestamptz`, so every timestamp carries its time zone.
- Money is `integer` minor units (`*_minor`, paise).
- Every tenant-owned table has `restaurant_id → restaurants.id ON DELETE CASCADE`.
- Cross-table references inside a tenant use **composite FKs** `(x_id, restaurant_id)` → `(id, restaurant_id)`, so a row can never point at another tenant's row.

## Tables
**Auth (Better Auth, not tenant-scoped)**: `user`, `session`, `account`, `verification`, `rate_limit` (key, count, last_request; shared limiter storage, ADR-013).

**Tenancy**
- `restaurants` — the tenant. `slug` (unique, permanent, used in guest URLs; check: 3–40 of a–z, 0–9, hyphen), `name`, `locality` (area line under the name), `address`, `phone`, `accent_color` (check: #RRGGBB or null), `logo_url`, `currency` (INR), `timezone`, `status`, `order_counter`.
- `memberships` — user ↔ restaurant with `role` (owner | manager | staff). Unique (restaurant_id, user_id).
- `dining_tables` — `label` (unique per restaurant), `qr_token` (globally unique, opaque, rotatable), `seats`, `is_active`, `sort_order`.
- `invitations` — `role`, `token_hash` (SHA-256 hex of the link token, unique; the token is never stored), `created_by`, `expires_at` (7 days), `accepted_by`/`accepted_at`, `revoked_at`. Index (restaurant_id, created_at desc). RLS like other tenant tables. Acceptance by token uses systemDb (ADR-003, ADR-015).
- `audit_logs` — who did what (`action`, `entity`, `entity_id`, `meta jsonb`). Append-only for the app role.

**Menu**
- `menu_categories` — `name`, `sort_order`, `is_active`.
- `menu_items` — `category_id` (composite FK), `name`, `description`, `price_minor` (≥ 0; the "from" price when variants exist), `image_url`, `diet` (veg | non_veg | egg | vegan), `is_available`, `sort_order`.
- `menu_item_variants` — `menu_item_id` (composite FK), `name` ("Large"), `price_minor`, `sort_order`.

**Service**
- `guest_sessions` — one guest visit at a table: `guest_name` (1–40 chars), `started_at`, `last_seen_at`, `ended_at`.
- `orders` — `table_id`, `guest_session_id` (composite FKs), `number` (unique per restaurant, from `order_counter`), `status` (placed → preparing → ready → served, or cancelled; `accepted` still exists and counts as preparing, ADR-019), `note`, `subtotal_minor`, `idempotency_key` (unique per restaurant).
- `order_items` — snapshot of `name_snapshot`, `variant_snapshot`, `unit_price_minor`, `quantity` (1–50), `note`; `menu_item_id` is set to null if the item is deleted.
- `service_requests` — `type` (waiter | water | finger_bowl | cleaning | cutlery | bill | other), `status` (open | acknowledged | resolved), `resolved_by`, `resolved_at`.
- `feedback` — `rating` 1–5, `comment`; one per guest session.

## Indexes, and the query each one serves
- `orders (restaurant_id, status, created_at desc)` — dashboard: active orders, newest first.
- `orders (guest_session_id)` — guest: "my orders".
- `orders (table_id)` — closing a table, "does this table have orders?", and the table FK check.
- `orders (restaurant_id, number)` (unique).
- `guest_sessions (restaurant_id, started_at desc) WHERE ended_at IS NULL` — board: who is seated now.
- `service_requests (restaurant_id, status, created_at desc)` — dashboard: open requests.
- `service_requests (restaurant_id, table_id, type) WHERE status <> 'resolved'` (unique) — dedupes repeat taps.
- `menu_items (restaurant_id, category_id, sort_order)`, `menu_item_variants (menu_item_id, sort_order)` — menu render.
- `guest_sessions (restaurant_id, table_id, started_at desc)` — current visitors at a table.
- `audit_logs (restaurant_id, created_at desc)`, `feedback (restaurant_id, created_at desc)`.
- `dining_tables.qr_token` (unique) — QR resolution.

## Row-Level Security (drizzle/0001_rls.sql)
- Role `restro_app` NOLOGIN NOBYPASSRLS, granted to the migration user so the app can `SET LOCAL ROLE`.
- `app_current_restaurant_id()` reads `current_setting('app.restaurant_id', true)`, returning null when unset, so access fails closed.
- Policy `tenant_isolation` (USING + WITH CHECK) on every tenant table; `restaurants` is matched on `id`.
- Grants: full CRUD on tenant tables; `restaurants` SELECT/UPDATE only; `audit_logs` SELECT/INSERT only; `user` SELECT on (id, name, email, image).

## Migrations
- `0000_init.sql` — generated tables, enums, FKs, indexes, checks.
- `0001_rls.sql` — custom: role, function, policies, grants.
- `0002_restaurant_profile_rate_limit.sql` — restaurant profile columns + checks; `rate_limit` table.
- `0005_request_limits.sql` — `request_limits` (key pk, window_start, count) for guest rate limits; not tenant data, no RLS (systemDb only).
- `0003_invitations.sql` — invitations table. `0004_invitations_rls.sql` — custom: its policy and grants.
- `0006_live_board.sql` — indexes `guest_sessions_open_idx`, `orders_table_idx`.
- Workflow: edit schema → `npm run db:generate` → review the SQL → `npm run db:migrate` (`scripts/db-migrate.ts`: direct host, one at a time under a lock; also runs before each deploy).
- Keep migrations additive, so the previous version still works if a deploy is undone.
- Queries inside `runInTenant` stop after 15 s. Expired counters and sign-ins are deleted daily (`src/server/housekeeping.ts`).
- 2026-12-14: Migrations regenerated from scratch to add variants before any database existed. From now on, migrations are append-only.

## Environments
- **Neon** project (Postgres, AWS Singapore `ap-southeast-1` since 2026-12-16; the old us-east-1 project is kept as `OLD_DATABASE_URL`). The app uses the pooled host (`-pooler`); tooling derives the direct host automatically (`scripts/db-url.ts`).
- `npm run db:check` runs the live isolation smoke test against the configured database.

## Moving to another region
A Neon project can't change region, so we copy to a new one. Neon has Singapore (`aws-ap-southeast-1`) but not Mumbai.
1. Create a Neon project in **AWS Singapore**. Neon Auth isn't needed.
2. Add its connection string to `.env.local` as `NEW_DATABASE_URL=...`.
3. Stop the app, then run `npm run db:move`. It prints both round-trip times, runs the migrations, copies all `public` tables in one transaction, compares row counts and switches `.env.local`.
4. Run `npm run db:check` and start the app.

The old database is never written, and its address stays as `OLD_DATABASE_URL`. To go back, rename the keys. Delete the old project only when you are happy with the new one.

## Seed
`npm run db:seed` loads the "Demo Bistro" tenant (8 tables, 5 categories, variants on Cold Coffee) and prints a guest URL for each table. It refuses to run in production.
