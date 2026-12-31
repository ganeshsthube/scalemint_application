# ScaleMint

ScaleMint is an agency operations and client portal for Meta Ads and IT services.

## Repository layout

- `scalemint-frontend/` - React, TypeScript, and Vite application.
- `scalemint-backend/` — Java 21 and Spring Boot REST API, PostgreSQL migrations, and the local backend launcher.
- `.github/workflows/ci.yml` — frontend and backend build checks for pull requests and pushes to `main`.

## Prerequisites

- Java 21 and Maven
- Node.js 22 and npm
- PostgreSQL with a local `scalemint` database and application user

## Run locally

Use two terminals. Start PostgreSQL first.

In the backend terminal:

```powershell
cd scalemint-backend
.\run-local.ps1
```

On the first run, the script creates `.env` from `.env.example` and exits. Set `DB_PASSWORD`, `JWT_SECRET`, `RESEND_API_KEY`, and `RESEND_FROM_EMAIL` in `.env`, then run the script again. The API listens on port `8083`.

In the frontend terminal:

```powershell
cd scalemint-frontend
npm ci
$env:SCALEMINT_API_TARGET = 'http://127.0.0.1:8083'
npm run dev -- --host 0.0.0.0 --port 5174
```

Open `http://localhost:5174`. The Vite development proxy sends `/api` requests to the backend.

For Google Sheets sync, place the service-account JSON under the ignored `scalemint-backend/secrets/` directory and configure `GOOGLE_SHEETS_CREDENTIALS_FILE` in `.env`.

## Build

Run from the relevant project directory:

```powershell
# Frontend
npm ci
npm run build

# Backend
mvn -DskipTests package
```

The GitHub Actions workflow currently checks builds; AWS deployment automation has not been added yet. Production uses `application-prod.yml` with Hibernate schema validation, so database schema changes must be applied through reviewed migrations.

## Production configuration notes

- Set `SPRING_PROFILES_ACTIVE=prod`, `SPRING_DATASOURCE_URL`, `DB_USERNAME`, `DB_PASSWORD`, `JWT_SECRET`, `RESEND_API_KEY`, `RESEND_FROM_EMAIL`, and `FRONTEND_URL` in the hosting environment. Keep secrets in the host's secret configuration, not in GitHub source or a committed file.
- The production profile uses private S3 object storage by default. Set `S3_BUCKET` and `S3_REGION`, and attach an EC2 instance role with only `s3:PutObject`, `s3:GetObject`, and `s3:DeleteObject` on the application's bucket/prefix. The bucket must block public access; the application serves files through its authenticated API routes.
- Local development keeps `STORAGE_MODE=local`. If production storage needs to be local temporarily, explicitly set `STORAGE_MODE=local` and mount a persistent disk at `UPLOAD_DIR`; instance-local ephemeral storage is not suitable for client files.
- For a new PostgreSQL environment, follow `scalemint-backend/db/migrations/README.md`. Set `ADMIN_SEED_EMAIL` and a strong one-time `ADMIN_SEED_PASSWORD` for first boot, confirm the admin can sign in, then remove the password setting and restart. Do not copy local/test database rows into production.
- AWS deployment workflows and infrastructure automation are still pending. The current GitHub Actions workflow validates builds only.

Never commit real `.env` files, service-account credentials, client uploads, database backups, local logs, `node_modules`, or generated build output.
