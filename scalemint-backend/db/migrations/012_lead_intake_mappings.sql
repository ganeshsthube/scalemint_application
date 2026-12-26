-- Reusable source field mappings scoped to a workspace and intake source.
CREATE TABLE IF NOT EXISTS lead_intake_mappings (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    workspace_id uuid NOT NULL REFERENCES business_workspaces(id) ON DELETE CASCADE,
    source varchar(40) NOT NULL,
    field_mappings jsonb NOT NULL DEFAULT '{}'::jsonb,
    updated_by uuid REFERENCES users(id) ON DELETE SET NULL,
    updated_at timestamptz NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT uq_lead_intake_mapping_workspace_source UNIQUE (workspace_id, source)
);

GRANT SELECT, INSERT, UPDATE, DELETE ON lead_intake_mappings TO scalemint_app;
