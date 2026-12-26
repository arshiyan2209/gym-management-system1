# Security design and verification

Phase 10 rechecks channel opt-in, source state, content fingerprint and owner access. Manual links contain recipient and text, so protect browser history and redact logs. External application launch and delivery cannot be proven. See [provider verification and privacy limits](COMMUNICATION.md).

Phase 09 uses a non-login retention executor under forced RLS with server-set scope after owner verification. Cron runs a private database function. Review actions recheck current conditions and consent. The outbox has no sender. Branch and member locks, expected versions and uniqueness protect transitions. Per owner and branch, allow six manual batches or 60 changes per action per rolling minute.

Phase 08 static codes are copyable. Require visual identity confirmation, limit camera lifetime, keep PNG and printed cards private and rotate on loss. The current workflow uses authenticated RPCs, random credentials, 365-day expiry and digest-only storage. See [QR security and rate limits](QR.md).

Phase 07 uses gymos_registry with forced RLS, scoped member visibility, server eligibility checks, branch and member locks, optimistic daily versions and audit events. Attendance mutations and export check a rolling 180-event budget before each request. Corrections retain session history visible only to managers and owners. No offline writes.

Phase 06 authorizes each branch operation in the gymos_api executor. RLS filters adjustments and hides expenses from receptionists. Member locks coordinate cancellations, invoice locks serialize balance changes and actor locks protect retries. Writes, receipts and exports use a 60-event rolling minute budget per actor and branch. Never store card or banking credentials. Downloads require local protection.

Phase 05 keeps gymos_terms under the non-login registry executor with empty search path. The RPC checks branch permissions, member scope and plan versions, locks lifecycle writes by member and records member.plan and member.term through the existing audit budget. No direct client grants.

Phase 04 uses the non-login gymos_registry executor and caller-bound RLS. Field-limited projections exclude notes, personal contacts and photos from roles lacking access. Only authorized full profiles can use the private Worker. Audit budgets limit changes per actor, branch and action. See [limits and photo trust boundary](MEMBERS.md).

Phase 02 SQL implementation and local test limits are in [database operations](DATABASE.md). Phase 03 implements [email authentication and session checks](AUTHENTICATION.md). Local lifecycle verification passed. Migrations 00500 and 00600 bind managed Auth references at creation and use a private postgres-owned zero-argument verifier with an empty search path. Only internal executor roles can call it. It returns the verified subject or null. The ACL role no longer needs direct table reads on managed Auth. Application RLS remains forced. The following sections describe the full release requirements.

## Identity lifecycle

Verify email before onboarding. Resolve current user from verified Auth identity and active database memberships on every operation. Never trust user metadata for roles. Create gym, owner and first branch atomically. Owner invitations bind a random expiring single-use token digest to verified normalized email, allowed branches and non-owner role. Recheck inviter authority at redemption, lock and consume once. Owner promotion requires an existing staff account and fresh authentication. Prevent last-owner removal and self-escalation. Platform provisioning is separate and requires operator approval. Require MFA for platform access and step-up for privileged access changes, reversals and exports.

Use allowlisted redirect origins, short-lived bearer access, managed refresh and server revocation on sign-out. Verify signature, issuer, audience, expiry and session validity. Reject inactive or revoked session IDs even if an access token remains unexpired. Clear local state on session loss. Recheck suspension, role and branch grants inside transactions. Return generic recovery responses and revoke previous sessions after reset.

## Database boundary

Keep tables and helper functions in private schemas. Expose only versioned RPC entry points. Enable and force RLS on every application table. Revoke default grants from public, anon and authenticated, then grant authenticated execute only for intended entry points. Use narrow non-login, non-owner, non-BYPASSRLS executor roles for privileged wrappers, fixed empty search_path, qualified names and no dynamic SQL. Keep policy helpers nonrecursive with tightly limited access to caller membership facts. Use separate executor roles for onboarding, scheduler and platform work. No client access to job functions.

