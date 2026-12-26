# Database operations

Phase 03 adds auth.sessions and verified user claims to the disposable scaffold, onboarding and settings RPCs, and a separate [live integration procedure](AUTHENTICATION.md). The historical Phase 02 security notes below describe the original foundation.

## Run the checks locally

Use Node 24 and npm 11 from the repository root. No keys, database URL, hosted project, Docker or network connection are required for the checks once dependencies are installed.

~~~powershell
npm.cmd ci
npm.cmd run db:test
npm.cmd run typecheck
~~~

scripts/database.mjs creates two independent in-memory PostgreSQL instances using the development-only PGlite dependency. Each instance gets an isolated auth.users identity stub, auth.uid() backed by a test claim, anon and authenticated roles, and an extensions schema. Each migration executes in its own transaction in filename order. The runner verifies the checked-in TypeScript against the catalog, checks all 16 tables for enabled and forced RLS and runs scripts/isolation.mjs. It exits nonzero on failure. No connection string is accepted. The runner closes and discards both databases.

The fixture loader simulates a trusted migration account. Tests switch to anon, authenticated and the non-login execution role with explicit synthetic subjects. The fixture has two gyms, two branches per gym, repeated local codes, a dual-gym identity, all five gym roles and an unassigned user. The harness tests server-side SQL. It cannot verify token issuance, PostgREST grants on a particular hosted project, session expiry, network behavior or real parallel transactions.

## Supabase integration

supabase/config.jsonc is the CLI project configuration. The Data API exposes public only. Automatic exposure of new tables is disabled. The client demo remains disconnected. Do not put keys in this file or commit CLI state. For the full Docker-based local environment use the installed CLI from the project root.

~~~powershell
npm.cmd run db:start
npm.cmd run db:migrate
~~~

The pinned CLI defaults migration up to the current local stack. Never add remote flags to local scripts. Keep CLI startup output private. A fresh local stack runs existing migrations at startup. The second command applies later pending versions. Stop with npm.cmd exec -- supabase stop. No remote link is required. Before integrating real clients verify the restricted roles, default grants, auth.uid(), PostgREST visibility and concurrent collections on the full stack. Confirm only the intended RPC is callable with a real user token. Exercise anonymous and revoked sessions and validate denial across two authenticated gym contexts.

## Add a migration

1. In an authorized phase use npm.cmd exec -- supabase migration new descriptive_name. Add a forward-only SQL change with a later timestamp. Do not edit previously applied migrations. Keep tenant keys and scope-aware constraints, deny direct grants, force RLS and include negative tests.
2. Update the inventory assertion, generator mapping and fixtures for new objects. Run npm.cmd run db:types to regenerate src/shared/database.types.ts from PostgreSQL metadata and rerun the tests. Review the generated diff. The file models internal rows, inserts, updates and the public RPC. It is a project-specific data access type, not complete Supabase SDK metadata. UUIDs, calendar dates and instants map to strings. Convert bigint to decimal strings at transport boundaries. Never infer permissions from TypeScript.
3. Run npm.cmd run db:test, lint, typecheck, unit tests and build. Apply to a disposable local Supabase stack, review the migration history and repeat the integration tests. A failed migration requires diagnosis before retrying. Use a reviewed corrective migration for applied changes.
4. Never reset, push, deploy, link a hosted database, modify production or enable paid services without explicit approval. Review backup, restore, role grants, lock impact and compatibility before any authorized rollout.

## Security boundaries

See [Supabase RLS](https://supabase.com/docs/guides/database/postgres/row-level-security) and [PostgreSQL policy behavior](https://www.postgresql.org/docs/current/ddl-rowsecurity.html). Table owners and privileged accounts are inappropriate substitutes for user tests. gymos_acl and gymos_api are non-login, non-table-owner roles without BYPASSRLS. Keep them out of client role memberships. Only the migration administrator may assume these for maintenance. The fixture claim setter must never become an exposed function.

The ACL role can read its own caller identity, active assignments, matching grants and active contexts plus the static permission catalog. The API executor uses those predicates through gym_private.actor. It can read scoped rows and perform narrow ledger writes through internal code. Security-definer functions use a fixed empty search path and qualified references. Do not grant executor roles or private schema usage to end users.

Phase 02 has no invitation, role mutation, onboarding or session management endpoints. Owners, staff and permissions are provisioned only by trusted fixtures here. The public read is intentionally narrow. Leave financial writes private until receipts, authenticated rate limits, validation and reversal workflows have their own release gates.
