# ScaleMint Deployment Readiness

**Reviewed:** 15 December 2026  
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
- Backend uploads (contracts, signatures, logos and chat attachments) live under `scalemint-backend/uploads`; the directory must use persistent storage and must be backed up.
- Local database schema updates currently use Hibernate `ddl-auto: update`.

## Readiness gaps before public production

1. **Choose a host and runtime.** No provider-specific deployment setup exists yet. The hosting target determines the container, networking, TLS, storage and release configuration.
2. **Set production configuration outside source control.** Required runtime values include `DB_PASSWORD` and a stable, high-entropy `JWT_SECRET`. Configure `RESEND_API_KEY` as a secret and `RESEND_FROM_EMAIL` as a verified sender; set `FRONTEND_URL` to the public app URL and `SERVER_PORT` to the host's assigned port. Add these to the hosting provider's runtime secret/config store. Mount Google Sheets service-account JSON as a secret file and set `GOOGLE_SHEETS_CREDENTIALS_FILE` to that path if Sheets sync is enabled. When GitHub CI/CD is added, use GitHub Actions secrets only to transfer values securely to the host; the running backend must receive them through its runtime environment/secret manager. Never bake secrets into the frontend build, Docker image, YAML, or repository.
3. **Adopt database migrations.** `db/migrations` contains incremental scripts, not a complete baseline for a fresh production database. Establish and verify the schema migration path before relying on an empty production database. Do not disable Hibernate schema updates until the baseline and migration sequence have been validated.
4. **Provide persistent upload storage.** Do not bake `uploads/` into an image or commit it. Configure a persistent disk or object store, retention, access controls and backup/restore.
5. **Set public URLs and routing.** Configure `VITE_PUBLIC_SITE_URL` at frontend build time for canonical/SEO metadata. Configure HTTPS, SPA fallback and `/api` reverse proxying on the chosen host.
6. **Set up repository and release automation.** The deployment workspace has no Git repository, Docker configuration, or CI/CD workflow. Add these after the host and repository are chosen; build artifacts should be produced by CI rather than committed.
7. **Add release verification.** Frontend production build currently succeeds. Backend main-source compilation reports Maven's final `BUILD SUCCESS` but Java 23 emits an archive access warning due to the OneDrive-backed dependency cache. The existing backend test was not run. Establish a clean CI build using the supported Java 21 toolchain and repeatable test/security checks before production.

## Data handling

The workspace currently contains 11 local uploaded files (about 1.9 MB). They are excluded by the root `.gitignore`; they may contain client agreements or profile assets. Keep local/test uploads out of source control and decide deliberately whether any records should be migrated to production.

## Deployment decision still needed

Select the production target (for example, Docker Compose on a VPS, Render/Railway, or a cloud platform) before adding deployment manifests and CI/CD. This document records the platform-independent work and avoids creating deployment instructions for an assumed provider.
