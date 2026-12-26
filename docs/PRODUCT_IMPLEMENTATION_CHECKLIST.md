# ScaleMint Product Implementation Checklist

Working product plan for the social media marketing agency workflow. This checklist reflects the current product discussion and the existing backend/frontend review.

**Last updated:** 26 December 2026

## Product model to build around

- A client is an insurance agent or agency seeking more business through Meta advertising.
- ScaleMint manages setup, website/Google presence work, campaign operations, and reporting.
- The client pays Meta directly for ad spend.
- Meta Ads management is US$1,500 per month after the 15-day trial; ScaleMint charges no management fee during the trial.
- Meta Ads includes a website and Google presence at no extra charge. IT Services include custom business applications, agency management applications, and websites, with project-specific pricing.
- Trial: 15 days, with a budget of $20–$50 per day ($300–$750 over 15 days).
- Typical ongoing ad budget: $2,000–$3,000 per month, paid directly to Meta.
- The trial clock should start when the ads are live and delivering, not when the client first agrees.
- The client owns lead follow-up. ScaleMint provides the inbox, alerts, outcome tracking, and campaign reporting.
- Sales closer compensation: 20% of the first paid monthly ScaleMint service fee, paid once after the first client payment is received.
- Media buyer compensation on a converted Meta Ads client: ₹10,000 base for paid-service months 1–3; add ₹2,500 in month 1 and ₹5,000 in month 3; ₹12,500/month from month 4 onward. If the client declines after the free trial, pay ₹2,500 once. Staff compensation is tracked in INR regardless of the client's billing currency.
- Client money and internal staff payouts must be tracked separately.

## Public website trust and positioning

- [x] Lead with insurance-agent Meta campaigns and explain the client-controlled account, direct Meta billing, and client-owned lead follow-up.
- [x] State the trial terms accurately: 15 days after ads go live, no ScaleMint management fee, and US$20–US$50/day ad spend paid directly to Meta; show the typical US$2,000–US$3,000/month ongoing ad budget separately.
- [x] Publish the confirmed US$1,500/month Meta Ads management fee after the free 15-day trial, separately from ad spend paid to Meta.
- [x] Explain that a website and Google presence are included at no extra charge in Meta Ads; describe IT Services as custom business applications and websites with project-specific pricing.
- [x] Redesign the public homepage with an editorial paper, ink, cobalt, and lime direction; keep the signed-in product UI separate.
- [x] Replace the abstract hero roadmap with an explicitly illustrative client workspace preview and an animated, readable trial journey.
- [ ] Add real, permissioned client examples and outcome data when available; never invent testimonials, logos, or performance claims.

## Status key

- `[x]` Existing capability found in the current app.
- `[~]` Capability exists in some form; confirm behavior and complete the product workflow.
- `[ ]` Not found in the reviewed code; implement or decide it is out of scope.

## Current implementation snapshot

- **Core agency operations:** Workspace and employee management, configurable employee role names, onboarding checklist, 15-day trial, Continue/Decline, client billing, service pause, and employee payout flows are implemented. Continue hands-on workflow testing and refine edge cases.
- **Client lead teammates:** Client admins can create/deactivate workspace-scoped lead users directly. On creation, the admin chooses a unique generated temporary password or sets an initial password; the one-time credential is returned to the admin for secure sharing. Team members use the existing login and are restricted server-side to that client’s lead management. They can create and import leads, edit stages/details, and assign owners from the client workspace's users. Legacy invitation links remain available to existing pending invites. Migrations `007_client_team_members.sql`, `008_client_team_app_permissions.sql`, and `009_user_role_constraint.sql` are applied locally; apply them to each other environment before deployment. Self-service reset is implemented in code with generic responses, expiring one-use tokens, rate limits and old-JWT invalidation; migration `013_secure_password_reset.sql` must be applied before using it.
- **Client portal:** Client accounts now land on a 30-day overview with recorded spend, leads received, won leads, and new leads needing review. It links directly to lead details and uses the workspace timezone for source-provided lead timestamps. CSV export is available to authorized client and staff roles and respects inbox filters. Formal report downloads and broader trial/onboarding progress remain pending.
- **Leads:** Website webhook, manual entry, mapped CSV import/export, Google Sheets sync, lead status/history, internal notifications, analytics, and immediate Resend email notifications for new/imported leads are implemented. Workspace/source mappings can be saved from CSV preview and reused by later CSV imports and Google Sheets sync. Direct Meta integration and real-source field validation remain pending.
- **Chat and notifications:** Group and permitted person conversations, unread state, mentions, internal notifications, notification deep links, and shared success/error toasts are implemented. Real-time transport, older-message pagination, and notification preferences remain pending.
- **Public site:** Service positioning and homepage redesign are in place. Permissioned client examples and real results remain pending.
- **Production deployment:** Not ready. The platform-independent audit is in `DEPLOYMENT_READINESS.md`; choose a host and complete persistent storage, database migration, backup/restore, CI/CD, and production secret setup.
- **Production profile:** Added a Spring `prod` profile that validates the database schema instead of mutating it, suppresses detailed HTTP error responses, and honors reverse-proxy headers. Start production with `SPRING_PROFILES_ACTIVE=prod` only after applying the reviewed migration set.
- **Health checks:** Existing `/api/health` remains the liveness endpoint. Added `/api/health/ready`, a PostgreSQL-backed readiness probe that returns sanitized JSON and HTTP 503 when the database cannot be reached.
- **Meeting invitations:** Retry feedback now reflects actual delivery status, and admins can inspect recipient-level provider errors from the current invitation attempt. Client/employee responses do not receive those provider details.

