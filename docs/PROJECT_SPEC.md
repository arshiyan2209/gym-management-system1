# GymOS product specification

Phase 10 supports [owner-reviewed communications](COMMUNICATION.md) for opted-in members. Automated channels, delivery tracking and paid services remain disabled.

Phase 09 ships [owner reminders](REMINDERS.md). Approval only enables manual communication. Provider delivery remains deferred.

Phase 08 now enables staff QR attendance. [The QR guide](QR.md) covers identity confirmation, replacement and manual fallback. Member self-service remains deferred.

Phase 07 implements [manual attendance and reporting](ATTENDANCE.md). A reset to Not marked supersedes voiding by deletion. Camera and QR flows remain deferred.

Phase 06 supports full and partial manual refunds, bank transfer, cash, UPI, manually recorded cards and other methods. See [billing rules](FINANCE.md).

Pilot customers are independent small and medium gyms in India, including operators with several branches. Success means a receptionist can register, renew, collect and check in a member without a spreadsheet, and an owner can reconcile collections and identify follow-ups.

## Pilot MVP and navigation

| Route | User outcome |
|---|---|
| /, /auth/* | Public landing page, email registration, verification, login, recovery and invite acceptance |
| /onboard, /select | Create gym and first branch or select an existing gym and permitted branch |
| /dashboard | Owner or manager sees active members today, expiring terms, balances and daily visits for authorized branches |
| /members, /members/:id | Search by name, phone or code, filter, register, edit, archive, review timeline and renew |
| /plans | Set price and duration, retire without rewriting sold terms |
| /attendance, /attendance/scan | Daily and weekly register, manual lookup, staff QR scan and correction |
| /payments, /receipts/:id | Record offline cash, UPI or bank collections, see dues and print or download PDF |
| /expenses | Record and reverse categorized spending |
| /reminders, /notifications | Work due queue, open WhatsApp drafts and review in-app alerts |
| /analytics | Branch and date filters, attendance trends, inactivity and collection summaries |
| /staff, /trainers | Invite staff, manage access and assign trainers to members |
| /branches, /settings | Configure branches, gym identity, timezone, currency and reminder preferences |
| /platform | Super Admin sees gym provisioning state and can suspend or restore access with a reason |

Operational routes sit under /g/:gymId/b/:branchId. Gym administration uses /g/:gymId with the same suffixes. Owner can aggregate all branches through separately scoped reports. Hide unavailable destinations and guard direct navigation. Use a light responsive sidebar, top context switcher and compact mobile drawer. Prioritize keyboard and touch workflows, labeled fields, focus restoration, text alongside status colors, accessible chart tables, pagination, skeletons, empty and retry states, confirmations and feedback. Test phone, tablet and desktop.

## Business rules and examples

- Each member belongs to one branch. Use a branch-unique member code. Warn on duplicate normalized phones within that branch, allow shared family numbers. Archive blocks new terms and visits, preserves history and debt settlement. Branch closure blocks new business and requires resolving live terms first.
- Enrollment follows [Phase 05 calendar and pricing rules](MEMBERSHIPS.md).
- Payment is separate from access. A covered member with arrears can enter. Fee due on start day. Outstanding equals agreed price less net collections. Partial payments allowed. Reject overpayment and duplicate submission. Issue a numbered receipt atomically per collection. Reverse the entire erroneous payment once with a reason, retain original receipt marked reversed on lookup, then re-enter correctly. No money moves through GymOS. Expenses follow equivalent reversal rules without receipts.
- Check-in uses server time and gym-local date. One valid visit per branch member per day across both entry paths. Show duplicate as already checked in. Manager can void mistakes with reason. Camera denial falls back to manual lookup.
- Daily job queues outstanding fees on due day and every seven days thereafter, expiry three days before end unless renewed, and inactivity after 14 days of coverage without a visit (then weekly). Use last valid visit or term start as baseline. Suppress obsolete tasks at display and action. In-app queue works without a phone. Require current opt-in and phone before opening a minimal WhatsApp draft. Staff manually send and record follow-up. Never infer delivery from opening a link.
- Report half-open local date ranges. Weekly visits start Monday. Active counts distinct unarchived covered members. Due totals include unpaid amounts due through today, including expired terms. Collections and expenses sum signed entries by posting date. Show net cash flow separately from dues. Use one gym currency, initially INR, and Asia/Kolkata by default. Lock currency after financial activity or plan creation. Preserve recorded local dates on timezone change.

## Deferred scope

Paid SaaS subscriptions, tier entitlements, platform billing and webhooks are separate from gym fees. Also defer member accounts, self check-in, cross-branch passes and transfers, online checkout, automatic WhatsApp API or SMS, push, advanced retention cohorts, custom roles, dark mode and Expo apps. Pilot payments are manually recorded. Automatic charging is disabled.

## Phase 11 analytics

Owners and managers can review branch performance from the workspace. See ANALYTICS.md for time windows, score definitions and retention methodology.

## Phase 12 team and branches

Owners can administer staff, trainers and branches from the workspace. See TEAM.md for invitation delivery, access changes, booking constraints and report definitions.

## Phase 13 coaching and mobile readiness

Optional coaching and freeze handling are described in COACHING.md. Installation keeps operational features online-only. Future Expo integration is documented in MOBILE.md.

## Phase 14 platform administration

Separate /platform administration and /billing owner self-service now support manual SaaS operations. Review the initial terms, quota counts and closure rules in PLATFORM.md.