For each tenant row require authenticated uid, active gym, matching active staff and either owner or explicit active branch grant. Apply action restrictions and trainer assignment predicates in addition to this baseline. Gym-wide rows require specific gym permission. Bootstrap, invitation redemption and suspended-gym platform actions have separate narrow policies. Apply USING to existing rows and WITH CHECK to new rows. Reject scope reassignment. Use safe projections for field restrictions, never expose unrestricted views. Review [Supabase RLS guidance](https://supabase.com/docs/guides/database/postgres/row-level-security) for view ownership and service bypass.

## Abuse and data handling

- Limit attempts at Auth and Edge by operation, IP and user. Enforce transaction-safe per-user budgets also for direct RPC calls. Start with 5 invitations per minute and 60 scans per minute per operator. Tune using pilot evidence. Never log tokens, request bodies or phone numbers.
- Validate strict inputs, bind SQL parameters and escape search wildcards. Encode content in HTML, URLs and PDFs. Escape spreadsheet formula prefixes on CSV export. Restrict CORS and CSP, forbid framing, use HTTPS and no-store private responses. Bearer-only writes reject ambient cookies. Require origin checks and CSRF protection if cookies are added.
- QR contains only a random opaque expiring identifier stored as a digest, rotated on loss. Require authenticated desk confirmation of member identity. A copied code alone cannot grant entry. Restrict file type and size, inspect uploads and use private R2 only when approved.
- Record actor, scope, request ID, action and reason atomically for access, consent, export, correction, financial and platform changes. Limit audit reads. Never collect card data, raw passwords or unnecessary personal fields. Use synthetic test data.
- Owner verifies privacy request identity, exports scoped records via audited pages, then archives pending retention review. Restrict processing, revoke tokens and suppress contact immediately on deletion request. Authorized operator removes or pseudonymizes eligible contact fields and files, tracks backup expiry and reapplies deletions on restore. Agree retention periods, consent language and financial record exceptions before pilot. Keep minimal ledger history subject to approved policy.
- On suspected leak suspend affected access, revoke credentials, isolate logs, assess scope, restore tested backups if necessary and verify isolation before reopening.

## Release gates

Test anonymous requests, forged scope and actor, sibling IDs, revoked grants with old JWTs, invalid invites, direct table and RPC calls, nested projections, reports and platform isolation. Race last-owner changes, duplicate collection, cancellation against payment and simultaneous check-ins. Verify rollback on receipt failure, log redaction, consent withdrawal, QR replay, rate limits, export isolation and backup restoration. No production secrets or data in CI.

## Phase 11 analytics

The analytics RPC checks registry.manage before setting transaction-local tenant scope. Settings and export also require audit.read and are logged and capped at 60 per actor, branch and operation per minute. Managers can read paginated reports. Export restrictions cannot prevent manual copying. CSV escapes spreadsheet formulas.

## Phase 12 team and branches

A fixed zero-argument helper reads the verified caller email. Expiring invitations require that address and consume pending state once. Acceptance uses stored scope and role and cannot replace an existing account. Team mutations serialize per gym and log actor, operation and target with a 100-write gym budget per minute. The non-login executor uses tenant-scoped RLS and explicit authorization before binding scope. Trainer sessions also require the current assignment. Never grant this role to clients.

## Phase 13 coaching and mobile readiness

See COACHING.md for consent, withdrawal and scope. The coach endpoint logs action and member identifiers without record content. The PWA worker uses a build allowlist and network-only navigation with a generic offline page. No personal or financial responses or write queue in Cache Storage. See PWA.md for verification.

## Phase 14 platform administration

The platform RPC uses verified Auth sessions, an out-of-band administrator grant and a fixed search path. No client can write the grant table. Successful platform reads and changes are audited. Billing and administrative operations have a 120-event actor budget per minute and support intake allows 10 per gym per hour. Scope sensitive support fields to operational details. Suspension blocks owner exports. Expiry retains data and the verified owner recovery path. See PLATFORM.md.

See [Phase 15 review](SECURITY_REVIEW.md), [retention](RETENTION.md) and [incident response](INCIDENT.md).