### Recently implemented

- [x] **2026-12-25:** Made the “Client info collected” milestone a shared, saved client brief with server-calculated completion requirements. Admins, the workspace client, and the assigned sales closer can complete it; the server checks business name, public phone/email, services, service area, business model, priority service, ideal customer, website action, and (when applicable) Google hours. The form shows exactly what is missing, and clearing required values after completion is blocked until the milestone is reopened. This uses the existing intake form schema and needs no database migration.
- [x] **2026-12-26:** Removed logo and media uploads from the client brief. The Client media section now asks for one Google Drive folder link and explains which approved marketing assets to place there. ScaleMint stores the link; media files remain in the client’s Drive.
- [x] **2026-12-21:** Added the backend production profile with schema validation and safer server error output. Expanded the deployment readiness review with role/user journeys, verified access-control behavior, staging checks, file validation, health monitoring, multi-instance webhook throttling, test gaps, and frontend bundle size. Local profile behavior is unchanged.
- [x] **2026-12-21:** Added `/api/health/ready` as a separate database readiness probe while preserving the existing liveness endpoint.
- [x] **2026-12-23:** Corrected meeting invitation retry feedback so an HTTP-successful retry request is not presented as a successful email send. Added admin-only per-recipient delivery details using the stored provider response, kept raw provider errors out of non-admin responses, and used the shared paginated-list reader so opening details does not crash the page.

- [x] **2026-12-21:** Added reusable field mappings scoped by workspace and lead source. CSV preview uses saved mappings and supports saving updated mappings; Google Sheets sync applies the same Meta source mapping before header-based suggestions. Migration `012_lead_intake_mappings.sql` must be applied as database owner in each environment before deployment. Validate with real Meta CSV/Sheet exports and a website webhook in staging.
- [x] **2026-12-21:** Added filtered lead CSV export for admin, client, client lead-team member, and media buyer access. It respects the current search/filter selection, includes source answers and attribution, checks workspace access on the backend, and neutralizes spreadsheet formula cells.
- [x] **2026-12-21:** Added a client home dashboard with recent 30-day performance context, a count/list of new leads, direct Call/Review actions, and a clear note that spend is manually recorded until Meta API integration exists. Client accounts open this dashboard after sign-in.

- [x] **2026-12-21:** Added self-service password reset for every account role. Reset requests do not reveal whether an email exists; tokens are stored hashed, expire after 30 minutes, can be used once, and are rate-limited. Completing reset invalidates existing JWT sessions. Migration `013_secure_password_reset.sql` must be applied and Resend configured before using this flow in an environment.
- [x] **2026-12-20:** Client admins can create workspace-scoped lead teammate accounts immediately with a generated temporary password or an admin-set initial password. Credentials are returned once in the admin UI for sharing; legacy pending invitation links remain usable.
- [x] **2026-12-20:** Added migration `009_user_role_constraint.sql` to synchronize the database's allowed role values with `User.Role`; the old check constraint rejected client team member creation and configurable employee roles.
- [x] **2026-12-20:** Confirmed client lead teammates can create leads and import CSVs, and can assign a lead to a client workspace user or leave it unassigned. The local database now accepts `CLIENT_TEAM_MEMBER`; apply migration `009_user_role_constraint.sql` in other environments.
- [x] **2026-12-20:** Improved the lead inbox for mobile: replaced the wide table with compact cards showing name, quality, phone, email, and stage; tapping the name opens details, with edit available there. Split details into Lead & follow-up, Notes, and Activity tabs. Follow-up/contact histories use the page scroll on phones instead of nested scroll boxes.
- [x] **2026-12-20:** Added an optional “Received from / through” date range to lead filters. Results use the lead’s received date (Meta submission time when present, otherwise record creation time) and interpret boundaries in the workspace timezone. On mobile, stage and follow-up status remain side by side to keep the lead card compact.
- [x] **2026-12-20:** Improved shared mobile layout across authenticated screens: the header now uses a compact two-row phone layout with horizontally scrollable navigation, content uses smaller phone gutters, data tables scroll within their own area instead of widening the page, form controls stay within the viewport, and employee/workspace/meeting page actions wrap or stack on narrow screens. Global form controls use the app’s light theme consistently.
- [x] **2026-12-21:** Reworked assigned-team cards on workspace details for phones: role labels stay together, employee contact and payout schedule get separate readable lines, and actions remain grouped with the assignment. The employee assignment dialog now scrolls within short phone viewports.
- [x] **2026-12-21:** Replaced browser-native date/time controls for trial launch, meeting scheduling, and lead follow-ups with one shared picker. Users choose a calendar date and exact hour/minute/AM-PM, then explicitly apply with “Set date and time”; Cancel or Escape discards the draft.
- [x] **2026-12-16:** Added app-wide success/error toast feedback for mutations, with specific messages for creating leads and importing CSVs. Chat sends and notification-read updates stay quiet to avoid duplicate feedback.
- [x] **2026-12-16:** New Lead and Import CSV forms open in focused modal dialogs instead of expanding inline on the lead page; import results remain visible in the dialog.
- [x] **2026-12-16:** Manual lead creation and CSV import now notify the client through in-app alerts and an immediate Resend email. CSV imports are grouped into one digest. Email delivery was confirmed after configuring the API key and verifying the sender domain.
- [x] **2026-12-16:** Audited deployment configuration and documented runtime variables, including Resend, database URL, JWT, public URLs, Google Sheets credentials, uploads, scheduled jobs, and one-time admin seeding. The actual `.env` remains git-ignored and must be configured separately on a production host.
- [x] **2026-12-16:** Made the backend database connection URL configurable through `SPRING_DATASOURCE_URL` and documented the local default in `.env.example`.
- [x] **2026-12-16:** Added Google Sheets sync health states, last attempt/success timestamps, per-sync and cumulative import/duplicate/invalid-row counts, and a manual retry action. A stale connection is now clearly flagged in the workspace; automatic admin alerts for stale syncs remain pending. Migration `004_lead_sheet_sync_health.sql` is applied to the local database; apply it to each other environment before deploying this version there.

