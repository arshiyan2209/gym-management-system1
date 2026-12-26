# Pilot decision log

Hold live enrolment. Local verification passed within the documented scope. Record the environment, commit, operator, date, evidence and reviewer against each gate. Keep personal data and secrets out of this log.

## Before inviting a gym

- [ ] Release lead obtains staging approval, confirms cost caps against [usage limits](DEPLOYMENT.md), runs hosted CI and follows the [release procedure](RELEASE.md) with isolated synthetic accounts. Confirm exact Auth redirects, real email delivery and recovery, revoked sessions and platform access restrictions.
- [ ] Operator checks headers on HTML and assets, private R2 access including denial from another gym, Worker limits, one healthy scheduled job, redacted errors, alert ownership and provider quotas. Rehearse [restore](BACKUP.md) including Auth and photos, rollback and [incident response](INCIDENT.md). Record actual recovery time and data loss window.
- [ ] QA repeats [functional checks](FUNCTIONAL_TESTS.md) and [permission checks](SECURITY_REVIEW.md) on staging with two synthetic gyms. Reconcile invoice, refund and subscription totals. Test camera permissions, install, offline and update on target phones. Verify WhatsApp handoff with test numbers without sending. Compare search and pagination to [measurements](PERFORMANCE.md) at intended volumes. Agree latency targets with the owner.
- [ ] Responsible operator and counsel complete [privacy](PRIVACY_DRAFT.md), [terms](TERMS_DRAFT.md), [retention](RETENTION.md), contact details, consent and deletion procedures. Train the [owner](OWNER_GUIDE.md) and [staff](STAFF_GUIDE.md).
- [ ] Obtain explicit production authorization naming commit, environment, window, permitted changes and rollback lead. DNS, destructive migrations and spending require separate explicit scope.

## After authorization

- [ ] Take a verified backup, roll out to one consenting gym, run smoke checks and compare the first day's receipts, cash and attendance with the owner's register. Review Cron, access logs, errors and quotas daily during the pilot.
- [ ] Stop expansion on unexplained discrepancies, failed recovery, missing audit events or unreliable operations. Contain any suspected exposure immediately per the incident procedure. Resume only after verified correction and approval. Record pilot feedback and a separate commercial release decision.
