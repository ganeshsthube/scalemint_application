# ScaleMint Deployment Readiness

**Reviewed:** 26 December 2026
**Scope:** deployment workspace `scalemint`; no production deployment has been performed.

## Source of truth

The deployment workspace contains the current application:

- `scalemint-frontend/` — React, TypeScript and Vite client.
- `scalemint-backend/` — Spring Boot API, PostgreSQL entities, and the current backend features.
- `docs/` — product and developer documentation.

The separate `ClaudePlayground/scalemint-backend` folder is an older standalone backend. Its Java source has 156 files; the deployment workspace has 186. The deployment workspace also contains newer features and the employee role catalog. Do not copy the older backend over the deployment workspace.

## Current local setup

- PostgreSQL is the application's database.
- The Vite development proxy reads `SCALEMINT_API_TARGET` from `scalemint-frontend/.env.development.local`; it currently points to port `8083`.
- Backend configuration is read from environment variables or a local git-ignored `scalemint-backend/.env`; `run-local.ps1` validates required local settings and starts Spring Boot on port `8083` for the current Vite proxy.
- The API uses same-origin `/api` URLs in the frontend. A production host must route `/api/*` to Spring Boot and serve frontend routes with SPA fallback.
- Backend uploads (contracts, signatures and chat attachments) live under `scalemint-backend/uploads`; the directory must use persistent storage and must be backed up. Client marketing media stays in the client’s Google Drive folder; ScaleMint stores only its link.
- Local database schema updates currently use Hibernate `ddl-auto: update`.
- The `prod` Spring profile now overrides this with `ddl-auto: validate`, hides server error details, and honors reverse-proxy forwarding headers. Production must be started with `SPRING_PROFILES_ACTIVE=prod` after applying the reviewed migration set; local development keeps its existing update behavior.

## Runtime configuration audit

The backend reads `scalemint-backend/.env` locally because `application.yml` imports that file from the backend working directory. `run-local.ps1` changes to that directory and validates the local database password, JWT secret, Resend API key, and sender address before starting. The actual `.env` is intentionally ignored by Git; only `.env.example` is tracked. **Copying the source folder or deploying the Git repository does not copy secrets into the production runtime.** Add each value to the production host's environment/secret store and verify it there before release.

The local `.env` was audited on 16 December 2026 without displaying secret values: database credentials, JWT secret, Resend settings, URLs, upload path, Sheets path, poll interval and scheduler flag were populated; `ADMIN_SEED_PASSWORD` was empty. Lead email delivery was then confirmed working after verifying the sender domain. This describes the local environment only; production host values remain unverified because no production host has been selected.

| Setting | Required in production? | Purpose / deployment check |
|---|---:|---|
| `SPRING_DATASOURCE_URL` | Yes | Override the local `jdbc:postgresql://localhost:5432/scalemint` URL with the production PostgreSQL connection string. The current `.env.example` does not list this Spring override. |
| `DB_USERNAME`, `DB_PASSWORD` | Yes | Production database account. Use a private, least-privilege credential and keep it outside the repository. |
| `JWT_SECRET` | Yes | Stable, high-entropy signing secret. Store it in the host's secret manager and preserve it between releases; rotating it signs out existing sessions. |
| `RESEND_API_KEY` | Yes for email delivery | Runtime secret. The local key is not deployed by Git or by the frontend build. Verify this key exists in the production service environment. |
| `RESEND_FROM_EMAIL` | Yes for email delivery | Sender address on a domain verified in the ScaleMint Resend account. Local delivery was confirmed after domain verification. |
| `FRONTEND_URL` | Yes | Public HTTPS app origin used in emails and account links; replace the local default. |
| `SERVER_PORT` / host port | Yes | Bind to the port assigned by the host. The local script forces `8083`; production must use the host-provided value. |
| `UPLOAD_DIR` | Yes | Persistent mount for contracts, signatures and chat attachments. Back it up with the database. |
| `GOOGLE_SHEETS_CREDENTIALS_FILE` | If Sheets sync is used | Path to a mounted service-account JSON secret file. Grant read-only spreadsheet access only to the required sheets. |
| `SCALEMINT_SHEETS_POLL_MS` | If Sheets sync is used | Polling interval; choose it with Sheets quotas and expected lead latency in mind. |
| `SCALEMINT_SCHEDULING_ENABLED` | Yes | Keep enabled for scheduled payment reminders, trial reminders, service pauses and Sheet polling where applicable. |
| `ADMIN_SEED_EMAIL`, `ADMIN_SEED_PASSWORD` | Initial bootstrap only | Set only to create the first admin on a fresh database. After confirming access, remove the seed password from the runtime configuration. It is empty in the current local `.env`. |
| `VITE_PUBLIC_SITE_URL` | Yes for public site metadata | Frontend **build-time** public HTTPS origin for canonical URL and sitemap generation. It is not a runtime backend secret. |
| `SCALEMINT_API_TARGET` | No in production | Vite development-server proxy target only. Production serves the SPA and routes same-origin `/api/*` to the backend instead. |

