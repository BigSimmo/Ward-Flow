-- Undo migration 019. Run as the migration administrator in one transaction, for example
-- psql "$WARD_SUPABASE_MIGRATION_DATABASE_URL" -v ON_ERROR_STOP=1 --single-transaction -f infra/rollback-019-list-revision-and-exports.sql
-- Restores the record access log's screen list from 15 and drops the revision column. The log is
-- append-only, so this refuses once a print, copy, download or list revision has been logged: that
-- history cannot be removed to fit the old table. The backend accepts versions 5 to the latest (see
-- migrations.mjs), so it keeps working; before 19 list reads are logged once a window with no
-- revision, and prints, copies and downloads are not logged. Refuses unless the database is at
-- exactly 19. Takes migrate()'s lock first, so a migration running at the same moment cannot slip in.
SELECT pg_advisory_xact_lock(782322);
DO $$ BEGIN
  IF (SELECT max(version) FROM ward_flow.migrations) IS DISTINCT FROM 19 THEN
    RAISE EXCEPTION 'Nothing to undo: the database is not at migration 19';
  END IF;
  IF EXISTS (SELECT 1 FROM ward_flow.record_access WHERE surface IN ('print', 'copy', 'download') OR snapshot_revision IS NOT NULL) THEN
    RAISE EXCEPTION 'Exports or list revisions are logged and cannot be removed; keep migration 19';
  END IF;
END $$;
ALTER TABLE ward_flow.record_access DROP CONSTRAINT record_access_surface_check;
ALTER TABLE ward_flow.record_access ADD CONSTRAINT record_access_surface_check CHECK (surface IN ('patient', 'movement', 'referral', 'list', 'tv'));
ALTER TABLE ward_flow.record_access DROP COLUMN snapshot_revision;
DELETE FROM ward_flow.migrations WHERE version = 19;
