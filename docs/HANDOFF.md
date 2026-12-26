# Phase 15 recovery

Branch phase/15-readiness from bb47d5c. Read AGENTS.md and PROJECT_STATUS.md. Run git status -sb, git branch --show-current, git log -6 --oneline, git diff and git diff --cached. Keep pending work. Local Docker Supabase, Node 24, npm.cmd ci, ignored .env.local with VITE_SUPABASE_URL and VITE_SUPABASE_PUBLISHABLE_KEY for loopback only. No production authorization.

C verified with node scripts/benchmark.mjs (scripts/benchmark.sql). Disposable PostgreSQL, index inspection, concurrent check-ins and synthetic restore passed after separating pg_cron from the restore target. See PERFORMANCE.md.

C checkpoint 488fda0. B added scripts/security.mjs to scripts/database.mjs and SECURITY_REVIEW.md. npm.cmd run db:test passed twice including all 32 security definer checks and 36 forced-RLS tables. npm.cmd audit reported zero findings. npm.cmd run lint, typecheck, test, build and node scripts/pwa.mjs passed on the baseline. Local member workflow including photo controls passed with local Wrangler.

B checkpoint 15f7236. A added scripts/pilot.ps1 and FUNCTIONAL_TESTS.md, adjusted live timeouts in playwright.config.ts and tests/stack.spec.ts. Six local browser groups passed across runs including four reruns after initial timeouts. Local Worker stopped. All 18 fixture Playwright checks passed on port 5215. See FUNCTIONAL_TESTS.md for commands.

A checkpoint 048e48f. D updated CI, package.json, scripts/pages.mjs, pwa.mjs and health.sql, src/app/main.tsx and monitor.ts, AGENTS.md, DEPLOYMENT.md, RELEASE.md, BACKUP.md and INCIDENT.md. Worker photos:check dry run, local health SQL, synthetic HTTPS build:pages and PWA passed. Final lint, local build, Pages checks, PWA and all 18 fixture tests passed again.

D checkpoint f5eb731. E added PILOT.md, OWNER_GUIDE.md, STAFF_GUIDE.md, PRIVACY_DRAFT.md, TERMS_DRAFT.md and RETENTION.md and linked from project docs (README, CHANGELOG, DEVELOPMENT_PLAN, SECURITY). Local guide links checked. Find final documentation checkpoint with git log -1 -- docs/HANDOFF.md. For release checks add VITE_MEMBER_PHOTO_URL and use isolated HTTPS settings per RELEASE.md. Reproduce with npm.cmd run lint, npm.cmd run typecheck, npm.cmd test, npm.cmd run db:test, npm.cmd run build, node scripts/pages.mjs, node scripts/pwa.mjs and npm.cmd run e2e. Follow FUNCTIONAL_TESTS.md for live local setup.

Stop here. Await authorization before staging or production. First authorized staging task is confirming isolation, budget and CI per PILOT.md. Hosted email, logs, real devices, private storage and restore remain unverified. Review deep pagination and resolve legal placeholders before pilot.
