# Database schema

Migration 01500 adds message_templates unique by gym and kind, communications with composite branch and source foreign keys, indexed status history and one active workflow per source, and append-only consent_events for registry changes. The 26 private tables retain forced RLS. Individual message content and destinations are excluded from communication history.

Migration 01400 adds planned_resume to memberships and four forced-RLS tables. Reminder_rules is unique by gym and kind. Reminders reference scoped member terms and have daily and active uniqueness constraints. Notification_outbox keeps consent time, channel, state and outcomes with one live approval per task. Reminder_runs stores branch cursors, local dates, SQLSTATE and retry times. Indexed branch reads support processing and review.

Migrations 01200 and 01300 add forced-RLS qr_tokens with scoped member FK, globally unique SHA-256 hex digest, expiry and revocation. One unrevoked row per member. Archive trigger revokes the credential. Audit rows use the qr. prefix, indexed by branch and time. A successful scan reuses the Phase 07 attendance transaction and sets source to qr. Manual fallback sets manual.

Migration 01100 retains the scoped membership FK and one_visit uniqueness. Attendance records add status, visits and edits. Effective weekday schedules, member training_days and soft-removed holidays feed the roll function. Attendance_days stores one finalization flag per gym, branch and local date with forced RLS. Historical eligibility uses term dates and ordered freeze and resume actions.

Migration 01000 adds invoice issued_on, registry issue trigger, receipt snapshots and payment references. The seventeenth forced-RLS table adjustments stores positive expense, voidExpense, refund and reverse rows with actor, local day, reason and scoped parent keys. Unique expense reversal and actor/request constraints plus invoice serialization protect the ledger. See [finance](FINANCE.md).

Migration 00900 supersedes day-only and positive-only restrictions below. Plans have exactly one of days or months, trial, joining_minor, description and discount. Memberships keep actual elapsed days, frozen_on, JSONB snapshot and ordered history. Existing scoped keys, RLS and overlap exclusion remain. See [term rules](MEMBERSHIPS.md).

## Phase 04 additions

Migrations 00700 and 00800 extend members with email, joined_on, birth_date, emergency_phone, notes, whatsapp, sms and trainer_grant_id. The optional trainer references a grant in the same gym and branch. Old rows use the gym-local creation date as joining date. A new unique partial index protects generated member codes within each gym. Branch/join date, trainer, normalized email and audit budget indexes support access paths. Status is derived from memberships and archive state. R2 stores private objects outside PostgreSQL. See [the member guide](MEMBERS.md).

## Phase 03 additions

Migration 20261224000400_identity.sql brings the inventory to 16 forced-RLS tables. profiles.phone and gyms.contact_phone use international notation. gyms.address is limited to 300 characters. bootstrap_requests binds a unique caller and request key to one new gym. The setup role has no login or client membership. Its transaction serializes setup by user, limits successful creates to five per hour and writes profile, gym, request, owner, MAIN branch and audit together. Retry the same key only for the same logical request. A replay returns the original authorized gym. Existing profiles remain unchanged. Profile and gym updates compare version. Referenced currency cannot change once plans exist.

## Implemented in Phase 02

The SQL in supabase/migrations is authoritative. All 15 tables live in gym_private with UUID primary keys, database-stamped created_at, updated_at and version, and forced RLS. See [database operations](DATABASE.md) for commands and tests. Profiles use auth.users.id directly. The role permission catalog is global and migration controlled. Gyms are tenant roots. Every other table carries gym_id, and branch records reference (gym_id, branch_id). Foreign keys on business relationships include both scope columns. Archive or suspend records instead of deleting history.

| Tables | Keys and behavior |
|---|---|
| profiles, gyms, branches | Identity, configurable currency and validated timezone, unique gym branch code. Active profile, gym and branch checks |
| gym_users, branch_grants, role_permissions | One role per gym and profile, unique assignment per branch, unique role and permission. No platform role in the tenant enum-like check |
| members | Unique code per branch, normalized phone and consent timestamp, indexed lowercase name and phone |
| membership_plans, memberships | Positive minor-unit prices in gym currency, unique active plan name per branch, snapshot fields, positive day count and exclusive end date. GiST exclusion via btree_gist prevents overlapping noncancelled terms for a member |
| invoices | One invoice per term, positive amount constrained to the term price, unique gym invoice number and branch due-date index |
| payments | Positive partial collections against scoped invoices. Unique gym, actor and request key. Invoice and local date indexes. No client update or delete |
| attendance_records | Composite FK to the correct term and member. One nonvoided entry per member per local day |
| gym_schedules, holidays | ISO weekday 1–7 with ordered local opening and closing times, one holiday per branch and local date. Split overnight hours across days |
| audit_logs | Scoped actor and optional branch, target, action and request ID. Owner-only read predicate and no client write |

