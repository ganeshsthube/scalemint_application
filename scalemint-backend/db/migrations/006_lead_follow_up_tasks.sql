CREATE TABLE IF NOT EXISTS lead_follow_ups (
    id uuid PRIMARY KEY,
    lead_id uuid NOT NULL REFERENCES leads(id) ON DELETE CASCADE,
    action varchar(200) NOT NULL,
    due_at timestamptz NOT NULL,
    assigned_to_id uuid REFERENCES users(id) ON DELETE SET NULL,
    status varchar(16) NOT NULL DEFAULT 'OPEN',
    reminder_sent_at timestamptz,
    outcome varchar(32),
    completion_note varchar(1000),
    contact_method varchar(20),
    completed_at timestamptz,
    completed_by_id uuid REFERENCES users(id) ON DELETE SET NULL,
    cancelled_at timestamptz,
    cancelled_by_id uuid REFERENCES users(id) ON DELETE SET NULL,
    cancellation_reason varchar(200),
    created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_lead_follow_up_timeline
    ON lead_follow_ups (lead_id, created_at DESC, id DESC);

CREATE INDEX IF NOT EXISTS idx_lead_follow_up_due
    ON lead_follow_ups (status, due_at, reminder_sent_at);

CREATE UNIQUE INDEX IF NOT EXISTS uq_lead_one_open_follow_up
    ON lead_follow_ups (lead_id) WHERE status = 'OPEN';

INSERT INTO lead_follow_ups (id, lead_id, action, due_at, assigned_to_id, status, reminder_sent_at, created_at)
SELECT gen_random_uuid(), l.id, COALESCE(NULLIF(btrim(l.next_action), ''), 'Follow up with lead'),
       l.follow_up_at, l.owner_id, 'OPEN', l.follow_up_reminder_sent_at, now()
FROM leads l
WHERE (l.next_action IS NOT NULL OR l.follow_up_at IS NOT NULL)
  AND l.stage NOT IN ('WON', 'LOST')
  AND NOT EXISTS (
      SELECT 1 FROM lead_follow_ups f WHERE f.lead_id = l.id AND f.status = 'OPEN'
  );
