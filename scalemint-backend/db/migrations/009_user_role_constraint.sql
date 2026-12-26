-- Keep the persisted role check in sync with User.Role. The legacy constraint
-- did not allow client lead teammates or newly configured employee roles.
BEGIN;

ALTER TABLE users DROP CONSTRAINT IF EXISTS users_role_check;

ALTER TABLE users
    ADD CONSTRAINT users_role_check CHECK (role IN (
        'ADMIN',
        'CLIENT',
        'CLIENT_TEAM_MEMBER',
        'SALES_CLOSER',
        'ACCOUNT_MANAGER',
        'MEDIA_BUYER',
        'DEVELOPER',
        'DESIGNER',
        'CUSTOM_EMPLOYEE'
    ));

COMMIT;
