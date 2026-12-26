# Backup and recovery guide

Proposed pilot targets are at most 24 hours of lost data and four hours to recover. These are unproven until the operator records a complete timed restore. Obtain approval for storage and recovery work. No production backup or restore was performed.

## Before launch and daily

1. Assign a primary and alternate operator. Confirm encrypted storage with independent access, key recovery, deletion schedule, sufficient quota and no public access. Keep credentials in a separate vault. If no approved destination exists the pilot is blocked.
2. Inventory the Git SHA, migration history, deployed Workers, Pages settings, project identifiers, Auth configuration, redirect allowlist, SMTP configuration, extensions, non-login roles, grants, Cron definitions and R2 binding. Record secret references only. Capture a consistent snapshot before migrations and at least daily. Coordinate a write pause or record an exact reconciliation boundary across database and object storage.
3. Use the approved provider backup mechanism and [Supabase backup and restore procedure](https://supabase.com/docs/guides/platform/migrating-within-supabase/backup-restore). Check the installed CLI help for db dump. Capture role-only, schema and data-only with COPY as separate encrypted artifacts. Verify actual coverage of gym_private, public functions, migration history, custom roles, Auth users and identities. Managed schemas and extension-owned objects can be omitted. Do not assume a public-schema dump contains them. Block release if identity recovery or grant recreation is incomplete.
4. Independently copy private R2 portraits to approved encrypted storage using restricted credentials. Database recovery does not restore objects. Preserve tenant-scoped keys, sizes and checksums in a confidential manifest. Track deletions since snapshot. Never put backups, signed URLs or production records into Git, CI artifacts, development or tickets.
5. Verify readability, checksums and counts. Record the last successful backup and alert the owner on a failed or stale backup. Inspect [provider backup limits](https://supabase.com/docs/guides/platform/backups) before relying on managed recovery.

## Restore drill and cutover

Use synthetic data for rehearsals. Real recovery requires an authorized isolated recovery environment with production-grade controls. Keep it inaccessible to ordinary clients. Block external communications, writes and Cron while recovering.

- Verify checksums, matching database version, roles, extensions and provider-managed prerequisites. Follow the provider's supported restore order for roles, schema, identities, data and constraints. Restore migration metadata separately where required. Never blindly replay a full schema and its migrations twice.
- Verify function ownership, empty search paths, default grants, RLS, tenant keys, operator grants and service configuration. Recreate the scheduler only in its designated database. Verify settings and keys separately. Invalidate restored sessions and rotate affected credentials.
- Restore R2 separately. Reapply deletion and withdrawal records before opening access. Compare attendance counts and member IDs per gym, invoices, payment sums, reversals, outstanding balances and SaaS receipts. Reconcile every post-snapshot change using independent records and idempotency keys. Obtain written operator and gym sign-off.
- Run a two-tenant isolation and recovery smoke test. Measure actual recovery time and missing interval. After explicit cutover approval switch clients to the verified environment, re-enable a single Cron job and watch health. Retain the source unchanged until reconciliation and retention review.

Local evidence in PERFORMANCE.md covers a synthetic PostgreSQL dump and restoration in an isolated container with pre-existing roles. Hosted Auth, R2, DNS, provider settings and disaster recovery times remain unverified.
