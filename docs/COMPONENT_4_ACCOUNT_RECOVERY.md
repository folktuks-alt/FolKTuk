# Component 4 – Account Recovery

## Status

**IMPLEMENTATION AND REQUIRED VERIFICATION COMPLETE — RECOMMENDED STATUS:
CONDITIONALLY APPROVED, SUBJECT TO THE DEPLOYMENT CONDITIONS BELOW.**

Component 4 adds password reset, lost-email recovery, compromised-account
reporting, recovery notifications, reviewer APIs, and recovery-specific
retention. This component integrates with Component 2 session revocation and
Component 3 email verification; it does not replace either component.

The recovery migration has been applied only to the dedicated Neon Test
branch. The recovery database integration and browser E2E suites have passed.
No Staging or Production migration or deployment is claimed.

## Implemented behavior

### Password recovery

- `POST /identity/password-recovery` provides the same generic acknowledgement
  for known and unknown addresses. It limits requests independently by source
  and email and writes a bounded recovery-request record.
- Tokens are generated from high-entropy random values, stored as hashes,
  expire, are purpose-bound, and are consumed conditionally under row locks.
  New requests revoke earlier outstanding password-reset challenges.
- `POST /identity/password-recovery/complete` changes the password without
  disclosing the old password. The transaction consumes the challenge, updates
  the password, revokes sessions through `AuthSessionService`, and records a
  recovery audit event. Invalid, expired, and replayed links receive a generic
  error.
- The sign-in page links to recovery. The reset page accepts fragment-based
  links, removes the fragment from browser history, clears client
  authentication after completion, and routes the user back to sign-in.

### Lost email and suspected compromise

- `POST /identity/recovery-cases` accepts lost-email and compromised-account
  reports. A report alone does not restrict an account or approve restoration.
- Lost-email cases require confirmation of the proposed replacement address
  and a staff decision. The registered address remains authoritative until
  approved restoration completes.
- Case-access tokens permit private status checks and appeals without exposing
  case data through public profile identifiers. Appeals use a separate
  reviewer role.
- Compromised-account reports enter review; restrictions and restoration are
  separate reviewer actions. Restoration requires ownership review and can
  reset the password and revoke sessions.
- Reviewer APIs support case assignment, evidence review, independent case
  decisions, restrictions, appeal decisions, and legal holds. Reviewer grants
  are role-scoped and decisions/outcomes are recorded. The API requires an
  active grant matching the endpoint's least-privilege role:
  `INVESTIGATOR`, `EVIDENCE_REVIEWER`, `DECISION_MAKER`, or
  `APPEAL_REVIEWER`. Revoked or mismatched grants fail closed. Case responses
  are role-shaped so evidence reviewers do not receive contact details, account
  history, or decision data, while decision and appeal reviewers receive only
  the information required for their tasks.
- Applying or releasing a recovery-case legal hold requires the separate
  `LEGAL_PRIVACY_OFFICER` grant introduced for Component 5. This role does not
  grant general recovery-case reading or decision access.
- Case status and appeal submission require an unexpired case-access token
  bound both to the requested case and its target owner. Case locking prevents
  concurrent appeals or ordinary decisions from bypassing the pending-appeal
  workflow. Ordinary decisions cannot decide an `APPEALED` case; an appeal
  reviewer must decide it, and cannot be the original decision maker.
- Restoration is gated on an approved case and rechecks the case owner while
  holding a row lock before applying the reset. Reviewer identities, reasons,
  checks, decisions, evidence reviews, and resulting audit events are retained;
  denial explanations are available through the private case-status flow and
  denied cases can be appealed through that same owner-bound flow.

### Notifications, audit, and retention

- Recovery notification payloads and sensitive case contact/evidence data are
  encrypted at rest using purpose-derived authenticated encryption. Delivery
  records use recipient hashes and expose bounded failure codes rather than
  message content.
- Raw recovery tokens are not stored in notification payload records as
  plaintext. Links carry tokens in URL fragments.
- Recovery audit events store bounded metadata and a keyed source hash. The
  recovery retention service applies distinct limits to requests, tokens,
  sensitive evidence, case records, rate-limit rows, notifications, and audit
  records; legal holds are excluded from deletion/redaction.
