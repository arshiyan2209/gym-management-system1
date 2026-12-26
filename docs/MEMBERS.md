# Member register

## Local review

With Docker and Supabase running, use the local values described in [authentication setup](AUTHENTICATION.md). Run npm.cmd ci on a fresh checkout, npm.cmd run db:migrate on the local stack, then keep these two processes open in separate terminals.

~~~powershell
npm.cmd run photos:dev
~~~

~~~powershell
npm.cmd run dev -- --host 127.0.0.1 --strictPort
~~~

Open http://127.0.0.1:5173/login and choose a gym, branch and Members. The /demo routes are still illustrative. For new accounts use the local Mailpit inbox. Register with a full name, phone and joining date. Ten-digit local numbers default to +91. Verify the branch before saving. Use the profile for private photos, edits and archival. Filter by Archived to restore. Clear removes active filters. Branch switching changes context, never transfers a member.

## Scope and controls

Owner and manager can edit private notes, assign a current branch trainer and archive or restore. Reception can register, edit basic details, record consent and manage photos. Reception updates preserve restricted fields. Owners alone import and export. Trainers see assigned names, codes and current eligibility. Authorized staff must supply an exact code for the same limited projection. Neither role can fetch full profiles or photos. Assignment options require existing active trainer grants. No staff provisioning is enabled here.

Branch paths use /g/:gymId/b/:branchId/members with /new, /import, /:id and /:id/edit. Clients call two scoped Supabase RPCs through src/features/members/api.ts. PostgreSQL checks verified subject, gym, active branch, assignment, permission and field scope. No browser table grants. The role gymos_registry has no login or RLS bypass. Mutations and export pages create audit entries. The per-actor, per-branch rolling minute budget is 300 imported rows, 100 export pages, 20 photo changes and 60 each for other actions. Rejected transactions do not consume this budget.

Server-generated UUIDs are internal identifiers. Display codes start with M- and 12 uppercase hexadecimal characters. Membership status is computed using gym-local dates and noncancelled terms. Archived, Active, Scheduled, Expired and No plan are mutually exclusive display states in that order. A member with no plan can still be registered. Enrollment, payment, attendance and reminder actions are inactive. Photos are hidden while archived and available again after restoration.

## CSV

Use the downloadable template. UTF-8, comma separated, one header, 1–100 data rows, up to 250,000 bytes. Required names are name, phone, joined. Optional names are email, birth, emergency, whatsapp, sms. Dates use YYYY-MM-DD. Channel cells accept true, false or blank. Never infer permission from a supplied phone. Reconfirm consent after changing phone. No trainer, photo or private notes in the template.

Preview checks CSV structure, fields and intra-file duplicates. Commit rechecks the entire batch and existing branch contacts under a transaction lock. Any error rolls back all rows. Shared phone or email can be acknowledged on individual forms only. Export follows the applied filters in pages of 100 and includes code, name, phone, email, joined and status. Spreadsheet formula prefixes are escaped. This is a report, not an import template. Concurrent changes can require retrying the export. Keep downloads private.

## Photo storage

The browser reads a JPEG or PNG up to 5 MiB, scales the longest side to at most 480 pixels and generates a JPEG. The Worker accepts a JPEG up to 512 KiB, checks markers, decodes with resolution and memory limits and re-encodes it. Every GET, PUT and DELETE forwards the current bearer token to the configured Supabase directory RPC. Only a matching full nonarchived profile proceeds. Mutations must also pass a versioned photo authorization RPC. The database audit records authorization attempts accepted by SQL. Storage and SQL are separate operations. If storage fails, retry after refreshing. A stable gym/branch/member key supports replacement and deletion without exposing a public URL. No storage account secret is required in the browser.

Wrangler local mode emulates R2 under ignored worker/.wrangler. Use synthetic data. Never publish the local dev server. The Worker expects PHOTOS as a private R2 binding and APP_ORIGIN, SUPABASE_URL and SUPABASE_PUBLISHABLE_KEY as server configuration. Production builds require VITE_MEMBER_PHOTO_URL set to the trusted HTTPS Worker origin before photos are enabled. No bucket creation, deployment or billing activation has been authorized. Before any approved rollout verify the target binding, deny public bucket access, check CORS, size and CPU limits, storage retention and billing, and test with disposable data. See [Cloudflare Workers R2 binding guidance](https://developers.cloudflare.com/r2/api/workers/workers-api-usage/).

## Test commands

Run npm.cmd run db:test for two fresh PostgreSQL rebuilds, npm.cmd test for parser and validation tests, and npm.cmd run e2e for isolated browser regressions on port 5174. For the live member workflow run the photo service and the local Vite preview described above. Only reuse a verified local preview connected to disposable Supabase.

~~~powershell
$env:GYMOS_LOCAL_AUTH='1'
$env:GYMOS_TEST_MEMBERS='1'
$env:GYMOS_REUSE_LOCAL='1'
try { npm.cmd run e2e -- tests/stack.spec.ts } finally {
  Remove-Item Env:GYMOS_LOCAL_AUTH,Env:GYMOS_TEST_MEMBERS,Env:GYMOS_REUSE_LOCAL
}
~~~

This test creates synthetic records in the local stack, exercises the local photo binding, then deletes the test photo. Sample members, audit history and the synthetic gym remain local.
