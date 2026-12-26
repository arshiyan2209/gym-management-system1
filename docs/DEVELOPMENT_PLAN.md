# Development plan

Each phase requires a separate user prompt and a dedicated phase/NN-description branch. Begin from the reviewed predecessor containing its checkpoint. Never merge automatically. Work through each row left to right as small tested tasks. Split further if necessary. The gates below supplement AGENTS.md sections 10 to 13.

| Phase | Deliverables in order | Evidence required before stopping |
|---|---|---|
| 00 Planning | Inventory, scope, permissions, design, delivery plan, recovery | Required files present, boundaries reviewed, MVP separated, mobile strategy, status, handoff and checkpoint verified |
| 01 Frontend foundation | Confirm compatible versions, scaffold strict Vite React, commit lockfile, configure quality tools, responsive layout and public landing | Clean npm ci, lint, typecheck, Vitest, production build and Playwright navigation pass on phone and desktop. No secrets in bundle |
| 02 Database security | Local Supabase, migrations for identity and tenants, policies, RPC guards and synthetic fixtures | Rebuild empty database twice. Verify scoped FK failures, deny direct writes, revoked user, role escalation and two-tenant matrix |
| 03 Identity and onboarding | Auth and recovery, gym creation, context selection, branch settings, invites and access | Verification and reset journeys pass. Double submission creates one gym. Expired invites fail. Last owner protected. No stale cache on gym switch |
| 04 Member management | Registry, trainer assignment, consent, CSV and private photos | Scoped CRUD, limited projections, duplicate handling, import rollback and photo authorization pass. Plans, sales, renewals and cancellation require separate authorization before dependent finance work |
| 05 Memberships | Branch plans, calendar terms, renewals and lifecycle | Verify history, prices, isolation, freezes and edge dates |
| 06 Finance | Collections, receipts, expenses, reversals and reconciliation | Concurrent retries produce one receipt. Overpayment fails. Partial payments and reversal totals match fixtures. PDF shows reversal on reprint |
| 07 Attendance | Daily register, schedules, edit trail and reports | Validate atomic bulk marking, history, lock rules, calendar exclusions, access and CSV. QR deferred |
| 10 Communications | Owner-reviewed Click-to-Chat, editable templates and consent history | Validate phone, encoding, approval, cooldown and manual status. Paid adapters disabled |
| 08 QR attendance | Card issuance, scanning, fallback and rotation | Verify authorization, revocation, invalid codes, duplicates, audit and permission denial |
| 11 Analytics | Owner and manager dashboard, filtered analytics | Compare counts and signed totals to fixture ledger across timezones and sibling branches. Verify accessible charts and bounded query plans |
| 09 Reminders and retention | Cron, rules, review and consent-gated outbox | Verify trigger thresholds, duplicate suppression, retries, resolution, owner scope and scheduled workflow |
| 14 Platform and subscriptions | Platform registry, suspension, audit, manual subscription ledger, support, owner export and closure | Suspension invalidates access with existing tokens. Platform roles cannot inspect member data. Verify authorized exports, limits and retention |
| Future pilot readiness | CI, accessibility, performance, security, recovery and release rehearsal | All MVP workflows pass on mobile, tablet and desktop. Confirm SMTP, capacity, privacy policy and restore drill. Obtain separate deployment approval |
| 11+ Optional releases | Separately authorize gateway billing, integrations, member portal or Expo | Billing reconciles duplicate callbacks. Providers honor consent and quotas. Member self-access isolated. Mobile passes identical v1 fixtures |

Introduce domain migrations, grants, negative tests and API schemas together in each vertical phase. CI should run basic checks from Phase 01 and add database, browser and release gates as available. After each task record actual commands, failures, changes and next action. Stop after each checkpoint report.

## Phase 12 team and branches

Phase 12 covers branch administration, role assignment, trainer scheduling and owner consolidation. Verify recipient binding, branch boundaries, trainer projection, overlapping bookings, revocation and reconciliation with npm.cmd run db:test and the TEAM.md browser flow.

## Phase 13 coaching and mobile readiness

Phase 13 has three checkpoints covering consent and membership requests, production PWA and mobile contracts. See COACHING.md, PWA.md and MOBILE.md.

## Phase 15 readiness

Local verification and release preparation checkpointed. Follow [pilot gates](PILOT.md) before live use.
