# Component 2 – Authentication Completion

## Status

**CONDITIONALLY APPROVED — DEVELOPMENT AND TESTING REQUIREMENTS COMPLETE; DEPLOYMENT VERIFICATION REMAINS**

The implementation and available development/Testing evidence meet the
Component 2 requirements reviewed here. This is not production-readiness
approval. Complete the deployment-dependent checks below before claiming
operational readiness or production readiness.

## Implementation and verification evidence

- **Authentication and sessions:** Login accepts Folk ID or registered email,
  verifies passwords, restricts access to eligible verified active accounts,
  uses a dummy hash for unknown/ineligible identities, and applies failed-login
  rate limits. Access tokens are short-lived and held in frontend memory.
  Persistent sessions enforce seven-day idle and 30-day absolute expiry;
  authenticated requests validate session and account status. Logout and
  per-session revocation invalidate server-side sessions.
- **Refresh security:** Refresh credentials are opaque random tokens; only
  hashes are persisted. Rotation, bounded same-key retries, replay detection,
  session revocation, secure HttpOnly cookie delivery, and frontend refresh
  serialization are implemented. The Testing session integration suite covers
  sequential and concurrent refresh/reuse behavior.
- **Password changes:** `PATCH /identity/password` is protected by
  `JwtAuthGuard`. The service verifies the current password and atomically
  updates the password hash, revokes all user sessions and unrevoked refresh
  tokens, writes a sanitized audit event, and queues a password-changed
  security notice. The Profile Settings Password & Security section now
  provides the owner-facing change-password control; it requires fresh
  password proof and MFA proof when MFA is enabled, then clears local
  authentication after the server revokes sessions. Focused API and browser
  tests cover the flow.
- **WebSockets:** Socket.IO handshakes reuse `JwtAuthGuard` validation and
  reject missing or invalid credentials, expired/revoked sessions, ineligible
  accounts and unaccepted mandatory policies. Session/account/policy validity
  is rechecked for incoming packets and before outbound events; notifications
  are delivered only to the intended user, and post/comment/like broadcasts
  are limited to publicly visible content. Invalid connections are disconnected
  and removed from the gateway's active-socket registry.
- **Audit retention:** `AuditRetentionService` is registered once through
  `IdentityModule`; `ScheduleModule.forRoot()` is registered once in the
  application. The service runs daily at midnight and deletes only records
  whose `createdAt` is strictly earlier than the execution-time instant minus
  180 days. An event exactly at the cutoff is retained. Success logs only the
  deletion count; failures are logged without event content and rethrown.
- **Automated tests:** The latest focused Web authentication E2E run passed
  4/4: successful session hydration, HTTP refresh failure, network refresh
  failure, and shared refresh for concurrent unauthorized requests. Web
  TypeScript checking (`npm run lint --workspace @folktuk/web`) passed.
- **API tests:** Focused API unit coverage passed 26/26 identity-service tests
  and 24/24 across the retention, session-service, controller, and gateway
  suites. The Testing authentication-session integration suite passed 14/14
  after adding password-change, concurrent refresh, session revocation, and
  persisted notification checks. The full API Testing integration regression
  passed 20/20 across the authentication-session and email-verification
  suites. API typecheck, build, and test-source TypeScript checking passed in
  the corresponding verification runs.
- **WebSocket security follow-up:** The gateway authorization suite passed
  10/10 tests, including handshake rejection, policy/session/account checks,
  revocation during packet/event delivery and disconnect cleanup. The focused
  posts, comments, reactions and JWT-security suites also passed. API build
  and typecheck passed. The database-backed authentication-session suite was
  not rerun for this follow-up.
- **Engine.IO dependency follow-up:** The root lockfile resolves
  `socket.io@4.8.4` to `engine.io@6.6.13`, within Socket.IO's `~6.6.0`
  dependency range. `npm ls engine.io --workspace @folktuk/api --omit=dev`
  confirmed this is the resolved production dependency path. The npm install
  summary still reports six dependency findings; they were not triaged or
  changed as part of this focused work.
- **Database scope:** The Testing integration runner uses only
  `APP_ENV=test` and `TEST_DATABASE_URL` and does not run migrations. No
  Development or Production database operation was performed for this
  completion work. Schema and migration history were not changed.

## Deployment-dependent conditions

- Verify staging email delivery with the configured provider and deployed
  application. Repository configuration does not establish whether staging
  provider credentials or a staging deployment are available; no real email
  delivery was performed.
- Verify deployed HTTPS origin, CORS/trusted-origin behavior, and production
  refresh-cookie settings against the actual deployed domains and TLS
  configuration. Local and Testing configuration cannot establish those
  deployment facts.
- Confirm production monitoring and alerting for scheduled audit cleanup.
  Cleanup is retried on a later daily run after an operational failure; this
  implementation does not guarantee deletion exactly at the 180-day boundary.

## Scope note

Terminal session-history cleanup is not implemented. No post-terminal session
retention period has been approved, and no such cleanup is required for the
verified authentication behavior. Keep the existing session and refresh-token
history together unless a separate retention policy is approved.
