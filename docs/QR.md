# QR attendance

Open Members, choose an active register profile and select Generate QR card. Download the PNG or print while it is displayed. The printable card shows the member code and expiry separately from the QR payload. Save it privately. On leaving or hiding the card, only status and expiry remain available. Regenerate to replace a lost card or recover from a lost issuance response. Every copy of the previous credential becomes invalid. Revoke to disable it immediately. Archiving also retires an active credential.

## At the desk

1. Sign in to the correct branch. Choose Scan QR in the workspace or attendance register.
2. Select Start camera and grant permission on HTTPS or localhost. The reader prefers the rear camera. Hold a single QR inside the frame. Camera frames stay in the browser. The scanner stops after a read, when hidden or stopped, and on leaving the page.
3. If permission fails or a card is unavailable, use the exact printed member ID. A member code entered as a QR payload is invalid. Manual entry is an authenticated staff operation.
4. Verify the person against the displayed member name and code. Cancel if uncertain. Confirm check-in to submit. Wait for the recorded result before admitting the next person.
5. Duplicate means the daily visit is already present. Use Attendance for additional sessions. Missing coverage, freezes, holidays, closures, rest days, existing marks and finalization can prevent entry. Never override an unexpected rejection without reviewing the member and register.
6. Owners can open Scan history for the latest 50 branch events, including staff ID, local time and member code where available. Older events remain in the audit log.

## Limits and security

Static QR images can be copied or forwarded. They cannot prove identity. A staff account and visual identity check are necessary. Manual check-in is independent of card revocation. Never paste tokens in logs, URLs or support tickets. Credentials expire after 365 days. Only SHA-256 digests persist in the private table. Issuance returns the opaque value once. Preview and confirmation both recheck scope, expiry and eligibility. The rate budget is 60 audited QR operations per branch operator in a rolling minute, including previews and confirmations. Unauthorized scope, stale management requests and rate denials do not append scan events.

For a future mobile member app, add a new version to the credential parser. Resolve short-lived proofs with a server-issued expiry, nonce and atomic consumption at confirmation. Keep identity confirmation, the gym and branch checks, attendance locks and duplicate rule shared. No mobile app or rotating proof is enabled today.

## Local verification

With Docker and local Supabase running, use npm.cmd run db:migrate then npm.cmd run dev -- --host 127.0.0.1 --strictPort if needed. Open http://127.0.0.1:5173/login. Run npm.cmd run db:test for isolated coverage. For the disposable local stack use a new PowerShell terminal.

```powershell
$env:GYMOS_LOCAL_AUTH='1'
$env:GYMOS_REUSE_LOCAL='1'
$env:GYMOS_TEST_PLANS='1'
$env:GYMOS_TEST_QR='1'
npm.cmd run e2e -- tests/stack.spec.ts --reporter=list
```

This creates synthetic local records and exercises the decoder with a generated video stream, denied permissions, PNG download, print CSS and revoked-card scanning. Close the test terminal before running fixture tests. Check actual devices, lighting and printer output before pilot use.
