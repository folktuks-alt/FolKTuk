# Component 6 — Account Security Implementation Plan

## Authorization and planning boundary

This is a repository-grounded implementation plan only. No application,
schema, migration, environment, test, or database changes are authorized by
this plan. Implementation requires separate owner authorization.

## Current readiness disposition

The separately authorized implementation and unit-verification phase is
complete. Component 6 has **CONDITIONAL APPROVAL — IMPLEMENTATION AND UNIT
VERIFICATION COMPLETED**, not formal closure or production readiness. The full
API unit suite passed (34 suites, 254 tests); the later focused MFA policy
suite passed (10 tests), and the API TypeScript check and build passed.
Applicable post-remediation database integration evidence and production
deployment controls remain outstanding. See the current evidence snapshot
and traceability matrix in
[`COMPONENT_6_ACCOUNT_SECURITY.md`](./COMPONENT_6_ACCOUNT_SECURITY.md).

The locked requirements in
[`COMPONENT_6_ACCOUNT_SECURITY.md`](./COMPONENT_6_ACCOUNT_SECURITY.md) are the
source of truth. Components 1–5 remain closed. This plan preserves the
existing password, persisted-session, refresh-rotation, recovery, reviewer,
email-verification, and account-lifecycle behavior; it does not authorize a
session-architecture or product-policy redesign.

The worktree already contains extensive unrelated and Component 2–5 changes,
including edits to some files identified below. Any later authorized work must
inspect and integrate the live diffs; it must not overwrite, revert, or
assume those changes are clean. The only file created for this planning task
is this document.

## Repository baseline and reuse points

The inspected architecture supports an additive implementation:

- The API identity module already owns password login, `PATCH
  /identity/password`, email change, session endpoints, recovery, reviewer
  routes, and account lifecycle operations. Reuse its ownership checks,
  transactions, `JwtAuthGuard`, and existing services.
- `AuthSessionService` persists sessions and refresh tokens, rotates refresh
  tokens transactionally, and lists/revokes sessions. Preserve its 10-minute
  access tokens, seven-day idle and 30-day absolute expiry, refresh-token
  reuse handling, and session ownership behavior.
- `AuthCryptoService` derives existing refresh/recovery cryptographic keys
  from `JWT_SECRET`. Do not extend it to encrypt TOTP secrets. Add an
  independently configured AES-256-GCM key ring for TOTP material.
- `VerificationRateLimit` is the established operation-specific rate-limit
  store. `RecoveryRetentionService` already deletes recovery throttle rows
  after seven days. Extend this pattern for MFA instead of adding a duplicate
  throttle store or middleware layer.
- `AuthAuditEvent` and `VerificationAuditEvent` are sanitized audit
  categories cleaned up after 180 days by `AuditRetentionService`.
  `RecoveryAuditEvent` and recovery-case retention have distinct Component 4
  policies. Preserve the existing separation and retention periods.
- `RecoveryNotificationService` provides an encrypted, retrying outbox and
  uses `VerificationEmailService` for the existing email webhook. Extend
  those facilities for security notices; do not add a delivery platform.
- `AccountLifecycleService` revokes sessions on deactivation/deletion
  scheduling. `IdentityService.login` currently reactivates/cancels pending
  deletion after password verification and before session creation. Defer
  those lifecycle side effects until an MFA-enabled account has also
  completed its MFA challenge.
- `main.ts` does not configure trusted proxy handling. Use `request.ip` for
  client-source controls only after an explicit deployment trust-proxy
  configuration; never treat arbitrary forwarded headers as authoritative.
- The web login context currently assumes `/identity/login` immediately
  returns an access token. Add an explicit pre-authentication MFA challenge
  state without storing challenge tokens, TOTP secrets, or backup codes in
  browser storage or URL history.
- Integration tests use `run-integration.cjs` and
  `database-test-guard.cjs`. The runner creates a restricted child
  environment; the guard verifies the Neon project, branch, and endpoint and
  permits only the branch named `Test folktuk`. Integration setup does not
  run migrations, and cleanup is fixture-scoped.

### Principal existing files

- API identity: [`identity.module.ts`](../apps/api/src/identity/identity.module.ts),
  [`identity.controller.ts`](../apps/api/src/identity/identity.controller.ts),
  [`identity.service.ts`](../apps/api/src/identity/identity.service.ts)
- Sessions and crypto: [`auth-session.service.ts`](../apps/api/src/identity/auth-session.service.ts),
  [`auth-crypto.service.ts`](../apps/api/src/identity/auth-crypto.service.ts),
  [`jwt-config.ts`](../apps/api/src/identity/jwt-config.ts)
- Recovery/lifecycle: [`recovery.service.ts`](../apps/api/src/identity/recovery.service.ts),
  [`recovery-review.controller.ts`](../apps/api/src/identity/recovery-review.controller.ts),
  [`guards/recovery-reviewer.guard.ts`](../apps/api/src/identity/guards/recovery-reviewer.guard.ts),
  [`account-lifecycle.service.ts`](../apps/api/src/identity/account-lifecycle.service.ts)
- Audit, notification, and retention:
  [`audit-retention.service.ts`](../apps/api/src/identity/audit-retention.service.ts),
  [`recovery-retention.service.ts`](../apps/api/src/identity/recovery-retention.service.ts),
  [`recovery-notification.service.ts`](../apps/api/src/identity/recovery-notification.service.ts),
  [`verification-email.service.ts`](../apps/api/src/identity/verification-email.service.ts)
