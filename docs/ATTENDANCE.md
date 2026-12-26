# Branch attendance

Phase 08 adds [QR scanning](QR.md) to the same daily register. Repeat visits continue to use the existing session controls.

Sign in and open Attendance from the branch workspace. The register defaults to the server's gym-local date. Use the date, name or member code and status controls to find an entry. Weekly and monthly views use the selected date. Choose a calendar cell to return to the corresponding daily register. A member profile links to the individual monthly view. Select Daily there for visit history and individual training days.

## Recording and correcting visits

- Present uses the server timestamp. Absent is always explicit. Check out is optional. Check in again after checkout to add another visit on the same day. Up to 50 intervals are supported per day. Checkouts apply to the same local day. Multiple visits count once.
- Select up to 100 unmarked eligible members and review the bulk count and date before confirming. The request succeeds or fails together. A stale version, duplicate or unavailable member requires refreshing the selection.
- Managers and owners enter a reason before changing an existing mark, excusing a member or recording a past date. Past presence also requires actual gym-local time. Reset an incorrect mark to Not marked. The edit trail keeps prior visits, action, actor, time, reason and resulting state. Receptionists can record today's initial marks and manage current visits. Trainers see only assigned members. Authorized staff must enter the exact member code and can only mark initial presence today.
- Owners export a fresh CSV of the selected period and branch or individual. Search and status filters do not narrow the export. Dates are local, visit timestamps include an offset and the file names the gym timezone. Store downloaded data privately.

## Scheduling and finalization

- Open Schedules and holidays on a daily branch view. Set the selected weekday's hours, weekly closure and finalization rule from that date forward. Defaults are open daily 06:00–22:00 with flexible finalization. Hours are descriptive for staff, not a clock gate. The editor supports one same-day interval per weekday. A holiday overrides regular hours for one date. Removing it restores the underlying schedule.
- Open an individual's daily view to choose training weekdays from the selected date onward. By default every open day is scheduled. Schedule changes must take effect today or later. Closed registers must be reopened before making changes affecting those dates.
- Owners and managers explicitly finalize a branch day. The default locks the register without reclassifying unmarked entries. Strict mode blocks finalization until every eligible member has a mark. Reopen with confirmation to make corrections. Locks cover attendance operations. Membership eligibility is derived from contract history and can still change if a contract is changed the same day.
- Weekly periods are Monday through Sunday. Monthly periods use actual calendar months. Consistency is 100 × present days / eligible scheduled days through the gym's current date, rounded to one decimal. Future, pre-joining, archived, uncovered, frozen, weekly closed, holiday, rest and excused days are excluded. An eligible unmarked day remains in the denominator and is counted separately from explicit absence. No eligible dates gives a dash. Changing a schedule or adding a holiday can exclude existing marks without erasing them.

## Local verification

Use npm.cmd run db:test for isolated migrations and access tests. With Docker and local Supabase running, apply npm.cmd run db:migrate and start npm.cmd run dev -- --host 127.0.0.1 --strictPort if needed. Visit http://127.0.0.1:5173/login. For disposable local data only, run the following in a separate PowerShell session.

```powershell
$env:GYMOS_LOCAL_AUTH='1'
$env:GYMOS_REUSE_LOCAL='1'
$env:GYMOS_TEST_PLANS='1'
$env:GYMOS_TEST_ATTENDANCE='1'
npm.cmd run e2e -- tests/stack.spec.ts --reporter=list
```

The live test creates synthetic data. Close its terminal before fixture tests. No QR scanner, external messaging, paid service or hosted deployment is part of this phase.