## 1. Prospect to signed trial

- [~] Use workspace lifecycle stages for the sales pipeline; verify the transitions match the actual process from sourced prospect through call, trial, paid client, decline, and churn.
- [ ] Add a prospect activity timeline for calls, emails, notes, follow-up dates, and the person responsible.
- [ ] Add a clear prospect qualification record: country/region served, insurance line, current lead sources, ad experience, estimated client value, and fit decision.
- [ ] Keep cold outreach manual; provide a tracker and follow-up reminders without automating Instagram DMs.
- [x] Meeting scheduling exists.
- [~] Make meeting scheduling client-friendly across time zones: show the client’s local time, the organizer’s time, the zone abbreviation, and a clear calendar invite; handle daylight-saving changes and rescheduling.
- [x] Agreement creation/signing exists.
- [x] **2026-12-26:** Changed agreement viewing to open the browser tab before the authenticated file request and to show the backend’s status/message when it fails. Aligned server upload validation with the UI’s supported PDF, Word, PNG, and JPEG files. Investigation found the displayed signed agreement’s original and signed file paths both point to missing local files; the signature metadata remains in the database, but the PDF must be recovered from a backup to view the actual signed copy.
- [x] **2026-12-26:** Added an admin-only Replace document control for an agreement uploaded with the wrong file. It clearly warns that replacement clears the saved signature and requires the client to sign again; the backend reopens the checklist item and moves the lifecycle stage back when it is currently at that agreement’s signed stage.
- [x] **2026-12-26:** Added persistent detail checks inside the Pre-launch checks and Lead follow-up plan milestone popups. Admins and assigned media buyers can verify each item; clients can also confirm the lead follow-up plan. Each check records who and when, and the parent milestone completes only when all checks are done. Apply migration `015_checklist_step_checks.sql` before using this UI in each environment.
- [~] Confirm the client can review and sign the pre-trial agreement and the paid-service agreement from mobile, receive a final copy, and see signature status/history.
- [ ] Explain the trial, spend range, what ScaleMint provides, what the client must do, and the post-trial options before signature.
- [ ] Recover the missing signed agreement file for the local test workspace from a backup. Do not upload it through the normal new-agreement flow, which resets the existing signature state.

## 2. Client onboarding and trial readiness

- [x] Workspace onboarding checklist exists, including client information, website, Google Business Profile, agreements, ad access, and payment steps.
- [~] Split checklist items by owner: client, sales closer, media buyer, or ScaleMint admin; show due dates, blockers, and completion evidence.
- [x] Keep checklist completion non-blocking: steps can be completed in any order for now, and completing one advances lifecycle status to its mapped stage.
- [~] Track client/staff ownership and notes on checklist tasks without using them as launch gates.
- [x] Record first ad delivery from the Trial started checklist step or Service Tracking using the same trial record; calculate paid-service start as 15 days later and allow an admin to set a client-requested service date.
- [x] Record lifecycle status timestamps from actual events and show the event history to admins.
- [ ] Trial agreement signed.
- [ ] Client budget and Meta billing method confirmed; client pays Meta directly.
- [ ] Correct Page, ad account, Instagram account (if applicable), and business access confirmed.
- [ ] Website/form, privacy notice, contact details, and client-approved advertising disclosures reviewed.
- [ ] A test lead arrives in ScaleMint and the client receives the expected alert.
- [x] Client lead follow-up readiness is confirmed through saved checklist items covering the client-side owner, response target, contact channels, retry cadence, stage/outcome logging, appointments, and invalid/opt-out handling. Apply migration `015_checklist_step_checks.sql` before using this UI in each environment.
- [ ] Start the 15-day trial on first live ad delivery and record the exact timestamp, timezone, and evidence.
- [ ] Show a trial countdown and key milestones to both the client and assigned ScaleMint staff.
- [ ] Add a day 12–14 review reminder and a day-15 outcome: convert, decline, or explicitly extend.
- [ ] On decline, provide a clean handoff: stop/confirm ads, export client data, document remaining access, and apply the agreed retention policy.

## 3. Client portal experience

- [ ] Design a mobile-first client home screen centered on three questions: current spend, new leads needing attention, and results so far.
- [ ] Give clients a simple onboarding progress view with the next required action and responsible person.
- [ ] Make the client’s next action obvious, especially calling a new lead.
- [ ] Keep client access restricted to that client’s workspace and relevant records.
- [ ] Add helpful empty, loading, error, and disconnected-integration states; explain what action to take.
- [ ] Provide downloadable reports and export of client-owned lead records.
- [ ] Use clear labels for client ad spend, ScaleMint fees, and any staff compensation; never combine them into one unexplained amount.

## 4. Lead capture and client follow-up