Use timestamptz for instants and local date for calendar data. Defaults are Asia/Kolkata and INR. The internal payment routine locks the invoice, checks the request key and outstanding sum, increments the invoice version, and writes the payment and audit together. A matching replay returns the original payment ID. Changed payloads, overpayments and cancelled terms fail. Receipt issuance and reversals are later finance work. New module writes remain closed until their validation workflows are implemented.

## Earlier design and deferred entities

The remaining Phase 00 proposal describes the wider roadmap. Current names supersede shorthand staff, grants, plans, terms, visits and audit_events with gym_users, branch_grants, membership_plans, memberships, attendance_records and audit_logs respectively. Invoices now sit between memberships and payments. Remaining entities below are proposals only.

Design only. Use UUID primary key id and created_at timestamptz on application tables. Mutable rows also carry updated_at and positive integer version for optimistic concurrency. Required unless marked ?. Dates are gym-local date, instants timestamptz, amounts bigint minor units, currency validated ISO code, timezone validated IANA name. Bound text lengths and constrain states to listed values.

## Initial ERD

~~~mermaid
erDiagram
  users ||--o{ staff : joins
  gyms ||--|{ staff : authorizes
  gyms ||--|{ branches : operates
  staff ||--o{ grants : receives
  branches ||--o{ grants : scopes
  branches ||--o{ members : registers
  branches ||--o{ plans : offers
  grants ||--o{ assignments : trains
  members ||--o{ assignments : has
  members ||--o{ terms : buys
  plans ||--o{ terms : prices
  terms ||--o{ payments : settles
  payments ||--o| receipts : documents
  branches ||--o{ expenses : incurs
  members ||--o{ visits : logs
  members ||--o{ qr_tokens : identifies
  terms ||--o{ reminders : triggers
~~~

## Key conventions

G adds gym_id referencing gyms and unique (gym_id,id). B extends G with branch_id, FK (gym_id,branch_id) to branches and unique (gym_id,branch_id,id). Every reference to G includes gym_id. Every reference between B rows includes both scope keys. References to auth.users are global identity references only. Use RESTRICT for business history, deactivate instead of cascading deletes. Index all referencing FK tuples. Prefix every unique key and index below with the row scope unless explicitly global or gym-wide. IDs ending in _id refer to the named parent described below.

| Table | Scope | Fields, relationships and access paths |
|---|---|---|
| gyms | root | name, timezone, currency, status active/suspended, reminder_enabled boolean. Index status,id |
| platform_admins | global | unique user_id to auth.users, active boolean. Provision outside tenant APIs |
| staff | G | user_id to auth.users, display_name, role owner/manager/receptionist/trainer/authorized, active. Unique user_id per gym, global index user_id,active |
| branches | G | code, name, active. Unique code |
| grants | B | staff_id, active. Unique staff_id. Grant implies staff gym matches branch |
| invitations | G | normalized_email, non-owner role, globally unique token_digest, expires_at, state pending/used/revoked, inviter_staff_id |
| invitation_branches | B | invitation_id, unique invitation_id per branch |
| members | B | code, name, phone_e164?, consent boolean default false, consent_at?, archived_at?. Unique code, indexes lower(name) prefix and phone. Consent requires phone and timestamp |
| assignments | B | member_id, grant_id, ended_at?. Unique active pair. Check active trainer grant on assign and read |
| plans | B | name, days positive integer, price positive, currency, active. Unique active normalized name |
| terms | B | member_id, plan_id, label, days, price, currency, start_date, end_date, cancelled_at?, reason?. Check end = start + days, positive price and days. Index end_date and member_id,start_date |
| payments | B | term_id, signed_amount, currency, method cash/upi/bank, posted_at, local_date, actor_staff_id, reverses_id? to payments, reason?. Unique reverses_id when present. Index local_date,id |
| receipts | B | unique payment_id, number, issued_at, snapshot of issuer, member code, term and payment facts. Unique number per gym |
| expenses | B | category, signed_amount, currency, posted_at, local_date, actor_staff_id, reverses_id? to expenses, reason?. Same reversal uniqueness and date index |
| visits | B | member_id, term_id, occurred_at, local_date, source manual/qr, actor_staff_id, voided_at?, reason?. Unique member_id,local_date where not voided. Index local_date,occurred_at |
| qr_tokens | B | member_id, globally unique token_digest, expires_at, revoked_at?. One unrevoked per member |
| reminders | B | term_id, kind due/expiry/inactive, scheduled_date, state open/done/suppressed, handled_by? to staff, handled_at?. Unique term_id,kind,scheduled_date. Index state,scheduled_date |
| job_cursors | B | unique job_name, last_completed_date?, next_attempt_at, attempts, last_error_code?. Index next_attempt_at |
| receipt_counters | G | fiscal_start_year, next_number positive. Unique fiscal_start_year |
| audit_events | G | branch_id? scoped to branches, actor_user_id? or system, action, target_type, target_uuid, reason?, request_id, minimal change summary. Index branch_id,created_at |
| platform_events | global | admin_id to platform_admins, gym_id to gyms, action, reason, request_id. Index gym_id,created_at |
| requests | G | actor_user_id, operation, key, payload_digest, result_id, expires_at. Unique actor_user_id,operation,key. Include scope in digest |
| bootstrap_requests | global | actor_user_id, key, payload_digest, gym_id to created gym. Unique actor_user_id,key |
| rate_windows | global | opaque subject and scope digest, operation, window_start, count. Unique digest,operation,window_start. Expire after window |

## Transaction invariants

- Add unique scoped (member_id,id) on terms and matching scoped composite FK from visits to ensure the covered member matches. Serialize term sales and cancellations on the member row. Reject intersecting noncancelled ranges under lock. Derive scheduled, active and expired at read time. Do not store running balances.
- Lock term before summing signed entries and checking amount. Original positive with no reversal reference, correction negative with mandatory reason referencing one positive original in the same term or expense category. Copy method and currency, negate exactly. Restrict updates and deletes on ledger, receipt and audit rows. Lock gym counter for April-to-March fiscal year and issue year plus sequence in the same transaction. This is an operational receipt, tax invoicing deferred.
- Lock gym for ownership changes and currency edits. Revalidate grants on writes. Determine current tenant, branch, actor, dates and currency server-side. Enforce transitions in RPCs, with constraint triggers for cross-row invariants. Index active staff and grants by lookup keys. Inspect query plans with representative tenants before release.
- Future billing adds global tiers, G subscriptions with one current row per gym and G billing_events with unique provider event IDs. Future member identities require an explicit verified user-to-member link. Private file metadata will be B scoped with member_id and unique opaque object key. Neither staff status nor phone matching grants member access.

## Phase 11 analytics

Migration 01600 adds forced-RLS gym_private.analytics_settings per gym, coverage function analytics_days and indexes for membership dates, issued invoices and present marks. Thresholds default to 80, 50 and 14 eligible days.

## Phase 12 team and branches

Migration 01700 adds forced-RLS invitations and training_sessions, indexed by pending recipient and branch calendar. Gym users gain a collection permission. Trainer grants hold specialty, ISO weekdays and local hours. Sessions use composite branch foreign keys and absolute start and end timestamps.

## Phase 13 coaching and mobile readiness

Migration 01800 adds forced-RLS coaching with a composite member key, author, optional measurements, term and request decision. Partial uniqueness enforces one consent and one pending request per member. Approval invokes the existing membership transition atomically.

## Phase 14 platform administration

01900 and 02000 add six forced-RLS tables. platform_admins links approved Auth UUIDs, saas_plans holds caps and features, subscriptions stores one price and period snapshot per gym, subscription_payments is an append-only manual ledger with unique request ids, support_cases tracks owner requests and platform_events records successful actions. The capacity trigger serializes new and restored entities per subscription. Reminder cron and licensed RPCs check the current plan.
