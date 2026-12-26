# v1 service contracts

Phase 10 uses gymos_messages(p_gym uuid, p_branch uuid, p_data jsonb). Read returns templates and history. Template takes kind and body. Preview takes source member, payment or reminder and target UUID. Draft adds context and body. Approve and launch require id, version and the exact approved text. Launch reserves a rate slot. Opened, sent and cancel use id and version. Re-read after conflicts. No RPC accepts verified delivery. See src/features/communication/model.ts.

Phase 09 uses owner-only gymos_reminders(p_gym uuid, p_branch uuid, p_data jsonb). Read accepts optional member UUID and offset. See src/features/reminders/model.ts for the response. Run processes one batch. Rule accepts kind, enabled, threshold and cooldown. Plan takes frozen term id, version and ISO date or null. Reminder actions require id and version. Use approve with channel whatsapp or sms, snooze with days, dismiss, contacted, failed or retry. Results include ok, changed and failed. Refresh after writes. No automated delivery.

Phase 08 uses gymos_qr(p_gym uuid, p_branch uuid, p_data jsonb). Pass action status with member UUID. Issue and revoke also compare previous to the active credential row UUID or null. Only issue returns token. Preview and checkin take either token or exact code. Checkin also requires confirmed equal to the preview member code. See src/features/qr/model.ts for result values. On an ambiguous issue refresh status and replace the lost card. Check-in retries yield duplicate after success. Owners can call gymos_scan_history(p_gym uuid,p_branch uuid) for 50 recent branch events.

Phase 07 uses gymos_attendance(p_gym uuid, p_branch uuid, p_data jsonb). Supply action read or export, mode daily, week or month, optional ISO date and member UUID. Restricted lookup requires exact code with daily mode. See src/features/attendance/model.ts for the sheet. Writes return an empty object. Actions mark, checkout and again require items of member id and expected version (0 if missing). Mark takes status, conditional reason and historical time. Schedule accepts open, close, closed and strict. Personal takes member and days as ISO weekday digits. Holiday takes name and removed. Finalize and reopen use date. P0701 indicates unresolved entries. Reload after conflicts.

Phase 06 uses gymos_finance(p_gym uuid, p_branch uuid, p_data jsonb). Action read or export returns the scoped book in src/features/finance/model.ts. Receipt uses action receipt with payment target UUID. Writes return the posted UUID. Supply key UUID and action pay (invoice target, version, positive minor amount string, method cash, upi, bank, card or other and optional reference), refund (payment target, amount, reason), reverse (payment target, reason), expense (category, amount, reason) or voidExpense (expense target, reason). Retry identical writes with the same key and refresh the book. Never use the legacy private collection helper for adjusted balances.

Phase 05 uses gymos_terms(p_gym uuid, p_branch uuid, p_data jsonb). Read with action read and optional member UUID for plans, terms, joined, name, archived and today. Save with action save, name, description, unit (months or days), duration, fee and joining as minor strings, discount percent, active and trial flags. Include also (branch UUIDs) on create or plan UUID and version on edit. Send assign, renew, upgrade or downgrade with member, plan, plan version, optional ISO start and latest noncancelled term UUID if present. Returns id. Send freeze, resume or cancel with member, term and term version. Re-read after writes, including ambiguous network failures. See src/features/plans/model.ts and [calendar rules](MEMBERSHIPS.md).

## Phase 04 member contracts

- gymos_directory(p_gym uuid, p_branch uuid, p_filter jsonb) returns items, total, trainers and local today. Optional fields are id, q, status, from, to, page (one-based) and export. Dates are inclusive. Page sizes are 10 or 100 for owner exports. A profile ID requests details. Limited roles cannot request that projection.
- gymos_members_write(p_gym uuid, p_branch uuid, p_action text, p_data jsonb) accepts an array of one row or up to 100 on import. Returns the last affected UUID. Create and import accept name, phone, joined, email, emergency, birth, whatsapp and sms. Managers and owners may set notes and trainer grant UUID. Update includes id and version. Archive, restore and photo authorization require id and version. P0401 signals a duplicate contact, ack=true acknowledges individual shared contacts. P0429 signals the rolling budget, 40001 a version conflict.
- Worker GET, PUT and DELETE /{gymId}/{branchId}/{memberId} require a user bearer token and allowed Origin. Writes require X-Member-Version. PUT accepts only compressed JPEG. GET returns private image bytes or 404 for a missing object. No user-specified object keys or public links.

## Phase 03 authenticated SQL operations

