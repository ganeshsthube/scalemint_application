-- Client-side lead users share the client's workspace and are disabled without deleting history.
ALTER TABLE users
    ADD COLUMN IF NOT EXISTS enabled boolean NOT NULL DEFAULT true;

CREATE TABLE IF NOT EXISTS client_team_invitations (
    id uuid PRIMARY KEY,
    workspace_id uuid NOT NULL REFERENCES business_workspaces(id) ON DELETE CASCADE,
    name varchar(120) NOT NULL,
    email varchar(254) NOT NULL,
    token_hash varchar(64) NOT NULL UNIQUE,
    status varchar(16) NOT NULL DEFAULT 'PENDING',
    expires_at timestamptz NOT NULL,
    invited_by_id uuid NOT NULL REFERENCES users(id),
    created_at timestamptz NOT NULL DEFAULT now(),
    accepted_at timestamptz,
    CONSTRAINT chk_client_team_invitation_status CHECK (status IN ('PENDING', 'ACCEPTED', 'REVOKED'))
);

CREATE INDEX IF NOT EXISTS idx_client_team_invite_workspace
    ON client_team_invitations (workspace_id, status, expires_at);

-- The app connects as scalemint_app by default; migrations are commonly run by postgres.
GRANT SELECT, INSERT, UPDATE, DELETE ON client_team_invitations TO scalemint_app;
