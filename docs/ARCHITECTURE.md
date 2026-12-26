# Architecture decisions

Phase 10 separates business data, provider preparation and web navigation. The NotificationProvider interface has one manual adapter. Cloud WhatsApp, SMS and push return disabled. Backend-only verification resides in supabase/functions/_shared. Mocks are test-only.

Phase 08 separates versioned opaque QR credentials and RPC projections from browser camera and printing adapters in src/features/qr. The backend rechecks membership and calendar eligibility under the same locks as attendance. See [future short-lived proof strategy](QR.md).

Phase 07 computes civil-day eligibility in PostgreSQL. Clients group the returned daily rows for a week or month and use the pure consistency function in src/features/attendance/model.ts. Reports and CSV cover a maximum calendar month per request. Load-test branch-wide monthly queries before large deployments.

Phase 06 keeps financial writes and limits in PostgreSQL. Shared ledger calculations in src/features/finance/model.ts use bigint and stored local dates. Web PDF and CSV adapters in files.ts consume authorized projections. Current branch reads fetch the entire book. Implement bounded queries before large-volume rollout.

Phase 04 adds lazy-loaded member screens under src/features/members. model.ts contains portable validation and CSV parsing, api.ts scopes RPC calls and Photo.tsx handles browser compression and private fetches. worker/photos.ts keeps the R2 binding outside the client and delegates permission checks to Supabase with the caller identity.

Phase 03 uses Supabase JS directly for Auth and limited PostgreSQL RPCs with verified session checks. See [identity boundaries](AUTHENTICATION.md). The wider Edge architecture below remains a target design.

## Boundaries

One responsive web client on Cloudflare Pages, one Supabase backend per environment, shared PostgreSQL schema across gyms. A gym is the security and billing tenant. A branch is an additional access boundary. This keeps migrations uniform and avoids per-customer infrastructure. A noisy tenant can still consume shared limits, so enforce quotas, bounded queries and batched jobs. No separate application server for the pilot.

~~~mermaid
flowchart LR
  Web[React web] --> SDK[Typed client]
  Mobile[Future Expo] -.-> SDK
  SDK --> Auth[Supabase Auth]
  SDK --> Edge[Edge Functions v1]
  Edge -->|user JWT| RPC[Allowlisted RPC]
  RPC --> DB[(PostgreSQL with RLS)]
  Cron[Supabase Cron] --> Jobs[Private reminder functions]
  Jobs --> DB
  Edge -.-> Files[Future private R2 adapter]
~~~

## Code ownership

- src/app owns Vite bootstrap, React Router, session lifecycle, query cache and navigation. src/ui contains accessible shadcn/ui primitives, Tailwind layout and Lucide icons.
- src/features groups public, auth, onboarding, dashboard, members, plans, memberships, attendance, finance, communications, analytics, staff, branches, settings and platform. Each owns screens, React Hook Form bindings, TanStack Query hooks and tests. Recharts consumes authorized summaries. No cross-feature component internals.
- src/shared/contracts owns versioned Zod schemas and inferred strict TypeScript types. src/shared/domain owns pure date, balance and eligibility functions for previews. src/shared/client implements transport over injected token and HTTP ports. Server decisions always win. No DOM, React, storage or Supabase table types in these packages.
- src/adapters/web supplies session storage, qrcode, @zxing/browser, jsPDF, file and notification adapters. Clear tokens and stop camera tracks on exit. Key all queries by user, gym, branch, permission revision and filters. Cancel requests and discard caches on logout, scope change or revocation.
- supabase/functions owns HTTP validation, identity, throttling, error translation and provider adapters. supabase/migrations owns schema, grants, RLS, versioned RPCs and Cron definitions. Keep generated SQL types within data access. tests/integration covers real database boundaries and tests/e2e covers browser journeys.
- Configuration separates public build values from runtime secrets. Resolve mutually compatible stable versions and commit npm lockfile in Phase 01.

## Request and job paths

Authenticate directly with Auth. Edge validates bearer and payload, calls a single purpose-specific RPC with caller identity, returns a projection. Treat RPC as independently callable. Enforce permissions, rate budgets, business checks and audit in database transactions. No client writes to tables. Use SQL aggregates over authorized rows for dashboards, never fetch entire ledgers into clients.

[Phase 09 scheduled reminders](REMINDERS.md) use minute dispatch, gym-local evaluation windows, bounded branch cursors, capped retry backoff and fresh condition checks. The outbox records manual outcomes only.

## Mobile transition

Extract shared folders as workspace packages when a second client exists. Expo implements token storage in OS secure storage, auth redirects via registered deep links, native QR camera, share sheet, files and push adapters. Reuse v1 schemas, permissions, backend, fixtures and contract tests. Keep old response fields through supported mobile release windows. Require online confirmation for financial and attendance writes. Future PWA may cache public shell assets only. Private file access uses authenticated APIs or short-lived URLs scoped to a server-selected object after permission checks. Add a Worker only if R2 signing or streaming warrants it.

## Phase 11 analytics

The lazy branch dashboard caches authorized summaries and member pages separately per user, tenant, branch, role and range. It refreshes on entry and every minute. Comparison fetches additional authorized summaries on demand. Recharts receives aggregates only.

## Phase 12 team and branches

Branch grants govern workspace selection and existing feature RPCs. The verified invitation inbox is available before gym onboarding. Owners configure grant-specific trainer availability and schedule against the existing member assignment. Consolidation calls the Phase 11 summary per active branch within a single report request.

## Phase 13 coaching and mobile readiness

The production web client installs a build-scoped service worker for public assets. See PWA.md and MOBILE.md for the cache boundary and shared contracts. No native client is included.

## Phase 14 platform administration

Separate /platform and /billing surfaces use verified RPCs. The platform role reads organization metadata, aggregate counters and billing tables. A separate gate handles licensed operations and the owner export projection. The subscription clock uses Asia/Kolkata independent of tenant settings. See PLATFORM.md.