- [x] Website lead webhook exists.
- [x] Meta-to-Google-Sheets polling/import exists; it polls about every 30 seconds when configured, imports by external lead ID, and can notify the client.
- [x] CSV lead import exists as a recovery path.
- [x] Classify lead source as Meta instant form, Website, Google, or Manual. Website webhooks and Meta/Sheets imports assign their source automatically; manual entry defaults to Manual and allows another source to be selected. Source options and display labels are served from the backend catalog so adding a source does not require changing frontend selectors.
- [~] Google Sheets health view shows connection state, last attempt/success, import and skip counts, latest error, stale status, and manual retry. Automatic admin alerting when stale remains pending. Migration `004_lead_sheet_sync_health.sql` is applied locally and must be applied in other environments by the database owner.
- [ ] Verify the client’s Meta Page actually supports the chosen Sheets connection and that leads are not silently missing.
- [ ] Treat the Sheet as a temporary integration/bridge; plan direct Meta Lead Ads webhooks after required permissions and app review are ready.
- [ ] For direct Meta integration, implement secure OAuth/token storage, Page subscriptions, permission/access checks, signature verification, retries, idempotency, and disconnect/revocation handling.
- [ ] Harden website webhook keys: keep secrets out of URLs where practical, support rotation/revocation, and add idempotency and abuse monitoring.
- [x] Ensure every source uses one canonical lead record with source, workspace, campaign/form, external ID, submitted timestamp, and attribution details when available. Source-specific answers are retained as flexible fields.
- [~] Lead stages, stage history, client notifications, and lead analytics exist; tune the workflow for client-led follow-up.
- [~] Deal value is optional revenue attributed to a WON lead and feeds revenue/ROAS analytics. Clarify in the lead form that insurance clients should enter their earned commission or other agreed revenue, not the policy's full face value; confirm whether clients can reliably provide it.
- [ ] Confirm an adaptable lead status set, for example: New, Attempted, Contacted, Qualified, Appointment Booked, Quoted, Converted, Unqualified, Duplicate, Invalid, Unreachable, and Opted Out.
- [x] Track lead owner, a scheduled follow-up task with assignee and due date, completion outcome/history, contact-attempt method/outcome/history, and optional notes. Lead stage remains independent from task completion. Advanced contact-response analytics remain pending.
- [x] Record contact attempts with method, outcome, timestamp, actor, and optional note; show the timeline in lead details.
- [x] Show upcoming and overdue follow-up tasks in lead details, allow edit/reschedule and mark complete with outcome, record completion actor/time, optionally append a contact attempt, and schedule the next task. Due reminders notify the workspace client and task assignee once; won/lost leads close active tasks.
- [x] Explain Deal value in the lead UI as optional earned commission/revenue for a won lead, not policy face value; allow clearing it when unknown.
- [~] Detect likely duplicates by phone/email and prevent duplicate external Meta IDs; normalized cross-source matching and a safe merge/review flow remain pending.
- [ ] Add a “call now” action and mobile-friendly phone/email links.
- [x] Notify clients quickly without including unnecessary lead personal information in notification previews; new manual/CSV leads send in-app alerts and an immediate email digest.
- [ ] Add an inbox view for stale new leads and follow-up reminders; report client response time without implying ScaleMint called the lead.
- [ ] Minimize form fields and avoid collecting sensitive insurance/financial information that is not necessary at the inquiry stage.

### Recent implementation updates

- [x] **2026-12-16:** Added Manual lead source and clarified Meta as Meta instant form. Lead entry, CSV import, filters, campaigns, and lead display use backend-provided source choices and labels; integration intake keeps assigning Website or Meta automatically.
- [x] **2026-12-16:** Confirmed Deal value is an optional revenue amount associated with a WON lead, used in revenue and return-on-ad-spend analytics. It is denominated in the workspace currency; clients can leave it blank when the earned amount is unknown.
- [x] **2026-12-16:** Added first-class follow-up tasks: schedule one open task per lead, assign it, edit/reschedule, complete it with an outcome and optional contact-history entry, and schedule the next task. Lead stage is independent; won/lost closes the open task. Due reminders notify the workspace client and task assignee once. Migrations `005_lead_follow_up_history.sql` and `006_lead_follow_up_tasks.sql` add contact history and task storage/backfill; apply them in each environment before deployment.
- [x] **2026-12-16:** Lead detail now explains Deal value and supports clearing it. Added contact-attempt timeline with call/text/email/other methods and outcomes. Migration `005_lead_follow_up_history.sql` adds contact history storage and reminder idempotency.
- [x] **2026-12-14:** Trial launch now records the actual first-ad-delivery time, client IANA timezone, and a short delivery-evidence reference. The 15-day end instant is calculated using the client's local calendar time; trial launch still requires no ScaleMint service payment.
- [x] **2026-12-14:** Moved the **Trial started** checklist step after pre-launch checks and lead follow-up confirmation. Completing it records the first-delivery date/time and uses the same trial record as Service Tracking.
- [x] **2026-12-14:** Fixed checklist loading for existing workspaces: the pre-launch description exceeded the database's 255-character column limit, and the database also rejected a legacy step type. Shortened the text and use a supported type for new checklist rows.
- [x] **2026-12-14:** Checklist steps do not block other work. Completing a step can advance lifecycle status to its mapped stage, but completing a later step first is currently allowed; ordered completion rules remain pending.
- [x] **2026-12-14:** Lifecycle status now records a timestamped history for workspace creation, sales call scheduling/completion, trial start/end, contract signing, first payment, pause/resume, and manual admin changes.
- [x] **2026-12-14:** Trial start now sets paid service start to 15 days later. Admins or assigned media buyers can adjust the trial date; the paid service date remains editable, and pending month-one due dates follow it. Renewal dates anchor to service start and include paused days.
- [x] **2026-12-14:** Admin records Continue or Decline after the trial expires. Continue opens the post-trial contract/payment flow and uses the selected paid-service date; Decline clears the paid-service date and creates one ₹2,500 media buyer payout. Converted-client payouts follow the approved month 1–4 salary schedule, while the sales closer receives a one-time 20% commission after month-one payment is received.
- [x] **2026-12-14:** Payout rows now identify their compensation component and currency in workspace and employee views. Trial-date edits preserve a manually adjusted paid-service start date.
- [x] **2026-12-14:** Service Tracking distinguishes trial review, scheduled start, awaiting payment, overdue payment, active, paused, and declined states. Receiving the first payment refreshes the workspace status and onboarding checklist immediately; the first-payment checklist is completed by the payment record, not by manually changing its checkbox.
- [x] **2026-12-14:** Fixed a payment-generation race that could create duplicate pending Month 1 rows when payment and payout panels loaded together. Generation now locks per workspace, removes duplicate pending Month 1 placeholders while preserving received records, and continuation retries reuse an already-created month. Workspace list and detail now use the same service-status calculation. Employee payouts remain gated on the corresponding client payment being marked received; the empty state explains this.
- [x] **2026-12-14:** Added admin controls to schedule a paid-service pause at the end of the current billing month. A pause request requires one confirmation and a reason; service continues through the current period, the pause activates at the next billing boundary, and future boundaries extend by the actual paused days. Admins can cancel a scheduled pause or resume an active pause from Service Status.

