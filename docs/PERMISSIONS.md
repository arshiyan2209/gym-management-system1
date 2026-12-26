# Permission matrix

Phase 10 limits template changes, drafts, handoffs, manual confirmations and branch communication history to verified gym owners. Existing scoped member editing permissions govern opt-ins and opt-outs.

Phase 09 restricts rule settings, review, planned resume dates, approvals, outcomes and processing history to verified gym owners. Scheduled processing uses a private function unavailable to client roles.

Phase 08 owners, managers and receptionists can issue, regenerate and revoke cards. These roles plus authorized staff can preview and confirm scans and exact-ID check-ins. Only owners can view scan history. Trainers have no QR access.

Phase 07 allows current initial marks and visit timestamps for receptionists and managers including owners. Managers and owners control edits, excuses, schedules, holidays, historical marking and locks. Owners alone can request attendance CSV. Trainers read assigned members. Authorized staff use exact code for today and can mark initial presence only.

Phase 06 allows owners, managers and receptionists to see branch dues and payment history, post payments and download receipts. Owners and managers see expenses and report screens. Only owners may refund, reverse and request a financial export. Trainers and authorized staff have no finance access.

Phase 05 allows plans.read for branch enrollment, reading terms and same-plan renewals. Owners and branch managers additionally manage offers, change plans, freeze, resume and cancel via registry.manage. Trainers and authorized staff cannot call gymos_terms.

Phase 04 implements member directory, contact and consent edits, assigned trainer projections, exact-code desk lookup and archive/restore as specified below. Import and export are owner-only. Owner and manager may assign active trainers and read or edit private notes. Owner, manager and receptionist may manage photos for nonarchived members. Trainers and authorized staff never receive contact data, notes or photos.

Phase 02 implements the restricted foundations only. The global catalog allows members.read, plans.read, attendance.read, finance.read and finance.collect for owners, managers and receptionists. Only owners have audit.read. These authorize the private executor, never direct client table grants. Trainers and Authorized Staff have no broad read permission. Their field-limited projections, other actions and platform roles below are deferred and denied by default.

One active role per user per gym. O = Gym Owner across that gym. M = Gym Manager, R = Receptionist, T = Trainer and A = Authorized Staff require explicit active branch grants. A is a fixed minimal desk role. S = Super Admin in platform context only. Future Gym Member has no pilot access. A dash denies access. Unlisted actions are denied.

| Operation | O | M | R | T | A | S |
|---|---|---|---|---|---|---|
| List own contexts | yes | yes | yes | yes | yes | platform |
| Dashboard and analytics | yes | yes | - | - | - | - |
| Member directory | full | full | full | assigned limited | lookup only | - |
| Register, edit, record consent | yes | yes | yes | - | - | - |
| Archive or restore | yes | yes | - | - | - | - |
| Issue or rotate QR | yes | yes | yes | - | - | - |
| View plans and term history | yes | yes | yes | - | - | - |
| Create, edit, retire plans | yes | yes | - | - | - | - |
| Enroll or renew | yes | yes | yes | - | - | - |
| Cancel eligible term | yes | yes | - | - | - | - |
| Read attendance | yes | yes | yes | assigned | today only | - |
| Manual or scanned check-in | yes | yes | yes | - | yes | - |
| Void visit | yes | yes | - | - | - | - |
| View dues, collect, reprint | yes | yes | yes | - | - | - |
| Reverse collection | yes | - | - | - | - | - |
| Read and post expenses | yes | yes | - | - | - | - |
| Reverse expense | yes | - | - | - | - | - |
| Work reminders and alerts | yes | - | - | - | - | - |
| List trainers and assign | yes | yes | - | - | - | - |
| Manage branches, settings, invites, roles and grants | yes | - | - | - | - | - |
| Gym audit, export and privacy requests | yes | - | - | - | - | - |
| Platform registry, suspension, platform audit | - | - | - | - | - | yes |

Limited fields are code, display name and current eligibility. Lookup requires exact code or scan. Restricted attendance omits contact, money and staff identifiers. Enforce projections server-side including nested joins, counts and exports. Everyone may end their own session. Verified non-platform users may create a new gym or redeem their own invitation. Owners cannot grant platform rights or remove the last owner. Separate platform accounts from tenant identities.

Test every cell using synthetic fixtures across two gyms, sibling branches, an assigned and unassigned member, a dual-gym user with different roles and a revoked session. Assert both returned fields and persisted side effects.

## Phase 11 analytics

Owners and managers can read branch summaries and member consistency within assigned scope. Owners alone may save gym thresholds and request report exports.

## Phase 12 team and branches

Only owners manage staff, branch configuration, trainer availability, bookings and consolidated reports. New staff have finance.collect disabled. Owner opt-in allows manager or receptionist collection and manager expense entry. Trainers can read their own schedule and assigned member projection. See TEAM.md. Platform access is unchanged.

## Phase 13 coaching and mobile readiness

Owners record and withdraw coaching consent. Owners and assigned trainers can read consented entries and add progress. Only assigned trainers author workout and diet plans. Owners, managers and assigned trainers can submit freeze requests and review permitted session history. Only owners and managers decide requests. Operational notes remain restricted to owners and managers.

## Phase 14 platform administration

Only explicitly provisioned platform administrators manage subscription terms, plan definitions, payment entries, gym suspension and support responses. Only a verified owner can request closure or download the owner's gym export. The platform role grants no tenant access. Active tenant features require both role permission and subscription eligibility.