- gymos_contexts() returns userId, optional profile and active assigned branch contexts. Only owners receive gym address and contact details. No input identity or tenant selector is trusted.
- gymos_create_gym(p_key, p_owner, p_phone, p_gym, p_contact, p_address, p_branch, p_zone, p_currency) returns the new gym UUID. The server derives the actor and owner role.
- gymos_profile(p_name, p_phone, p_version) updates the caller and returns their UUID.
- gymos_settings(p_gym, p_name, p_contact, p_address, p_zone, p_currency, p_version) updates an owned gym and returns its UUID. Authorization denial uses 42501, version conflicts use 40001 and invalid fields may return 23514.
- Generated arguments live in src/shared/database.types.ts. The client checks JSON contexts with Zod. See [Auth setup](AUTHENTICATION.md).

## Phase 02 database surface

The only new client RPC is public.gymos_member_name(p_gym uuid, p_branch uuid, p_member uuid). Authenticated callers with members.read receive the active member name or null for unavailable records. Anonymous execution is denied. No raw table or payment mutation is exposed. gym_private.record_payment is an internal transactional primitive keyed by invoice, never a public client operation. The future collection service must resolve the scoped term to its invoice. All HTTP routes below remain proposals.

Proposed Edge base /functions/v1/api/v1. Auth uses Supabase SDK signUp, verify link, signInWithPassword, refreshSession, resetPasswordForEmail, updateUser and signOut. All business calls require a verified bearer token over HTTPS. No secrets, phone searches, invite or QR tokens in URL parameters. Use POST for named actions and private search, GET for simple reads. One versioned SQL operation per action with equivalent validation. Permission names follow PERMISSIONS.md.

## Shared wire models

~~~ts
type Id = string // UUID
type Day = string // YYYY-MM-DD
type Instant = string // UTC ISO 8601
type Money = { minor: string, currency: string } // canonical signed integer string
type Scope = { gymId: Id, branchId: Id }
type Row = { id: Id, version: number }
type Member = Row & Scope & { code: string, name: string, phone: string | null, consent: boolean, archivedAt: Instant | null }
type DeskMember = { code: string, name: string, eligible: boolean }
type Term = Row & Scope & { memberId: Id, planId: Id, start: Day, endExclusive: Day, price: Money, outstanding: Money, state: 'scheduled' | 'active' | 'expired' | 'cancelled' }
type CollectionResult = { paymentId: Id, receiptId: Id, number: string, outstanding: Money }
type Page<T> = { items: T[], nextCursor: string | null }
type Result<T> = { data: T, requestId: Id } | { error: { code: string, fields?: Record<string,string>, retryable: boolean }, requestId: Id }
~~~

Zod validates strict objects at both boundaries. Reject unknown keys, invalid calendar dates, empty trimmed names, invalid E.164 phones and amounts outside bigint. Never convert money through floating point. Lists default 25, max 100, stable sort created_at then id, opaque cursor bound to scope and filters. Reports accept from and until exclusive up to 366 days. Recheck scope for each page. Additive optional fields only within v1.

## Operation map

G = /gyms/{gymId}, B = G/branches/{branchId}. Braces are UUIDs. Actions below use POST unless GET is specified. Mutable edits include expectedVersion. Return updated row with version unless specified. Lists return Page of the named projection. Trusted server fields such as actor, timestamps, price snapshots and receipt numbers never come from clients.