- [x] **2026-12-13:** Added editable next-action and follow-up date/time fields to lead details. Follow-up moments are stored as timestamps and displayed in the viewer's local timezone. Lead owner, notes, and stage history were already available; a contact-attempt timeline remains.
- [x] **2026-12-13:** Open lead details in a focused, scrollable modal instead of inserting the panel above the inbox; Escape and backdrop click close it.

## 5. Campaign delivery and reporting

- [x] Campaign records, manual spend entries, and campaign/lead relationships exist.
- [~] Lead analytics exists; review the current metrics and definitions against client reporting needs.
- [ ] Show ad performance separately from sales follow-up outcomes.
- [ ] Ad metrics: spend, impressions, reach, clicks, CTR, CPC, CPM, leads, and cost per lead where data is available.
- [ ] Lead outcomes: time to first contact, contact rate, qualified rate, appointments, quotes, conversions, cost per qualified lead, and cost per appointment.
- [ ] Add a campaign-to-lead link that preserves campaign/ad/form identifiers when the source provides them.
- [ ] Allow clients to record outcomes; clearly label client-entered figures separately from Meta-reported figures.
- [ ] Create an automated trial report and recurring client report with period, budget, results, interpretation, and next actions.
- [ ] Track client-approved creative versions, launch dates, and changes so the team can explain performance shifts.
- [ ] Avoid promising lead volume or sales results in reports when the platform cannot substantiate them.

## 6. Website and local presence deliverables

- [x] Trial checklist tracks client website and Google Business Profile work.
- [ ] Decide how ScaleMint will build/publish client websites: reusable templates and client-owned domains first; defer a full general-purpose website builder.
- [ ] Provide a site intake for brand, contact details, service area, insurance lines, approved claims, and client-supplied disclosures.
- [ ] Provide a website lead form that posts directly to ScaleMint and records consent/context needed for follow-up.
- [ ] Include domain connection, SSL, form test, mobile review, and analytics checks in the launch checklist.
- [ ] Make Google Business Profile work conditional on the client’s eligibility and the profile’s verification status; track ownership and handoff.
- [ ] Give the client a preview and approval step before publishing site content or advertising claims.

## 7. Currency, time zones, and country readiness

- [x] Workspace currencies include USD, GBP, CAD, AUD, and INR; currency formatting helpers exist.
- [x] Meeting timezone support exists for the US, UK, Canada, Australia, and India.
- [~] Audit all screens, PDFs, reports, contracts, and exports for currency and timezone consistency.
- [ ] Store money as amount plus currency; never add unlike currencies without an explicit exchange rate and dated conversion record.
- [ ] Keep client billing currency separate from internal payout currency (for example, client fee in USD and staff payout in INR).
- [ ] Store event timestamps consistently and render in the client’s selected timezone; distinguish date-only trial/payment dates from actual instants.
- [ ] Expand timezone options for all regions the agency serves, including additional US/Canadian/Australian zones and territories as needed.
- [ ] Verify locale-specific phone, date, address, and number display and avoid ambiguous dates.
- [ ] Keep country-specific advertising disclosures and service-area rules client-approved and configurable.

## 8. Fees, payments, and staff payouts

- [x] Client payment records and staff payout tracking exist; assignment payout rules support flat/percentage and one-time/monthly frequency.
- [x] The closer receives 20% of the first paid monthly ScaleMint service fee once, after client payment is received; Meta ad spend and renewals are excluded.
- [x] Media buyer payout schedule is implemented: ₹10,000 base for paid-service months 1–3, plus ₹2,500 in month 1 and ₹5,000 in month 3; ₹12,500/month from month 4. Trial decline pays ₹2,500 once.
- [ ] Record the payout basis, currency, due date, trigger, and approval history so calculations are auditable.
- [ ] Keep client payment collection/invoicing separate from Meta’s ad billing; identify the external payment provider/process that will remain in use.
- [ ] Show paid-service fee, due dates, status, and next renewal clearly to admins and clients as appropriate.

