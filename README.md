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

Never commit real `.env` files, service-account credentials, client uploads, database backups, local logs, `node_modules`, or generated build output.
