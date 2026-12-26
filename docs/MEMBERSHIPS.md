# Membership plans and renewals

Owners can now set a planned resume date in Reminders under Freezes. Only an explicit membership action resumes access.

Phase 06 supersedes the earlier finance deferral below. Paid membership writes now issue [invoices](FINANCE.md).

From the authenticated branch workspace, open Membership plans. Create a monthly, quarterly, half-yearly, annual or custom offer. A trial can use any duration. The current branch is included. Additional selected branches get independent copies atomically. Edit or deactivate each copy separately. The editor rejects stale versions. Deactivation prevents new sales while preserving history.

Open Members, select a profile and choose Manage membership. The joining date comes from the register. Select an active offer and start date. The default is the later of the gym's current day and the latest noncancelled expiry. A future date leaves a gap. A renewal adds a separate record. Select another offer to schedule an upgrade or downgrade. The manager chooses the direction because fee alone cannot determine benefits. No immediate proration.

## Calendar and price rules

- PostgreSQL evaluates the gym-local date at statement start. Coverage includes the start and excludes expiry. Add 1, 3, 6 or 12 calendar months, or 1 to 120 custom months, clamping to the target month's last valid day. Every renewal uses its own start as anchor. A 31 January 2028 start expires 29 February and an immediate monthly renewal ends 29 March. Custom days range from 1 to 36500.
- Paid terms have a contractual payment date equal to start, including future renewals. Trials have none. This records the schedule only. A cancelled term retains original terms for history. Do not infer debt or settlement. No invoices, payments or refunds are created. Before enabling finance reconcile cancellation, trials and invoice constraints.
- The editor assumes two decimal places (including INR). Fees use integer minor units, with a whole percentage discount from 0 to 99 on the base each term, rounded to nearest minor unit with a minimum of one for paid plans. Joining fee applies once when there is no noncancelled predecessor, including when the prior term was cancelled. A trial costs zero and counts as a predecessor.
- State precedence is Cancelled, Frozen, Pending before start, Expired at or after expiry, Expiring soon for the last seven covered days, otherwise Active. The register prefers current coverage or a freeze over queued, expired and cancelled records. Archived overrides the display. Restricted staff see eligibility only.
- Freeze current coverage from today until resume. Cancel future terms first. Resume adds the local date difference to expiry, including zero for a same-day resume. A frozen term cannot renew. Cancellation ends a pending, live or frozen term immediately and leaves other bookings intact. Expired records cannot be cancelled. Archive blocks changes until restoration.
- Each term stores its own label, currency, total, duration, original base, discount, applied joining fee, description, trial flag and predecessor. Ordered actions preserve effective dates and expiry changes. The timeline reconstructs automatic transitions from these dates. Legacy rows without events have no reconstructed action history.

## Local verification

Run npm.cmd run db:test for two isolated database builds. With Docker and local Supabase running, apply npm.cmd run db:migrate and start npm.cmd run dev -- --host 127.0.0.1 --strictPort on port 5173 if needed. Sign in at http://127.0.0.1:5173/login. For disposable local data only, use a fresh PowerShell terminal with the server already running.

```powershell
$env:GYMOS_LOCAL_AUTH='1'
$env:GYMOS_REUSE_LOCAL='1'
$env:GYMOS_TEST_PLANS='1'
npm.cmd run e2e -- tests/stack.spec.ts --reporter=list
```

This creates synthetic local records through Mailpit, Auth and the application. Close that terminal before running fixture tests.
