# ScaleMint Developer Handoff

**Audience:** developers onboarding to the ScaleMint codebase  
**Reviewed against source:** 15 December 2026  
**Status:** describes the implementation found in this repository; it is not a claim that every module is production complete.

## 1. Product in brief

ScaleMint is an internal agency operations portal plus a client portal. The agency provides two public-facing service lines:

- **Meta Ads:** trial setup and management workflow for insurance agents, including website/Google Business Profile onboarding, ad account setup, lead intake, client lead handling, recurring service billing and employee payouts.
- **IT Services:** business software, websites and custom application work. The public site and inquiry flow exist; the internal agency workflow is still centered on the Meta Ads lifecycle.

The application is not a Meta Ads manager and does not call the Meta Marketing API. Ad spend and campaign performance are recorded in ScaleMint; lead delivery is supported by a public workspace webhook, manual/CSV import and Google Sheets sync. There is no AI integration in the source inspected.

## 2. Repository map and stack

```text
scalemint/
├── docs/                         Playbook, implementation checklist, this guide
├── scalemint-frontend/            React + TypeScript + Vite SPA
│   └── src/{pages,components,context,lib}
└── scalemint-backend/             Spring Boot REST API
    └── src/main/java/com/scalemint/backend/
        ├── config/                Security, CORS, seed/admin and application config
        ├── controller/            HTTP routes and request validation
        ├── dto/                   API request/response models
        ├── entity/                JPA entities and persisted enums
        ├── exception/             API exception mapping
        ├── repository/            Spring Data persistence queries
        ├── security/              JWT filter, principal and user details
        └── service/               Business rules and orchestration
```

**Frontend:** React 19, TypeScript 7, Vite 8, React Router 7, TanStack Query 5, Axios, Tailwind CSS 4, Framer Motion, Luxon and PDF.js. `src/App.tsx` lazy-loads app pages behind a shared layout and error boundary. API access is centralized in `src/lib/api.ts`; authentication is managed by `AuthContext` and token storage. TanStack Query owns server data and polling/refresh behavior.

**Backend:** Java 21 target, Spring Boot 3.4, Spring MVC, Spring Security, Spring Data JPA, PostgreSQL, Bean Validation, JWT, PDFBox and Commons CSV. The intended flow is controller → service → repository → entity; DTOs form the HTTP boundary. The backend also hosts daily billing/pause jobs and scheduled Google Sheets/lead notification work.

**Database:** PostgreSQL database `scalemint`, default local port 5432. Hibernate is configured with `ddl-auto: update`; this is convenient for local iteration, but production schema evolution should move to versioned migrations before deployment. No password or JWT secret should be committed or copied into this guide.

## 3. Authentication, roles and access

Login issues a JWT. The API is stateless; the security filter resolves it to a `UserPrincipal`. Unauthenticated API calls return 401. The public endpoints are authentication/health, inquiry submission, and lead webhook submission; other routes require authentication and apply role or resource checks. UI route guards improve navigation but are not a security boundary: the backend must remain authoritative.

Roles persisted in `User.Role`:

| Role | Intended access/use |
|---|---|
| `ADMIN` | Agency-wide workspaces, employees, accounts, inquiries, campaigns, payment/payout administration and chat |
| `CLIENT` | Their own workspace, checklist/client confirmations, leads, meetings, profile, and permitted chat |
| `SALES_CLOSER` | Sales pipeline and assigned client work; assignment/record visibility is enforced in relevant services |
| `ACCOUNT_MANAGER` | Staff role; assigned workspace work |
| `MEDIA_BUYER` | Assigned workspace, campaign/lead work, trial launch recording and group chat |
| `DEVELOPER`, `DESIGNER` | Staff roles, assignments and chat; detailed product permissions remain role-specific in service/controller checks |

Employee role names are stored in `EmployeeRoleDefinition` (`employee_roles`). Built-in roles are seeded with stable codes, so current access checks and special business automation keep their existing behavior. Admins can add a custom role in Employees → Manage roles; it is then available when creating employees and assigning team members. Custom role users receive standard employee access to their assigned workspaces. Creating a role does not automatically create unique permissions or payout automation. `User.Role` remains the security identity (`CUSTOM_EMPLOYEE` for custom roles), while workspace assignments and payouts retain role code/name snapshots.

