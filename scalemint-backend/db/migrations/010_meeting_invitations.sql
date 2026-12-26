-- Add meeting duration and invitation revision metadata.
ALTER TABLE meetings
    ADD COLUMN IF NOT EXISTS duration_minutes integer NOT NULL DEFAULT 60,
    ADD COLUMN IF NOT EXISTS invitation_sequence integer NOT NULL DEFAULT 0,
    ADD COLUMN IF NOT EXISTS last_invitation_action varchar(16) NOT NULL DEFAULT 'REQUEST';

DO $$
BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'chk_meeting_duration_minutes') THEN
        ALTER TABLE meetings ADD CONSTRAINT chk_meeting_duration_minutes
            CHECK (duration_minutes BETWEEN 15 AND 240);
    END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'chk_meeting_invitation_action') THEN
        ALTER TABLE meetings ADD CONSTRAINT chk_meeting_invitation_action
            CHECK (last_invitation_action IN ('REQUEST', 'UPDATE', 'CANCEL'));
    END IF;
END $$;

CREATE TABLE IF NOT EXISTS meeting_invitation_deliveries (
    id uuid PRIMARY KEY,
    meeting_id uuid NOT NULL REFERENCES meetings(id) ON DELETE CASCADE,
    recipient_email varchar(254) NOT NULL,
    recipient_name varchar(160),
    action varchar(16) NOT NULL CHECK (action IN ('REQUEST', 'UPDATE', 'CANCEL')),
    sequence integer NOT NULL,
    status varchar(16) NOT NULL DEFAULT 'PENDING' CHECK (status IN ('PENDING', 'SENT', 'FAILED')),
    last_error varchar(1000),
    resend_email_id varchar(100),
    attempted_at timestamptz,
    sent_at timestamptz,
    created_at timestamptz NOT NULL DEFAULT now(),
    updated_at timestamptz NOT NULL DEFAULT now(),
    CONSTRAINT uq_meeting_invitation_delivery UNIQUE (meeting_id, recipient_email, sequence)
);

CREATE INDEX IF NOT EXISTS idx_meeting_invite_latest
    ON meeting_invitation_deliveries (meeting_id, sequence, status);

GRANT SELECT, INSERT, UPDATE, DELETE ON meeting_invitation_deliveries TO scalemint_app;
