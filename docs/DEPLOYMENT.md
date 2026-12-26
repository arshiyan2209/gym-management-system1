# Deployment and cost plan

Phase 10 needs no messaging credentials or billing. The server-only Meta verifier is not a deployed endpoint. Follow [future provider requirements](COMMUNICATION.md) only after separate authorization.

Phase 09 depends on pg_cron for automatic operation. After authorized migration verify an active gymos-retention entry in cron.job and successful executions in cron.job_run_details. See [local checks and retry policy](REMINDERS.md). No provider secrets or paid delivery services are needed.

Phase 04 includes a local-only Worker and R2 emulator. Hosted binding, limits, budget and deployment remain subject to explicit approval. See [photo storage](MEMBERS.md).

No services provisioned. Target zero additional spend. Use local tooling and synthetic fixtures first. Recheck vendor terms, account-wide use and quotas before an approved pilot. Free allocations do not guarantee zero bills.

| Service and primary reference | Planning allowance and control |
|---|---|
| [Supabase Free](https://supabase.com/pricing) | Two active projects, 500 MB database per project, 5 GB egress and 50,000 monthly active users on Free. Inactivity can pause projects after one week. Monitor database and index size, egress, Auth, Edge invocations and job runtime. Keep local development separate from pilot |
| [Auth SMTP](https://supabase.com/docs/guides/auth/auth-smtp) | Default mail limited to project team addresses and currently two messages per hour. Configure and verify a suitable custom SMTP sender before external signup. Domain registration and email volume may cost money |
| [Pages](https://developers.cloudflare.com/pages/platform/limits/) | Free includes 500 builds monthly, builds time out at 20 minutes. Limit preview builds and use the supplied hostname initially |
| [R2 Standard](https://developers.cloudflare.com/r2/pricing/) | Deferred. Monthly free allocation 10 GB-month, 1 million Class A and 10 million Class B operations. Excess usage is billable. Require approval before enabling |
| [Workers](https://developers.cloudflare.com/workers/platform/pricing/) | Deferred. Free 100,000 requests daily and 10 ms CPU per invocation. Avoid proxying ordinary app traffic |
| [GitHub Actions](https://docs.github.com/en/billing/concepts/product-billing/github-actions) | Check account minutes and artifact storage for private repositories. Use standard Linux runners, cancel superseded runs, expire artifacts and disable paid overages |

At 70% of any budget review growth. At 90% defer optional jobs, previews and new onboarding. Keep core data intact. Estimate visit growth as members times average visits per month times retained months. Measure actual storage including indexes. For example 500 members visiting 12 times monthly add 72,000 visits per year. Reassess capacity before expansion. Backup storage, higher availability, paid tiers, SMS and WhatsApp API need separate approval. Never enable billing, subscribe, deploy to production or perform irreversible external actions without explicit approval.

## Future release procedure

1. Use isolated local, staging and pilot data. Ignore real environment files before creating them. Supply public values from .env.example per environment. Store SMTP, provider and deployment secrets in provider or CI secret stores. Keep privileged keys out of browser builds and preview jobs.
2. CI installs from lockfile, runs lint, strict checks, unit tests, migrations on fresh synthetic database, RLS integration tests, production build and browser journeys. Protect main and require review. Never give untrusted PRs deploy credentials.
3. Before pilot agree recovery targets. Propose daily encrypted backup, maximum 24 hours lost and four hours to restore. Verify export coverage of schema, roles, Auth and business data, keep secrets separate and rehearse an isolated restore. Block launch if recovery or capacity is inadequate.
4. With approval apply additive migrations first, then compatible Edge functions, then Pages dist from npm run build:pages. Configure SPA fallback, HTTPS, headers, allowed origins and Auth redirects. Smoke-test login, isolation, collection and check-in on synthetic staging. Enable Cron once per environment after validating timezone and deduplication.
5. Monitor authorization errors, latency, failed jobs and usage without personal data. On regression pause affected writes and jobs, revert client and functions to known compatible artifacts, prefer corrective migration. Reconcile receipt sequences and idempotency keys before resuming. Restore only after explicit authorization and review of newer writes.

## Phase 13 coaching and mobile readiness

Build with npm.cmd run build:pages and serve dist at the HTTPS origin root. Test with node scripts/pwa.mjs. See PWA.md for worker and SPA routing. Apply migration 01800 before releasing the coaching UI.

## Phase 14 platform administration

Review PLATFORM.md before staging migrations 01900 and 02000. Backfill starts the default trial for existing organizations. Confirm commercial terms before rollout. Provision a dedicated operator through the private database only. No payment processor or new environment variable is required.

See [release gates and rollback](RELEASE.md), [restore drills](BACKUP.md) and [incident response](INCIDENT.md). Check actual plan usage before each rollout. Free quotas do not guarantee zero cost.