## 4. Main application routes

`src/App.tsx` defines the route map. Protected routes are nested under `ProtectedRoute` and `Layout`; admin routes also pass through `AdminRoute`.

| Route | Purpose / access |
|---|---|
| `/` | Public ScaleMint marketing homepage |
| `/login` | Login |
| `/workspaces` | Workspace list and creation entry point |
| `/workspaces/:id` | Workspace overview, onboarding roadmap, dates, assignments and operations |
| `/workspaces/:id/checklist/:itemId` | Checklist item detail/action |
| `/workspaces/:id/profile` | Client intake/business profile |
| `/workspaces/:id/leads` | Workspace lead inbox |
| `/workspaces/:id/lead-analytics` | Lead reporting |
| `/workspaces/:id/campaigns` | Campaign and spend tracking (admin route in current UI) |
| `/workspaces/:id/meetings` | Workspace meetings |
| `/chat`, `/chat/direct/:participantId`, `/chat/group/:workspaceId`, `/workspaces/:id/chat` | Chat inbox and selected conversation; current UI embeds selected chat in inbox |
| `/dashboard`, `/profile` | Employee dashboard and own profile |
| `/employees`, `/employees/:id` | Employee directory and detail (admin) |
| `/accounts` | Account/login administration view (admin) |
| inquiries route | Public website inquiry management (admin; path centralized in `lib/inquiries.ts`) |

## 5. Persisted domain model

Main JPA entities (`backend/entity`):

| Entity | Responsibility / relationships |
|---|---|
| `User` | Login identity, role, optional client workspace, employee salary/profile timezone/currency |
| `EmployeeRoleDefinition` | Built-in or admin-created employee role; assigned to employee accounts and used for workspace responsibility |
| `BusinessWorkspace` | Client business, contact, country, industry, currency/timezone, lifecycle stage, closer, monthly fee, trial/service dates, lead webhook key |
| `WorkspaceAssignment` | Employee ↔ workspace assignment, assignment role and payout configuration |
| `ChecklistItem` | Workspace onboarding/service task, owner, status, sort order, optional call/contract/intake/client confirmation action |
| `WorkspaceLifecycleHistory` | Auditable workspace lifecycle transitions and reasons |
| `Trial` | 15-day trial dates/timestamps/timezone, launch evidence, setup statuses and outcome |
| `ClientPayment` / `ClientPaymentStatusHistory` | Client recurring service invoices/payment status and correction history |
| `Payout` | Employee compensation item with component, service month, currency, due date and payment state |
| `ServicePause` | Manual/scheduled/automatic service pause, resume date, reason and prior lifecycle stage |
| `Lead` / `LeadStageHistory` | Lead details, source, campaign, owner, status/stage, follow-up and notes, stage audit |
| `Campaign` / `CampaignSpend` | Workspace campaign and entered spend/revenue records |
| `Meeting` / `MeetingAttendee` | Workspace event, scheduled time/timezone, attendees, status and optional checklist relation |
| `WorkspaceChatMessage` / `WorkspaceChatAttachment` / `ChatReadState` | Workspace group and workspace-scoped person conversations, image attachments and read state |
| `PrivateChatMessage` / `PrivateChatAttachment` | Personal employee/admin chat and attachments |
| `Notification` | Recipient/event notifications, read state and optional shared event grouping |
| `Contract` | Uploaded agreement, signature state/metadata and stored file reference |
| `ClientIntakeForm` | Client-provided business/profile information and uploaded logo |
| `WebsiteInquiry` | Public IT/Meta service inquiry and admin follow-up |

Money belongs to a currency. `BusinessWorkspace.currency` (USD/GBP/CAD/AUD/INR) denotes client fee, lead deal values, campaign amounts and client payments. Media buyer payroll and the declined-trial payout are denominated in INR. Employee profile currency is a separate field and should not be confused with the workspace currency.

## 6. Core end-to-end workflows

### 6.1 Employee and client workspace setup

