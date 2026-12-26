# Owner reminders and retention

Phase 10 adds Prepare WhatsApp to ready WhatsApp reminders. [Manual confirmation](COMMUNICATION.md) marks the reminder contacted. Opening alone never completes it.

Open Review reminders in the branch workspace or Member reminders on a profile. The dashboard shows a preview of the first 50 active and snoozed tasks. Use the inbox to review member identity, the reason for contact, the underlying records and consent. Previous and Next move through the combined queue. History shows the latest 20 terminal outcomes. Processing shows the latest 12 branch batches. Run now processes one batch without waiting for Cron.

## Rules

Settings apply across a gym. Defaults are enabled with seven calendar days of cooldown after dismissal or completed contact. Configure each rule separately. A change takes effect when the next batch or review evaluates the affected member.

| Rule | Default and interpretation |
| --- | --- |
| Renewal | Within three days of exclusive expiry for a started, unfrozen term with no successor |
| Due today | Unpaid balance on the exact contractual due date. This threshold stays at zero |
| Overdue | Outstanding from one day after due. A due-date snooze carries over to the overdue condition |
| Expired | Starting on exclusive expiry, for a 31-day window beginning at the chosen offset, without a successor |
| First absence | Three consecutive confirmed eligible absences |
| Absence escalation | Seven consecutive confirmed eligible absences. Only the highest matching absence threshold is active |
| Inactivity | Fourteen eligible days with no recorded visit. Verify register completeness before contacting anyone |
| Freeze ending | Within three days of an owner's planned resume date, including that date. Use Freezes to set or clear it. Resuming or cancelling clears the date. No automatic resume |

Eligibility reuses the daily attendance projection. The lookback includes the preceding 365 calendar days plus today. Skip closed, holiday, rest, uncovered, frozen and excused days. Today counts only if explicitly marked present or absent. An unmarked past eligible date interrupts a confirmed absence streak. It contributes to the separate lack-of-visit signal, never an absence claim. A return ends both signals. Outstanding uses exact invoice amounts net of payments, reversals and refunds. Archived members and cancelled terms are excluded. Contractual financial dues can still exist while access is frozen.

## Review and communication

Owners can snooze for 1–90 days, dismiss, or approve one opted-in channel. The local wake date returns an unresolved snooze to review. Approval creates a ready outbox row. No provider is called. No SMS or WhatsApp message is sent. Contact the member manually only with current consent. Record contact or a failed attempt. A failed row can be readied for a manual retry, up to three recorded attempts. Dismissing or snoozing cancels the active approval. Contact records are staff assertions and do not indicate verified delivery.

Evaluation checks conditions, amount, consent timestamp and channel before an action. Withdrawal cancels a pending approval. Changed financial or renewal terms require fresh approval. Payment completion or return visits resolve stale work at review or the next batch. Repeated evaluations create at most one active reminder per term and rule and one occurrence per local date. A condition that disappears and recurs the same day waits until a later evaluation date. The inbox refreshes every minute while open.

## Scheduling and operations

Migration 01400 registers gymos-retention when pg_cron is available. It runs every minute and selects up to eight due branches, skipping archived or suspended tenants. Routine checks start at 08:00 gym time. Each step processes up to 25 members in UUID order and persists its cursor with the batch. Continuations and retries can cross midnight. A completed sweep waits an hour. After downtime the next eligible evaluation reconciles current conditions instead of replaying obsolete messages. Branch transaction locks serialize owner actions and jobs. A failed batch rolls back, records SQLSTATE without member data, and retries the same cursor after 1, 2, 4, 8, 16, 32 and then 60 minutes. Supervisors should check platform-level scheduler failures separately in cron.job_run_details. Monitor database size, execution time and history retention before a larger pilot.

Run npm.cmd run db:test for disposable database tests. PGlite invokes the job function without installing Cron. For the local Supabase test, start Docker and Supabase, use npm.cmd run db:migrate and start npm.cmd run dev -- --host 127.0.0.1 --strictPort if needed. Sign in at http://127.0.0.1:5173/login. Verify scheduling in a disposable local environment with a fresh PowerShell terminal.

```powershell
$env:GYMOS_LOCAL_AUTH='1'
$env:GYMOS_REUSE_LOCAL='1'
$env:GYMOS_TEST_PLANS='1'
$env:GYMOS_TEST_REMINDERS='1'
npm.cmd run e2e -- tests/stack.spec.ts --reporter=list
```

This creates synthetic local records in a timezone already past the daily start and waits for a scheduled reminder. Close the terminal before fixture tests. No messaging credentials required.
