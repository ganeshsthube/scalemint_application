-- Ensure workspace creation dates are always persisted, and repair legacy null values.
ALTER TABLE business_workspaces
    ADD COLUMN IF NOT EXISTS created_at timestamp without time zone;

ALTER TABLE business_workspaces
    ALTER COLUMN created_at SET DEFAULT (CURRENT_TIMESTAMP AT TIME ZONE 'UTC');

UPDATE business_workspaces workspace
SET created_at = COALESCE(
        (SELECT MIN(history.occurred_at) AT TIME ZONE 'UTC'
         FROM workspace_lifecycle_history history
         WHERE history.workspace_id = workspace.id),
        CURRENT_TIMESTAMP AT TIME ZONE 'UTC'
    )
WHERE workspace.created_at IS NULL;

ALTER TABLE business_workspaces
    ALTER COLUMN created_at SET NOT NULL;