An admin creates staff through **Employees** and creates a client workspace through **Workspaces**. A workspace captures country, industry, timezone/currency, contacts, optional closer and fee. The client login is associated with the workspace; employee assignments are stored separately. Chat inbox conversations are derived from workspace membership/assignment, so newly eligible group/person conversations appear from the underlying workspace/assignment data rather than requiring manually created chat rooms.

### 6.2 Sales pipeline, onboarding and checklist

`BusinessWorkspace.LifecycleStage` stores the pipeline/service stage. The implemented values are `SOURCED`, `CONTACTED`, `PROFILE_CREATED`, `CALL_SCHEDULED`, `CALL_COMPLETED`, `TRIAL_AGREEMENT_SIGNED`, `TRIAL_SETUP`, `TRIAL_ACTIVE`, `TRIAL_ENDED`, `CONTRACT_SENT`, `CONTRACT_SIGNED`, `ACTIVE_CLIENT`, `PAUSED`, `CHURNED`, `COMPLETED`, and `DECLINED`.

`ChecklistItemService` seeds the workspace's onboarding/service checklist and exposes item state/action in the workspace roadmap and detail page. Meeting, contract, intake and client-confirmation actions have associated records. Lifecycle history records transitions with a reason. Checklist dependency enforcement is intentionally not a general rule today; avoid assuming steps are universally locked in sequence. First-month payment checklist completion is coupled to actual Month 1 payment status. Trial start/outcome have dedicated records and endpoints.

### 6.3 Trial and transition into paid service

1. Trial launch is recorded at the first live ad delivery (not at account creation). Backend requires a 15-day duration, valid client timezone, a non-future start timestamp and launch evidence. The trial stores exact UTC instants plus client-local date/timezone.
2. The workspace lifecycle moves to `TRIAL_ACTIVE`; trial start and paid-service start dates are initialized. Paid-service start defaults to the trial's end date and can be adjusted through service date/payment operations.
3. At/after trial end, an admin records **Continue** (`CONVERTED`) or **Decline**. Continue requires a positive monthly fee. Decline requires an assigned media buyer, clears service start and removes pending Month 1 placeholders; it generates the one-time ₹2,500 media buyer payout. Trial outcome is one-time.
4. Continue creates Month 1 only if a service start date and monthly fee exist. Client payment is recorded manually; merely reaching the due date does not mark money received. Month 1 receipt moves lifecycle to active and enables corresponding employee payouts.

### 6.4 Client billing, employee payouts and pause

`ClientPaymentService` is the billing source of truth. Month 1 is generated from the paid-service start date, once trial is converted (or when no trial applies). Duplicate pending Month 1 records are cleaned while received history is preserved. Later months are created by an explicit admin continuation confirmation after the current paid period boundary; amount and date are confirmed rather than silently inferred. Payment status can be changed, audited, corrected (with payout constraints), edited while pending or cancelled under the service rules.

`PayoutService` generates employee items from assignments, configured payout rules and received client payment records. For the standard trial-based Meta service, the code expresses:

| Trigger | Media buyer compensation (INR) |
|---|---:|
| Declined trial | ₹2,500 one-time |
| Received Month 1 | ₹10,000 base + ₹2,500 first-month compensation |
| Received Month 2 | ₹10,000 base |
| Received Month 3 | ₹10,000 base + ₹5,000 third-month compensation |
| Received Month 4 onward | ₹12,500 per month |

The sales closer receives a one-time 20% of workspace monthly fee, denominated in workspace currency, generated in the converted/paid-service flow. Payouts are idempotently looked up by workspace, employee, role, service month and component. The received client payment is a payout gate; a due date alone does not generate salary.

Pause is only allowed after paid service has started and a paid-service month exists. A manual pause is scheduled for the end of the current paid period (or immediately if that boundary has passed); it is not meant to truncate a paid month. A daily job activates scheduled pauses. If service passes its next billing boundary without an explicit continuation, a daily job creates an auditable automatic pause. Confirming continuation resolves the active pause, and paused days extend future billing boundaries. Resume restores a prior/derived lifecycle stage.

### 6.5 Leads and campaign tracking

Lead ingestion paths:

- Public POST webhook at `/api/webhooks/leads/{workspaceKey}` for a client's website form.
- Manual lead entry in the workspace inbox.
- CSV import.
- Google Sheets bridge: the Meta lead center can export/forward to a configured sheet; ScaleMint polls and imports new rows (poll default is 30 seconds, configurable).

