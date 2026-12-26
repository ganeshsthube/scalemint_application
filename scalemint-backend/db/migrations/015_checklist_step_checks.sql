-- Persist the detailed launch-readiness and lead follow-up checklist items.
CREATE TABLE IF NOT EXISTS checklist_step_checks (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    checklist_item_id UUID NOT NULL REFERENCES checklist_items(id) ON DELETE CASCADE,
    check_key VARCHAR(80) NOT NULL,
    checked BOOLEAN NOT NULL DEFAULT FALSE,
    updated_at TIMESTAMP WITHOUT TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_by_user_id UUID NULL REFERENCES users(id) ON DELETE SET NULL,
    CONSTRAINT uq_checklist_step_check_key UNIQUE (checklist_item_id, check_key)
);

CREATE INDEX IF NOT EXISTS idx_checklist_step_checks_item
    ON checklist_step_checks(checklist_item_id);

GRANT SELECT, INSERT, UPDATE, DELETE ON checklist_step_checks TO scalemint_app;
