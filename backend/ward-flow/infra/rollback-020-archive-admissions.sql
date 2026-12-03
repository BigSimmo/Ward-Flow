-- Undo migration 020. Run as the migration administrator in one transaction, for example
-- psql "$WARD_SUPABASE_MIGRATION_DATABASE_URL" -v ON_ERROR_STOP=1 --single-transaction -f infra/rollback-020-archive-admissions.sql
-- Narrows the archive table's collections back to three (no admissions or bed releases). Refuses once an admission has been
-- archived: those rows are the only copy of a discharged stay and must not be deleted to fit the old
-- table. The backend accepts versions 5 to the latest (see migrations.mjs), so it keeps working;
-- before 20 it archives no admissions. Refuses unless the database is at exactly 20. Takes
-- migrate()'s lock first, so a migration running at the same moment cannot slip in.
SELECT pg_advisory_xact_lock(782322);
DO $$ BEGIN
  IF (SELECT max(version) FROM ward_flow.migrations) IS DISTINCT FROM 20 THEN
    RAISE EXCEPTION 'Nothing to undo: the database is not at migration 20';
  END IF;
  IF EXISTS (SELECT 1 FROM ward_flow.archived_records WHERE collection IN ('admissions', 'bedReleases')) THEN
    RAISE EXCEPTION 'Archived admissions or bed releases exist and cannot be removed; keep migration 20';
  END IF;
END $$;
ALTER TABLE ward_flow.archived_records DROP CONSTRAINT archived_records_collection_check;
ALTER TABLE ward_flow.archived_records ADD CONSTRAINT archived_records_collection_check CHECK (collection IN ('movements', 'referrals', 'broadcastAlerts'));
DELETE FROM ward_flow.migrations WHERE version = 20;
