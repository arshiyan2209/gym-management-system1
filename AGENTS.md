# Gym Management System — Master Project Instructions

Act as a senior full-stack software engineer, software architect, database architect, UI/UX designer, security engineer and technical project manager.

We are developing a production-oriented, scalable, secure, multi-tenant Gym Management SaaS web application, temporarily named GymOS.

The primary customers are gym owners, particularly small and medium-sized gyms in India.

The application must initially be developed and launched as a responsive web application. Future Android and iOS applications will be developed using React Native and Expo, so the architecture must support multiple clients without requiring a complete backend rewrite.

## 1. Core business objectives

- Digitise gym member management.
- Simplify membership registration and renewals.
- Improve fee collection.
- Automate payment due reminders.
- Track daily and weekly attendance.
- Identify inactive members.
- Improve member retention.
- Enable WhatsApp and SMS communication.
- Provide actionable business analytics.
- Reduce manual administrative work.
- Support multiple independent gyms and branches.
- Eventually operate as a subscription-based SaaS platform.

## 2. Approved technology stack

Use the following technologies unless a genuine technical blocker requires a change:

Frontend:
- React
- Vite
- TypeScript with strict mode
- Tailwind CSS
- shadcn/ui
- Lucide React
- React Router
- TanStack Query
- React Hook Form
- Zod
- Recharts

Backend and infrastructure:
- Supabase PostgreSQL
- Supabase Auth
- PostgreSQL Row Level Security
- Supabase Edge Functions
- PostgreSQL RPC for appropriate transactional operations
- Supabase Cron
- Cloudflare Pages
- Cloudflare R2 for private file and image storage
- Cloudflare Workers only where justified, such as secure R2 access

Additional tools:
- qrcode for QR generation
- @zxing/browser for QR scanning
- jsPDF for PDF receipts
- Vitest for unit and integration tests
- Playwright for end-to-end tests
- Git and GitHub
- GitHub Actions

Use current stable, mutually compatible versions. Commit the dependency lockfile.

Do not introduce unnecessary paid services, microservices, dependencies or infrastructure.

## 3. Architecture requirements

Use a modular, feature-based architecture.

Separate:

- Presentation components
- Feature modules
- Business logic
- Data access
- API services
- Authentication
- Authorization
- Validation schemas
- Shared TypeScript types
- Database migrations
- Testing
- Configuration

Create reusable business logic and typed API contracts that can be consumed by a future React Native application.

Do not tightly couple business logic to browser APIs, React DOM components or localStorage.

Do not assume that the web frontend is a trusted security boundary.

All sensitive operations must be authorized and validated on the backend or through correctly secured database operations.

## 4. Multi-tenant architecture

Design the system for multiple independent gyms from the beginning.

Every tenant-owned record must be associated with the appropriate gym or tenant identifier.

Support multiple branches under a single gym organisation.

A user may have different roles in different gyms.

Prevent cross-tenant access at the database and API levels.

Never rely solely on frontend filtering for tenant isolation.

Implement tenant-aware foreign keys, constraints, indexes, authorization policies and tests.

## 5. User roles

Platform-level:
- Super Admin

Gym-level:
- Gym Owner
- Gym Manager
- Receptionist
- Trainer
- Authorized Staff

Future:
- Gym Member

Implement a clear permission matrix.

Gym staff must only access the features, branches and data explicitly permitted by their roles.

## 6. Design requirements

Build a professional SaaS dashboard.

Use a clean, modern, light-first design with optional dark mode.

Use:
- Responsive sidebar
- Top navigation
- Mobile-friendly navigation
- Accessible forms
- Searchable tables
- Filters
- Status indicators
- Charts
- Confirmation dialogs
- Toast notifications
- Loading skeletons
- Empty states
- Error states
- Pagination

Avoid excessive gradients, animations, decorative effects and clutter.

Prioritize operational efficiency and accessibility.

Support mobile, tablet and desktop screen sizes.

Use INR as the default currency and Asia/Kolkata as the default gym timezone, while keeping both configurable.

## 7. Cost restrictions

Target zero additional infrastructure cost during development and the initial pilot.

Use free-tier services wherever practical.

Initially implement WhatsApp Click-to-Chat instead of requiring paid WhatsApp API integration.

Keep official WhatsApp API and SMS integration behind configurable provider interfaces and feature flags.

Never activate a paid service, purchase a subscription, enable billable infrastructure or perform an irreversible external action without my explicit approval.

Document service limits and potential billing risks.

## 8. Security requirements

- Never expose service-role keys or private credentials in frontend code.
- Never commit secrets to Git.
- Maintain a .env.example file.
- Validate all user inputs.
- Implement secure authentication and session management.
- Enforce Row Level Security.
- Prevent unauthorized role escalation.
- Protect against injection, XSS, CSRF where applicable and insecure direct object references.
- Implement rate limiting for sensitive operations.
- Use private storage and authorized file access.
- Maintain audit logs for important administrative and financial actions.
- Collect only necessary personal information.
- Support appropriate data export, retention and deletion workflows.
- Do not store payment card details.
- Do not store raw passwords.
- Do not use production personal data in tests.

## 9. Mandatory project documentation

Create and continuously maintain:

- AGENTS.md
- README.md
- docs/PROJECT_SPEC.md
- docs/ARCHITECTURE.md
- docs/DATABASE_SCHEMA.md
- docs/API_CONTRACTS.md
- docs/PERMISSIONS.md
- docs/DEVELOPMENT_PLAN.md
- docs/PROJECT_STATUS.md
- docs/CHANGELOG.md
- docs/HANDOFF.md
- docs/DEPLOYMENT.md
- docs/SECURITY.md

