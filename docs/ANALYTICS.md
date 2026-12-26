# Branch analytics

Open the branch workspace as an owner or manager. Report branch changes only the dashboard. Compare branches loads other authorized summaries on demand. The default period starts on the first day two months ago. Both endpoints are included, through gym-local today, up to 366 days. Short weeks and months include only the selected dates.

## Definitions

- Current registered members exclude archives. Active means covered today without a freeze or cancellation. Expired counts members whose final uncovered term ended without a successor or subsequent cancellation. Upcoming renewals count active terms ending within seven days without a successor. Plan distribution groups active terms by saved label.
- Growth counts joining dates including later archives. Today, Monday to date and current calendar month use the gym timezone independently of report dates.
- Invoiced uses original invoice amounts by issuance date. Net collections subtract payment adjustments when posted. Net expenses subtract voids on posting dates. Cash flow is net collections less net expenses. Outstanding includes future dues on non-cancelled terms. Pending is outstanding through today, with overdue strictly before today. All money aggregates use integer minor units and exact text transport.
- Visits count one eligible present mark per member per local day. Consistency divides visits by covered days from joining, excluding archives, holidays, closing days, training exclusions, freezes, cancellations and excused marks. Unmarked days remain unknown and in the denominator. Thresholds use unrounded percentages. Defaults are high at 80%, moderate at 50%, low below. Zero recorded visits in at least 14 eligible days takes precedence as inactive. Inactivity rate divides by nonarchived members meeting that minimum. Review missing marks before outreach. These are operational data only.
- Renewal denominator counts non-cancelled, unfrozen terms ending in the period at least seven days ago. A subsequent non-cancelled term starting by exclusive expiry plus seven days counts as renewal, including plan changes. Lapse rate is the complement. This proxy for churn can include later returns. Explicit cancellations count separately by cancellation date. Empty denominators display a dash.
- At risk includes low consistency, inactivity, overdue amounts or upcoming renewal. Export includes branch totals and the selected member subset. Store downloads privately. Each page is a separate database snapshot. Avoid concurrent edits during large exports and retry if counts change.

## Local verification

Run npm.cmd run db:migrate against local Supabase, npm.cmd run db:test, npm.cmd test and npm.cmd run dev. For the real browser suite use a local test stack with mail capture and no production credentials. It creates synthetic records.

```powershell
$env:GYMOS_LOCAL_AUTH='1';$env:GYMOS_REUSE_LOCAL='1';$env:GYMOS_TEST_PLANS='1';$env:GYMOS_TEST_FINANCE='1';$env:GYMOS_TEST_ANALYTICS='1';npm.cmd run e2e -- tests/stack.spec.ts --reporter=list
```
