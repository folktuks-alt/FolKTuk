# Component 5 — Account Management

## Status

**IMPLEMENTED; FORMAL APPROVAL ASSESSMENT PENDING.**

Account lifecycle code, schema, user flows, and focused tests have been added.
The Prisma schema validates, API and web typechecks pass, and the full API unit
suite passes. The Component 5 browser tests pass. Focused lifecycle database
integration tests pass against the guarded Neon Test folktuk branch. Earlier
full browser-suite runs recorded unrelated and broader journey failures; see
Verification for the exact results. No Production access or global cleanup
was performed.

## Implemented behavior

### Temporary deactivation

- Authenticated users can deactivate from profile settings after providing
  their current password and typing `DEACTIVATE`.
- Deactivation changes the account status, timestamps the event, revokes
  sessions through the existing `AuthSessionService`, records an audit event,
  attempts an email notice through the existing verification-email webhook,
  clears the refresh cookie, and signs the browser out.
- Deactivated profiles are excluded from public profile, feed, search,
  community-post, comment, and notification discovery. Existing posts and
  comments remain stored and become visible again after password sign-in
  reactivates the account.

### Permanent deletion and cancellation

- Authenticated users can request deletion from profile settings after
  password and `DELETE MY ACCOUNT` confirmation.
- The account is hidden immediately, sessions are revoked, a 30-day
  cancellation deadline is stored, a notice is attempted, and the refresh
  cookie is cleared. The UI signs the user out and explains the effects.
- Password sign-in within the grace period cancels the request and reactivates
  the account. Sign-in after the deadline is rejected. Successful
  reactivation/cancellation is reported in the profile UI and generates a
  lifecycle notice and audit event.
- A daily scheduled worker selects due accounts and completes deletion within
  a day of the deadline (within the required seven-day window) when no active
  legal hold exists. It attempts the completion notice and records delivery
  failure, but does not let a failed email delivery extend the deletion
  deadline.
- Hard deletion cascades user-owned personal data, posts, comments, sessions,
  and related records. Community pages and other members' content are
  preserved; a deleted creator is detached from the community. Password
  recovery requests and non-held recovery cases are explicitly purged.
  Recovery records on an existing Component 4 legal hold remain subject to
  that component's separate retention policy.

### Retention and legal holds

- Applying or releasing an account legal hold is restricted to reviewers with
  the `LEGAL_PRIVACY_OFFICER` grant. The API records reviewer, reason, and
  audit events; an active hold blocks scheduled account deletion.
- Lifecycle audit events and released account legal holds are removed after
  180 days. Existing authentication/verification audit retention and
  Component 4 recovery-specific retention remain in place.
- The repository has no separate moderation-record model. Existing
  Component 4 recovery review records use their documented retention policy.
  Any moderation data held outside this repository must be inventoried and
  assigned a retention schedule before launch.
- Backup expiry is outside the application database. The deployment backup
  policy must purge deleted-account backups within 30 days.

### Main implementation surfaces

- Persistence and lifecycle migration:
  [`schema.prisma`](../apps/api/prisma/schema.prisma),
  [`20261113152000_account_management_lifecycle`](../apps/api/prisma/migrations/20261113152000_account_management_lifecycle/migration.sql)
- Lifecycle state transitions, legal holds, scheduled deletion, and retention:
  [`account-lifecycle.service.ts`](../apps/api/src/identity/account-lifecycle.service.ts),
  [`account-legal-hold.controller.ts`](../apps/api/src/identity/account-legal-hold.controller.ts)
- Sign-in reactivation, session revocation, and lifecycle notices:
  [`identity.service.ts`](../apps/api/src/identity/identity.service.ts),
  [`auth-session.service.ts`](../apps/api/src/identity/auth-session.service.ts),
  [`verification-email.service.ts`](../apps/api/src/identity/verification-email.service.ts)
- Account settings and sign-in feedback:
  [`account-lifecycle-settings.tsx`](../apps/web/components/account-lifecycle-settings.tsx),
  [`profile/page.tsx`](../apps/web/app/profile/page.tsx),
  [`login/page.tsx`](../apps/web/app/login/page.tsx)
