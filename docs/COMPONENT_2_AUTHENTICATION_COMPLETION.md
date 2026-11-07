# Component 2 – Authentication Completion

## Status

**CONDITIONALLY APPROVED FOR DEVELOPMENT – FINAL VERIFICATION PENDING**

Component 2 is not fully verified or formally closed. Component 3 must not begin
until the remaining authorized Testing-database session integration tests have
run successfully and the outstanding owner decisions below are recorded.

The WebSocket review found that an established connection could remain in a
user notification room after its session was revoked. Session-specific rooms,
per-event session checks, and active-session checks before notification
delivery now address this gap; focused unit tests pass. This security finding
reopens the affected verification under the previously defined exception.

## Evidence recorded

- API TypeScript checks and build passed after the scoped WebSocket changes.
- Web TypeScript check passed.
- All API unit tests passed: 17 suites, 89 tests. This includes session-service,
  controller cookie/origin, and WebSocket session tests.
- All four web authentication journeys passed. Login selectors now match the
  current form, and the journey verifies the access token is sent in the
  Authorization header but is absent from local and session storage.
- The email-verification Testing integration suite passed 6/6 in a run
  reported by the project owner. It does not cover authentication sessions.
- Six database-backed authentication session integration tests have been
  prepared in
  [`auth-session.integration-spec.ts`](../apps/api/src/identity/auth-session.integration-spec.ts).
  They have **not** been run; explicit `Authorize Testing integration`
  authorization is required.
- Neon Development contains all 16 local migrations, including the
  Authentication session migration. The prior read-only review found all
  migration records successful and matching their local checksums.
- The Prisma schema and Authentication session migration define
  `AuthSession`, `AuthRefreshToken`, and `AuthAuditEvent`, including their
  indexes, relations, and five Authentication `CHECK` constraints.

No database was accessed in this verification. These results do not prove
database-backed session behavior, production behavior, operational integration,
or unresolved policy decisions.

## Outstanding production-readiness conditions

- Run the prepared database-backed session integration tests against the
  dedicated Neon Testing profile only, after explicit authorization. They
  cover refresh rotation and same-key retry, reuse detection, logout and
  revocation, session expiry, multi-device listing/revocation, and
  account-status enforcement.
- WebSocket validation, revocation, event-time checks, and private notification
  filtering have mocked-database unit coverage. Their behavior against real
  persisted Testing sessions remains unverified pending the authorized
  integration run.
- Local Development and Testing profiles have no email webhook or `WEB_APP_URL`
  configured. Provider delivery was tested only with mocked fetch; no real
  email was sent. Production/staging provider credentials and deployed-origin
  behavior require a safe deployed environment and remain unverified.
- Confirm the audit-event retention period. The current 180-day period is
  provisional and subject to legal review.
- Decide whether temporary account suspension is a product requirement. If so,
  the owner must decide whether it belongs in `AccountStatus` or a separate
  restriction model; no suspension state is assumed here.

Do not represent these behaviors or operational conditions as verified until
their evidence is recorded. Do not start Component 3 or describe Component 2
as fully closed or production-ready while the database-backed session tests
and owner decisions remain outstanding.

## Testing integration authorization gate

The integration runner reads `apps/api/.env.test`, requires `APP_ENV=test` and
a pooled Neon `TEST_DATABASE_URL`, then starts Jest with only
`APP_ENV=test`, `NODE_ENV=test`, and `TEST_DATABASE_URL`. It does not pass
Development or Production database variables, and the test suite runs no
migrations.

After explicit `Authorize Testing integration`, run:

```powershell
npm run test:integration --workspace @folktuk/api -- --runTestsByPath src/identity/auth-session.integration-spec.ts
npm run test:integration --workspace @folktuk/api
```

The first command runs the new session suite; the second runs all integration
suites, including email verification. Both require the dedicated Testing
profile. Neither command has been run for this verification.
