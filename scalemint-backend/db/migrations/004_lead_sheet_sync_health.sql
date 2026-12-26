ALTER TABLE lead_sheet_connections
    ADD COLUMN IF NOT EXISTS last_attempt timestamptz,
    ADD COLUMN IF NOT EXISTS last_imported integer NOT NULL DEFAULT 0,
    ADD COLUMN IF NOT EXISTS total_imported bigint NOT NULL DEFAULT 0,
    ADD COLUMN IF NOT EXISTS last_duplicates integer NOT NULL DEFAULT 0,
    ADD COLUMN IF NOT EXISTS total_duplicates bigint NOT NULL DEFAULT 0,
    ADD COLUMN IF NOT EXISTS last_skipped integer NOT NULL DEFAULT 0;
