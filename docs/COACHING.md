# Coaching and membership requests

Open a member profile or expand the assigned trainer directory row. Record a request on behalf of an active member. Owner or manager approval freezes the original term today using gymos_terms in the same transaction. Decline obsolete requests. Resume and full term events remain in membership management. Session history shows scheduled or cancelled bookings and makes no attendance claim.

Owners must obtain explicit permission before recording consent. Progress text, kg and waist in cm are optional. Use only information necessary for agreed coaching. Only the owner and currently assigned trainer may see this history, including earlier entries after reassignment. Only the trainer writes workout or diet plans. No automatic recommendations. Keep health data out of operational notes, which remain owner and manager only. On withdrawal the owner removes the consent and all coaching entries, including on archived profiles. Requests, session history and audit metadata remain. No service worker storage. Closing the section releases its query.

Run the disposable local owner flow after db:migrate.

```powershell
$env:GYMOS_LOCAL_AUTH='1';$env:GYMOS_REUSE_LOCAL='1';$env:GYMOS_TEST_PLANS='1';$env:GYMOS_TEST_COACH='1';npm.cmd run e2e -- tests/stack.spec.ts --reporter=list
```
