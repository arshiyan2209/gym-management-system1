# Communication and notification integration

## Owner workflow

Open Communications from the branch workspace. Templates apply gym-wide. Choose a message type and use the listed placeholders exactly as shown. Changes affect future previews. Do not put real member details into reusable templates.

- Member profile → Welcome message.
- Finance → Payments → Payment acknowledgement. Uses the exact individual collection amount and gym-local payment date. Reversed or refunded entries are excluded.
- Review reminders → approve WhatsApp → Prepare WhatsApp. Due and overdue use the current outstanding balance. Renewal and expiry use the exclusive expiry date. Absence and inactivity use a neutral check-in without claiming absence. Freeze reminders use the planned resume date.

Check the member's opt-in and preview the text. Edit before saving a draft. Approve the final version, then choose Open WhatsApp. Grant popup access if needed. Verify the recipient, review the prefilled text and press Send inside WhatsApp yourself. Return to GymOS and choose I pressed Send only when true. Otherwise cancel. This path uses [WhatsApp Click-to-Chat](https://faq.whatsapp.com/5913398998672934) with no messaging API calls or API fee.

| History state | Meaning |
| --- | --- |
| Draft | Saved metadata and content fingerprint. Edited text is held only during this editor session |
| Approved | Owner approved the exact text. Further edits require cancellation and a new draft |
| Opening requested | Server reserved a contact slot. A failed navigation can leave this event without an opened event |
| WhatsApp opened | Browser accepted the handoff. GymOS cannot observe app launch, account availability, sending or delivery |
| Manually confirmed sent | Owner reports pressing Send. Linked reminder is recorded as contacted |
| Cancelled | Owner closed the workflow. This cannot retract text already handed to WhatsApp |

History shows pending items and the latest 100 closed items per branch. Cancel unfinished drafts or approvals there after leaving the editor. One active workflow is allowed per source. A handoff reserves a rolling 24-hour slot per member and template type, or per individual payment for acknowledgements. At most three reminder handoffs per member in 24 hours. Prior reminder cooldowns still apply. Recheck history after interrupted handoffs before acting.

## Privacy and consent

Use Edit member to record explicit WhatsApp and SMS preferences independently. Clear the relevant checkbox and save when a member opts out. The registry records consent changes with actor, timestamp and channel choices. Phone edits clear the form's old opt-ins. A phone number alone is insufficient. Withdrawn consent, changed source details and expired approval prevent a new handoff. Existing external drafts must be discarded manually. Handoffs disclose recipient and text to WhatsApp and can be visible in browser history. Use a private device, minimize sensitive text, protect logs and never place tokens or credentials in templates. The app stores reusable template text, status events and fingerprints, without persisting individual rendered bodies in communication history.

## Future providers — disabled

The shared NotificationProvider interface prepares an authorized request. Only clickToChat produces a manual handoff. whatsappCloud, sms and push return disabled. Test doubles exist only in the test suite. No provider secrets, paid accounts, webhook endpoint, live worker or automated delivery are configured. Keep credentials in backend secret storage only. Activation, billing and any automated sending need separate approval.

- For WhatsApp Cloud, plan for a Meta app, WhatsApp Business Account, registered sender phone number ID, supported Graph API version, scoped access token, app secret, webhook verification token and HTTPS callback. Map each official template name, locale, category and variable order separately. Local templates have no Meta approval. Business-initiated outreach requires approved templates. Free-form replies are subject to the 24-hour window following a user message. Check [WhatsApp Business Messaging Policy](https://business.whatsapp.com/policy), account eligibility, current pricing and opt-in rules before activation.
- For India SMS, confirm the message classification with the telecom provider. Plan for provider credentials, DLT principal entity registration, assigned sender header, approved content templates with exact variable placement, applicable consent registration and preference checks, and passing required entity, header and content IDs. Check applicable telemarketer chain, URL and consent requirements with the access provider. An in-app checkbox alone does not establish DLT compliance. Review [TRAI advice to senders](https://www.trai.gov.in/advice-to-senders). Registration, carrier, per-segment and provider costs may apply.
- Future push requires a separately authorized app, installation tokens, permission and revocation handling. Keep content off lock screens by default.
- For webhook onboarding verify the subscription challenge token separately from callback authenticity. The server-only verifyMetaPayload helper checks the raw request bytes and X-Hub-Signature-256 via Web Crypto HMAC before parsing. See [Meta webhook verification](https://developers.facebook.com/docs/graph-api/webhooks/getting-started). Reject missing or invalid signatures. For SMS use the selected vendor's own documented verification scheme. Before recording any real delivery event, match authenticated provider account, sender, tenant and external message ID, deduplicate retries, enforce replay protections and validate allowed state transitions. Preserve manual confirmations separately. No client RPC accepts provider delivery status.

## Local checks

With Docker and local Supabase running, use npm.cmd run db:migrate. Start npm.cmd run dev -- --host 127.0.0.1 --strictPort if needed and open http://127.0.0.1:5173/login. For a disposable local stack use a fresh PowerShell session.

```powershell
$env:GYMOS_LOCAL_AUTH='1'
$env:GYMOS_REUSE_LOCAL='1'
$env:GYMOS_TEST_PLANS='1'
$env:GYMOS_TEST_COMMUNICATION='1'
npm.cmd run e2e -- tests/stack.spec.ts --reporter=list
```

This uses synthetic data and a stubbed window to verify the exact URL without contacting WhatsApp. Close that terminal before running fixture tests. npm.cmd run db:test exercises server transitions and isolation. npm.cmd test covers encoding, international number parsing, template substitution, disabled providers, mocks and signature checks.
