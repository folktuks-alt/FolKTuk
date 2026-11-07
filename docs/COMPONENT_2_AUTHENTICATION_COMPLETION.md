# Component 2 – Authentication Completion

## Status

**CONDITIONALLY APPROVED FOR DEVELOPMENT – FINAL VERIFICATION PENDING**

Component 2 is not formally closed. Component 3 must not begin until the
remaining staging-dependent email and deployed-origin checks are completed and
the migration history is included in the normal Git change.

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
- The database-backed authentication session integration suite passed 9/9
  against the dedicated Neon Testing profile. It covers refresh rotation and
  same-key retry, reuse detection, logout/revocation, expiry, multi-device
  listing/revocation, account-status enforcement, and established WebSocket
  disconnection after persisted session revocation or expiry, as well as
  180-day audit-event retention.
- The full API Testing integration regression passed 15/15 across two suites:
  email verification and authentication sessions.
- A read-only post-run metadata check found all 16 Testing migration records
  finished, with no rolled-back records and checksums matching all local SQL.
  The two previously pending migrations were already applied when this
  verification resumed; no migration command was run in this session.
- The three Authentication tables and their columns, indexes, foreign keys,
  and Authentication `CHECK` constraints exist in Testing.
- The Prisma schema and Authentication session migration define
  `AuthSession`, `AuthRefreshToken`, and `AuthAuditEvent`, including their
  indexes, relations, and five Authentication `CHECK` constraints.
- The session integration expiry fixture was corrected to set expiry dates
  consistently with the database's expiry-ordering constraint. Production
  behavior and migration SQL were not changed.
- The owner confirmed 180-day audit-event retention and decided account
  suspension is not required.
- Automated audit-event retention is implemented in
  [`audit-retention.service.ts`](../apps/api/src/identity/audit-retention.service.ts).
  Nest schedules cleanup daily at midnight; each run deletes only records with
  `createdAt` strictly earlier than the execution-time cutoff (180 days before
  the run). Failures are logged without event details and rethrown, so a failed
  database operation is not reported as successful.
- Audit-retention unit tests passed 2/2, including strict cutoff selection and
  failure logging. The Testing-database retention integration case verified
  verified an event within 180 days remains while an older event is deleted.
- The authentication integration file passed 9/9, including retention, and the
  full API Testing integration regression passed 15/15 across two suites.
- API typecheck, API build, API test-source TypeScript check, and
  `git diff --check` passed after the retention implementation.

No Development or Production database was accessed. These results do not
verify real email delivery or deployed-origin behavior.

## Outstanding production-readiness conditions

- WebSocket handshake/session validation, packet-time checks, and disconnection
  after revocation or expiry have both mocked-database unit coverage and
  Testing-database integration coverage. Private notification filtering has
  mocked-database unit coverage; delivery against persisted Testing sessions
  was not separately exercised.
- Local Development and Testing profiles have no email webhook or `WEB_APP_URL`
  configured. Provider delivery was tested only with mocked fetch; no real
  email was sent. Staging provider configuration and deployment availability
  are unknown; verify with a safe test provider and deployed staging origin
  before claiming operational readiness.
- The scheduled cleanup is daily and does not guarantee deletion exactly at
  the 180-day boundary; expired records are removed on a subsequent successful
  scheduled run. Operational monitoring of scheduled-job execution remains a
  deployment concern.
- The migration schema and SQL remain part of the uncommitted worktree. Include
  the modified Prisma schema and all five untracked migration directories in
  the normal Git change to preserve a reproducible migration history.

Do not represent these behaviors or operational conditions as verified until
their evidence is recorded. Do not start Component 3 or describe Component 2
as fully closed or production-ready while staging-dependent checks and Git
inclusion remain outstanding.

## Testing integration authorization gate

The integration runner reads `apps/api/.env.test`, requires `APP_ENV=test` and
a pooled Neon `TEST_DATABASE_URL`, then starts Jest with only
`APP_ENV=test`, `NODE_ENV=test`, and `TEST_DATABASE_URL`. It does not pass
Development or Production database variables, and the test suite runs no
migrations.

The authorized session-specific and full regression commands have both passed:

```powershell
npm run test:integration --workspace @folktuk/api -- --runTestsByPath src/identity/auth-session.integration-spec.ts
npm run test:integration --workspace @folktuk/api
```

The first command runs the session suite; the second runs all integration
suites, including email verification. Both used the dedicated Testing profile.