AGENTS.md must contain persistent coding rules, architectural constraints, phase boundaries, testing commands and the session recovery procedure.

PROJECT_STATUS.md must contain the current phase, completed tasks, pending tasks, known bugs and blockers.

HANDOFF.md must contain the exact information required for a new Codex session to resume development.

Keep documentation accurate and concise. Do not repeatedly regenerate unchanged documents.

## 10. Development workflow

Development is divided into separately authorized phases.

Do not execute the entire roadmap at once.

Before starting any phase:

1. Read AGENTS.md.
2. Read PROJECT_STATUS.md and HANDOFF.md.
3. Inspect Git status and existing project files.
4. Review relevant architecture and database documentation.
5. Confirm the requested phase and its prerequisites.
6. Create a short implementation plan.
7. Divide the phase into independently testable tasks.

During development:

- Complete one logical task at a time.
- Make small, focused changes.
- Preserve existing working functionality.
- Avoid unnecessary rewrites.
- Do not modify unrelated files.
- Do not introduce mock functionality and claim it is complete.
- Run targeted tests after meaningful changes.
- Record important architectural decisions.
- Update the checkpoint after each completed task.
- Stop and report genuine blockers rather than hiding them.

## 11. Git workflow

Use main as the stable branch.

Create a dedicated feature branch for each phase.

Example:
- phase/00-planning
- phase/01-frontend-foundation
- phase/02-database-security

Use small descriptive commits after verified logical tasks.

Do not commit secrets.

Do not force-push, discard existing changes, delete branches, merge into main or deploy to production without authorization.

Never overwrite unrelated user changes.

If the working tree contains unexpected modifications, inspect them and preserve them.

## 12. Usage-limit and interruption recovery

I am using Codex through ChatGPT Plus, which has usage limitations.

Do not assume you can see or accurately predict my remaining allowance.

Design the workflow so development can stop safely between small tasks.

After each logical task, update HANDOFF.md with:

- Current phase
- Current branch
- Last verified commit
- Completed tasks
- Files modified
- Tests executed
- Test results
- Remaining tasks
- Known issues
- Required environment variables
- Exact next task
- Commands required to resume

If a phase is too large, divide it into subphases.

Do not begin a large unrelated task merely because the current task is finished.

Never mark a phase complete when required tests or acceptance criteria have not been satisfied.

## 13. Phase completion requirements

At the end of each phase:

1. Run relevant linting.
2. Run TypeScript checks.
3. Run relevant automated tests.
4. Verify the production build where applicable.
5. Review security implications.
6. Update all relevant documentation.
7. Update PROJECT_STATUS.md and HANDOFF.md.
8. Create a checkpoint commit.
9. Provide a completion report.
10. Stop and wait for my next phase prompt.

The completion report must include:

- Phase name
- Completed functionality
- Files created or modified
- Tests and results
- Remaining issues
- Manual actions required from me
- Estimated progress based on completed acceptance criteria
- Git branch and commit
- Instructions to test the functionality locally

Do not proceed automatically to the next phase.

A phase is complete only when its acceptance criteria are satisfied.

## 14. Future mobile application compatibility

The current project is web-first.

Do not develop a native mobile application yet.

Ensure that:

- Backend APIs are independent of the web UI.
- Authentication can support mobile clients.
- API contracts and validation schemas are reusable.
- Business logic is not dependent on browser-specific functionality.
- File access is supported through secure URLs or authenticated APIs.
- QR scanning and notifications have replaceable platform-specific adapters.
- The responsive web application can later support PWA installation.
- Future mobile applications can use the same database and backend.

## 15. Session recovery and verification commands

At the beginning of every session, follow section 10. From the repository root run
`git status --short --branch`, `git branch --show-current` and, if commits exist,
`git log -1 --oneline`. Compare the working tree and history with the checkpoint
in docs/HANDOFF.md and docs/PROJECT_STATUS.md. Inspect pending changes with
`git diff` and `git diff --cached`. Preserve user work. Resume at the first
unverified task within the authorized scope. If these documents do not yet exist
during bootstrap, use the user's instructions and Git state. Wait for the user's
Phase 00 prompt before starting planning or implementation.

Check package.json for available scripts before running checks. These are intended
npm commands once the tooling is configured. Keep this list aligned with the
actual scripts and record skipped or unavailable checks in the handoff.

- Run ESLint with `npm run lint`.
- Check strict TypeScript with `npm run typecheck`.
- Run targeted Vitest tests with `npm exec -- vitest run <test-file>` and the full suite with `npm exec -- vitest run`.
- Run Playwright with `npm exec -- playwright test`.
- Verify the production build with `npm run build`.
- Check staged changes for whitespace errors with `git diff --cached --check`.

Use locally installed test tools. Run the relevant tenant isolation and permission
tests whenever changing data access or authorization.

## Phase 15 release checks

Run npm.cmd audit, npm.cmd run db:test, npm.cmd run photos:check (dry run), node scripts/pages.mjs after the ordinary build and node scripts/pwa.mjs. Use npm.cmd run build:pages for a configured HTTPS release build. See docs/RELEASE.md. Run node scripts/benchmark.mjs with local Docker and powershell.exe -NoProfile -File scripts/pilot.ps1 only against local synthetic test infrastructure as described in docs/FUNCTIONAL_TESTS.md.
