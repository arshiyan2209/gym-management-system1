# Platform administration

## Bootstrap and separation

Run migrations 01900 and 02000 together on a backed-up test stack. They grant no user administrative access. Each existing and new gym starts a Premium trial on the billing date of migration or onboarding. Confirm commercial terms and transition dates before any production rollout. Migrations were applied only to local Supabase.

Use a dedicated verified Supabase Auth identity with no gym assignments. A trusted database operator must verify the Auth UUID and approval out of band and record the operator and approval in the deployment log. In the private SQL console run the applicable statement after replacing the placeholder. Provisioning and revocation are separate operations. No dashboard action, metadata claim or signup callback manages these rows.

```sql
insert into gym_private.platform_admins(user_id)
values ('<verified-auth-uuid>'::uuid)
on conflict(user_id) do update set active=true;
```

To revoke an existing grant use the following statement and invalidate the person's sessions in Auth.

```sql
update gym_private.platform_admins set active=false
where user_id='<verified-auth-uuid>'::uuid;
```

Sign in and open /platform. The access probe controls link visibility only. The RPC verifies the current identity and active grant every time. Successful overview and inspection requests and administrative changes are recorded with actor and time. The UI displays the most recent 50 events. Use the protected database log for older events. Platform privileges confer no tenant assignment. Keep member information, credentials and payment details out of reasons and support text.

## Commercial rules

| Starting plan | Monthly INR | Members | Branches | Staff | Additional access |
|---|---:|---:|---:|---:|---|
| Basic | 299 | 50 | 1 | 2 | Core management, manual attendance |
| Professional | 599 | 200 | 1 | 10 | QR check-in and smart reminders |
| Premium | 999 | 1000 | 10 | 50 | QR, reminders, analytics and branch comparisons |

All plan values are starting assumptions. Edit prices, feature flags and caps in Subscription plans. The trial-bearing plan controls the default trial length (14 days initially). Changes to limits and features apply immediately. Subscription price is copied on initial assignment or subscription edit. Existing price snapshots survive catalog edits. Confirm a price change before saving a subscription. A trial price is the quoted monthly price, not a charge.

Subscription starts are inclusive. Ends are the first day without access. All billing dates use Asia/Kolkata, independent of tenant timezone. An active or trial term must contain today. Future, expired and paused terms block operational access while keeping owner billing, support and export available. Suspension is independent. Activating removes suspension but does not extend a term. No expiry action deletes records.

Active member records count regardless of membership status. Active non-owner staff and unarchived branches count against their own limits. Quotas are enforced on creation and restoration. Downgrades preserve existing records and prevent additions while at capacity. Operational contexts retain the oldest permitted branches. Review branch assignments and usage before a downgrade.

Record only the amount, method and date of a payment already received. All payments are manual INR ledger entries in integer paise. They are separate from member invoices. An idempotency UUID deduplicates retries within the same submission. Reconcile history before entering another payment after an uncertain result. Payment history shows the latest 100. Updating dates is a separate operator action after reconciliation. There is no card field, automatic debit, gateway checkout, bank confirmation or automatic extension. The SubscriptionGateway contract remains disconnected. Any future integration must create server-priced orders, verify signatures on original webhook bytes and deduplicate provider events before changing the ledger.

## Operations and support

The dashboard shows current database size and database connection counts alongside the configured server connection ceiling. These are point-in-time database signals. Consult provider consoles for external storage, bandwidth and actual billing quotas. WhatsApp opened and manually confirmed sent counts are cumulative and distinct. Neither is a delivery receipt.

Owners use /billing for subscription details, payment history, requests and private JSON export. Export includes selected operational fields across members, memberships, invoices, payments, adjustments and attendance in UUID pages of 500. It excludes coaching, notes, photos, authentication data and credentials. Pages are separate snapshots. Avoid concurrent edits and store downloads securely. Suspended or closed accounts cannot export. Verify authority before any exceptional release.

Review open counts on the gym list, open the organization and respond under Support requests. Closure requires an unresolved owner closure request. Verify the owner, arrange export first and confirm the decision. Closing disables the workspace and retains data. No automatic erasure or dashboard reopening. Apply documented retention and deletion procedures separately under appropriate authorization.

## Local checks

Use npm.cmd run db:test for disposable PostgreSQL tests. npm.cmd run db:migrate targets the local stack. Run the real owner workflow with local Supabase and Mailpit in a fresh PowerShell session.

```powershell
$env:GYMOS_LOCAL_AUTH='1';$env:GYMOS_REUSE_LOCAL='1';$env:GYMOS_TEST_PLATFORM='1';npm.cmd run e2e -- tests/stack.spec.ts --reporter=list
```

For unauthenticated route and simulated admin UI checks use a separate session.

```powershell
$env:GYMOS_FIXTURE_PORT='5204';npm.cmd run e2e -- --reporter=list
```