## 9. Privacy, security, and reliability

- [ ] Document which party controls lead data and why ScaleMint processes it; reflect that in client agreements and product settings.
- [ ] Add retention, export, correction, and deletion workflows for lead and client data.
- [ ] Enforce workspace authorization consistently on every read and write endpoint.
- [ ] Add audit history for lead changes, access changes, contract events, campaign approvals, and exports.
- [ ] Review token/session storage, integration credential encryption, webhook key handling, and upload security before production use.
- [ ] Make rate limiting and scheduled jobs reliable across restarts/multiple instances; surface job failures to admins.
- [~] A platform-independent deployment configuration and readiness checklist is documented. Production database migrations, backups/restore, monitoring, and host-specific deployment configuration remain pending.
- [ ] Add user-facing privacy and security information and a way to contact ScaleMint about data issues.

## 10. Separate IT services lane

- [ ] Keep IT services as a separate service type with its own intake, scope, milestones, deliverables, and billing rules.
- [ ] Reuse accounts, meetings, agreements, files, and payments where appropriate, but avoid forcing IT projects into the marketing trial workflow.
- [ ] Define the first IT service offer and workflow before building a broad project-management module.

## 11. Workspace group chat

- [x] Provide a persistent workspace conversation for the client, admins, and assigned employees; the frontend and backend now support the chat MVP.
- [~] Support member mentions and notify workspace participants; member selection, validation, and notification delivery exist, while inline @ autocomplete remains.
- [~] Show unread counts, message timestamps in each viewer's timezone, and notifications that link to the relevant event. Opening the notification menu leaves unread counts unchanged; selecting an item marks that event read and navigates to its destination. Per-message timezone display remains pending.
- [ ] Link messages to workspace records such as a lead, campaign, meeting, checklist item, or contract so decisions have context.
- [~] Add message history pagination and search; server-side conversation search is implemented, while browsing older messages through pagination remains.
- [x] Provide one clearly labeled client-visible workspace chat shared by the client, admins, and assigned staff; private staff discussion remains a separate future feature.
- [~] Enforce workspace membership on message reads and sends; the REST API checks client ownership or employee assignment, including legacy closer assignment. Real-time subscription authorization remains pending because delivery still uses polling.
- [ ] Add safe attachment handling only after access-controlled storage and download links are in place.
- [ ] Add system messages for meaningful events such as a new lead, a blocked onboarding step, or a meeting change, without flooding the conversation.
- [~] Add real-time delivery and read/unread state; per-conversation unread counts and mark-as-read are implemented, while message delivery still uses polling.
- [ ] Decide retention, export, deletion, and audit rules for messages and attachments.
- [x] Support asynchronous text messages and mentions; scheduled meetings remain available for calls and longer discussions.
- [~] Replace five-second polling with live updates and add unread/read state, message history pagination, attachments, and private staff discussion. Per-conversation unread counts and mark-as-read are implemented; live delivery, pagination, attachments, and private staff discussion remain.

### Chat improvements to prioritize

- [x] Show the latest message preview in each conversation row, alongside its timestamp and unread count; this was already present in the inbox UI and API.
- [x] Add server-side search within a conversation to find past text messages and decisions.
- [ ] Add read receipts and typing indicators when chat has reliable real-time delivery.
- [ ] Add image/document attachments with previews and access-controlled downloads.
- [ ] Let each user configure chat notification preferences.

### Recent implementation updates

- [x] **2026-12-15:** Added in-app notifications and Resend email notices for employee assignment/reassignment, client login creation/password reset, trial start/decision and 3-day/1-day trial reminders, payment due/overdue/received events, key client onboarding confirmations, and payouts marked paid. Scheduled reminders store sent markers to avoid duplicate delivery.
- [x] **2026-12-13:** Added per-conversation unread counts to the conversation list. Opening a conversation marks it read; new messages can increment the relevant unread count. Existing history is not presented as newly unread on first load.
- [x] **2026-12-13:** Preserved the existing chat layout and conversation navigation while adding unread state.
- [x] **2026-12-13:** Confirmed conversation rows already showed the latest message preview; added server-side text search for group and private conversations.

### Chat MVP acceptance checklist

- [ ] A client can send a message to their workspace group from a phone.
- [ ] An assigned employee can reply and @mention another current workspace member.
- [ ] Tagged people receive an in-app unread indicator and a useful notification.
- [ ] A user in another workspace cannot read, search, subscribe to, or send messages in this workspace.
- [ ] Staff-only notes cannot be seen by the client, including through API responses, search, or notifications.
- [ ] Messages can link to a lead and open the correct lead detail screen.

## 12. AI assistance

