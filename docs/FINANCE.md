# Branch finance

Sign in and choose Finance at the branch workspace, or Invoices and payments on a member's profile. Use a synthetic member and a paid membership to try it locally. All amounts use two decimal places. Never enter payment credentials, card numbers or bank details, including in notes. A reference is an optional short transaction identifier. There is no gateway, transfer or bank verification.

## Posting and corrections

- A paid assignment or renewal creates a numbered invoice in the same transaction. Migration 01000 also fills missing historical paid invoices. The price includes the Phase 05 percentage discount and applicable joining fee. Free trials have no bill. Terms are due at start. Pending includes today and future dates, overdue means earlier than today. Outstanding combines both.
- Pick an invoice and enter all or part of its balance. Use cash, UPI, bank transfer, manually recorded card or other. A committed payment ID identifies the receipt. Download from Payments. A fresh branch-authorized RPC supplies the original member, gym and term snapshot plus the latest adjustment state. jsPDF generates a local document without storing public files. Printed copies cannot update after a reversal.
- For an incorrect payment, the owner reverses the full original once with a reason and records the correct entry. A refund represents money already returned outside GymOS. Record the actual amount and reason. Multiple refunds cannot exceed the original. A refunded entry cannot also be reversed. Corrections and refunds reopen the unpaid portion on an uncancelled invoice. A cancelled term closes remaining dues, keeps prior collections and does not trigger a refund. Archived members retain financial history.
- Expenses use suggested or custom categories and a description. Correct an expense by reversing it with a reason and recording its replacement. The original remains visible.
- Reports use the stored gym-local issue and posting dates. Gross invoiced is face value including cancelled contracts, not recognized income. Recorded collections less reversals and refunds gives net collections. Subtract expenses net of expense reversals for net cash flow. Negative days are possible. Current dues do not depend on the selected report date. Owner CSV contains all branch invoices, payments and changes, with positive amounts distinguished by type. Protect downloaded personal and financial data.

## Local verification

Run npm.cmd run db:test, npm.cmd run lint, npm.cmd run typecheck, npm.cmd test and npm.cmd run build. With Docker and local Supabase up, apply npm.cmd run db:migrate. Set VITE_SUPABASE_URL and VITE_SUPABASE_PUBLISHABLE_KEY in ignored .env.local. Open http://127.0.0.1:5173/login after npm.cmd run dev -- --host 127.0.0.1 --strictPort. To exercise Mailpit, registration, membership, payments, refunds, expense, PDF and CSV in a disposable local environment, use a fresh PowerShell terminal.

```powershell
$env:GYMOS_LOCAL_AUTH='1'
$env:GYMOS_REUSE_LOCAL='1'
$env:GYMOS_TEST_PLANS='1'
$env:GYMOS_TEST_FINANCE='1'
npm.cmd run e2e -- tests/stack.spec.ts --reporter=list
```

The test creates synthetic local data. Close this terminal before fixture tests. No additional secrets required.