### Release checks that prevent configuration surprises

- Before deploying, compare the production host's configured variable **names** with the table above; never paste values into GitHub issues, build logs or this document. Check the host runtime, not only the developer's `.env`.
- Confirm the backend health route `/api/health`, database connectivity, login, and one email delivered from a verified sender. The current health route is a basic application response; it does not prove Resend, Sheets, storage or database readiness.
- Verify an uploaded contract and chat image still open after a backend restart/redeploy. Verify the client’s Google Drive link opens for authorized ScaleMint staff.
- Keep one backend replica while scheduled work is enabled. Scheduled jobs currently have no distributed lock; multiple replicas could send duplicate reminders, retry the same lead digest, or poll Sheets concurrently.
- Deploy the frontend and backend behind HTTPS with same-origin `/api` routing and SPA fallback. Webhook CORS is intentionally open to client websites only under `/api/webhooks/**`; the rest of the API is intended to be same-origin and JWT protected.
- Back up PostgreSQL and uploaded files together, and rehearse restore before importing production client records.
- Keep production, staging and local secrets/data separate. Never migrate the current local test database or its client uploads into production by default.

## Readiness gaps before public production

1. **Choose a host and runtime.** No provider-specific deployment setup exists yet. The hosting target determines the container, networking, TLS, storage and release configuration.
2. **Set production configuration outside source control.** Required runtime values include `DB_PASSWORD` and a stable, high-entropy `JWT_SECRET`. Configure `RESEND_API_KEY` as a secret and `RESEND_FROM_EMAIL` as a verified sender; set `FRONTEND_URL` to the public app URL and `SERVER_PORT` to the host's assigned port. Add these to the hosting provider's runtime secret/config store. Mount Google Sheets service-account JSON as a secret file and set `GOOGLE_SHEETS_CREDENTIALS_FILE` to that path if Sheets sync is enabled. When GitHub CI/CD is added, use GitHub Actions secrets only to transfer values securely to the host; the running backend must receive them through its runtime environment/secret manager. Never bake secrets into the frontend build, Docker image, YAML, or repository.
3. **Adopt database migrations.** `db/migrations` contains incremental scripts, not a complete baseline for a fresh production database. Establish and verify the schema migration path before relying on an empty production database. Review and apply the required migrations through `015_checklist_step_checks.sql` in order before deploying code that expects their columns/tables. Migration 006 backfills existing follow-up fields into task records; migration 010 adds meeting duration and invitation delivery records; migration 011 adds flexible lead source answers and intake mapping status; migration 012 adds workspace/source mapping profiles; migration 013 adds secure password reset and JWT invalidation on credential change; migration 014 adds meeting notes; migration 015 adds detailed checklist step checks. Record which migrations have run in each environment. Do not disable Hibernate schema updates until the baseline and migration sequence have been validated.
4. **Provide persistent upload storage.** Do not bake `uploads/` into an image or commit it. Configure a persistent disk or object store, retention, access controls and backup/restore.
5. **Set public URLs and routing.** Configure `VITE_PUBLIC_SITE_URL` at frontend build time for canonical/SEO metadata. Configure HTTPS, SPA fallback and `/api` reverse proxying on the chosen host.
6. **Set up release automation.** A GitHub `origin` remote is configured, but the current workspace has uncommitted changes and no Docker/host configuration or CI/CD workflow. Review and commit the release, then add CI and deployment automation after the host is chosen; build artifacts should be produced by CI rather than committed.
7. **Add release verification.** The frontend production build passed when output was directed to a fresh temporary directory; replacing the existing `dist/robots.txt` was denied by Windows. The backend's 221 main sources compiled, but `mvn test` did not complete: Java 23 emits an archive access exception while closing a dependency JAR from the OneDrive-backed Maven cache, then test compilation reports project packages missing. The Java 17 retry is not a valid substitute for the Java 21 target. Establish a clean Java 21 CI build and resolve the test compile before production. The frontend build also warns about a 538 kB main chunk and a 440 kB PDF checklist chunk; measure on a typical client connection and split heavy code before broad rollout if needed.
8. **Expand automated regression coverage.** The backend currently has two focused unit test files, but no frontend unit/e2e test files and no broad role/workflow coverage. Add tests for role/workspace isolation, trial-to-paid and pause/resume calculations, client-team lead CRUD/import, webhook validation/idempotency, notification deep links, meeting time-zone conversion, and CSV export before handling live client data.
9. **Improve operational health checks.** `/api/health` remains a liveness response. Added `/api/health/ready`, which runs a minimal PostgreSQL query and returns a sanitized 503 if the database is unavailable. It does not check migration compatibility, email delivery, Sheets sync, or upload storage; add those only if the selected host's readiness policy needs them.
10. **Move webhook abuse controls outside a single process.** The current lead webhook limiter is in-memory and resets on restart; use a shared limiter or edge gateway policy for a multi-instance deployment, add key rotation/revocation and idempotency, and avoid exposing workspace secrets in URLs where practical.
11. **Validate uploaded file contents.** Chat images are checked against file signatures. Contract documents rely on filename extensions, so add content-based validation and malware scanning or a trusted document-processing boundary before accepting untrusted uploads in production.
12. **Review browser session security.** The frontend stores JWTs in `localStorage`, and the backend renews the token on every authenticated request. Before live client use, choose a bounded session and revocation strategy that limits the lifetime of a stolen token, and document the XSS protections required by that design. Verify logout, password change/reset, disabled-user, and expired-session behavior in staging.
13. **Harden public endpoint abuse controls.** Webhook and password-reset throttling currently uses a per-process in-memory map. It resets on restart, is not shared by multiple instances, and accepts new rate-limit keys from unauthenticated requests. Add a shared or edge-level limit, include source/IP controls, and verify invalid-key floods cannot exhaust capacity or block real clients.
14. **Protect webhook credentials.** The workspace webhook key is a bearer credential and is currently stored and returned in plaintext. Add a deliberate rotation/revocation process and reduce accidental exposure through logs, screenshots, support tools, and URLs. Reassess whether only a hash should be stored and whether the admin needs to retrieve an existing key or generate a replacement.
15. **Complete an authorization matrix.** For every API route, verify each role (admin, client, client team member, and each employee role) against both its own workspace and another workspace. Keep resource-level checks in backend services; frontend route guards alone are not security. Automate the matrix before real client data is used.
16. **Set lead-data privacy rules.** Leads contain personal contact details, notes, consent text, and source answers. Define who may view/export them, retention and deletion periods, client offboarding behavior, backup retention, and how a client data request is handled. Verify deletion/export behavior in staging.