- Persistence and isolation: [`schema.prisma`](../apps/api/prisma/schema.prisma),
  [`run-integration.cjs`](../apps/api/test/run-integration.cjs),
  [`database-test-guard.cjs`](../apps/api/test/database-test-guard.cjs),
  [`database-integration-setup.cjs`](../apps/api/test/database-integration-setup.cjs)
- Web integration points: [`profile/page.tsx`](../apps/web/app/profile/page.tsx),
  [`login/page.tsx`](../apps/web/app/login/page.tsx),
  [`auth-context.tsx`](../apps/web/components/auth-context.tsx),
  [`api.ts`](../apps/web/lib/api.ts),
  [`types.ts`](../apps/web/lib/types.ts)
- Locked component references:
  [`COMPONENT_2_AUTHENTICATION_COMPLETION.md`](./COMPONENT_2_AUTHENTICATION_COMPLETION.md),
  [`COMPONENT_4_ACCOUNT_RECOVERY.md`](./COMPONENT_4_ACCOUNT_RECOVERY.md),
  [`COMPONENT_5_ACCOUNT_MANAGEMENT.md`](./COMPONENT_5_ACCOUNT_MANAGEMENT.md),
  [`COMPONENT_6_ACCOUNT_SECURITY.md`](./COMPONENT_6_ACCOUNT_SECURITY.md)

## Dependency order at a glance

| Stage | Depends on | Can proceed in parallel |
|---|---|---|
| 0 — Security foundations | Owner implementation authorization | Model review and key-management/test-isolation design can be reviewed together; migration authoring follows the agreed model. |
| 1 — MFA foundation | Stage 0 schema and crypto contracts | API crypto/TOTP unit work and frontend component scaffolding can proceed separately after API contracts are agreed. |
| 2 — Step-up authorization | Stages 0–1 | Assertion unit tests can proceed alongside server guard implementation; sensitive endpoint enforcement must wait for the guard contract. |
| 3 — Session and recovery integration | Stages 1–2 | Session metadata work and recovery-review integration can proceed in separate branches after schema/API contracts are fixed. |
| 4 — Notifications and auditing | Stages 0–3 event and transaction contracts | Event taxonomy, notice templates, and retention tests can be developed in parallel once event names and payload boundaries are agreed. |
| 5 — Frontend integration | Stable API contracts from Stages 1–4 | Password/session settings and MFA sign-in/enrollment UI can proceed in parallel against agreed API mocks. |
| 6 — Comprehensive verification | Feature-complete earlier stages | Unit and mocked browser tests can run in parallel; guarded Neon Test integration is a separate, explicitly authorized activity. |

Stages 1–5 should add focused tests as features are implemented. Stage 6 is
the final regression and evidence gate, not a reason to postpone tests until
the end.

## Stage 0 — Security foundations

### Scope and proposed files

**Existing files expected to change**

- `apps/api/prisma/schema.prisma`
- `apps/api/src/identity/identity.module.ts`
- `apps/api/src/identity/jwt-config.ts` (or the existing configuration
  validator) for startup validation of the independent TOTP key ring
- `apps/api/test/run-integration.cjs` and
  `apps/api/src/identity/database-test-guard.spec.ts` for explicit
  test-credential isolation and regression evidence
- `apps/api/.env.test.example` only if a documented, non-secret test
  configuration placeholder is needed; review its existing working-tree
  changes first
- `package-lock.json` only if a later, separately reviewed dependency choice
  changes the package graph

**Proposed new files**

- `apps/api/src/identity/mfa-crypto.service.ts`
- `apps/api/src/identity/mfa-crypto.service.spec.ts`
- One additive migration:
  `apps/api/prisma/migrations/<new_timestamp>_component6_account_security/migration.sql`

### Design and schema boundary

Add a dedicated TOTP encryption service using AES-256-GCM and a separately
provisioned key ring. Startup must reject missing, malformed, or duplicate
key-version configuration rather than silently falling back to JWT-derived
material. Store only ciphertext, nonce, authentication tag, key version, and
required factor state. Bind encrypted values to the user/factor/purpose with
authenticated associated data. A documented rotation runbook must cover
introducing a new active version, decrypting with retained old versions,
re-encrypting, verifying completion, and retiring old versions.

The one additive Prisma migration should create the minimum state required by
later stages, with referential integrity and indexes. Proposed logical records
(names are implementation details, not owner decisions):

- One TOTP factor per user, with encrypted secret fields, key version,
  pending/active state, enrollment expiry, and last accepted counter.
- Hashed backup-code records with one-time consumption/invalidation state.
- Short-lived, hashed pre-authentication MFA challenges.
- Step-up assertion-use records with unique token identifier, user/session,
  purpose/scope, expiry, and consumption state.
- Allow-listed session metadata columns on `AuthSession`: sanitized
  browser/OS description, keyed IP hash, and last-active value. Retain the
  existing user-editable device label and session timestamps.

Use the existing `VerificationRateLimit`, `AuthAuditEvent`,
`VerificationAuditEvent`, `RecoveryAuditEvent`, and notification models
where their established semantics fit. Do not create a second audit,
notification, rate-limit, or session architecture. Define the factor and
challenge foreign-key delete behavior so Component 5 account deletion removes
user-owned secrets and ephemeral state while preserving separately retained,
sanitized audit history.

Do not edit historical migrations. Generate and review one additive
Component 6 migration; migration execution is a later separately authorized
operation. Do not add a TOTP or QR package until its security, maintenance,
and license suitability has been reviewed.

### Test and credential isolation