- [ ] Start with AI that reduces admin work and drafts/summarizes information; require a person to approve customer-facing content and operational decisions.
- [ ] Compare a local open model (for example, Ollama on ScaleMint-controlled hardware) with hosted free tiers using synthetic/sample data; record answer quality, latency, hardware needs, quotas, data handling, and fallback behavior before choosing.
- [ ] Treat hosted free tiers as prototypes until their current terms, rate limits, data use/retention, and reliability are acceptable for the exact ScaleMint data involved.
- [ ] Choose an AI provider approach and budget controls; make provider credentials server-side, configurable, and never expose them in the browser.
- [ ] Add per-feature enablement, usage/cost limits, logging that avoids unnecessary personal data, and a clear failure path when AI is unavailable.
- [ ] Keep AI requests scoped to the authorized workspace; prevent data from one client being included in another client's prompt or answer.
- [ ] Review provider data retention/training settings and document what information is sent before enabling AI on client or lead data.
- [ ] First AI features to evaluate:
  - [ ] Summarize long workspace chats and produce draft action items with links to the source messages.
  - [ ] Draft a client update or trial report from approved campaign and lead outcome metrics; require staff review before sending.
  - [ ] Answer onboarding/product questions from approved ScaleMint help content and link to the source guidance.
  - [ ] Summarize a meeting only when participants have been informed and recording/transcription is explicitly enabled.
  - [ ] Explain campaign metric changes and suggest questions/actions; do not automatically edit or publish ads.
- [ ] If evaluating AI lead classification, make the output an explainable suggestion for a human reviewer, not an automated eligibility, insurance, or contact decision.
- [ ] Require client/staff approval for AI-generated website copy, ad claims, disclosures, and messages before publication or delivery.
- [ ] Add a way to report incorrect AI output and disable an AI feature per workspace.
- [ ] Measure usefulness, correctness, time saved, privacy impact, and cost before expanding AI scope.

## 13. Version control and CI/CD for go-live

- [x] Connect this deployment workspace to the GitHub repository; the `origin` remote is configured.
- [ ] Review, commit, and push the current working changes before preparing a release. Exclude credentials, local environment files, uploads, build outputs, and machine-specific data.
- [ ] Define a simple branch and pull request workflow, protect the production branch, and require review/checks before merging.
- [ ] Add CI checks for frontend lint/build and backend compile/tests on pull requests and production-bound merges.
- [ ] Store database, JWT, email, Google Sheets, and server credentials as GitHub/server secrets; never put secrets in the repository or build artifacts.
- [ ] Choose the production host, region, public domain, and staging environment; then create a deployment pipeline that builds versioned frontend/backend artifacts and deploys them consistently.
- [ ] Configure environment-specific settings, database connectivity, upload storage, and frontend API URLs outside source code.
- [ ] Create a reviewed full schema baseline for a new production database and a migration ledger; migrations `001`–`013` are incremental and are not a fresh-database bootstrap by themselves.
- [ ] Apply and verify required migrations in staging and production in the correct order. Migrations `010_meeting_invitations.sql` and `011_lead_intake_field_preservation.sql` were applied successfully to the local `scalemint` database on 2026-12-21; migrations `012_lead_intake_mappings.sql` and `013_secure_password_reset.sql` still require application and verification in each target environment.
- [ ] Configure production Hibernate schema handling to validate the reviewed schema rather than silently applying updates at startup.
- [ ] Configure production secrets: database URL/user/password, stable JWT secret, public frontend URL, server port, Resend key and verified sender, and any Google Sheets credentials. Use the admin seed password only for first bootstrap, then remove it.
- [ ] Provision persistent, access-controlled upload storage for contracts, signatures, and chat attachments; verify files survive a redeploy. Client marketing media is kept in the client’s Google Drive folder.
- [ ] Configure HTTPS, same-origin `/api` routing, SPA fallback, database network restrictions, and production host firewall rules.
- [ ] Add rate limits and abuse monitoring for public inquiry, invitation, and lead webhook endpoints; review access controls and upload validation.
- [ ] Verify Resend lead notifications, meeting invitation `.ics` files, meeting reschedule/cancellation emails, and delivery retry from staging.
- [ ] Keep only one backend instance while scheduled jobs have no distributed lock; verify trial, payment, pause, follow-up reminder, and Sheet sync jobs in staging.
- [ ] Add deployment health checks, application/error monitoring, and alerts for database, email, storage, and scheduler failures.
- [ ] Back up the database and uploads together before releases; rehearse restoration and document app/database rollback steps.
- [ ] Complete role/workspace authorization checks and the production privacy, data retention, export, correction, and deletion review before storing live client leads.
- [ ] Verify critical login, workspace, lead, chat, meeting, trial, billing, payout, pause/resume, and file flows in staging, then run a smoke check after production release.
- [ ] Keep this as a go-live milestone; do not deploy automatically to the live server until the target server, environment secrets, and release process are ready.

## Suggested build order

1. [x] Confirm trial start rule, fee policy, and post-trial Continue/Decline outcomes; implement the ₹2,500 decline payout and ongoing compensation schedule.
2. [~] Keep checklist tracking independent; record the first live ad delivery in Service Tracking and use it to calculate the 15-day trial and paid-service start dates.
3. [ ] Add checklist dependency enforcement after the desired step order is finalized; completing a step must wait for earlier steps.
4. [x] Make the client lead inbox and follow-up flow usable on mobile with lead cards, quick actions, accessible details sections, and mobile editing.
5. [~] Add secure workspace group chat, mentions, unread state, and message search; these are implemented, while real-time delivery, history pagination, and private staff chat remain.
6. [ ] Improve Google Sheets sync visibility and protect the CSV recovery path.
7. [ ] Add combined ad + client-outcome reporting and trial report generation.
8. [ ] Pilot low-risk AI for chat summaries and report drafts with human review.
9. [ ] Audit localization, privacy, authorization, and production reliability.
10. [ ] Pursue direct Meta integration and reduce dependence on the Sheet bridge.
11. [ ] Define the separate IT services workflow after the marketing workflow is dependable.

## Trial launch acceptance checklist

