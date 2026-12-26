ALTER TABLE leads
    ADD COLUMN IF NOT EXISTS follow_up_reminder_sent_at timestamptz;

CREATE TABLE IF NOT EXISTS lead_contact_attempts (
    id uuid PRIMARY KEY,
    lead_id uuid NOT NULL REFERENCES leads(id) ON DELETE CASCADE,
    created_by_id uuid REFERENCES users(id) ON DELETE SET NULL,
    method varchar(20) NOT NULL,
    outcome varchar(32) NOT NULL,
    note varchar(1000),
    attempted_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_lead_contact_attempt_timeline
    ON lead_contact_attempts (lead_id, attempted_at DESC, id DESC);

CREATE INDEX IF NOT EXISTS idx_leads_follow_up_due
    ON leads (follow_up_at)
    WHERE follow_up_at IS NOT NULL AND follow_up_reminder_sent_at IS NULL;
