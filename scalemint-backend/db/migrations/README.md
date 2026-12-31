# ScaleMint database changes

Apply numbered scripts in order to the existing ScaleMint PostgreSQL database with `psql -v ON_ERROR_STOP=1 -f <script>`, using a database role authorized to create indexes. Run concurrent index scripts outside a transaction. Record the script name and applied date with the deployment. Verify that the new indexes are valid in `pg_index` after applying the script.

## Fresh production database

`000_fresh_database_schema.sql` is the schema-only bootstrap for a brand-new, empty database. It contains no application rows or credentials. Create the `scalemint_app` login role first, run `000_fresh_database_schema.sql` once as the database owner, then run `001` through `016` in order. Those numbered scripts bring the baseline up to the same feature level and are written to tolerate objects already present. Never run `000` against a database that already contains ScaleMint tables.

The production profile uses Hibernate `ddl-auto: validate`; it will not create or alter tables. Keep schema changes in reviewed SQL migrations. For each later migration, grant the required table and sequence permissions to `scalemint_app` when the migration runs as a different database owner.

Keep repository queries scoped to the authorized workspace before filtering or paging. Add an index migration when measured query plans show that an important query needs one. The existing Hibernate schema setup remains in use for Eclipse development. Baseline the complete schema in a migration tool before turning off automated schema updates in an existing environment.

`007_client_team_members.sql` adds the `users.enabled` flag and invitation table for client-owned lead teammates. Apply this migration before deploying a build that enables client team invitations. Existing accounts default to enabled; deactivation preserves the account and history while immediately rejecting new authenticated requests.

`008_client_team_app_permissions.sql` grants the default application database role (`scalemint_app`) access to invitation records. Apply it if `007` was run by a different database owner. If `DB_USERNAME` is customized, grant these four table permissions to that configured application role instead.

`009_user_role_constraint.sql` updates the existing `users_role_check` constraint to include all values currently defined in `User.Role`, including client lead teammates and configurable employee roles. Apply as a database owner before deploying builds that create either role.

`010_meeting_invitations.sql` adds meeting duration and records per-recipient email invitation delivery state. Apply as a database owner before deploying meeting email/calendar invitations. Resend must be configured with a verified sender domain and `RESEND_API_KEY`; failed sends remain visible on the meeting for retry. The attached `.ics` file is a standard calendar invitation; recipient acceptance is not synchronized back into ScaleMint.

`011_lead_intake_field_preservation.sql` adds JSONB storage for source-specific lead answers and attribution, plus the last recognized/preserved Google Sheet header names. Apply as a database owner before deploying the mapped lead intake build. It was applied to the local `scalemint` database on 2026-12-21. If `DB_USERNAME` is customized, grant the Sheet connection table permissions to that configured application role instead of `scalemint_app`.

`012_lead_intake_mappings.sql` stores reusable field mappings per workspace and lead source. Apply as a database owner before deploying reusable CSV/Google Sheets mappings. If `DB_USERNAME` is customized, grant the table permissions to that configured application role instead of `scalemint_app`.

`013_secure_password_reset.sql` adds expiring single-use reset tokens and a credential-change timestamp used to invalidate older JWTs. Apply as a database owner before deploying self-service password reset. If `DB_USERNAME` is customized, grant token table permissions to that configured application role instead of `scalemint_app`.

`014_meeting_notes.sql` ensures the meeting notes column exists for the history editor. Apply as a database owner before deploying meeting notes to an environment using Hibernate schema validation.

`015_checklist_step_checks.sql` creates persistent, workspace-scoped detail checks for the pre-launch and lead follow-up milestones. Apply as a database owner before deploying the detailed checklist UI. If `DB_USERNAME` is customized, grant the table permissions to that configured application role instead of `scalemint_app`.
