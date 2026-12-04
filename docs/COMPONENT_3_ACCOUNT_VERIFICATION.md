# Component 3 – Account verification

## Status

**CONDITIONALLY APPROVED — IMPLEMENTATION AND TESTING COMPLETE**

Implementation and testing requirements are complete. Only the deployment
conditions in the final section remain. This status does not mean that the
migration has been applied, production deployment has occurred, or live email
delivery has been verified.

## Decisions preserved

- Minimum registration age remains 15; date of birth remains required and
  private. No proof-of-age workflow is introduced.
- Email is required and must be verified before account activation. The
  existing registration and activation journey is reused.
- Login remains Folk ID or registered email plus password. Phone is not a
  login identifier and is not collected during registration.
- Phone verification remains deferred pending an approved SMS provider, OTP
  policy, and privacy requirements.
- Identity and business verification remain deferred. No statuses imply that
  these checks exist or are complete.
- The Admin frontend remains excluded.

## API contract

- `GET /identity/verification-status` — authenticated. Returns only
  `email.verified`, `email.verifiedAt`, and an `emailChange` object containing
  `pending`, request/expiry timestamps, and booleans for confirmation at each
  address. It omits contact addresses, raw challenges, and token hashes.
- `POST /identity/email-change` — authenticated; accepts `{ "email": "..." }`.
  The address is trimmed/lowercased, validated, and checked case-insensitively
  for existing ownership. A generic rejection does not disclose that another
  account owns an address.
- `DELETE /identity/email-change` — authenticated; cancels the pending change
  and invalidates outstanding challenges.
- `POST /identity/email-change/confirm` — public link endpoint; accepts a
  one-time `{ "token": "..." }`. It reports a pending two-address confirmation
  without changing the registered email. Once both sides are confirmed, the
  operation changes the verified email and revokes sessions transactionally.
- `POST /identity/resend-verification` accepts the same generic response for
  unknown, already-verified, ineligible, and eligible addresses. It may issue a
  fresh activation challenge for an unverified account in either
  `PENDING_VERIFICATION` or `ACTIVE` status, subject to the existing resend
  limits and cooldown.
- `POST /identity/verify-email` consumes the same one-time activation challenge
  for either eligible status. It sets `emailVerifiedAt`; a pending account
  becomes `ACTIVE`, while an already-active account remains `ACTIVE`.
  Authenticated routes and privileged role guards continue to require a
  verified email.

## Security and audit

The existing `EmailVerificationToken` table now distinguishes `ACTIVATION` and
`EMAIL_CHANGE` purposes. Tokens remain high-entropy random values with
SHA-256-only storage, purpose/side binding, expiry, and conditional
transactional consumption. A user row lock serializes change requests; a
request row lock and atomic consumption prevent replay and concurrent
confirmation bypass. A partial unique index enforces one pending change per
user. A case-insensitive unique email index protects finalization against
duplicate and racing targets.

Confirmation attempts are limited independently by candidate token and
request source. Resend and email-change request limits use separate operations.
Rate-limit identifiers use purpose-separated HMACs; raw IP addresses are not
stored. Public invalid-link and resend responses do not reveal account
ownership. Security-limit and verification lifecycle events are written to
`VerificationAuditEvent`, distinct from authentication audit events. Audit
records contain bounded event metadata only, and use the established 180-day
retention. The database integration suites do not invoke the global audit
retention cleanup; teardown deletes only tracked fixture users, audit-event
IDs, request IDs, and rate-limit keys created by that test run.

Activation URLs continue to use a fragment token (`#token=...`). Email-change
links use `#flow=email-change&token=...`. The browser removes fragments and
legacy query tokens from history before sending a challenge to the API;
query-string activation tokens are no longer accepted.

An unverified legacy account whose status is already `ACTIVE` can use the
existing generic, rate-limited resend operation to obtain the same activation
challenge as a pending account. Confirmation records `emailVerifiedAt` while
leaving its `ACTIVE` status unchanged. Verification remains required by the
existing authentication and privileged-action guards; this recovery path does
not grant access or change account status before confirmation.

The prepared database-backed integration coverage exercises the two-address
email-change request and confirmations, keeps the old email and sessions until
both confirmations, checks the atomic replacement/session revocation and
verification audit events, serializes competing requests and confirmations,
rejects expired and replayed challenges, and verifies source-address and
candidate-token throttles independently. The guarded database run completed
successfully against the Neon branch `Test folktuk`.

## Verification instructions and evidence

Recorded automated validation evidence:

- API unit tests — passed: 129 tests.
- API and web typechecks — passed.
- `npm exec --workspace @folktuk/api -- tsc --noEmit -p test/tsconfig.json`
  passed, including integration-test TypeScript.
- The database-free API suite passed 20 suites and 129 tests. The targeted
  database branch-guard suite passed 6 tests.
- Neon branch identity was verified as `Test folktuk`. The guarded
  `auth-session.integration-spec.ts` and `verification.integration-spec.ts`
  run passed: 2 suites, 26 tests, zero failures.
- The previously reported Playwright run passed all 10
  `email-verification.spec.ts` cases. The overall run passed 20 of 22 tests.
  Its two failures were unrelated to Component 3: the authentication
  session-hydration test and the updated-policy heading in the policy journey
  test.

## Migration and deployment-only requirements

[`20261108121500_add_email_change_verification`](../apps/api/prisma/migrations/20261108121500_add_email_change_verification/migration.sql)
is prepared; no claim is made that it has been applied. Apply it only through
separately authorized deployment procedures, following the documented
read-only check for pre-existing case-insensitive duplicate user emails and
resolution of any duplicates before creating the functional unique index.
Deploy the migration before the new API code.

Configure and verify the approved email provider and delivery of activation,
dual-address confirmation, and completion notifications in the authorized
deployment/staging environment, including both addresses, expiry, cancellation,
and notification behavior. Live email-provider verification and production
deployment have not been performed or claimed. No migration, seeder, or global
cleanup job was run as part of this work, and no new provider was added.