- Keep production JWT, TOTP-encryption, provider, and database credentials
  exclusively in their production secret-management boundary. Dev, Neon Test,
  local unit tests, and ordinary CI must not receive production values.
- Keep TOTP keys out of Prisma, migration SQL, logs, source control, sample
  values, and database fixtures. Use independent key material for each
  deployed environment.
- Tighten the integration runner so Neon branch verification uses an
  explicitly named Test-scoped API credential from the Test configuration,
  not an inherited generic `NEON_API_KEY`. Do not pass the Neon API
  credential to the Jest child process after branch verification.
- Preserve the current fail-closed checks for `APP_ENV=test`, Neon project,
  exact `Test folktuk` branch identity, and matching pooled/direct endpoints.
  Add only an ephemeral, process-local test TOTP key ring to the isolated
  child environment; never copy a Development or Production key into it.
- Keep ordinary unit and browser E2E jobs database-free. Run database
  integration only in a distinct guarded job with Test-only database
  credentials and the Test-scoped Neon API permission. The integration
  runner must continue not to migrate or run global cleanup.

### Reuse, risks, and evidence

Reuse `ConfigModule`, current schema/migration conventions,
`AuthCryptoService` only for its existing non-TOTP purposes, and the guarded
integration harness. Main risks are key misconfiguration, accidental
JWT-key reuse, destructive migration assumptions, and credentials leaking
through inherited process variables. Mitigate with strict startup validation,
crypto negative tests, additive migration review, child-environment allowlists,
and explicit branch-identity checks.

**Evidence:** AES-GCM round-trip and tamper/AAD/version/key-separation unit
tests; schema validation and generated-migration review; tests proving missing
or invalid production key configuration fails closed; and runner tests proving
production-like URLs/branch identities and inherited production credentials
are rejected or excluded. Apply the migration only to Neon Test after separate
authorization and record its reviewed SQL and resulting schema state.

## Stage 1 — MFA foundation

### Scope and proposed files

**Existing files expected to change**

- `apps/api/src/identity/identity.module.ts`
- `apps/api/src/identity/identity.controller.ts`
- `apps/api/src/identity/identity.service.ts`
- `apps/api/src/identity/jwt-config.ts`
- `apps/api/src/identity/recovery-retention.service.ts`
- `apps/api/prisma/schema.prisma`
- `apps/api/package.json` and the workspace lockfile
- Focused `identity.service.spec.ts`, `identity.controller.spec.ts`,
  `recovery-retention.service.spec.ts`, and `jwt-security.spec.ts`

**Proposed new files**

- `apps/api/src/identity/mfa.service.ts`
- `apps/api/src/identity/step-up.service.ts` for single-use assertions scoped
  to MFA setup and factor mutations; Stage 2 expands coverage to the complete
  sensitive-action matrix
- `apps/api/src/identity/totp.ts`
- `apps/api/src/identity/mfa.service.spec.ts`
- `apps/api/src/identity/step-up.service.spec.ts`
- `apps/api/src/identity/totp.spec.ts`
- `apps/api/src/identity/mfa.integration-spec.ts`
- DTOs under `apps/api/src/identity/dto/` for enrollment confirmation,
  step-up issuance, and login challenge verification
- `apps/api/prisma/migrations/20261115043000_add_mfa_rate_limit_progression/`
- `apps/web/components/mfa-settings.tsx`

MFA routes remain on `IdentityController` in the existing identity module.
The progressive MFA and backup-code counters add `blockedUntil` and
`failureStreak` in a separate additive migration after the Stage 0 security
foundations migration. Do not apply either migration outside the authorized
Test database workflow.

### API and behavior

Add owner-authenticated enrollment start/confirm, factor status, disablement,
backup-code generation/regeneration, and MFA login-challenge verification
operations. Proposed route grouping is `/identity/mfa/...`; exact route and
DTO names are implementation details. Enrollment returns a provisioning URI
and QR representation only to the authenticated owner over the protected
response. Store pending secrets encrypted, expire unconfirmed enrollment, and
activate only after a valid TOTP proof. Never put secrets in query strings,
logs, analytics, or persistent browser storage.

Generate high-entropy backup codes with a CSPRNG; return plaintext only once
to the owner; persist one-way hashes. Consume using an atomic conditional
write/transaction, invalidate the old set atomically on regeneration, and
avoid responses that identify a matching stored code.

For MFA-enabled login, successful password verification creates only a
short-lived, purpose-bound pre-authentication challenge. It must not create
an authenticated session, refresh cookie, or lifecycle transition. A valid
TOTP or backup-code proof consumes the challenge atomically and only then
calls the existing session creation path. Existing accounts without MFA
continue through the established login behavior.

Use the locked 30-second step and current/adjacent-step window. Find the
matching accepted counter and conditionally advance `lastAcceptedCounter`
inside a transaction; concurrent use of the same counter must permit at most
one success. Keep server time synchronization as a deployment condition.

Implement dedicated configurable progressive MFA and backup-code limits per
account and per trusted IP, separate from login limits. Use existing
operation-specific rate-limit storage and extend the seven-day cleanup
pattern. Avoid five attempts per minute as a fixed policy. Do not trust
unconfigured forwarding headers.

### Reuse, risks, and evidence

Reuse the existing identity controller/module, password verifier,
`AuthSessionService`, rate-limit table, audit model, and login error handling.
Do not replace opaque refresh tokens or change session expiry. Main risks are
MFA bypass during login/lifecycle transitions, replay/concurrent code
consumption, account enumeration, QR/secret leakage, and brute force.
Mitigate by creating sessions only after complete proof, generic failure
responses, atomic state transitions, event redaction, and dedicated throttles.