Leads support assignment/owner, source/campaign, contact details, stage/status history, notes, next action and follow-up date. Client users manage their leads; admin and media buyer access varies by operation and workspace authorization. The backend has insurance-oriented quality scoring/fields (`currentlyInsured`, `purchaseTimeline`). This is a concrete limitation for future medical or other verticals: move vertical-specific fields/scoring into optional industry modules or configurable schemas before using it as a generic CRM.

Campaigns and spend are manually managed through workspace campaign endpoints/UI. Lead analytics derive reporting from the stored leads and campaign data. There is no direct Meta campaign sync in current code.

### 6.6 Chat and notifications

Resend is used for transactional email via `ResendEmailService`; internal app notifications remain separate records and do not depend on email delivery. Assignment changes, client login creation/password reset, trial start/decision and trial-end reminders, payment reminders/receipt, client-facing onboarding milestones, and paid employee payouts send email when `RESEND_API_KEY` is configured. Emails use `FRONTEND_URL` (defaults to `http://localhost:5173`) for links. Delivery is best-effort and transaction-bound sends run after database commit. Trial and payment reminder timestamps are persisted to prevent repeat sends.

The chat inbox is populated from the current user's eligible workspaces and related participants. Admin can see organization conversations; clients are scoped to their own workspace; staff membership is derived from assignments and closer relationship. Workspace group chat is shared with the client's authorized team, and person conversations are constrained by service access rules. Direct personal admin/employee chat is separately persisted. Message attachments support images with a maximum of four images and 3 MB each in workspace chat service logic. Read state and mention/message notifications are implemented.

Frontend chat and notifications use periodic TanStack Query polling (chat inbox 10 sec; notification bell 10 sec; individual workspace chat has its own refresh behavior). Opening the notification menu does not change read state. Selecting one notification marks that item read, closes the menu and navigates to its linked destination, decrementing the unread badge by one; the explicit “Mark all read” action remains available. Chat notifications select the correct conversation, meeting notifications identify the meeting and open its highlighted event, and lead/inquiry notifications link to their related record. This is not WebSocket/push realtime. Chat and private chat attachments currently use filesystem upload storage (`UPLOAD_DIR`), so production needs durable shared/object storage and backup strategy.

### 6.7 Meetings, contracts and intake

Meetings can be scheduled for a workspace with type, time, timezone, link, assigned user and attendees. Scheduling a sales call updates lifecycle to `CALL_SCHEDULED`; notifications are delivered with local timezone conversion in the UI. The meetings service filters employee meeting lists to events where they participate; admin/client see workspace events.

Contracts are uploaded to checklist/workspace context and can be retrieved and signed through contract endpoints. PDFBox is present for document work. Client intake captures workspace business profile and logo upload. Review authorization checks before changing signing or file-serving behavior.

### 6.8 Public website and inquiries

The public homepage presents Meta Ads and IT Services. Unauthenticated inquiries can be submitted and become admin-visible records with notifications. There is no public customer self-registration in the examined route map; account creation is operated from the admin UI/workspace flow.

## 7. API surface by controller

All listed paths are under `/api` unless the controller's mapping already includes it. Exact DTO fields and authorization are defined in the controller/service code.

