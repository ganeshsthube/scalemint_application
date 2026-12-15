# ScaleMint

ScaleMint is an agency operations and client portal for Meta Ads and IT services. This folder is the current application workspace and should be used for ongoing development and deployment preparation.

## Project layout

- `scalemint-frontend/` — React + TypeScript + Vite application.
- `scalemint-backend/` — Spring Boot API and database migrations.
- `docs/DEVELOPER_HANDOFF.md` — domain model, application flows and API overview.
- `docs/PRODUCT_IMPLEMENTATION_CHECKLIST.md` — product feature checklist.
- `docs/DEPLOYMENT_READINESS.md` — deployment prerequisites and current gaps.

The separate `ClaudePlayground/scalemint-backend` directory is an older standalone copy. Do not copy it over this workspace; see the deployment readiness document for the comparison.

## Local development

1. Start PostgreSQL with the `scalemint` database and the configured application user.
2. In `scalemint-backend`, run `./run-local.ps1`. It creates `.env` from the template on first run; fill in `DB_PASSWORD`, a stable high-entropy `JWT_SECRET`, `RESEND_API_KEY`, and a verified `RESEND_FROM_EMAIL`, then run it again. `.env` is git-ignored and loaded by Spring Boot. The launcher validates required settings without printing secret values and starts Spring Boot on port `8083`:

   ```powershell
   .\run-local.ps1
   ```

3. In `scalemint-frontend`, install dependencies and start Vite:

   ```powershell
   npm install
   npm run dev
   ```

The local Google Sheets service-account file, if used, belongs under the ignored `scalemint-backend/secrets/` directory; `.env` points to its path. The current local Vite proxy setting is in the ignored `scalemint-frontend/.env.development.local`. Never commit secrets, client uploads, database dumps, generated build output, or local dependency caches.

## Build

- Frontend: `npm run build` from `scalemint-frontend`.
- Backend: `mvn -DskipTests compile` from `scalemint-backend`.

## Deployment

Production has not been deployed. Select a hosting target before adding provider-specific manifests or CI/CD. Review [deployment readiness](docs/DEPLOYMENT_READINESS.md) for the production requirements and data-handling notes.