- Scheduled audit and recovery-retention cleanup do not execute in test
  environments. Integration-test teardown is fixture-scoped and does not
  invoke global retention cleanup.

## Main implementation surfaces

- API workflows and throttling: [`recovery.service.ts`](../apps/api/src/identity/recovery.service.ts)
- Public recovery routes: [`identity.controller.ts`](../apps/api/src/identity/identity.controller.ts)
- Reviewer routes and role guard:
  [`recovery-review.controller.ts`](../apps/api/src/identity/recovery-review.controller.ts),
  [`recovery-reviewer.guard.ts`](../apps/api/src/identity/guards/recovery-reviewer.guard.ts)
- Encrypted notification outbox:
  [`recovery-notification.service.ts`](../apps/api/src/identity/recovery-notification.service.ts)
- Recovery retention:
  [`recovery-retention.service.ts`](../apps/api/src/identity/recovery-retention.service.ts)
- Session restriction and revocation also involve
  [`auth-session.service.ts`](../apps/api/src/identity/auth-session.service.ts),
  [`jwt-auth.guard.ts`](../apps/api/src/identity/guards/jwt-auth.guard.ts), and
  [`posts.gateway.ts`](../apps/api/src/posts/posts.gateway.ts).
- Persistence: [`schema.prisma`](../apps/api/prisma/schema.prisma) and
  [`20261111100000_add_account_recovery`](../apps/api/prisma/migrations/20261111100000_add_account_recovery/migration.sql).
- User flows: [`login/page.tsx`](../apps/web/app/login/page.tsx),
  [`recover/password/page.tsx`](../apps/web/app/recover/password/page.tsx),
  [`recover/account/page.tsx`](../apps/web/app/recover/account/page.tsx), and
  [`recover/case/page.tsx`](../apps/web/app/recover/case/page.tsx).

## Verification evidence

Completed checks:

- Full API unit suite: `npm test --workspace @folktuk/api` — **25 suites,
  167 tests passed, zero failures**. The run used test-only environment
  settings (`APP_ENV=test`, `NODE_ENV=test`, a test JWT secret, and a localhost
  `WEB_APP_URL` required by an existing scheduler-module test).
- API typecheck/lint: `npm run lint --workspace @folktuk/api` — **passed**.
- API test-source typecheck:
  `npm exec --workspace @folktuk/api -- tsc --noEmit -p test/tsconfig.json`
  — **passed**.
- Recovery database integration:
  `npm run test:integration --workspace @folktuk/api -- --runTestsByPath src/identity/recovery.integration-spec.ts --testTimeout=30000`
  — **1 suite, 7 tests passed, zero failures**, through the existing guarded
  Neon Test-branch runner (`Test folktuk`). Coverage includes authorized and
  revoked/mismatched reviewer grants, owner-bound case status and appeal
  isolation, independent appeal decisions, recovery restoration, password
  reset concurrency, and audit persistence. No Production access or global
  database cleanup was used.
- Recovery browser E2E:
  PowerShell command `$env:START_WEB_SERVER='true'; npm run test:e2e --workspace @folktuk/web -- e2e/account-recovery.spec.ts`
  — **6 tests passed, zero failures**.
- Web typecheck/lint: `npm run lint --workspace @folktuk/web` — **passed**.
- `git diff --check` — **passed**.

The initial integration attempt hit Jest's default five-second hook timeout;
the successful run supplied an explicit 30-second test timeout. The first
full-unit attempt also exposed an existing test that loads the app module
while simulating production; the successful rerun supplied the valid localhost
web origin required by that test. No global database cleanup was run.

## Deployment-only conditions

- Apply the recovery migration separately in each deployment environment
  under its approved rollout/rollback procedure. It has only been exercised on
  the dedicated Neon Test branch; no Staging or Production migration or
  deployment is claimed.
- Configure and verify the approved email provider and delivery of reset,
  case-receipt, replacement-address confirmation, decision, appeal,
  password-change, restriction, and restoration notices in the target
  environment.
- Provision authorized staff using the implemented least-privilege roles and
  establish operational reviewer procedures for ownership assessment,
  evidence sufficiency, restrictions, denial explanations, appeals, monitoring,
  retention, and legal holds.

The separate Admin frontend is not implemented and is not a blocker for this
API component. Phone-based login or recovery and identity-document
requirements are not introduced.
