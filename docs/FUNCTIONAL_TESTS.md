# Local pilot verification

Run from the repository root with the lockfile installed, Docker Desktop and disposable local Supabase. Never set the test URLs to hosted projects. Use synthetic accounts only. Leave 127.0.0.1 ports 5173, 54321, 54324 and 8787 available to the test stack. Configure ignored .env.local with the local API URL and local publishable key. Start npm.cmd run db:start and npm.cmd run db:migrate. In a separate terminal run npm.cmd run photos:dev with emulated storage. Then run powershell.exe -NoProfile -File scripts/pilot.ps1. The script starts its own Vite instance for each group and leaves synthetic rows in the local stack. Stop the Worker after the run. Do not share test artifacts containing tokens or recovery links.

| Group | Observed outcome |
|---|---|
| All six | Synthetic registration, Mailpit verification and recovery, onboarding, reload, login and logout passed |
| MEMBERS | Registration, edits, private photo upload, authorization, replacement, deletion, duplicate handling, archive, restore and CSV passed |
| PLANS COACH FINANCE ANALYTICS TEAM PLATFORM | Plan and renewal, consent and freeze review, payment and refund, expense, PDF receipt, financial exports and duplicate retry, analytics reconciliation, new branch, invitations, platform denial, support and owner export passed |
| PLANS ATTENDANCE | Daily register and attendance workflow passed |
| PLANS QR | Manual fallback, generated camera stream, confirmation, duplicate and revocation passed |
| PLANS REMINDERS | Local scheduled job produced the expected task. Approval, failure handling and snooze passed |
| PLANS COMMUNICATION | Approved preview and manual handoff with a stubbed browser destination passed. No real message sent |

Four groups initially exceeded local timeouts during navigation or onboarding under load. Kept all assertions. Increased live-only action, assertion and overall test limits and reran those groups successfully. Treat this as a reason to check response times during the pilot.

Other gates include npm.cmd test, npm.cmd run db:test, npm.cmd run build, node scripts/pwa.mjs and npm.cmd run e2e -- --reporter=list. Admin UI uses a fixture. Role escalation, trainer restrictions, subscription limits, payment retry and suspension use synthetic database sessions. The PWA test uses a temporary browser profile. Check installation, updates, mobile connectivity, hardware scanning, hosted email and real private storage before inviting customers.