**Evidence:** unit tests for RFC-compatible TOTP vectors, 30-second step
boundaries, adjacent steps, expired enrollment, malformed proof, replay,
concurrent replay, AES-encrypted pending/active persistence, backup-code
hashing/display-once/atomic consumption/regeneration, and per-account/IP
progressive throttling. Guarded Neon Test integration must prove password-only
MFA login creates no session/cookie and does not reactivate or cancel
deletion; valid TOTP or backup code creates exactly one existing-style
session. Browser evidence is completed in Stage 5.

## Stage 2 — Step-up authorization

### Scope and proposed files

**Existing files expected to change**

- `apps/api/src/identity/identity.module.ts`
- `apps/api/src/identity/identity.controller.ts`
- `apps/api/src/identity/identity.service.ts`
- `apps/api/src/identity/guards/jwt-auth.guard.ts` only if necessary to
  provide typed session identity to the step-up guard
- MFA endpoint handlers for enrollment, disablement, factor changes, and
  backup-code regeneration
- Focused identity/MFA controller and service tests

**Proposed new files**

- `apps/api/src/identity/step-up.service.ts`
- `apps/api/src/identity/step-up.guard.ts`
- `apps/api/src/identity/step-up.decorator.ts` (or an equivalent explicit
  route-scope declaration)
- `apps/api/src/identity/step-up.service.spec.ts`
- `apps/api/src/identity/step-up.integration-spec.ts`
- DTO for step-up proof and requested action/resource scope

### API and enforcement

Add an authenticated step-up issuance operation. Verify fresh credentials:
password for accounts without MFA, and password plus an active TOTP or
one-use backup code when MFA is enabled, subject to the locked factor-change
rules. Issue a cryptographically signed assertion with a five-minute expiry,
user ID, exact active session ID, single action/resource scope, and unique
identifier. Use the existing JWT signing facility only for assertion signing;
do not use that signing key for TOTP encryption.

Require server-side scope declarations and enforcement for password change,
primary-email-change initiation, MFA enrollment/confirmation/disablement or
replacement, backup-code regeneration, authenticated factor changes, and
other credential/factor mutations in the locked matrix. Preserve current
password checks, Component 3 two-address confirmation, and Component 4
recovery safeguards. Session revocation endpoints retain their existing
authentication and ownership rules and do not gain a step-up requirement.

Verify signature, expiry, user, session, action/resource, and active session
state. Persist/consume the assertion identifier atomically so replay,
cross-session use, cross-account use, wrong scope, and expiry are rejected.
Consume authorization in coordination with the protected mutation so
concurrent requests cannot both succeed. Failed mutation must not make an
already-consumed assertion reusable.

### Reuse, risks, and evidence

Reuse `JwtService`, the current authenticated `sid`, guards, and service
transactions; do not treat the existing 10-minute access token as step-up.
Main risks are accepting a signed assertion without single-use state, scope
confusion between endpoints, and consuming another session's assertion.
Mitigate with explicit purpose strings, exact scope comparison, persisted
unique identifiers, and atomic consume tests.

**Evidence:** unit and guarded integration tests for valid issuance,
five-minute expiry, bad signature, expired token, replay, concurrency,
cross-user/session, action/resource mismatch, revoked session, and every
listed sensitive route failing without authorization. Tests must also prove a
valid assertion cannot authorize a second action or be restored after use.

### Implemented Stage 2 contract

The authenticated `POST /identity/mfa/step-up` operation accepts only the
enumerated account-security actions. Assertions carry a dedicated purpose,
the user and active session identifiers, the account resource, a single action
scope, and a five-minute expiry. The database stores a purpose-hashed token
identifier and atomically marks it consumed. MFA mutations, password changes,
and primary-email-change initiation require the assertion in the
`x-step-up-assertion` header. Password and email mutations consume the grant
before the protected mutation so a later mutation failure cannot make the
grant reusable.

Focused service/controller tests and guarded Neon Test integration tests cover
scope and session binding, expiry, revoked sessions, replay and concurrent
consumption, missing authorization on protected mutations, and failed
password mutation after consumption.

## Stage 3 — Session and recovery integration

### Scope and proposed files

**Existing files expected to change**

- `apps/api/src/identity/auth-session.service.ts`
- `apps/api/src/identity/identity.service.ts`
- `apps/api/src/identity/identity.controller.ts`
- `apps/api/src/identity/recovery.service.ts`
- `apps/api/src/identity/recovery-review.controller.ts`
- `apps/api/src/identity/dto/recovery-review-decision.dto.ts` only if the
  existing review decision needs an explicit, validated factor-reset action
- `apps/api/src/identity/account-lifecycle.service.ts` only for lifecycle
  transaction integration and deletion verification
- Existing session, recovery, recovery-review, and account-lifecycle unit and
  integration tests

**Proposed new files**

- No new persistence or recovery subsystem is planned. Add focused tests
  alongside existing service specs; extend
  `apps/api/src/identity/mfa.integration-spec.ts` or a narrowly scoped
  `account-security.integration-spec.ts` for cross-service cases.

### Session/device work

Keep the current session list/revoke endpoints and ownership checks. Return
only the allowed identification metadata: user-editable label, sanitized
browser/OS description, keyed IP hash representation suitable for
identification (not raw IP), current-session marker, and last-active time.
Provide an authenticated owner-only label update operation if needed; it may
not modify another session's label.