- [ ] Client has signed the correct agreement and completed required access steps.
- [ ] Daily spend range, client billing responsibility, target geography, and disclosures are recorded.
- [ ] Website and/or Meta form test lead appears once in ScaleMint with source and campaign context.
- [ ] Client receives the expected alert and can update the lead from a phone.
- [x] Trial start timestamp, 15-day end timestamp, client timezone, and delivery-evidence reference are recorded.
- [x] Trial start from the checklist or Service Tracking sets paid-service start 15 days later; admins can override the paid-service date for client requests.
- [ ] Confirm assigned staff are clearly shown and accountable during the trial.
- [ ] Spend and outcome reporting can be reconciled for the trial period.
- [ ] A day 12–14 review is scheduled and both continuation and offboarding paths are clear.
- [x] After day 15, an admin records Continue or Decline. Continue unlocks the post-trial agreement/payment steps; Decline closes the paid-service path and creates the one-time ₹2,500 media buyer payout.
- [x] Continue generates the first paid-service invoice using the agreed paid-service start date; editing the trial dates preserves a separately chosen service start date.
- [x] Paid-service payouts use the confirmed compensation schedule and are generated only after the corresponding client payment is marked received; the sales closer commission is generated once after the first paid month is received.

- [x] **2026-12-14:** Workspace creation now requires an explicit billing currency and IANA time zone, and asks the admin to confirm both with the client. Currency drives client billing; local time zone drives workspace service dates.
- [x] **2026-12-14:** Month 1 payment cannot be cancelled as a regular pending entry; correct its due date or decline the trial. The “First month payment received” checklist step is gated by the actual Month 1 payment status, which remains the source of truth.
- [x] **2026-12-14:** Workspace creation and client login creation now open in modal dialogs, keeping the workspace list/detail page in place.
- [x] **2026-12-14:** Assign Employee now opens a workspace-linked modal that shows the selected role and warns before replacing an existing assignee for that role.
- [x] **2026-12-14:** Replaced the compact horizontal onboarding checklist with a responsive vertical journey map: milestone cards alternate around a center lane, with distinct completed, next-up, and upcoming states.
- [x] **2026-12-14:** Refined the journey map into a curved, illustrated road with alternating milestone cards and rebuilt workspace shortcuts as responsive tool cards to prevent cramped labels.
- [x] **2026-12-14:** Updated the roadmap to stay on a white background with soft pastel road colors; clicking a milestone now opens its existing details and actions in a modal instead of navigating away.
- [x] **2026-12-14:** Refined the roadmap again to a restrained white SaaS layout with a thin curved route, subtle emerald progress, neutral milestone cards, and modal detail access.
- [x] **2026-12-14:** Improved the white roadmap with direct visual connectors between route stops and milestone cards, clearer active-step emphasis, more spacing, and completion dates; route segments reflect actual adjacent checklist completion.
- [x] **2026-12-14:** Simplified the onboarding UI to a plain vertical checklist with progress labels and popup step details; removed the illustrated route and decorative styling.
- [x] **2026-12-14:** Workspace shortcuts are now a compact, consistent toolbar with recognizable line icons, accessible focus states, and a lead-count badge.
- [x] **2026-12-14:** Restyled the Accounts “Create Account” action as a single-line, fixed-width primary button with a plus icon and visible keyboard focus.
- [x] **2026-12-14:** Employee accounts are created from an Add Employee popup in Employees with role, login, timezone, salary, and currency; Accounts is now read-only. Workspace creation and its client-login flow remain unchanged.
- [x] **2026-12-15:** Admins can add actual employee roles from Employees → Manage roles and select them when creating employees or assigning team members. Custom roles use standard assigned-employee access; built-in role automation remains unchanged.
- [x] **2026-12-15:** Opening Notifications leaves the unread badge unchanged. Selecting one notification marks that item read (decrementing the badge by one), closes the popup, and opens its linked event. Chat links open the selected conversation, and meeting notifications open and highlight the specific meeting event; outside click and the close button also dismiss the menu.
- [x] **2026-12-21:** Meeting scheduling now sends each client/staff recipient a private Resend email with the meeting details and a standard `.ics` calendar attachment. Rescheduling sends a revised calendar event, cancellation sends a calendar cancellation, duration is recorded, and failed recipient deliveries are stored with an admin retry action. Calendar RSVP syncing and direct Google Calendar account integration remain future work.
- [x] **2026-12-21:** Migration `010_meeting_invitations.sql` was applied successfully to the local `scalemint` database (`ALTER TABLE`, constraint block, table/index creation, and grant succeeded). Staging/production migration and schema baseline remain go-live tasks.
- [x] **2026-12-21:** Added canonical field matching for CSV and Meta Google Sheet imports. CSV now previews suggested field matches and sample rows, lets the user adjust mappings, skips likely duplicates/missing-contact rows, and preserves unmapped source questions. Website/manual/CSV/Sheet intake can retain source metadata, qualification fields, consent, timestamps and attribution. Google Sheet status records recognized fields and source columns preserved. Migration `011_lead_intake_field_preservation.sql` was applied to the local database as its owner; apply it in other environments before deploying this build. Representative fixture tests were added, but execution remains blocked by local Java 23/Maven repository access errors.
- [x] **2026-12-21:** Corrected responsive layout regressions in the shared header and lead detail dialog. The dialog now keeps its title/actions fixed while only its body scrolls, and touch-sized lead controls stay compact at desktop widths.
- [ ] Verify real client Meta Sheet header variations and website webhook payloads against representative exports/forms, including date formats, duplicate behavior, consent fields and source-specific answers.
