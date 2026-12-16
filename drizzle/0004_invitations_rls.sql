-- Invitations are tenant-owned: same isolation policy and CRUD grant as the rest (ADR-003).
ALTER TABLE invitations ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY tenant_isolation ON invitations
  USING (restaurant_id = app_current_restaurant_id())
  WITH CHECK (restaurant_id = app_current_restaurant_id());
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE, DELETE ON invitations TO restro_app;
