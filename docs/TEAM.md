# Staff, trainers and branches

Owners open Team & branches in the workspace. Create a branch with a unique code, switch to it and configure its weekday hours, closures and holidays in Attendance. Branches inherit gym timezone and currency. Member lists, plans, attendance, finance and staff invitations use the selected branch. Consolidate sums Phase 11 net collections and expenses over the inclusive period across active branches, plus currently due balances. Cash flow subtracts expenses. Amounts use minor units.

## Invitation and permissions

Invite by the employee's email. Tell the employee to register or sign in to GymOS and verify that address. There is no outbound invitation message. Reload the workspace for new invitations. Check the gym and branch before accepting. Existing profiles keep their display names. Pending invitations expire after 72 hours. Reissuing replaces a pending invitation for that gym and address. Revoke unused invitations. For existing staff edit their account instead.

Owners manage one role per gym and assign one or more branches. Manager provides branch operations and analytics, receptionist provides registration, attendance and desk finance, authorized provides lookup and attendance, trainer provides assigned records and schedule. Payment recording starts disabled on new hires. Enabling it permits collection for receptionists and managers and expense entry for managers. Existing staff retain previous collection access. Refunds, reversals and exports remain owner operations. No staff grant creates an owner or platform administrator.

Deactivate by clearing Active account and saving with a branch selected. This removes server access in that gym on subsequent requests. Existing screens may retain previously loaded data until refresh. Other gyms are unaffected. Removing trainer rights clears affected assignments and cancels future sessions. Verify selections before saving.

## Training

Configure specializations and a weekly time window per branch. Enter ISO weekdays as digits, e.g. 135 for Monday, Wednesday and Friday. Assign the trainer in Members. Book against the assigned member code in Team & branches. Sessions last up to four hours on one local date and must fit both availability and branch hours (default 06:00–22:00). Holidays and trainer conflicts across branches block booking. Owners cancel future sessions. Trainers open My training schedule. Review existing bookings manually after editing hours or reassigning members.

## Verification

Run npm.cmd run db:test and npm.cmd run db:migrate locally. The following browser workflow uses local Supabase and Mailpit with synthetic data.

```powershell
$env:GYMOS_LOCAL_AUTH='1';$env:GYMOS_REUSE_LOCAL='1';$env:GYMOS_TEST_PLANS='1';$env:GYMOS_TEST_FINANCE='1';$env:GYMOS_TEST_ANALYTICS='1';$env:GYMOS_TEST_TEAM='1';npm.cmd run e2e -- tests/stack.spec.ts --reporter=list
```