## GitHub push preparation

- A private GitHub push is appropriate for version control and review. It is separate from production readiness: do not treat a successful push as approval to deploy or enter real client data.
- Before staging, exclude `.build-check/`, local `*.err` files, generated build output, runtime directories, uploads, database dumps, and local credentials. The current status shows `.build-check/` and backend/frontend `*.err` files as untracked; the root ignore rules do not currently exclude all of them.
- Stage the intended source, documentation, and migration files deliberately. In particular, migrations `004`–`015` and their code changes are untracked and will be omitted unless staged.
- Inspect `git status`, the staged file list, and `git diff --cached` before committing. Confirm there are no `.env` files, API keys, service-account JSON, uploaded client documents, or database data in the staged content. The tracked-file scan for this review found only `.env.example` among environment files; still recheck the staged snapshot.
- Review the `.docx` files under `docs/` and include them only if they are appropriate for the selected repository audience. Use a private repository while internal/client material is present.

## Product journey audit snapshot (2026-12-21)

The code review covered the following user roles and journeys: admin setup and account management; employee assignment, workspace operations, trial and payout tracking; client onboarding and service tracking; client lead-team account creation and lead handling; public website inquiry; lead capture by webhook, CSV, and Google Sheets; lead follow-up, analytics and export; campaign/spend records; group/private chat and notifications; meetings and invitations; agreements; password reset; and deployment configuration.

