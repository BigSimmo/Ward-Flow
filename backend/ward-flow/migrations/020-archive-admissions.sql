-- Discharged stays leave the live board (D-338 item 2, 2 December 2026). An admission that departed
-- more than 30 days ago (7 days when the board is near its size limit) moves into the archive table,
-- with the referral and movements only it kept alive, so the live workspace cannot fill with
-- finished stays and refuse every save. History still shows them: the browser reads them from here.
-- Only the archive table's list of collections widens; no row, grant or policy changes. Nothing
-- behaves differently before this migration: the backend archives admissions only from version 20.
ALTER TABLE ward_flow.archived_records DROP CONSTRAINT archived_records_collection_check;
ALTER TABLE ward_flow.archived_records ADD CONSTRAINT archived_records_collection_check CHECK (collection IN ('movements', 'referrals', 'broadcastAlerts', 'admissions', 'bedReleases'));
INSERT INTO ward_flow.migrations(version) VALUES(20);