| Controller | Main API surface |
|---|---|
| `AuthController` | `POST /auth/login` |
| `HealthController` | `GET /health` |
| `BusinessWorkspaceController` | `/workspaces`: create/list/detail, lifecycle history, stage/date updates, edit/delete, webhook-key management |
| `EmployeeController` | `/employees`: create/list/detail, salary/password operations |
| `EmployeeRoleController` | `/employee-roles`: list and create employee roles (admin only) |
| `WorkspaceAssignmentController` | assignments by workspace/employee, add/remove, payout-rule update |
| `ChecklistItemController` | workspace checklist read; checklist item status update |
| `TrialController` | workspace trial create/read/start update/status/outcome |
| `ClientPaymentController` | workspace payments, status/update/cancel/reverse/history, continue service, next boundary |
| `PayoutController` | admin payout lists and payout status/amount/cancel actions |
| `ServicePauseController` | workspace pause list/create/resume |
| `LeadController` | workspace leads, create/import/update/stage/bulk stage/history/owners/analytics |
| `LeadSheetController` | Google Sheets sync configuration, sync and remove |
| `CampaignController` | workspace campaigns and campaign spend |
| `MeetingController` | workspace meetings, my meetings, checklist meeting/status |
| `WorkspaceChatController` | workspace members, messages, read state, attachments |
| `ChatInboxController` | chat inbox conversation listing |
| `PrivateChatController` | direct private messages/read state/attachments |
| `NotificationController` | notifications, read/read-all/delete |
| `ContractController` | upload/list/download/sign contracts |
| `ClientIntakeFormController` | workspace intake read/update/logo |
| `ClientUserController` | workspace client login create/read/password update |
| `ProfileController` | own profile/password |
| `ClientController`, `StaffController` | client and staff directories |
| `WebsiteInquiryController` | public inquiry create and admin listing |
| `PublicLeadWebhookController` | unauthenticated keyed website lead POST |

For exact verbs, DTO schemas and annotations, use controller definitions. Never treat this summary as a substitute for authorization review.

## 8. Runtime configuration and local development

Backend settings live in `scalemint-backend/src/main/resources/application.yml`:

| Variable | Purpose |
|---|---|
| `DB_USERNAME` | PostgreSQL username (default `scalemint_app`) |
| `DB_PASSWORD` | PostgreSQL password; required |
| `JWT_SECRET` | JWT signing secret; required, no insecure default |
| `ADMIN_SEED_EMAIL` | Optional initial admin email |
| `ADMIN_SEED_PASSWORD` | Optional one-time seed password; unset after seed |
| `UPLOAD_DIR` | Upload root (default `./uploads`) |
| `RESEND_API_KEY`, `RESEND_FROM_EMAIL`, `FRONTEND_URL` | Resend key, verified sender address, and frontend base URL used in email links (`FRONTEND_URL` defaults to localhost); local backend `.env` can supply these values |
| `SERVER_PORT` | Backend port (defaults to 8080; local launcher uses 8083 for the Vite proxy) |
| `GOOGLE_SHEETS_CREDENTIALS_FILE` | Path to the Google service-account JSON used for read-only Sheets API access; keep local JSON under ignored `scalemint-backend/secrets/` and mount it from a secret store in production |
| `SCALEMINT_SHEETS_POLL_MS` | Sheets poll interval in milliseconds (default 30,000) |
| `SCALEMINT_SCHEDULING_ENABLED` | Enable scheduled application jobs (defaults to true) |

Local defaults: PostgreSQL at `localhost:5432/scalemint`; Vite is normally `localhost:5173`. Backend `.env` is git-ignored, imported by Spring, and templated by `scalemint-backend/.env.example`. Run `scalemint-backend/run-local.ps1` to validate required local values without displaying secrets and start on port 8083. Never place real secrets in this document, source files, screenshots or logs.

Typical commands:

```powershell
# Frontend
cd scalemint-frontend
npm install
npm run dev
npm run build
npm run lint

# Backend (from scalemint-backend; fill the ignored .env first)
.\run-local.ps1
mvn -DskipTests package
```

Frontend package scripts do not define a test command. The backend does contain a `ContractServiceTest`; this review did not execute tests. A production release should add repeatable tests around high-risk lifecycle, security, billing, payout and pause rules.

## 9. Known limitations and extension guidance

These are source observations, not requested feature changes:

1. **Custom employee roles share standard employee access.** Admins can create a role record and assign it to employees/workspaces. Built-in Sales Closer and Media Buyer codes retain their existing special workflow and payout automation. A custom role does not acquire custom permissions or a special payout schedule just by being created; add those as explicit capability and compensation changes when needed.
2. **Industry is currently metadata, not a module system.** Insurance-only lead fields/scoring remain in the lead model/service. Keep common lead fields generic; use industry-specific optional attributes and pluggable validation/scoring. For medical use, assess sensitive health data and regulatory obligations before storing any such data.
3. **Lifecycle and financial rules span multiple services.** Trial, client payment, payouts, pause and lifecycle transitions are linked. Preserve service-layer transactions/idempotency and add focused tests before refactoring these areas.
4. **Chat uses polling.** It is simpler to operate but increases repeated reads and is not instant push. WebSockets/SSE can be considered later with authorization and reconnect handling.
5. **Local disk uploads.** Multiple app instances will not share `./uploads`; introduce object storage, access-controlled download URLs, retention and backups before scaling horizontally.
6. **Schema migration.** `ddl-auto:update` cannot safely represent reviewed production migrations. Adopt Flyway/Liquibase before production data evolution.
7. **Third-party integrations are partial.** Meta Ads API is absent. Google Sheets uses polling; Resend email is optional. Verify credentials, retry/error reporting, idempotency and integration tests when operating these features.
8. **Observability and quality gates need investment.** Add structured logs/metrics, audit coverage, API contract docs, frontend/backend tests and CI checks without changing current user-visible flows.
9. **Performance opportunities:** the current frontend production build warns that the main JS chunk is about 525 kB and the checklist/PDF related lazy chunk is about 440 kB. Review polling volume (especially workspaces/leads/chat), large workspace/client listings, JPA N+1 queries, pagination and indexes with real data. Use React Query caching and lazy routes already present; avoid broad re-fetches and loading entire entity lists. The oversized chunks are measurable follow-up work; do not remove PDF/signing behavior as a shortcut.

## 10. Behavior-preservation rules for future work

- Backend resource authorization is the source of truth; frontend guards are UX only.
- A trial is exactly 15 client-local calendar days and starts from the recorded first live delivery timestamp. It requires no ScaleMint service payment.
- Trial conversion/decline is one-time. Decline must not leave a pending Month 1 payment; the ₹2,500 INR payout is the decline compensation.
- Month 1 depends on paid-service start date and a monthly fee. Payment receipt, not just date passage, unlocks related payout generation.
- Later service months require explicit continuation; never silently manufacture future client invoices.
- Media buyer salary formula and the one-time 20% closer commission are business rules, not UI constants.
- A pause is scheduled at the paid period boundary, extends future boundaries by paused days, and must not erase payment/payout audit history.
- Client monetary data uses workspace currency; payroll components may use INR. Always render and calculate using the stored currency.
- Workspace timezone governs trial, billing and pause dates; convert display time per user where relevant.
- Preserve workspace-derived chat membership, read state and notification access boundaries.
- Public lead webhook keys are secrets. Do not expose them in logs or public UI.

## 11. Related product documents

- [Product implementation checklist](PRODUCT_IMPLEMENTATION_CHECKLIST.md) — product scope, delivered/pending priorities.
- [Social Media Agency Playbook](Social_Media_Agency_Playbook.md) — operational business context.
- `Client_MSA_Agreement.docx` — agreement template.
- `ScaleMint Meta Lead Integration Setup Guide.docx` — current lead integration setup guide.

## 12. Review and cleanup record

This handoff review verified frontend routes, controller surfaces, core entity fields, and the trial/payment/payout/pause service rules against source. Safe cleanup during the review was limited to:

- Removing the unused `TiltCard.tsx` component after confirming it had no imports/usages.
- Fixing conditional React hook calls in `WorkspacesPage`: hooks now run consistently, and the workspace query is enabled only for admins. Client redirects and employee dashboard redirects are unchanged.

Verification performed: frontend `npm run build` succeeds; `npm run lint` exits successfully after the hook fix, with existing warnings in profile, chat, notification, contract-signing and lead-inbox components. Backend offline Maven compile reports `BUILD SUCCESS` (no source needed recompilation). Tests were not run. The frontend build still warns about the ~525 kB main JS chunk; see performance follow-up above.

The workspace has no Git metadata at its root. Because broad package/file moves would be hard to review or safely revert in this snapshot, the existing working business flow was not subjected to a sweeping restructure. Use small feature-boundary refactors with regression tests and version control in place before reorganizing lifecycle, chat or payment code.

**2026-12-15 role extension:** employee roles are stored in `employee_roles`; built-in roles are seeded with stable codes. Admins can add actual roles from Employees → Manage roles and select them when creating employees or assigning workspace team members. Custom roles receive standard assigned-employee access. Existing Sales Closer and Media Buyer workflows and payout calculations remain attached to their built-in codes.


