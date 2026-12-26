-- Preserve flexible source form answers and report which Sheet headers were recognized.
ALTER TABLE leads
    ADD COLUMN IF NOT EXISTS custom_fields jsonb NOT NULL DEFAULT '{}'::jsonb,
    ADD COLUMN IF NOT EXISTS attribution jsonb NOT NULL DEFAULT '{}'::jsonb;

ALTER TABLE lead_sheet_connections
    ADD COLUMN IF NOT EXISTS last_mapped_fields varchar[] NOT NULL DEFAULT '{}',
    ADD COLUMN IF NOT EXISTS last_preserved_fields varchar[] NOT NULL DEFAULT '{}';

GRANT SELECT, INSERT, UPDATE, DELETE ON lead_sheet_connections TO scalemint_app;
