-- PROPOSED, NOT APPLIED. Audit P7 (30 Nov 2026 security and privacy audit, built 5 Dec 2026).
-- Audit rows keep role and place but not which request made them, not the exact role membership
-- the sender was working as, and nothing lasting links an account id to a person. This adds:
--   1. audit.request_id: the x-request-id the server already sends back and logs for each request.
--   2. audit.membership_id: the membership the sender was working as (null for a bootstrap
--      coordinator or the system). No foreign key: the ledger must outlive any membership row.
--   3. ward_flow.account_directory: an append-only list of "this account id is this person",
--      each row written by an access admin when a person is first given a role. A correction is a
--      new row, never an edit. Who enters the label, and what it may hold, is a privacy decision
--      for Josh and the privacy officer first (real names mean real data); nothing writes to it yet.
--
-- This file is deliberately outside migrations/ and is not listed in migrations.mjs, so no deploy
-- or migrate run can apply it. Applying it is a separate step that needs Josh's explicit yes:
--   * move it to migrations/021-audit-request-and-account-directory.sql and add its entry and
--     SHA-256 to MIGRATIONS (migrations.mjs), with a constant for the new first version;
--   * write infra/rollback-021-audit-request-and-account-directory.sql (drop the table and the two
--     columns, refuse when any audit row has a request_id, delete the ledger row);
--   * raise the "5 to 20" ledger range in infra/supabase-runtime-role.sql, postgres-preflight.mjs
--     and provider-portability.test.mjs, and put the 021 rollback first in the rollback chains of
--     account-preferences.test.mjs, archive.test.mjs and forecast-history.test.mjs;
--   * make postgres.mjs `auditInsert` write request_id and membership_id when view.version >= 21
--     (shared-http.mjs would pass its requestId on the view it hands the store).
-- Synthetic data only.
ALTER TABLE ward_flow.audit ADD COLUMN request_id uuid;
ALTER TABLE ward_flow.audit ADD COLUMN membership_id uuid;
CREATE TABLE ward_flow.account_directory (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  workspace_id uuid NOT NULL,
  data_mode text NOT NULL DEFAULT 'prototype' CHECK (data_mode = 'prototype'),
  account_id uuid NOT NULL,
  person_label text NOT NULL CHECK (length(person_label) >= 1 AND length(person_label) <= 200),
  recorded_by uuid NOT NULL,
  recorded_at timestamptz NOT NULL DEFAULT now(),
  FOREIGN KEY (workspace_id, data_mode) REFERENCES ward_flow.workspaces(id, data_mode)
);
CREATE INDEX account_directory_account ON ward_flow.account_directory(workspace_id, account_id, id DESC);
CREATE FUNCTION ward_flow.protect_account_directory() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'Ward Flow account directory entries are append-only';
END $$;
ALTER FUNCTION ward_flow.protect_account_directory() SET search_path = pg_catalog, ward_flow;
CREATE TRIGGER protect_account_directory BEFORE UPDATE OR DELETE OR TRUNCATE ON ward_flow.account_directory
FOR EACH STATEMENT EXECUTE FUNCTION ward_flow.protect_account_directory();
-- The same runtime-only row security as migration 6.
ALTER TABLE ward_flow.account_directory ENABLE ROW LEVEL SECURITY;
CREATE POLICY runtime_only ON ward_flow.account_directory USING (current_user = 'wardflow_backend') WITH CHECK (current_user = 'wardflow_backend');
INSERT INTO ward_flow.migrations(version) VALUES(21);
