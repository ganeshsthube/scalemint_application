-- 007 may already have been applied by the database owner. Grant the application role
-- access to the invitation table so the backend can list, create, revoke, and accept invites.
GRANT SELECT, INSERT, UPDATE, DELETE ON client_team_invitations TO scalemint_app;
