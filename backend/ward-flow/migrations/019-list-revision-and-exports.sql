-- Items 38 and 39 (30 Nov 2026 rulings, privacy audit P1 and P5). Synthetic data only.
-- 38: each whole-list or TV read row also names the board revision the desk was sent, so the
-- exact list on screen can be rebuilt from the append-only history. A row is written for each new
-- revision a desk is sent, not once per 15 minutes. The column is empty on older rows and on
-- record openings.
-- 39: a desk's print, copy and download each write a row ('print', 'copy', 'download'), naming
-- the revision it was taken from. Such a row names no single record: its patient_id is '*'.
-- No row, grant, policy or trigger changes; the table stays append-only.
ALTER TABLE ward_flow.record_access ADD COLUMN snapshot_revision bigint;
ALTER TABLE ward_flow.record_access DROP CONSTRAINT record_access_surface_check;
ALTER TABLE ward_flow.record_access ADD CONSTRAINT record_access_surface_check CHECK (surface IN ('patient', 'movement', 'referral', 'list', 'tv', 'print', 'copy', 'download'));
INSERT INTO ward_flow.migrations(version) VALUES(19);
