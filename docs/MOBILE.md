# Expo integration plan

Phase 13 ships the web client only. The same Supabase project, Auth, PostgreSQL RPCs and RLS serve a future React Native client. Keep generated types and Zod contracts in a shared package when the second client starts. Preserve existing fields and test both client versions before breaking RPC changes.

## Sign-in and scope

1. Initialize supabase-js with public project configuration and a native secure storage adapter for PKCE and session secrets. Plan for token size, device lock and sign-out cleanup. Disable URL auto-detection. Register exact verification and recovery redirect links, validate incoming destinations, exchange a code once and resume refresh only in the foreground.
2. Check the session with getUser, then call gymos_contexts with no arguments. Parse src/shared/identity.ts and match userId before showing any branch. Handle empty contexts via invitations or onboarding. Recheck after resume, role changes and permission errors. Clear scoped memory, files and subscriptions on sign-out or identity changes.
3. Adapt the typed call pattern in features/auth/client.ts with the native Supabase client. Use Database["public"]["Functions"] from src/shared/database.types.ts. Do not import web initialization or access private tables. Send the current access token with RPC requests. Treat errors as failures and validate returned JSON at runtime. Scope query keys by verified user, gym, branch and operation. Use gym-local ISO dates and integer minor units. No offline mutations or persisted records.

## Contracts and adapters

| Operation | Shared code and native responsibilities |
|---|---|
| Directory | gymos_directory takes p_gym, p_branch and p_filter. Parse features/members/model.ts. Respect role-dependent missing fields. |
| Coaching | gymos_coach takes p_gym, p_branch and p_data containing code plus a CoachCommand from features/coaching/contract.ts. Parse read with coaching. Writes return an empty object. Drop sensitive data on close and re-read after consent or assignment changes. |
| QR | Camera permissions and capture belong in the device adapter. Stop capture on background and after one scan. Pass token or manual code to scanCommand in features/qr/contract.ts. Send its output as p_data to gymos_qr with p_gym and p_branch. Parse response. For ready, show identity and obtain confirmation, then use the same input and returned code as confirmed. Only checked means success. Never persist QR tokens. |
| Notifications | Reuse features/communication/provider.ts. Open manual URLs with native linking after review. Opening does not prove sending. Keep provider secrets and future push token registration server-side. Preserve opt-outs and disabled channels. |
| Portraits | features/members/portrait.ts validates gym, branch and member UUID path segments and builds bearer and version headers. Web Worker GET, PUT and DELETE require the configured web Origin. Native support needs a separately reviewed authenticated route or short-lived scoped URL before enabling photos. Do not spoof or relax Origin. Enforce the same authorization, current X-Member-Version on mutations, JPEG validation up to 524288 bytes and private no-store responses. Replace browser canvas and object URLs with native compression and ephemeral storage. |

Before native release, repeat tenant and revoked-session tests on device, verify deep links after cold starts, test camera denial and manual fallback, check interrupted payments against server history and inspect logs, backups and caches for personal data.
