# Authentication and gym setup

## Local acceptance procedure

Use a disposable local Supabase stack. No cloud project, external SMTP, SMS or paid service is required. In PowerShell from the project root, with Docker running and accessible to the CLI, run the following.

~~~powershell
npm.cmd ci
npm.cmd run db:start
npm.cmd run db:migrate
~~~

A new local stack applies migrations from supabase/migrations. Restart an existing local stack to pick up the changed email confirmation and redirect settings. Use the **publishable** key printed by local startup. Never share the startup output, commit credentials or put a secret key or service-role JWT in a VITE_ variable. Set only these public values in ignored .env.local.

~~~dotenv
VITE_SUPABASE_URL=http://127.0.0.1:54321
VITE_SUPABASE_PUBLISHABLE_KEY=sb_publishable_REPLACE_WITH_LOCAL_PUBLIC_KEY
~~~

Run the following with port 5173 free. This creates a unique synthetic account, gym, branch and audit record in the local stack. It follows only local Mailpit verification links. Keep the records for inspection. This test is separate from the deterministic suite.

~~~powershell
$env:GYMOS_LOCAL_AUTH = '1'
try { npm.cmd run e2e -- tests/stack.spec.ts } finally { Remove-Item Env:GYMOS_LOCAL_AUTH }
~~~

Confirm the test actually executes and passes. The normal npm.cmd run e2e command targets a separate local fixture endpoint and intercepts HTTP calls. It does not test real Supabase delivery. npm.cmd run db:test checks the SQL in two disposable databases without Docker.

For manual review run npm.cmd run dev -- --host 127.0.0.1 --strictPort and open http://127.0.0.1:5173/register. Use a synthetic address. Check http://127.0.0.1:54324 for the confirmation email. Follow the link in the same browser profile and origin. Enter the owner name, international phone including + and country code, gym name, contact, address, timezone, currency and first branch. Confirm the gym name on the workspace after reload. Edit profile and settings, then log out. Request a password reset at /forgot-password, use the local email link, set a new password and log in again.

## Trust boundaries

- Supabase JS manages email/password, persistent browser session storage, refresh and PKCE. The callback strips the code from history. Only the SDK recovery event enables the reset form. Password update requests global sign-out. Ordinary logout signs out the current session. Never log credentials or session payloads. Browser session storage requires strong XSS controls and a restrictive production CSP.
- Protected navigation validates the restored user via Auth and loads gymos_contexts. Auth state changes invalidate cached identity. Private views recheck every minute while active. A failed check hides the workspace. Revocation is enforced in SQL on each protected operation independently of browser refresh timing.
- The database checks the subject, email confirmation, ban and deletion state, token expiration and matching unexpired auth.sessions record. This relies on Supabase verifying JWTs before PostgreSQL. See [Supabase sessions](https://supabase.com/docs/guides/auth/sessions) and [PKCE](https://supabase.com/docs/guides/auth/sessions/pkce-flow). The SQL test scaffold simulates Auth state only. Verify actual auth schema privileges on the local stack before release.
- No role is accepted from account metadata. Only the submitted display name is used to prefill a field. Ownership is created only for a fresh server-generated gym. Existing membership and branch grants govern contexts. Owner settings are inaccessible to other roles. Context selection uses a matched gym and branch pair. No client-side selection grants access.
- /dashboard selects the only available context or opens the selector. /select supports multiple contexts. /onboard creates a gym. /profile edits the caller’s name and phone. /g/:gymId/settings is owner-only. /g/:gymId/b/:branchId/dashboard serves owners and managers. Other staff use /g/:gymId/b/:branchId/workspace. Both show context and account actions only. All synthetic statistics and shortcuts live under /demo/dashboard and /demo/*.
- The Supabase Auth endpoints and narrow public SQL RPCs are used directly in Phase 03. Later provider work and broader workflows remain behind the planned Edge boundary. There is no privileged browser client. Staff invitations and access management, member administration, finance and analytics are not enabled by this change.

## Live verification status

The local Docker Supabase stack passed tests/stack.spec.ts in Edge, including email confirmation and password recovery via Mailpit, signed session restoration and PostgREST onboarding. No remote environment was linked or modified.
