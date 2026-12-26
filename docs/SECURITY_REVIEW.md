# Pilot security review

Scope covers the repository, disposable database rebuilds, local Supabase catalog and synthetic browser sessions. Production permissions, provider configuration and third-party penetration testing remain unverified. No critical issue identified in this scope. Re-run at release.

## Privileged code inventory

scripts/security.mjs compares every application SECURITY DEFINER signature family against the expected role inventory at each database rebuild. It checks empty search paths, no anonymous execution, private execution boundaries, no RLS bypass by application roles, private schema and column isolation, platform provisioning restrictions and append-only audit privileges. The local catalog contained 32 definers including both gated and private implementations. Review by role follows.

| Executor | Operations reviewed and trust boundary |
|---|---|
| postgres | verified joins the caller to an unexpired Auth session and checks user state. team_email reads that verified caller's confirmed address. No client execute grants. |
| gymos_acl | actor, owner_actor and gymos_contexts bind permissions and scope to Auth and active grants. Check suspension, archived assignments, licensing and context refresh. |
| gymos_setup | gymos_create_gym, gymos_profile and gymos_settings use verified identities, transactional onboarding and owner restrictions. No platform role input. |
| gymos_registry | gymos_directory, gymos_members_write, gymos_terms, gymos_attendance, private gymos_qr and gymos_coach constrain member projections, branches and permitted transitions. Coaching requires explicit consent. Member operation budgets use serialized committed audit counts. |
| gymos_api | gymos_member_name, private record_payment, gymos_finance and private gymos_scan_history rely on scoped policies. Receipt, adjustment and invoice checks use tenant keys. Payment retries must use the same request key. |
| gymos_team | gymos_team checks confirmed recipient or authorized gym actor before tenant binding. Role changes exclude owner and platform grants. Session conflict checks use the assigned trainer. |
| gymos_retention | private gymos_reminders, gymos_messages and private gymos_analytics bind gym and branch before data access. Check opt-out, approval, reminder licensing and owner-only export. Cron runs private invoker logic under the scheduler identity. No user grant or member message dispatch by Cron. |
| gymos_gate | public gymos_qr, gymos_scan_history, gymos_reminders and gymos_analytics check entitlements before existing actor checks. gymos_portability requires owner scope and blocks suspended access. |
| gymos_platform | billing_owner, check_capacity, licensed, start_trial and gymos_platform use limited metadata grants and verified owner or independent admin checks. Trial and capacity triggers cover tenant creation and restoration. No tenant member content in platform projections. |

## Other boundaries

- No deployable Supabase Edge Function entrypoint. The only shared helper, verify-meta.ts, checks a signature against raw bytes before future payload parsing. Provider tests include this boundary. Paid providers remain disabled.
- worker/photos.ts requires the configured origin and bearer identity. It checks the exact member and branch, blocks archived records, enforces a matching version for changes and reauthorizes writes. Size, JPEG decoding, re-encoding and dimension limits precede storage. GET is private and no-store. R2 and database changes are separate operations. Reconcile failed uploads and orphans before promising deletion.
- The local member test exercises anonymous and cross-scope denial, invalid image rejection, replacement and deletion. Database fixtures test consent withdrawal, stale writes, duplicate payments, quota limits, role changes, session revocation, financial history and member rate limiting. Rolling budgets do not replace ingress controls against failed attempts. Verify Auth, SMTP and provider limits on the approved environment.
- Git tracked .env.example only among environment files. Pattern scan found a deliberately rejected test value in config.test.ts. No privileged credential identified. This is not a full Git history or cloud secret audit. Never include service or R2 secrets in browser variables. Rotate on suspicion.
- npm audit returned zero known advisories including development dependencies at review. Repeat with npm.cmd audit before rollout. Keep lockfile changes reviewed. CI and deployment checks are documented separately.

Before launch, verify real grants against this inventory, require a dedicated protected admin account, test revocation, check provider logs for sensitive identifiers and restrict operational access. Protect downloaded exports separately from app caches.