During successful refresh rotation, update the existing last-refreshed/idle
activity and allow-listed session metadata in the same transaction. Parse
transient user-agent information into a bounded browser/OS description and
discard the raw header. Store only a purpose-separated keyed hash of
`request.ip`; store no raw IP, fingerprint, or geolocation. Configure trust
proxy only for explicitly trusted deployment proxy addresses/hops.

Password changes and all MFA-material changes must revoke all sessions and
refresh tokens and invalidate step-up grants in the established transaction
patterns. Preserve current per-session and other-session revocation behavior.

### Component 4 recovery integration

Do not add a public or email-only factor-reset route. Integrate factor reset
into the existing owner-bound Component 4 case and authorized decision/
restoration workflow. Extend its existing DTO/service path only as needed to
record the explicit reset action, evidence assessment, reason, and
authorization. Preserve the distinct investigator, evidence reviewer,
decision maker, appeal reviewer, and legal/privacy-officer grants; retain the
existing separation-of-duties, case locking, reviewer independence, legal
hold, and least-privilege response shaping.

The reset must be contingent on strong identity verification and an approved
case decision, not a report, password reset, or access to a new email address
alone. In the approved reset transaction, remove/replace the old factor,
invalidate old backup codes, revoke all sessions and outstanding assertions,
record the case/reviewer/outcome/reason without secrets, and require the
approved re-enrollment behavior. Preserve generic unauthenticated recovery
responses and private owner-bound case access.

### Component 5 lifecycle work

Reactivation and pending-deletion cancellation may occur only after password
and, for enrolled accounts, MFA proof. Move the current lifecycle side effect
in `IdentityService.login` so it follows completed MFA, then retain the
existing lifecycle and `AuthSessionService` session-creation behavior. Failed
MFA must leave status and deletion schedule unchanged. Deactivation and
deletion scheduling continue to revoke sessions and preserve their deadlines,
confirmation, notifications, and reviewer behavior; do not erase an enrolled
factor. Completed deletion removes
factor secrets, code hashes, replay counters, pre-auth challenges, and
session-bound grants under existing deletion semantics, while retained audit
records remain sanitized under their established retention.

### Reuse, risks, and evidence

Reuse `AuthSessionService`, existing `RecoveryService` reviewer transactions,
`RecoveryAuditEvent`, and `AccountLifecycleService`. Main risks are weakening
reviewer separation, factor reset outside the approved case, stale session
metadata during refresh races, and MFA failure causing a lifecycle side
effect. Mitigate with owner/case row locks, same-transaction reset/revocation,
bounded metadata, fixture-scoped integration tests, and tests asserting no
state transition before MFA succeeds.

**Evidence:** unit and guarded Neon Test integration tests for owner-only
session listing/label updates/revocation; refresh-rotation metadata
consistency and race behavior; password/MFA changes revoking sessions and
assertions; case-bound factor reset requiring evidence and authorized roles;
reviewer separation and appeal independence; password recovery retaining
MFA; failed MFA preserving lifecycle status; and deletion removing
user-owned MFA state. Existing Component 2–5 behavior must remain covered by
the current regression suites.

### Implemented Stage 3 contract

Session creation and successful refresh rotation store only bounded browser/OS
descriptions and a purpose-separated keyed IP hash. Session listing exposes
sanitized metadata, last activity, a current-session marker, and an owner-set
label; individual and other-session revocation also consume outstanding
step-up grants. MFA login passes transient user-agent metadata through to
session creation.

Password changes and MFA-material changes revoke sessions and refresh tokens
transactionally. Recovery password reset retains MFA by default. A factor can
be removed only through an approved Component 4 case decision that records
the decision-maker, reason, and evidence checks; appeal decisions cannot
authorize the reset. The reset occurs with completion of the approved
password-reset flow, removes backup codes and pending challenges, invalidates
step-up grants, records recovery/authentication audit events, and queues a
factor-reset notice. Account deletion explicitly removes factor secrets,
backup codes, login challenges, and step-up grants; deactivation and pending
deletion retain MFA, while login reactivation happens only after any required
MFA proof succeeds.

**Verification:** API typecheck passed; 41 focused unit tests passed; guarded
Neon Test integration passed for session management (15 tests), recovery
(including recovery-factor reset), MFA login/step-up (4 tests), and account
lifecycle/deletion (4 tests). No migration was authored or applied for this
work.

**Policy boundary:** factor reset disables the current factor. The repository
does not establish a mandatory post-reset MFA re-enrollment policy, so none
is enforced here. If mandatory re-enrollment is desired, it requires explicit
owner policy before implementation.

## Stage 4 — Security notifications and auditing

### Scope and proposed files

**Existing files expected to change**

- `apps/api/src/identity/recovery-notification.service.ts`
- `apps/api/src/identity/verification-email.service.ts`
- `apps/api/src/identity/recovery-retention.service.ts`
- `apps/api/src/identity/audit-retention.service.ts` only if a new
  logically separate security event category is required
- `apps/api/src/identity/auth-session.service.ts`,
  `identity.service.ts`, `mfa.service.ts`, `step-up.service.ts`, and
  `recovery.service.ts` for transactional event/notice calls
- Related notification, retention, recovery, identity, and session tests

**Proposed new files**

- No new logging, notification, or retention platform is planned. Add tests
  in the existing relevant `*.spec.ts` files.

### Audit and notification behavior