### Verified from code

- Client lead-team requests are restricted to lead-management and profile/notification routes by a server-side allowlist; lead services also check workspace ownership.
- Workspace access is checked in core workspace, lead, chat, contract-download/signing, and assignment services.
- Chat attachments validate image signatures and have per-image size caps.
- Password reset uses hashed, expiring, single-use tokens and invalidates prior JWTs after a password change (migration 013 is still required).
- CSV export applies workspace authorization, active filters, and spreadsheet formula neutralization.

### Needs hands-on or staging verification

- Apply and verify migrations 012 and 013 locally before testing the latest saved mappings and password reset changes; repeat in staging before release.
- Exercise trial conversion/decline, service pause/resume, client payment and employee payout schedules with controlled dates, including daylight-saving and client timezone cases.
- Test each account role against a second workspace and each protected route. Source inspection is not a substitute for an automated authorization suite.
- Confirm email/calendar invitations, Resend lead alerts, Sheets polling/recovery, uploaded files, and scheduled reminders in an environment matching the production host.
- Run mobile journeys at common viewport sizes for the lead inbox, lead detail modal, chat sidebar, workspace setup, meetings, and payment tables.

## Data handling

The workspace currently contains 11 local uploaded files (about 1.9 MB). They are excluded by the root `.gitignore`; they may contain client agreements or profile assets. Keep local/test uploads out of source control and decide deliberately whether any records should be migrated to production.

## Deployment decision still needed

Select the production target (for example, Docker Compose on a VPS, Render/Railway, or a cloud platform) before adding deployment manifests and CI/CD. This document records the platform-independent work and avoids creating deployment instructions for an assumed provider.

**Database migration note (2026-12-21):** `010_meeting_invitations.sql` applied successfully to the local `scalemint` database. This does not confirm staging or production schema state; record and verify those environments separately. The migration directory remains incremental and still needs a reviewed baseline for a fresh production database.

**Database migration note (2026-12-21):** `011_lead_intake_field_preservation.sql` applied successfully to the local `scalemint` database as the database owner. The four expected columns were verified in `information_schema`; staging/production remain pending.

**Database migration note (2026-12-21):** `012_lead_intake_mappings.sql` has been added for reusable workspace/source mapping profiles. It still needs to be applied and verified in local, staging, and production before deploying this feature.

**Database migration note (2026-12-21):** `013_secure_password_reset.sql` has been added for single-use reset tokens and credential-change timestamps. It still needs to be applied and verified in local, staging, and production before deploying this feature.
