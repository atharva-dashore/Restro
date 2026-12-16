-- Tenant isolation with Postgres Row-Level Security.  See docs/architecture.md (ADR-003).
--
-- How it works:
--   * The app connects as the database owner, but every tenant-scoped unit of work runs
--     inside withTenant(), which in one transaction does:
--         SET LOCAL ROLE restro_app;
--         SELECT set_config('app.restaurant_id', '<uuid>', true);
--   * restro_app has no BYPASSRLS, so the policies below filter every read and write.
--   * If app.restaurant_id is unset, the policy compares against NULL and matches nothing:
--     a forgotten tenant context fails closed (empty results / rejected writes).
--   * Both settings are transaction-local, so they are safe with pgbouncer transaction pooling.

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'restro_app') THEN
    CREATE ROLE restro_app NOLOGIN NOBYPASSRLS;
  END IF;
END
$$;
--> statement-breakpoint
GRANT restro_app TO CURRENT_USER;
--> statement-breakpoint
GRANT USAGE ON SCHEMA public TO restro_app;
--> statement-breakpoint
CREATE OR REPLACE FUNCTION app_current_restaurant_id() RETURNS uuid
  LANGUAGE sql STABLE
  AS $$ SELECT nullif(current_setting('app.restaurant_id', true), '')::uuid $$;
--> statement-breakpoint
GRANT EXECUTE ON FUNCTION app_current_restaurant_id() TO restro_app;
--> statement-breakpoint

-- restaurants: a tenant may read and update only itself. Creation happens via the owner
-- connection during onboarding, so restro_app gets no INSERT/DELETE here.
ALTER TABLE restaurants ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY tenant_isolation ON restaurants
  USING (id = app_current_restaurant_id())
  WITH CHECK (id = app_current_restaurant_id());
--> statement-breakpoint
GRANT SELECT, UPDATE ON restaurants TO restro_app;
--> statement-breakpoint

-- Every tenant-owned table gets the same policy and full CRUD for restro_app.
DO $$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY[
    'memberships', 'dining_tables',
    'menu_categories', 'menu_items', 'menu_item_variants',
    'guest_sessions', 'orders', 'order_items', 'service_requests', 'feedback'
  ] LOOP
    EXECUTE format('ALTER TABLE %I ENABLE ROW LEVEL SECURITY', t);
    EXECUTE format(
      'CREATE POLICY tenant_isolation ON %I
         USING (restaurant_id = app_current_restaurant_id())
         WITH CHECK (restaurant_id = app_current_restaurant_id())', t);
    EXECUTE format('GRANT SELECT, INSERT, UPDATE, DELETE ON %I TO restro_app', t);
  END LOOP;
END
$$;
--> statement-breakpoint

-- Audit log is append-only for the app: no UPDATE/DELETE.
ALTER TABLE audit_logs ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY tenant_isolation ON audit_logs
  USING (restaurant_id = app_current_restaurant_id())
  WITH CHECK (restaurant_id = app_current_restaurant_id());
--> statement-breakpoint
GRANT SELECT, INSERT ON audit_logs TO restro_app;
--> statement-breakpoint

-- Staff names are shown on resolved requests; restro_app may read (not write) user rows.
GRANT SELECT (id, name, email, image) ON "user" TO restro_app;