Use `AuthAuditEvent` for sanitized account-authentication and security
outcomes; use `RecoveryAuditEvent` for reviewer/case decisions and evidence
actions. Keep these records access-controlled and unavailable from ordinary
account APIs. Do not create duplicate events with the same purpose. Record
the locked MFA, backup-code, step-up, password, session, factor-reset, and
blocked/suspicious outcomes. Do not write passwords, TOTP values, plaintext
backup codes, raw tokens, cookies, authorization headers, raw IP addresses,
raw user-agent strings, or raw login identifiers. Use bounded reason codes
and purpose-separated keyed hashes only where correlation is justified.

Preserve the 180-day authentication/verification audit retention and the
separate Component 4 case/evidence/legal-hold retention rules. Add MFA
operation prefixes to the existing seven-day rate-limit cleanup. Expired
pre-auth challenges and consumed/expired step-up state should have bounded
lifetime and cleanup without changing the owner-approved audit or
rate-limit-retention periods.

Queue password-change, MFA-change, backup-code regeneration/use, approved
factor-reset, and required session-security notices through the existing
encrypted `RecoveryNotificationService` outbox and
`VerificationEmailService` transport, after confirming the generic security
notice payload fits current retention and delivery semantics. Do not create
parallel delivery paths. Keep notices secret-free, preserve existing
recipients, and surface queued/delivered/failure outcomes accurately.

### Reuse, risks, and evidence

Reuse existing audit categories, notification outbox, provider webhook,
retry behavior, and cleanup jobs. Main risks are secret leakage, duplicate
notifications/events, silent delivery failures, and applying 180-day
retention to transient throttles. Mitigate with event allow-lists, payload
redaction tests, distinct audit purposes, existing observable delivery
failure states, and retention cutoff tests.

**Evidence:** unit/integration assertions for every required event type and
sanitized fields; notification outbox/provider mocks proving failure is not
reported as success; tests that notices contain no secret/code; exact
seven-day rate-limit cleanup and 180-day security-audit cutoff tests; and
tests preserving held Component 4 records and its separate retention.

### Implemented Stage 4 contract

Security notices use the existing encrypted `RecoveryNotification` outbox
and its existing webhook dispatcher. The typed security-notice path queues
notices for password changes, MFA enablement/disablement, backup-code
regeneration/use, approved factor reset, and revocation of other sessions.
Notices contain only the recipient email and event type (and the approved
recovery case reference for factor reset); backup codes, passwords, TOTP
material, tokens, and session credentials are never included. Mutation
notices are enqueued in the same transaction as the corresponding successful
state change. The existing dispatcher's persisted `PENDING`/`DELIVERED`/
`FAILED` state and retry behavior remain authoritative.

Authentication/security outcomes continue to use sanitized
`AuthAuditEvent`; recovery reviewer and case actions use
`RecoveryAuditEvent`. Existing access separation and retention jobs remain in
place: authentication/verification audit retention is 180 days and MFA
throttle retention is seven days. MFA login and step-up failures, blocked
rate-limit attempts, password changes, MFA-factor/code events, and session
revocations already record their relevant event categories; this stage adds
no parallel audit store, logging platform, or duplicate throttle.

**Verification:** API typecheck passed; 49 focused unit tests passed,
including encrypted-outbox payload checks and notice-queue assertions.
Guarded Neon Test verification/email-change integration passed (14 tests).
Guarded session, recovery, and lifecycle integration suites passed; the MFA
integration suite passed separately (4 tests) after isolating its source key
and cleaning both MFA and backup-code rate-limit fixtures.

## Stage 5 — Frontend integration

### Scope and proposed files

**Existing files expected to change**

- `apps/web/app/profile/page.tsx`
- `apps/web/app/login/page.tsx`
- `apps/web/components/auth-context.tsx`
- `apps/web/lib/api.ts`
- `apps/web/lib/types.ts`
- Existing `apps/web/e2e/auth-refresh.spec.ts`,
  `email-verification.spec.ts`, `account-recovery.spec.ts`, and
  `account-management.spec.ts` only where API-shape changes require
  regression fixture updates

**Proposed new files**

- `apps/web/components/security-settings.tsx`
- `apps/web/components/step-up-dialog.tsx` (or equivalent shared interaction)
- `apps/web/components/mfa-login-challenge.tsx` if separation from login
  improves the existing page without duplicating authentication state
- `apps/web/e2e/account-security.spec.ts`

Add a dependency and lockfile change only if a QR renderer or user-agent
parser is selected after review; candidates must be evaluated for maintenance,
security, browser compatibility, and licensing first.

### Workflows

- Add password change under profile security settings, preserving current
  password requirements and explaining that active sessions are revoked.
- Add session listing with current-session indication, sanitized device
  identification, last-active time, label editing, one-session revocation,
  and revoke-other-sessions action. Reflect server revocation immediately.
- Add MFA enrollment, QR provisioning, code confirmation, disablement,
  backup-code generation/regeneration, and recovery guidance. Display
  plaintext backup codes once only; do not put them or TOTP secrets in
  local/session storage, URLs, history, analytics, or persistent client
  state.
- Change login state handling to support a pre-auth MFA challenge. Keep
  challenge proof transient, prevent ordinary authenticated API calls until
  completion, and clear the challenge on expiry, cancellation, or failure.
- Add a step-up prompt for sensitive actions. A hidden/disabled button is not
  the authorization check; submit the server-issued assertion to the
  protected operation and handle expiry/re-authentication without repeating
  a completed mutation.
- Keep Component 3 email confirmation, Component 4 recovery, and Component 5
  lifecycle workflows intact; update existing mocks only for changed
  response shapes.

### Reuse, risks, and evidence

