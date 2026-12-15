# ScaleMint Product Implementation Checklist

Working product plan for the social media marketing agency workflow. This checklist reflects the current product discussion and the existing backend/frontend review.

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

## 1. Prospect to signed trial

- [~] Use workspace lifecycle stages for the sales pipeline; verify the transitions match the actual process from sourced prospect through call, trial, paid client, decline, and churn.
- [ ] Add a prospect activity timeline for calls, emails, notes, follow-up dates, and the person responsible.
- [ ] Add a clear prospect qualification record: country/region served, insurance line, current lead sources, ad experience, estimated client value, and fit decision.
- [ ] Keep cold outreach manual; provide a tracker and follow-up reminders without automating Instagram DMs.
- [x] Meeting scheduling exists.
- [~] Make meeting scheduling client-friendly across time zones: show the client’s local time, the organizer’s time, the zone abbreviation, and a clear calendar invite; handle daylight-saving changes and rescheduling.
- [x] Agreement creation/signing exists.
- [~] Confirm the client can review and sign the pre-trial agreement and the paid-service agreement from mobile, receive a final copy, and see signature status/history.
- [ ] Explain the trial, spend range, what ScaleMint provides, what the client must do, and the post-trial options before signature.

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
- [ ] Client confirms their team’s lead follow-up plan.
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
- [~] Improve the Sheets connection setup and health view: connection status, last successful sync, last error, retry, and alerting when stale.
- [ ] Verify the client’s Meta Page actually supports the chosen Sheets connection and that leads are not silently missing.
- [ ] Treat the Sheet as a temporary integration/bridge; plan direct Meta Lead Ads webhooks after required permissions and app review are ready.
- [ ] For direct Meta integration, implement secure OAuth/token storage, Page subscriptions, permission/access checks, signature verification, retries, idempotency, and disconnect/revocation handling.
- [ ] Harden website webhook keys: keep secrets out of URLs where practical, support rotation/revocation, and add idempotency and abuse monitoring.
- [ ] Ensure every source uses one canonical lead record with source, workspace, campaign/form, external ID, submitted timestamp, and attribution details when available.
- [~] Lead stages, stage history, client notifications, and lead analytics exist; tune the workflow for client-led follow-up.
- [ ] Confirm an adaptable lead status set, for example: New, Attempted, Contacted, Qualified, Appointment Booked, Quoted, Converted, Unqualified, Duplicate, Invalid, Unreachable, and Opted Out.
- [~] Add lead owner, next action, follow-up due time, contact attempt history, and outcome notes. Owner, notes, next action, and a timezone-safe follow-up instant are available; a contact-attempt timeline remains.
- [ ] Add duplicate detection across source ID, normalized email, and normalized phone, with a safe merge/review flow.
- [ ] Add a “call now” action and mobile-friendly phone/email links.
- [ ] Notify clients quickly without including unnecessary lead personal information in notification previews.
- [ ] Add an inbox view for stale new leads and follow-up reminders; report client response time without implying ScaleMint called the lead.
- [ ] Minimize form fields and avoid collecting sensitive insurance/financial information that is not necessary at the inquiry stage.

### Recent implementation updates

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
- [~] Configure/verify the closer’s 20% as a one-time payout based on the first monthly ScaleMint service fee, not the client’s Meta spend and not every renewal.
- [~] Configure/verify the media buyer’s ₹10,000 payout and confirm whether the previously mentioned ₹2,500 first-month bonus remains part of the policy.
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
- [ ] Add database migration discipline, backups, restore guidance, monitoring, and a documented deployment configuration.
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

- [ ] Connect this project to a GitHub repository before go-live and commit the frontend, backend, docs, and deployment configuration; exclude credentials, local environment files, uploads, build outputs, and machine-specific data.
- [ ] Define a simple branch and pull request workflow, protect the production branch, and require review/checks before merging.
- [ ] Add CI checks for frontend lint/build and backend compile/tests on pull requests and production-bound merges.
- [ ] Store database, JWT, email, Google Sheets, and server credentials as GitHub/server secrets; never put secrets in the repository or build artifacts.
- [ ] Create a deployment pipeline that builds versioned frontend/backend artifacts and deploys them to the server consistently.
- [ ] Configure environment-specific settings, database connectivity, upload storage, and frontend API URLs outside source code.
- [ ] Add deployment health checks and a clear rollback procedure; verify the app and critical login/workspace/payment flows after deployment.
- [ ] Back up the database and uploads before production releases; document restore steps and production schema migration procedure.
- [ ] Keep this as a go-live milestone; do not deploy automatically to the live server until the target server, environment secrets, and release process are ready.

## Suggested build order

1. [x] Confirm trial start rule, fee policy, and post-trial Continue/Decline outcomes; implement the ₹2,500 decline payout and ongoing compensation schedule.
2. [~] Keep checklist tracking independent; record the first live ad delivery in Service Tracking and use it to calculate the 15-day trial and paid-service start dates.
3. [ ] Add checklist dependency enforcement after the desired step order is finalized; completing a step must wait for earlier steps.
4. [ ] Make the client lead inbox and follow-up flow excellent on mobile.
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