- Focused test coverage:
  [`account-lifecycle.service.spec.ts`](../apps/api/src/identity/account-lifecycle.service.spec.ts),
  [`account-lifecycle.integration-spec.ts`](../apps/api/src/identity/account-lifecycle.integration-spec.ts),
  [`account-legal-hold.controller.spec.ts`](../apps/api/src/identity/account-legal-hold.controller.spec.ts),
  [`account-management.spec.ts`](../apps/web/e2e/account-management.spec.ts)

## Verification

- Prisma Client generation: **passed**.
- Prisma schema validation (`npm run prisma:validate --workspace @folktuk/api`):
  **passed**.
- Full API unit suite (`npm run test --workspace @folktuk/api` with test-only
  `APP_ENV`, `NODE_ENV`, JWT, and localhost web-origin values): **27 suites,
  178 tests passed, zero failures**.
- Focused account-lifecycle unit tests: **1 suite, 5 tests passed**.
- API typecheck (`npm run lint --workspace @folktuk/api`): **passed**.
- API integration-test source typecheck (`npm exec --workspace @folktuk/api --
  tsc --noEmit -p test/tsconfig.json`): **passed**.
- Web typecheck (`npm run lint --workspace @folktuk/web`): **passed**.
- Focused legal-hold tests: **2 suites, 6 tests passed**.
- Account-management browser E2E (`START_WEB_SERVER=true`, account-management
  spec against the existing local server): **3 tests passed, zero failures**.
  This covers deactivation, deletion scheduling, and cancellation on sign-in.
- Full web browser E2E against the existing local server: **29 passed,
  2 failed**. The policy-acceptance journey failed; the search-tag journey
  passed when isolated and in a later full run.
- A later full web browser E2E against a fresh Next.js dev server on port 3002:
  **27 passed, 4 failed**. Failures were the deactivation journey (login did
  not navigate to the profile), the existing email-change cancellation and
  registration/verification journeys, and the existing policy-acceptance
  journey. The search-tag journey passed. The two existing Component 2/3
  journeys are outside this component's scope; the deactivation failure was
  not reproduced in the focused account-management run against the existing
  local server.
- A Playwright-managed fresh-server startup attempt timed out before tests
  began; it is not counted as a test result. The subsequent fresh-server suite
  used a manually started local Next.js dev server.
- Guarded Test-branch preflight (`npm run test:integration --workspace
  @folktuk/api -- --check`): **passed**; positively identified Test folktuk,
  with connection values hidden.
- Focused lifecycle database integration suite (run through the guarded
  integration runner with
  `npm run test:integration --workspace @folktuk/api -- --runTestsByPath
  src/identity/account-lifecycle.integration-spec.ts`): **1 suite, 4 tests
  passed, zero failures**. Coverage includes owner-scoped deactivation,
  session and refresh-token revocation, reactivation, notices and audit
  events; exact 30-day deletion scheduling, cancellation and expired-grace
  rejection; reviewer authorization, legal hold enforcement and release, due
  deletion within seven days, and failed completion-notice delivery; and
  fixture-scoped 180-day lifecycle audit and released-hold retention while
  preserving recent records and active holds.
- Test database migration status was previously verified as **19 migrations,
  schema up to date**; deploy reported **no pending migrations**. This task
  applied no migrations and used no ad-hoc SQL.
- API typecheck, API integration-test source typecheck, web typecheck, and
  `git diff --check`: **passed**.

## Remaining deployment-only conditions

- Apply the existing lifecycle migration separately in each approved
  non-Test environment after schema review and rollout/rollback planning. The
  verified Test branch is up to date.
- Configure and verify the email webhook for deactivation, scheduled
  deletion, cancellation, reactivation, and completion notices.
- Configure backup expiry to remove deleted-account backups within 30 days.
- Provision legal/privacy personnel through the existing reviewer-grant
  process and establish monitoring for scheduled deletion and notice failures.
- Confirm any moderation records stored outside this repository have an
  assigned retention period no longer than 180 days unless an authorized,
  documented legal or operational basis requires otherwise.

## Outstanding verification (not deployment-only)

- Resolve and rerun the browser failures so the full suite is green. Across
  the recorded runs these include policy acceptance, the fresh-dev-server
  deactivation flow, and existing Component 2/3 email-change and
  registration/verification journeys. Search-tag selection passed in the
  later full run.
- The repository has no separate moderation-record model, so moderation
  retention is not directly covered by these database tests. Inventory and
  test moderation records if such a model or external store is introduced;
  this does not justify adding an unapproved schema change.