Reuse the current API client, in-memory access-token handling,
`AuthProvider`, profile settings patterns, and Playwright network-mock
approach. Main risks are client-side persistence of secrets, login
misclassification, confusing backup-code one-time display, and UI controls
being mistaken for authorization. Mitigate with transient component state,
server enforcement, explicit pending-auth state, and accessible confirmation
and error messaging.

**Evidence:** browser E2E for password change and sign-out, MFA enrollment
and activation, one-time backup-code display, login challenge success/failure,
step-up-gated actions, session list/label/revocation, and recovery/lifecycle
regressions. Inspect browser storage and URL/history in tests to show no
secret/challenge is persisted. Use mocked API responses; browser E2E must not
connect to a database or receive production credentials.

## Stage 6 — Comprehensive verification

### Existing test anchors and proposed additions

Use and extend the focused current tests:

- API unit: `identity.service.spec.ts`, `identity.controller.spec.ts`,
  `auth-session.service.spec.ts`, `recovery.service.spec.ts`,
  `recovery-review.controller.spec.ts`, `account-lifecycle.service.spec.ts`,
  `audit-retention.service.spec.ts`, `recovery-retention.service.spec.ts`,
  `verification-email.service.spec.ts`, and
  `database-test-guard.spec.ts`.
- API guarded integration: `auth-session.integration-spec.ts`,
  `recovery.integration-spec.ts`, `account-lifecycle.integration-spec.ts`,
  and `verification.integration-spec.ts`, plus the proposed
  `mfa.integration-spec.ts` and `step-up.integration-spec.ts` (or a single
  focused account-security integration spec if that avoids redundant
  fixtures).
- Web browser E2E: `auth-refresh.spec.ts`, `email-verification.spec.ts`,
  `account-recovery.spec.ts`, `account-management.spec.ts`, and proposed
  `account-security.spec.ts`.

Do not create a second broad test framework. Keep integration fixtures
owner-scoped and cleanup fixture-scoped; never run global cleanup or
scheduled retention jobs as part of test setup/teardown.

### Required coverage and measurable evidence

1. **Crypto and persistence:** AES-256-GCM, key separation, AAD binding,
   version rotation/decryption, tamper rejection, and no plaintext TOTP
   persistence.
2. **TOTP and login:** enrollment/QR remains pending until valid proof;
   30-second current/adjacent-step acceptance; replay and concurrent replay
   rejection; no authenticated session or lifecycle transition before MFA.
3. **Backup codes:** secure generation, one-time plaintext display, hashed
   storage, atomic single use, generic invalid-code behavior, and old-code
   invalidation on regeneration.
4. **Step-up:** five-minute expiry, signature, user/session/resource/action
   scope, server-side enforcement, single use under concurrency, and
   rejection for expiry, replay, wrong scope, or revoked/cross-session use.
5. **Account changes:** password and MFA-material change revokes all sessions
   and outstanding assertions; primary email change keeps two-address
   confirmation; notifications and audit entries accompany required events.
6. **Recovery:** email password reset leaves MFA active and creates no
   session; lost-factor reset succeeds only through Component 4's authorized
   evidence/reviewer/separation-of-duties path; password/email alone cannot
   reset a factor.
7. **Session and lifecycle:** users cannot access other accounts' sessions,
   factors, codes, challenges, or assertions; refresh metadata is bounded and
   atomic; failed MFA cannot reactivate or cancel deletion; deactivation,
   reactivation, deletion scheduling/completion, and legal holds preserve
   Components 4–5 behavior.
8. **Abuse, audit, retention:** MFA throttling is separate from login,
   progressive and configurable per account/IP; blocked outcomes are
   sanitized; rate-limit cleanup is seven days; security audit cleanup is
   180 days; Component 4 retention/legal holds remain unchanged.
9. **Browser safety:** settings and login workflows are usable; secrets and
   challenge values do not appear in local/session storage, URLs, history,
   logs, or analytics; mocked E2E verifies success, denial, expiry, and
   session-revocation outcomes.
10. **Regression:** focused Component 2–5 unit, guarded integration, and
    browser tests pass with their existing timing, role, lifecycle, recovery,
    session, and email-verification expectations intact.

### Test and database operating sequence

After separate implementation and test authorization:

1. Run targeted API unit tests, typechecks, and lint for each stage; run
   focused web typechecks/lint and mocked Playwright specs for Stage 5.
2. Validate Prisma schema and review the additive migration SQL without
   applying it from a test runner.
3. Obtain separate authorization to apply the migration to the dedicated
   Neon Test branch. Confirm the guarded runner positively identifies the
   exact `Test folktuk` branch and matching pooled/direct endpoint before any
   database integration run.
4. Run only the focused integration selectors through
   `apps/api/test/run-integration.cjs`. Keep the Test-scoped Neon API
   credential in the preflight process only and keep database URLs and an
   ephemeral TOTP test key in the restricted Test child environment. Never
   provide Production credentials.
5. Run the full relevant regression suites after focused checks pass. No
   Development or Production connection, migration, test, or cleanup is part
   of this plan.
6. Capture evidence: command and environment classification (without values),
   branch verification result, test counts/results, schema/migration review,
   and deployment runbook sign-off.

Ordinary CI must run unit and mocked browser tests without any database
credentials. If guarded integration is run in CI, it must be a separate
protected job using only Test-scoped secrets and the existing branch guard;
Production secrets and databases must be unreachable from that job.

## Migration boundaries

1. Create a single additive Component 6 migration after Stage 0 model review.
   Include only MFA factor/challenge/backup-code/step-up state and the
   permitted session metadata columns/indexes/constraints.
