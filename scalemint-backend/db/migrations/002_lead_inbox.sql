ALTER TABLE leads ADD COLUMN IF NOT EXISTS external_lead_id varchar(255);
ALTER TABLE leads ADD COLUMN IF NOT EXISTS source_submitted_at timestamptz;
ALTER TABLE leads ADD COLUMN IF NOT EXISTS owner_id uuid REFERENCES users(id) ON DELETE SET NULL;
ALTER TABLE leads ADD COLUMN IF NOT EXISTS labels varchar(255);
CREATE UNIQUE INDEX IF NOT EXISTS uq_leads_external_source ON leads (workspace_id, source, external_lead_id);
CREATE INDEX IF NOT EXISTS idx_lead_stage_history_timeline ON lead_stage_history (lead_id, transitioned_at DESC, id);

CREATE TABLE IF NOT EXISTS lead_sheet_connections (
    workspace_id uuid PRIMARY KEY REFERENCES business_workspaces(id) ON DELETE CASCADE,
    spreadsheet_id varchar(128) NOT NULL,
    tab_name varchar(100) NOT NULL,
    next_row integer NOT NULL DEFAULT 2,
    skipped_rows integer NOT NULL DEFAULT 0,
    last_success timestamptz,
    last_error varchar(255)
);
