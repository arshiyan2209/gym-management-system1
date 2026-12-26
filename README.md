# GymOS

Phase 10 adds [manual WhatsApp communication](docs/COMMUNICATION.md), eight editable templates, history and disabled future providers.

Phase 09 adds [scheduled owner reminders](docs/REMINDERS.md), retention rules and consent-gated manual outcomes.

Phase 08 adds [member QR cards and staff scanning](docs/QR.md) with camera permission handling, exact member ID fallback and scan history.

Phase 07 adds [attendance](docs/ATTENDANCE.md) with daily marking, weekly and monthly reports, member schedules and finalization.

Phase 06 adds [branch finance](docs/FINANCE.md) with manual payments, adjustments, expenses and receipt downloads.

Phase 05 adds [plans and renewals](docs/MEMBERSHIPS.md) in the authenticated workspace.

Phase 04 adds the authenticated [member register](docs/MEMBERS.md). Use npm.cmd run photos:dev in a separate terminal for private photos through the local R2 emulator. The public preview stays synthetic.

Responsive gym management SaaS for small and medium gyms in India. See [authentication and onboarding](docs/AUTHENTICATION.md) to configure the Supabase client and run the local full-stack test. Use synthetic inputs locally.

## Database foundation

Phase 02 adds local Supabase migrations and synthetic PostgreSQL isolation checks. After npm.cmd ci run npm.cmd run db:test. See [database operations](docs/DATABASE.md) for the full workflow.

## Local preview

Use Node 24 and npm 11 in the project directory. Run npm.cmd ci once on a fresh checkout. The public demo needs no environment variables. Authentication requires the two public values in .env.example.

~~~powershell
npm.cmd run dev -- --host 127.0.0.1 --strictPort
~~~

Open http://127.0.0.1:5173/ or http://127.0.0.1:5173/demo/dashboard. Stop with Ctrl+C before running browser tests. See the [frontend guide](docs/FRONTEND.md) for routes, theme tokens, reusable components and browser setup.

~~~powershell
npm.cmd run lint
npm.cmd run typecheck
npm.cmd test
npm.cmd run build
npm.cmd run e2e
~~~

Use npm.cmd run format to format source and tests. The PR workflow runs checks without deployment.

Read [permanent instructions](AGENTS.md) first. Start a new session with the status and handoff. Treat proposed business defaults as reviewable before their implementation phases.

## Blueprint

- [PROJECT SPEC](docs/PROJECT_SPEC.md) covers pilot workflows and exclusions.
- [ARCHITECTURE](docs/ARCHITECTURE.md) covers service boundaries and future Expo clients.
- [DATABASE SCHEMA](docs/DATABASE_SCHEMA.md) covers ER diagram, constraints and transactions.
- [API CONTRACTS](docs/API_CONTRACTS.md) covers wire models and operations.
- [PERMISSIONS](docs/PERMISSIONS.md) covers role and field restrictions.
- [SECURITY](docs/SECURITY.md) covers authorization, privacy and abuse controls.
- [DEVELOPMENT PLAN](docs/DEVELOPMENT_PLAN.md) covers phase gates.
- [DEPLOYMENT](docs/DEPLOYMENT.md) covers free limits and release procedures.
- [PROJECT STATUS](docs/PROJECT_STATUS.md) covers current progress.
- [HANDOFF](docs/HANDOFF.md) covers session recovery.
- [CHANGELOG](docs/CHANGELOG.md) covers checkpoint history.

## Local review

Use a Markdown viewer with Mermaid support. From the repository root run git status --short --branch and git diff --check main...HEAD. Trace a renewal through the scope, permissions, API and schema documents. Check that a receptionist can collect a partial payment, only an owner can reverse it and another branch cannot read it without a grant. See [.env.example](.env.example) for future public settings. No environment setup is needed to review the documents.

## Phase 11 analytics

See [Branch analytics](docs/ANALYTICS.md) for dashboard filters, definitions, exports and local browser checks.

## Phase 12 team and branches

See [Team and branch management](docs/TEAM.md) for invitations, access, trainers and local verification.

## Phase 13 coaching and mobile readiness

See [Coaching](docs/COACHING.md), [PWA installation](docs/PWA.md) and [Expo integration](docs/MOBILE.md).

## Phase 14 platform administration

See [Platform administration](docs/PLATFORM.md) for configurable plans, manual billing, privileged provisioning and account support.

See the [pilot checklist](docs/PILOT.md) for release gates, user guides and verification evidence.