2. Reuse existing audit, notification, and rate-limit tables unless schema
   review demonstrates a specific missing requirement. If new persistence
   is necessary, justify it within the same migration and keep it logically
   scoped; do not create a parallel event or session platform.
3. Do not rewrite prior migrations or change Components 1–5 data semantics.
   Ensure user/session foreign keys and deletion behavior preserve lifecycle
   requirements.
4. Do not add secrets, generated keys, seed accounts, or production
   environment values to migration SQL.
5. Test migration application and rollback/recovery only on an explicitly
   authorized disposable/Test environment. Production rollout is a separate
   deployment approval with backup, compatibility, key-provisioning, and
   rollback plans. Tests must not run `prisma migrate` or global cleanup.

## Cross-stage security risks and mitigations

| Risk | Mitigation/evidence |
|---|---|
| TOTP key reused from JWT or lost during rotation | Dedicated key ring; strict startup validation; version/AAD tests; rehearsed, access-controlled rotation and backup procedure. |
| MFA bypass through login, password recovery, or lifecycle transitions | Create no session before MFA; preserve factors through password reset; test failed MFA leaves lifecycle state unchanged; route factor reset only through Component 4. |
| Replay or concurrent double consumption | Database uniqueness/conditional updates and row locking/transactions; race tests for TOTP counters, backup codes, and step-up identifiers. |
| Step-up confused across session/action | Signed five-minute assertion plus server-side exact scope and atomic single-use state; negative cross-session/resource/action tests. |
| Recovery reviewer privilege escalation | Preserve current grants, case-owner binding, evidence/reason recording, separation of duties, independent appeal review, and legal holds; integration tests for unauthorized combinations. |
| Sensitive metadata or secrets leak | Allow-listed sanitized device fields, keyed IP hashes, no raw UA/IP, secret-redaction tests, no browser persistence, protected audit reads. |
| Rate-limit spoofing or lockout abuse | Trust only explicitly configured proxies; per-account and per-trusted-IP limits; progressive configurable restrictions; generic responses; seven-day cleanup. |
| Test environment reaches Production | Separate credentials/key sets; exact Neon Test branch guard; reject Development/Staging/Production identities; no inherited production key fallback; no DB vars in unit/browser jobs. |
| Migration or lifecycle deletion damages unrelated data | Additive schema only, cascade review, Test-only migration verification, owner-scoped fixtures, preserve Component 4 legal holds and Components 1–5 behavior. |

## Deployment-only dependencies

These are operational prerequisites, not application implementation
substitutes:

- Provision and rotate dedicated per-environment TOTP encryption keys in the
  approved secret manager; maintain separate access boundaries and a
  documented recovery/rotation runbook.
- Configure exact trusted proxies and validate `request.ip`; do not enable
  blanket proxy trust. Configure production TLS/HSTS, secure cookie/origin
  policy, and deployment domain behavior.
- Synchronize API clocks to support the locked TOTP time window and monitor
  clock drift.
- Configure and verify the existing email webhook/provider for security
  notices; ensure delivery failures are visible.
- Establish monitoring, lockout support, key backup/recovery, recovery
  reviewer operations, and a production migration/rollback procedure.
- Keep production secrets and databases inaccessible to Development, Neon
  Test, local test runs, and ordinary CI. Production migrations require a
  separately approved deployment identity and workflow.

## Implementation-level choices (not owner-policy decisions)

The following details may be selected during authorized implementation only
if they preserve the locked requirements; none reopens an owner decision:

- Concrete Prisma model/column/index names and assertion serialization.
- TOTP/QR and user-agent parsing library selection after security,
  maintenance, and license review.
- Configurable initial progressive MFA/backup-code rate-limit values and
  thresholds, documented in configuration and tested without treating five
  attempts per minute as mandatory.
- Exact UX for fresh authentication, step-up prompts, and one-time backup
  code display.
- Exact sanitized browser/OS labels and keyed-IP purpose/key implementation.
- Whether a new security audit subtype needs a migration or fits the existing
  `AuthAuditEvent` category.

These are engineering details, not unresolved product policy. Do not add
WebAuthn/FIDO2, multiple TOTP devices, behavioral risk scoring, precise
geolocation, fingerprinting, or a separate logging/notification platform to
mandatory scope.

## Completion and approval evidence

Component 6 is ready for completion review only when:

- All locked requirements and the 15 acceptance areas in
  `COMPONENT_6_ACCOUNT_SECURITY.md` have implementation and test evidence.
- The additive schema/migration has been reviewed and exercised only in the
  authorized Test environment; no unauthorized database was touched.
- Targeted unit, guarded Neon Test integration, and browser E2E results are
  recorded, with Component 2–5 regression behavior preserved.
- TOTP key separation/versioning/rotation, test/production isolation,
  trusted-proxy settings, email delivery, clock synchronization, and
  production rollout/rollback have documented operational evidence.
- Security-event redaction, 180-day audit retention, seven-day MFA
  rate-limit cleanup, recovery retention/legal holds, concurrency, ownership,
  and cross-account isolation have explicit passing evidence.
- No review finding is silently treated as a policy change; optional
  enhancements remain outside mandatory scope.

**Current disposition:** CONDITIONAL APPROVAL — IMPLEMENTATION AND UNIT
VERIFICATION COMPLETED. Component 6 remains open for formal closure until
applicable guarded database integration verification and deployment-only
conditions are completed and reviewed. This disposition does not establish
production readiness or unconditional approval.