| Route | Input | Result |
|---|---|---|
| GET /contexts | none | gym, active branches, role and permission revision from current staff and grant versions |
| /gyms | name, timezone, currency, branchName, ownerDisplayName | gymId, branchId, owner staffId atomically |
| /invitations/accept | token, displayName | staffId and granted branches |
| G/settings | name, currency, timezone, reminderEnabled | gym |
| G/branches/save | optional id, code, name, active | branch |
| GET G/staff | cursor | staff with grants |
| G/invitations | email, role, branchIds | invitationId, single-use link for owner to share securely |
| G/invitations/{id}/revoke | expectedVersion | revoked state |
| G/staff/{id}/access | role, active, branchIds | staff and replaced grants |
| B/trainers/search, B/assignments/save | cursor or memberId, grantId, active | trainer directory or assignment |
| B/members/search | prefix or phone, archived, cursor | Member or assigned limited list |
| B/members/lookup | exact code | DeskMember |
| B/members/save | optional id, name, phone, consent | Member with generated code |
| B/members/{id}/archive | archived boolean, reason | Member |
| GET B/members/{id}/history | cursor | terms, visits and payment references for full readers |
| B/members/{id}/qr | rotate confirmed | one-time display token and expiry |
| GET B/plans, B/plans/save | cursor or optional id, name, days, price, active | plans or plan |
| B/terms | memberId, planId, planVersion | Term with calculated dates for sale or renewal |
| B/terms/{id}/cancel | reason | Term |
| B/visits | exactly one of code or qrToken | visitId, localDate, alreadyPresent |
| B/visits/search, B/visits/{id}/void | date range and cursor or reason | authorized visits or voided visit |
| B/payments | termId, amount, method | CollectionResult |
| B/payments/search, B/dues/search | optional memberId, date range, cursor | ledger entries or outstanding terms |
| GET B/receipts/{id} | none | immutable snapshot and derived reversal status |
| B/expenses, B/expenses/search | category and amount or range and cursor | expense or expense list |
| B/payments/{id}/reverse, B/expenses/{id}/reverse | reason | reversalId and revised balance where applicable |
| B/reminders/search | kind, state, cursor | pending count and tasks |
| B/reminders/{id}/draft, B/reminders/{id}/complete | expectedVersion | consent-checked draft details or done state |
| B/reports, G/reports | range, metric | daily buckets and totals, gym route owner only |
| G/audit/search, G/export | range, cursor, resource | redacted audit or paged authorized data |
| GET /platform/gyms, GET /platform/events | cursor | registry metadata or platform audit |
| /platform/gyms/{id}/status | status, reason | id, status, version |

## Failure and retry semantics

Return 200 on success, 201 for creation. Use 400 INVALID, 401 SESSION, 403 DENIED, 404 NOT_FOUND for absent or out-of-scope IDs, 409 STALE/OVERLAP/OVERPAYMENT/KEY_REUSED, 422 INELIGIBLE, 429 LIMITED with Retry-After, 503 TEMPORARY. Never include SQL errors. Refresh once on expired session. Retry transient failures with bounded jitter.

Require UUID Idempotency-Key for business mutations. Lock or insert request record before effects, atomically persist result reference, compare canonical payload digest on replay and reauthorize before returning current projection. Retain ledger keys for ledger lifetime, other keys at least 24 hours. After expiry require reconciliation before retry. Bootstrap uses actor key before gym exists. Invitation acceptance resolves gym from digest then checks verified email. Do not store plaintext one-time tokens for replay. After lost QR or invitation response revoke and reissue.

Example for B/payments with an INR 1000 balance. Send termId, amount { "minor": "40000", "currency": "INR" } and method "upi". Expect outstanding minor "60000". Retrying with the same key returns the same receipt. A competing INR 700 collection must fail after the balance lock.

## Phase 11 analytics

gymos_analytics(p_gym UUID, p_branch UUID, p_data JSONB) accepts action summary, people, export or settings. Inclusive from and to ISO dates span up to 366 days. People and export accept offset and risk and return count and rows (20 or 250). Export includes summary. Monetary fields are signed minor-unit strings. Settings accepts high, moderate and idle integers. See src/features/analytics/model.ts and ANALYTICS.md.

## Phase 12 team and branches

gymos_team(p_data JSONB) uses action inbox or accept (invitation id, name) for verified recipients. Other actions require gym and branch UUIDs. Owners use read, invite (email, role), revoke (id), branch (optional id, name, code), staff (id, role, branches, active, collect), availability (grant id, specialty, days, start, end), book (grant id, member code, local start, minutes), cancel (session id) or report (from, to). Training uses lowercase training and projects the current trainer schedule. Contexts expose collect. See TEAM.md and src/features/team/Team.tsx.

## Phase 13 coaching and mobile readiness

gymos_coach(p_gym UUID, p_branch UUID, p_data JSONB) scopes by member code. See features/coaching/contract.ts. Actions include read, consent with confirmed true, withdraw, progress with optional kg and waist in cm, workout and diet with body, request, approve and decline with request id. See MOBILE.md for portable identity, QR and photo adapters.

## Phase 14 platform administration

gymos_platform(p_data JSONB) accepts access, accounts, account and request for verified clients with owner checks on tenant details. Admin actions include overview (offset, 25 gyms), inspect, plan, subscribe, suspend, activate, payment, reply and close. Supply gym and version on subscription changes, reason on sensitive changes and a stable UUID key on payment retries. See src/features/platform/model.ts. Contexts expose qr, analytics and reminders. P0414 indicates capacity reached. Owner-only gymos_portability(p_gym UUID, p_kind TEXT, p_after UUID) returns a 500-row page after the cursor. Begin with the nil UUID. See PLATFORM.md for datasets.
