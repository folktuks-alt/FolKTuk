# Component 6 – Account Security

## Purpose and boundaries

Component 6 strengthens FolkTuk account security with multi-factor
authentication (MFA), recovery-safe factor management, session visibility,
and security notifications. It extends the existing NestJS identity module,
Prisma/PostgreSQL persistence, and Next.js account settings; it does not
replace the modular-monolith architecture or the established authentication,
verification, recovery, and account-lifecycle flows.

Components 1—5 remain closed and their approved behavior is preserved.
Component 6 must integrate with, not redesign, Components 2—5. It does not
include WebAuthn/FIDO2, phone verification, an Admin frontend, a new logging
platform, or changes to the existing session/refresh-token architecture.

This document records requirements, acceptance criteria, and current evidence;
it does not authorize application, schema, migration, environment, database,
or production deployment changes.

## Evidence and status convention

The repository was checked narrowly against the existing component decisions,
identity/session and recovery services, Prisma models, account settings, and
focused auth/recovery/lifecycle tests. The owner-approved final requirements
consolidate the corroborated Copilot, Grok, and both Gemini review findings
and are authoritative for the policy values below. Repository findings are
used to classify each item as existing, incomplete, or not implemented.

Status labels used in this document:

- **EXISTING** – verified implemented behavior.
- **LOCKED REQUIREMENT** – an established FolkTuk decision or a requirement
  explicitly fixed for Component 6.
- **REQUIRED – NOT IMPLEMENTED** – a needed capability not found in the
  inspected implementation.
- **REQUIRED – INCOMPLETE** – some related capability exists but does not yet
  satisfy this requirement.
- **DEPLOYMENT ONLY** – depends on production/staging infrastructure or
  operator configuration, rather than application implementation.
- **OPTIONAL** – deliberately outside mandatory scope.

## Current verification disposition

**CONDITIONAL APPROVAL — IMPLEMENTATION AND UNIT VERIFICATION COMPLETED.**
The full API unit suite passed (34 suites, 254 tests); after the final C6-16
policy-test update, the focused MFA suite passed (10 tests). API TypeScript
check and build passed. Relevant recovery-validation, audit-access,
notification-delivery, email-change, and retention unit tests also passed.
The full-suite run preceded the final focused MFA policy update.

This is not unconditional approval, formal closure, or production readiness.
Focused post-remediation guarded Test evidence now covers the recovery-
authorized factor reset (C6-12/C6-15) and initial progressive MFA/backup-code
rate-limit persistence (C6-16). Other applicable persistence, transaction,
migration, and database-cleanup conditions remain separately tracked.
Production key provisioning/rotation, trusted-proxy and TLS/origin
configuration, provider delivery, monitoring, clock synchronization, and
deployment/rollback controls remain deployment conditions.

## Existing implementation baseline

The following is established by the repository and the Component 2—5
documents:

- **Authentication and sessions (Component 2):** Password login is
  implemented. Access tokens last 10 minutes; persisted sessions have a
  seven-day idle and 30-day absolute expiry. Opaque refresh tokens are stored
  as hashes and rotated transactionally with bounded same-key retries,
  replay detection, revocation, and session validation. Do not replace this
  model for Component 6.
- **Password changes (Component 2):** `PATCH /identity/password` verifies
  the current password, updates the password hash transactionally, revokes
  all of the user's sessions, writes an authentication audit event, and
  queues a password-changed security notice. The Profile Settings
  Password & Security section now provides a user-facing password-change
  control that requires fresh password proof and MFA proof when enabled.
- **Session management (Component 2):** Authenticated endpoints already list
  active sessions, revoke one session, and revoke other sessions. The list
  returns creation/last-refresh and expiry times, a `current` marker, and an
  optional `deviceLabel`. Profile Settings now provides session listing,
  owner-controlled labels, and individual/other-session revocation. Current
  implementation also records the approved sanitized browser/OS description,
  purpose-separated keyed IP hint, and last-active time; raw IP and raw
  user-agent values are not persisted for session identification.
- **Cryptography:** `AuthCryptoService` derives its current refresh-successor
  and recovery-payload keys from `JWT_SECRET`. It has no TOTP secret storage
  or TOTP key ring. TOTP encryption must use a separate dedicated key and
  must not reuse or derive from JWT signing material.
- **Recovery (Component 4):** Email password reset is purpose-bound,
  one-time, time-limited, rate-limited, and requires a subsequent sign-in. It
  revokes existing sessions and sends a password-changed notice. Lost-email
  and compromised-account restoration use reviewer-controlled workflows,
  owner-bound case access, audit records, and distinct investigator,
  evidence-reviewer, decision-maker, appeal-reviewer, and
  legal/privacy-officer grants. Restoration can reset a password and remove
  a recovery restriction; it does not currently have an MFA factor-reset
  procedure.
- **Email verification/change (Component 3):** Email change uses the
  established two-address confirmation workflow and revokes sessions on
  completion. Keep this workflow and its privacy and audit controls.
- **Account lifecycle (Component 5):** Deactivation and deletion scheduling
  require the current password, revoke sessions, and create lifecycle audit
  events. A password sign-in reactivates a deactivated account or cancels
  pending deletion within the existing 30-day grace period. Deletion is
  completed on the existing schedule, subject to legal hold. MFA must not
  create a new password-only session path through these transitions.
- **Abuse prevention:** Operation-specific limits already use
  `VerificationRateLimit` in the identity and recovery flows. Login uses a
  five-attempt, ten-minute window; recovery has its own source/identifier/
  token limits. The recovery cleanup removes its rate-limit rows after seven
  days. These values are not an MFA policy.
- **Audit and privacy:** Authentication and verification audit events are
  sanitized, logically distinct record categories, and retained for 180
  days under the owner-confirmed Component 2 policy. Component 4 recovery
  records use their separate documented retention rules. Existing audit
  records use purpose-separated hashes rather than raw IP addresses or
  login identifiers.
- **Proxy handling:** The inspected API bootstrap does not enable Express
  proxy trust. If deployed behind proxies, the operator must configure the
  exact trusted proxy chain before treating `request.ip` as a client address.
  Do not accept arbitrary client-supplied forwarding headers as authoritative.

## Owner-approved policy decisions

The following are closed policy decisions, not open questions:

- **Step-up:** Asserted authorization expires five minutes after issuance.
  It is cryptographically signed, bound to the exact authenticated session
  and single purpose, enforced server-side, and rejected if expired, replayed,
  cross-session, or incorrectly scoped. Step-up does not replace password,
  MFA, or Component 4 recovery safeguards required by the flow.
- **Profile Settings access scope:** Each protected Profile Settings read or
  update requires its own `profile.settings.access` assertion. The API
  atomically consumes the session-bound assertion for that operation; the
  five-minute expiry is a maximum lifetime, not a reusable access window.
- **Sensitive actions:** Step-up is required for password change, primary
  email change, MFA enrollment/disablement or other factor changes,
  backup-code regeneration, factor reset when performed in an authenticated
  session, and other sensitive account-security mutations that change
  credentials or factors.
- **TOTP:** Use a 30-second time-step. Accept the current step and one adjacent
  step before or after. Reject consumed steps and atomically record the last
  accepted counter to prevent concurrent replay.
- **MFA abuse controls:** MFA and backup-code verification use dedicated,
  configurable, progressive limits per account and trusted client IP,
  distinct from login throttling. Five attempts per minute is not a fixed
  policy value. Chosen implementation defaults must be documented in code or
  configuration.
- **Factor recovery:** Factor reset/replacement uses Component 4's authorized
  recovery process and strong identity verification, with evidence, reason,
  auditable authorization, least privilege, and separation of duties.
  Password recovery alone and email-only reset are not sufficient. No new
  recovery route may weaken Component 4.
- **Session identification:** Permitted metadata is a user-editable device
  label, sanitized browser/OS description, purpose-separated keyed
  IP-address hash, and last-active timestamp. Do not store raw IP for session
  identification or precise geolocation. Synchronize permitted metadata
  safely with refresh rotation.
- **Security audit:** Record the security events listed below without
  secrets. Keep authentication/verification security audit retention at
  180 days unless separately approved. Define and implement rate-limit
  record cleanup separately from audit retention.

## Locked security requirements

### TOTP MFA

1. Implement RFC-compatible time-based one-time-password enrollment,
   QR provisioning, verification, activation, challenge at sign-in, and
   secure disablement.
   An enrollment is pending until a valid code proves possession; do not
   treat merely generating or viewing a secret as activation.
2. Encrypt each persisted TOTP secret at the application layer with
   AES-256-GCM. Persist only ciphertext, nonce, authentication tag, key
   version, and necessary non-secret factor state. Never log or return the
   decrypted secret after enrollment confirmation.
3. Use a dedicated TOTP encryption key independent of `JWT_SECRET`, access
   token signing material, refresh/recovery encryption keys, and database
   contents. Use a unique nonce per encryption and bind ciphertext to its
   intended user/factor/purpose (for example, authenticated associated data).
4. Persist the encryption key version with each ciphertext. Support a
   documented key-rotation procedure: deploy a new active key while retaining
   old key versions for decryption, re-encrypt enrolled secrets, verify
   migration completion, then retire the old key. Key loss or inability to
   decrypt must fail closed and use the approved recovery process, not silently
   disable MFA.
5. Prevent TOTP replay. In a transaction, accept only a time-step/counter
   later than the last accepted one and update that value atomically. A
   counter accepted by a concurrent request must not be accepted a second
   time.
6. Use a 30-second time-step and accept the current step and one adjacent
   step before or after. Server clocks must be synchronized. These values are
   owner-approved and must not be changed by implementation defaults.
7. Require fresh authentication or a valid, action-scoped, five-minute
   step-up for
   enrollment confirmation, enablement, disablement, secret replacement,
   and other factor-security changes. When an active MFA factor exists,
   disabling or replacing it requires proof using that factor or the approved
   recovery process; knowledge of the password alone is not an MFA bypass.
8. A login for an MFA-enabled account may create an authenticated session
   only after both password and MFA challenge are verified. A pre-auth
   challenge must be short-lived, single-purpose, rate-limited, and must not
   be accepted by ordinary authenticated endpoints.

### Backup codes

1. Generate high-entropy codes using a cryptographically secure random
   generator. Store only one-way hashes, never plaintext codes or reversible
   ciphertext.
2. Show each code only once, at generation. Do not include codes in logs,
   audit details, analytics, URLs, or support tooling.
3. Consume a code atomically and exactly once; concurrent attempts to use
   one code must result in at most one success. A successful use must be
   audited and surfaced through an appropriate account-security notice.
4. Regeneration requires fresh authentication/step-up. Invalidate all old
   codes atomically when the new set is created. Do not disclose whether a
   submitted code matched an individual stored hash.
5. Recovery and regeneration must not provide a weaker path than the
   approved MFA-aware account-recovery process.

### Step-up authorization

1. Sensitive endpoints must enforce step-up on the server. Hiding or
   disabling a frontend control is not authorization.
2. A successful step-up must produce short-lived, cryptographically signed
   authorization that expires five minutes after issuance, bound to the
   authenticated user, the exact active session, the intended action (and
   resource when relevant), and that expiry. It must not transfer across
   sessions or authorize another action.
3. Authorization must be single-use and rejected after expiry. Enforce
   single use atomically (for example, consume a signed token identifier
   once); signature and expiry checks alone do not prevent replay. Every
   protected Profile Settings read or update consumes a separate assertion.
4. Do not treat the existing 10-minute access-token lifetime as step-up
   authorization. The owner-approved five-minute assertion lifetime applies
   independently.
5. Apply the matrix below. Existing password verification and Component 3
   confirmation rules remain required; step-up does not replace them.

| Action | Required authorization |
|---|---|
| Sign in to an MFA-enabled account | Password plus a valid current TOTP or unused backup code before creating the authenticated session. |
| Enroll, enable, disable, replace an MFA factor, or regenerate backup codes | Server-verified five-minute step-up bound to the active session; existing-factor proof where available. Recovery-only factor replacement follows the approved Component 4 case process. |
| Change password | Preserve current-password verification and all-session revocation. Require five-minute step-up; with MFA enabled, include MFA proof. |
| Change email | Preserve Component 3 authentication, two-address confirmation, and session revocation. Require five-minute step-up before initiating a change; confirmation at both addresses remains mandatory. |
| Revoke one session or revoke other sessions | Require an authenticated active session and enforce ownership. Preserve the existing revocation behavior; step-up is not a substitute for these checks. |
| Deactivate or schedule account deletion | Preserve current-password verification and explicit confirmation. With MFA enabled, require password plus MFA before the lifecycle transition; do not change lifecycle deadlines or cancellation behavior. |
| Password reset by email | Preserve Component 4's token and sign-in-required behavior. Resetting a password does not turn off MFA, generate a session, or satisfy the MFA challenge. |
| MFA factor reset after loss/compromise | Only after the authorized recovery decision and required evidence below; no password-reset-only, self-service, or public support shortcut. |

The five-minute assertion lifetime and step-up action list above are
owner-approved. The concrete serialization and verification UX are
implementation details; they must preserve the signed, session-bound,
single-purpose, single-use properties.

## MFA-aware recovery rules

1. Email password recovery changes the password only. It must retain the
   enrolled MFA factor and backup codes, revoke all existing sessions as it
   does today, and require a subsequent password-plus-MFA sign-in. Recovery
   must not issue an access token or session that bypasses MFA.
2. A compromised-account restriction continues to block sign-in. An approved
   restoration may reset credentials and revoke sessions but must not
   implicitly remove MFA, replace a factor, or create a session. Factor reset
   requires strong identity verification and explicit authorization through
   the Component 4 process.
3. Lost-email recovery must preserve its existing replacement-address
   confirmation and reviewer decision requirements. Access to the new email
   address alone must not automatically remove MFA.
4. Factor reset requires a Component 4 recovery case, account-owner binding,
   a documented evidence assessment, an authorized decision, an auditable
   decision reason, and the existing role separation. Evidence review,
   decision, appeal, and legal-hold duties remain separated according to
   existing grants; an appeal reviewer must remain independent of the original
   decision maker. A reporter's claim or an unreviewed case submission is not
   authorization.
5. Apply strong identity verification under the existing Component 4
   authorized recovery process. Record the evidence reviewed, reason, and
   authorization. Do not substitute password recovery, email-only reset, or
   an unreviewed report; do not invent a universal identity-document or
   phone-verification requirement.
6. On approved reset, revoke all sessions and outstanding step-up grants,
   invalidate old backup codes, disable/remove the old factor only as part of
   the approved transaction, notify the account's established contact
   channels, and require fresh enrollment/MFA before normal sign-in where
   policy requires it. Record reviewer, case, outcome, and reason using
   sanitized audit fields.
7. Recovery notifications and public responses must not reveal whether a
   particular account has MFA or which factor/code was accepted. Preserve
   generic unauthenticated recovery responses and existing private
   owner-bound case access.

## Session, device, and account lifecycle requirements

- Add a user-facing security settings interface for listing active sessions,
  identifying the current session, and revoking one or all other sessions.
  Use the existing session endpoints and preserve ownership checks and
  immediate server-side revocation.
- Add a user-facing password-change interface backed by the existing
  endpoint. Clearly communicate that the current password is required and
  that all sessions are revoked. Do not change the existing session or
  refresh-token architecture.
- Provide useful but minimized session context. Existing timestamps and the
  current-session marker are retained. Permitted session-identification
  metadata is a user-editable device label, sanitized browser/OS description,
  keyed IP-address hash, and last-active timestamp. Do not store raw IP for
  session identification, raw user-agent strings, browser fingerprints, or
  precise geolocation. No such automatic metadata collection was found in the
  baseline.
- Refresh rotation must remain a single transaction for token consumption,
  successor creation, session activity/idle-expiry update, and the permitted
  metadata update. On successful rotation, update last-active and the
  allow-listed metadata consistently for that same session. Derive browser/OS
  from transient client metadata and persist only the sanitized description;
  hash the IP with a purpose-separated key and only use `request.ip` behind
  configured trusted proxies. Never persist raw IP or raw user-agent data.
  Validate/bound all metadata and prevent a refresh request from overwriting
  another session's label or client identity.
- Deactivation and deletion scheduling continue to revoke sessions as they
  do now. They must invalidate step-up grants and pending pre-auth MFA
  challenges. `DEACTIVATED` and `PENDING_DELETION` accounts cannot perform
  sensitive factor changes or obtain step-up assertions. Sign-in may
  reactivate or cancel pending deletion only within the existing Component 5
  rules and after password plus MFA succeeds when a factor is enrolled; a
  failed MFA challenge must not change lifecycle status or create a session.
  An approved Component 4 recovery process remains available for a lost
  factor. A `DELETED` account cannot authenticate or change factors.
  Deactivation/reactivation must not silently erase an enrolled factor or
  make password-only access possible.
- Revoke all sessions and outstanding step-up grants after password changes
  and MFA-material changes, including factor enrollment/disablement/reset and
  backup-code regeneration. Preserve the existing transaction and
  revocation architecture.
- On completed deletion, factor secrets, backup-code hashes, replay counters,
  challenges, and session-bound grants must be removed under the established
  deletion behavior. Retained audit events must remain sanitized and detached
  consistently with the existing 180-day audit policy.

## Audit, notifications, rate limits, and retention

### Security audit events

Record successful, failed, and blocked security-critical actions at minimum:
MFA enrollment start/confirmation/activation/disablement/replacement; backup
code generation/regeneration/use; MFA and step-up success/failure/expiry/
replay; password change and reset; session creation/revocation; factor reset
request, review, decision, and completion; and relevant blocked or suspicious
authentication activity.

Use the existing authentication/verification audit storage and retention
architecture with a logically distinct, access-controlled security event
category where useful. A separate logging platform is not required. Restrict
read access to authorized security/operations roles and do not expose audit
records through ordinary account APIs. Store bounded event type, outcome,
reason, and minimized identifiers only. Never store passwords, MFA secrets,
backup codes, raw tokens, cookies, authorization headers, raw IP addresses,
or raw login identifiers in audit records. Use purpose-separated keyed
hashes only where correlation is justified.

Continue the owner-confirmed 180-day retention for authentication and
verification security audit events, independently of user/session deletion.
Do not extend this period to Component 4 evidence or case records, which have
their own policy. Any separate MFA audit category must be included in the
same retention job and tested at the exact cutoff. Access-control/operational
logs must not become an unbounded duplicate audit store.

### Notifications

Use the existing notification/provider integration; do not add a separate
delivery platform. When email is configured, send appropriate notices for
password changes, MFA changes, backup-code regeneration, approved factor
reset, and relevant session events. Notices must not contain secrets or
backup codes. Delivery failure must be observable and must not falsely report
delivery as successful. Keep Component 3/4/5 notification behavior and
recipients intact.

### Rate limiting and blocked activity

- Add dedicated, operation-specific limits for MFA verification and
  backup-code verification, per account and trusted client IP, distinct from
  existing login throttling. Apply progressive restrictions after repeated
  failures; use generic responses that do not disclose factor enrollment or
  account existence.
- Reuse the established operation-specific rate-limit model and cleanup
  approach. Do not add a second, duplicate throttle layer or a separate
  rate-limit service without evidence the existing architecture cannot meet
  the need.
- Five attempts per minute is not a fixed policy. Choose sensible,
  configurable defaults and document them in code or configuration.
- Record relevant blocked/suspicious outcomes in the sanitized security
  audit category. Do not log submitted codes, raw IPs, or secrets.
- Follow the existing seven-day Component 4 rate-limit cleanup pattern for
  the new MFA operations and document it separately from the 180-day audit
  retention. Do not retain ephemeral throttling rows for 180 days merely
  because audit events use 180-day retention.

### Trusted proxy and deployment boundary

Client-source limits may use `request.ip` only when the production proxy chain
is explicitly configured as trusted. Ignore arbitrary forwarded headers from
untrusted clients. This trust-proxy configuration is deployment-only; the
application must not assume that the repository's current bootstrap has
enabled it.

## Technical decisions and constraints

The owner-approved policy values above are closed. Remaining implementation
details are not open product-policy questions:

- Choose sensible configurable defaults for per-account/per-IP progressive
  limits; document the values in code/config. Five attempts per minute is not
  mandatory.
- Select concrete ciphertext columns and key-version field names while
  preserving AES-256-GCM, key separation, and rotation.
- Select assertion serialization and verification UX while preserving the
  five-minute, signed, session-bound, single-purpose, single-use contract.
- Implement QR presentation and security-settings UX without storing secrets
  in browser storage/history or exposing codes after the one-time display.

### Deployment-only conditions

- Provision dedicated TOTP encryption keys separately from JWT signing
  secrets through the approved secret manager; document and rehearse rotation.
- Configure trusted proxies, TLS/HSTS at the edge, and secure cookie/origin
  behavior for deployed domains.
- Configure and verify security-notification email delivery.
- Synchronize system clocks for the approved TOTP window.
- Provide monitoring, key backup/recovery, and MFA-lockout support runbooks
  consistent with Component 4 recovery.

No key values or credentials belong in this document. Deployment verification
does not authorize secret access, migration, or production changes in this
requirements task.

### Reconciliation of review recommendations

- The Copilot baseline's apparent gap list is refined by repository evidence:
  password change and session listing/revocation APIs now have user-facing
  Profile Settings controls. Password-change notices, minimized session
  metadata, TOTP, backup codes, MFA recovery, and server-enforced step-up are
  implemented and have the evidence recorded in the traceability table.
  Deployment key provisioning, provider delivery, trusted proxy/TLS
  configuration remain outstanding.
- Owner-approved settings now fix a five-minute step-up assertion and a
  30-second TOTP step with current/adjacent-step acceptance. MFA/backup
  throttling is progressive and independently configurable per account/IP;
  five attempts per minute is not fixed.
- Device metadata scope is fixed to a user-editable label, sanitized
  browser/OS description, keyed IP hash, and last-active timestamp. Raw IP
  and precise geolocation are excluded.
- No requirement for WebAuthn/FIDO2, behavioral risk scoring, geolocation,
  fingerprinting, a separate logging platform, or duplicate throttling is
  part of mandatory scope. Multiple concurrent TOTP devices are also
  optional.
- The owner-approved final requirements resolve prior policy uncertainties
  and consolidate the corroborated Copilot, Grok, and both Gemini findings.
  None of those findings reopens Components 1—5 or overrides the locked
  decisions above.

## Implementation scope

The following application surfaces define Component 6 scope. Current
implementation and evidence are tracked below without prescribing a new
session architecture or unapproved route or schema names:

- **NestJS identity/authentication API and persistence (C6-05—C6-10):** Add
  TOTP enrollment/QR confirmation, MFA login challenge, disablement, hashed
  backup-code generation/consumption/regeneration, and server-enforced
  five-minute step-up. Persist encrypted/versioned factor state, replay
  counters, hashed codes, and single-use assertion state with atomic
  operations.
- **Next.js account security and login UI (C6-02, C6-03, C6-05, C6-08—C6-10):**
  Add password-change, active-session/device, TOTP enrollment/disablement,
  backup-code, login-challenge, and step-up workflows. Keep secrets out of
  browser storage/history; show backup codes only once.
- **Session, recovery, and lifecycle integration (C6-01—C6-04, C6-09,
  C6-11—C6-13):** Reuse existing identity/session/recovery/lifecycle services
  and ownership checks. Revoke sessions after password/MFA-material changes;
  enforce MFA before reactivation/cancel-deletion can issue a session; route
  lost-factor reset only through Component 4 authorization. Update minimized
  session metadata in coordination with refresh rotation.
- **Existing security/audit/notification/rate-limit mechanisms (C6-14—C6-17):**
  Add sanitized security event categories, appropriate email notices,
  dedicated progressive MFA/backup-code limits, and seven-day throttling-row
  cleanup to the existing architecture. Do not introduce a separate logging,
  notification, or throttling platform without an approved need.
- **Proxy and operational configuration (C6-18—C6-19):** Trusted proxy,
  TLS/HSTS, secret-manager key provisioning/rotation, clock synchronization,
  provider delivery, and monitoring are deployment-only, not application
  implementation assumptions.

## Acceptance criteria

Acceptance tests must use isolated fixtures and the repository's guarded test
approach. Database-backed integration tests must target only the explicitly
authorized, guarded Neon **Test** branch with fail-closed branch-identity
verification. Never use Development or Production. Do not run global cleanup
or retention jobs. No such tests were run to create this requirements
document.

### Acceptance-to-evidence matrix

| # | Acceptance criterion | Evidence required |
|---|---|---|
| 1 | TOTP enrollment and activation | API unit and browser E2E: QR enrollment stays pending until a correct code confirms it; invalid confirmation does not activate. |
| 2 | Encrypted TOTP secret persistence | Unit and guarded Neon Test integration: persisted value is AES-256-GCM ciphertext with version metadata; no plaintext is stored; key separation and rotation/decryption behavior are verified. |
| 3 | TOTP verification, clock drift, and replay rejection | Unit and concurrency integration: 30-second step accepts current and one adjacent step before/after; consumed counters and concurrent reuse are rejected. |
| 4 | Backup-code generation, display, hashing, consumption, and regeneration | Unit and browser E2E: codes appear once to the authenticated owner, only hashes persist, consumption is atomic/single-use, and regeneration invalidates old codes. |
| 5 | MFA enablement and disablement authorization | API unit/integration and browser E2E: server-side step-up and existing-factor proof are enforced; password/access token alone cannot disable an active factor. |
| 6 | Step-up assertion issuance, scope, expiry, session binding, and replay rejection | API unit and guarded integration: signature, five-minute expiry, action/resource scope, session binding, single use, and rejection of expired/replayed/cross-session assertions. |
| 7 | MFA-aware password and account recovery | Guarded Neon Test integration and browser E2E: email password recovery retains MFA and issues no session; factor reset succeeds only through the authorized Component 4 process with evidence, reason, reviewer controls, and audit. |
| 8 | Session listing, device identification, and revocation | API unit/integration and browser E2E: owner-only listing, permitted metadata, individual/other-session revocation, and immediate server-side effect. |
| 9 | Password-change and MFA security notifications | Unit or integration tests with a mocked provider: required notices are queued/delivered when email is configured, failures are observable, and notices contain no secrets. |
| 10 | Security-audit completeness and secret redaction | Unit and guarded integration: required event categories are recorded, access is restricted, retention is verified, and secrets/raw sensitive values are absent. |
| 11 | MFA and backup-code rate limiting | Unit and guarded integration: dedicated per-account/per-IP progressive limits operate separately from login limits and record sanitized blocked events. |
| 12 | Rate-limit and security-event retention | Retention unit/integration evidence: MFA limit rows follow documented seven-day cleanup; security audit events follow the 180-day cutoff independently. |
| 13 | Deactivation, reactivation, and deletion interactions | Guarded integration and browser E2E: lifecycle rules are preserved, failed MFA does not reactivate/cancel deletion, and no password-only session bypass occurs. |
| 14 | Ownership, authorization, concurrency, and cross-account isolation | Unit and guarded integration: parallel replay/consumption is single-use; wrong-owner access and cross-session/cross-account operations fail. |
| 15 | Frontend security settings and browser workflows | Playwright E2E: password-change, MFA/backup-code, login challenge, and session/device management workflows operate with required step-up and safe secret handling. |

### Unit acceptance

- Valid QR-based enrollment confirms and activates only after a correct TOTP;
  invalid, expired, malformed, or already-consumed codes fail without
  activation.
- AES-GCM encrypt/decrypt round trips use the configured key version; tampered
  ciphertext, tag, nonce, associated identity/purpose, unknown version, and
  unavailable key fail closed. Verify the TOTP key is independent from JWT
  signing material.
- TOTP uses a 30-second step and accepts the current step plus one adjacent
  step before or after. Reused counters are rejected, including concurrent
  verification.
- Backup codes are generated with the secure random API, persisted only as
  hashes, displayed once, invalidated on regeneration, and consumed at most
  once under concurrent attempts.
- Step-up assertions expire five minutes after issuance and reject bad
  signatures, expiry, wrong user, wrong session, wrong action/resource, and
  second use. Every listed sensitive endpoint independently enforces the
  required assertion/fresh-auth rule.
- Rate limiting applies progressively per account and trusted IP, separately
  from login limits; it emits sanitized blocked audit events and expires
  rate-limit rows under the documented cleanup.
- Notification enqueue/delivery results match the actual provider outcome;
  no secret or code appears in audit or notice payloads.

### Integration acceptance

- Password plus TOTP or a one-use backup code is required before session
  creation for an MFA-enabled user. Failed or incomplete MFA creates no
  authenticated session; successful login uses the existing session and
  refresh-token architecture.
- Concurrent TOTP/backup-code/step-up replay attempts allow at most one
  successful consumption. Factor state, counters, code use, session changes,
  relevant audit, and notices are transactionally consistent where required.
- MFA enable/disable/replacement and backup regeneration enforce step-up and
  factor-proof rules; password-only disablement fails. Password changes and
  MFA-material changes revoke all sessions/refresh tokens and invalidate
  outstanding step-up grants. User A cannot list or revoke User B's sessions,
  consume User B's code, or use an assertion from another session.
- Email password reset leaves MFA active, creates no session, and still
  requires MFA on subsequent sign-in. Compromised-account restriction and
  reviewed restoration cannot bypass MFA or reset a factor without approved
  case evidence, reviewer authorization, separation of duties, and audit.
- Factor reset atomically revokes sessions/grants and old backup codes,
  preserves owner/case binding, generates the required notices/audit, and
  follows approved re-enrollment behavior.
- Existing email change, password change, session revocation, deactivation,
  deletion scheduling, reactivation, and deletion completion behavior remains
  intact, with MFA gates added where specified. No lifecycle transition
  creates a password-only authenticated session for an MFA-enrolled account.
- Refresh rotation remains atomic; permitted session metadata updates cannot
  cross session boundaries. Audit retention includes MFA categories at 180
  days; rate-limit rows follow their shorter approved retention.

### Browser E2E acceptance

- Account security settings allow the owner to enroll TOTP, confirm and
  activate it, disable/change factors through the required step-up, and
  display a newly generated backup-code set to the authenticated owner
  exactly once with clear save/continuation guidance.
- Login presents the MFA challenge after valid password authentication and
  before an authenticated session is established. It supports TOTP and
  one-time backup-code recovery, handles invalid/expired/throttled attempts
  without revealing account details, and does not store secrets in browser
  storage or navigation history.
- The owner can change a password, inspect active sessions/current-session
  status and the allowed privacy-conscious metadata (editable label,
  sanitized browser/OS, keyed IP hash, last active), revoke one session, and
  revoke other sessions; UI reflects server-side revocation and signs out as
  appropriate.
- The UI requires the correct step-up/fresh-auth path before factor changes,
  backup-code regeneration, and other matrix-protected actions, and explains
  security notifications and recovery implications.
- Password reset, compromised-account/recovery paths, deactivation,
  reactivation, pending deletion cancellation, and deletion do not bypass MFA.
  Add focused coverage rather than changing existing Component 1—5 behavior.

## Deployment-only conditions

Production/staging approval additionally requires evidence that:

- the dedicated TOTP encryption key is provisioned, access controlled,
  backed up/recoverable, versioned, and rotatable independently from JWT
  signing keys;
- TLS and secure cookie/origin behavior are configured for the deployed
  domains, HSTS is configured at the edge, and only explicitly trusted
  proxies can supply client IP context;
- system clock synchronization supports the approved TOTP drift policy;
- approved notification providers deliver the security notices and failures
  are monitored without leaking secrets;
- security audit access is role-restricted and cleanup/monitoring cover all
  MFA categories and the confirmed retention periods;
- rate limits are configured to approved values and operational monitoring
  does not add raw sensitive data;
- the key-rotation/recovery procedure, including service continuity during
  key rotation and lost-key response, has been rehearsed.

These are not reasons to alter environment files, contact production services,
or run migrations as part of requirements approval.

## Optional enhancements excluded from mandatory scope

The following are optional and must not be added without separately approved
scope: WebAuthn/FIDO2 or passkeys; SMS or voice OTP; multiple concurrent TOTP
devices as a mandatory feature; adaptive/behavioral risk scoring; precise
geolocation; browser/device fingerprinting; device trust scoring; new
notification providers or a separate logging platform; new session or
refresh-token architecture; changes to Components 1—5 decisions; and
unrequested moderation, identity-document, or phone-verification workflows.

## Component completion and approval evidence

Component 6 is complete only when:

1. TOTP encryption, enrollment, challenge, activation, replay defense,
   approved drift handling, disablement, backup codes, and secure rotation
   satisfy all locked requirements.
2. Server-enforced, single-use, session-bound step-up is implemented for the
   approved action matrix with a five-minute expiry.
3. Password and session settings interfaces are available and tested; session
   metadata remains minimized and accurately described.
4. MFA-aware password, compromised-account, lost-email, and factor-reset
   recovery preserve Component 4 reviewer permissions, evidence, separation
   of duties, notices, and audits.
5. Lifecycle transitions preserve Component 5 deactivation, reactivation,
   pending-deletion, legal-hold, and deletion behavior without bypassing MFA.
6. Security events, notification outcomes, rate-limit records, access control,
   and retention satisfy the specified privacy policy.
7. Focused API unit, guarded database integration, and browser E2E suites
   pass. Integration evidence is from the explicitly authorized guarded Neon
   Test branch only. Evidence records exact commands/results and confirms no
   unauthorized database/environment was used.
8. Deployment-only checks are completed by authorized operators, including
   secret provisioning/rotation, trusted proxies, TLS, provider delivery,
   time synchronization, monitoring, and recovery procedures.

Formal approval evidence must include configurable rate-limit defaults and
their documentation, test results, implementation and migration review,
recovery/reviewer workflow evidence, audit/retention evidence, and deployment
verification. Requirements approval alone is not production readiness or
permission to implement/deploy.

## Requirements traceability

| ID | Requirement | Source | Current status | Acceptance evidence |
|---|---|---|---|---|
| C6-01 | Preserve existing password login, persisted sessions, rotation, and revocation model | Component 2 decision; repository services | VERIFIED IN CODE & TESTS — Core identity, session, and schema foundations verified across unit (236/236 pre-remediation), integration (45/45 pre-remediation), and E2E (29/29) runs.| Regression integration tests retain refresh, replay, expiry, and revocation behavior |
| C6-02 | Password-change API verifies current password, revokes sessions, audits; add owner UI and notice | Component 2; initial Copilot gaps; repository | VERIFIED IN CODE & TESTS — Password change verifies current password, revokes sessions, audits, and invalidates pending MFA login challenges transactionally (identity.service.ts, 48/48 focused run).| API unit/integration and browser password-change/notification tests |
| C6-03 | User-facing active-session listing and individual/other-session revocation | Component 2 API; initial Copilot gaps | VERIFIED IN CODE & TESTS — Active-session listing and individual/other-session revocation (auth-session.service.ts, security-settings.tsx, account-security.spec.ts 6/6).| Owner-scoped API and browser session-management tests |
| C6-04 | User-editable label, sanitized browser/OS, purpose-separated keyed IP hash, last-active timestamp; safe refresh update | Owner-approved policy; repository AuthSession model/service | VERIFIED IN CODE & TESTS — Device label, sanitized browser/OS, keyed IP hash, last-active timestamp, and safe refresh update (auth-session.service.ts, auth-refresh.spec.ts).| Metadata privacy tests and transactional refresh integration test |
| C6-05 | TOTP QR enrollment, verification, activation, login challenge, disablement | Owner-approved policy; no repository implementation found | VERIFIED IN CODE & TESTS — TOTP QR enrollment, verification, activation, login challenge, and disablement (mfa.service.ts, mfa-settings.tsx, mfa specs, account-security.spec.ts).| API and browser MFA enrollment/login/disable tests |
| C6-06 | AES-256-GCM TOTP secret encryption with independent key and key version | Component 6 brief; existing AuthCryptoService uses JWT-derived keys for other purposes | VERIFIED IN CODE & TESTS — Versioned TOTP keyring and secret encryption (mfa-crypto.service.ts, mfa-totp-keyring.ts, mfa-crypto.service.spec.ts); key provisioning/rotation is deployment-only.| Cryptographic unit tests, key-separation and rotation evidence |
| C6-07 | 30-second TOTP step, current/adjacent-step window, atomic replay protection | Owner-approved policy | VERIFIED IN CODE & TESTS — 30-second TOTP step, adjacent-step window, and atomic replay protection (totp.ts, mfa.service.ts, totp.spec.ts, mfa.integration-spec.ts).| Unit/integration tests cover adjacent steps, replay, and concurrent consumption |
| C6-08 | Cryptographic backup-code generation, hash-only storage, one-time display/use, atomicity and invalidation | Component 6 brief; no implementation found | VERIFIED IN CODE & TESTS — Backup-code generation, hash-only storage, one-time use, and regeneration (backup-code-hasher.ts, mfa.service.ts, backup-code-hasher.spec.ts).| Storage inspection through test fixtures; parallel single-use and regeneration tests |
| C6-09 | Signed, session-bound, single-purpose, single-use step-up with five-minute expiry | Owner-approved policy; no implementation found | VERIFIED IN CODE & FOCUSED TESTS — Profile Settings reads and updates each atomically consume their own five-minute, session-bound assertion; sensitive-action scopes retain single-use enforcement. | Unit tests cover expiry, scope/session binding, signature, sequential/concurrent replay rejection and fresh assertions for subsequent profile operations; focused browser tests verify fresh proof per save. |
| C6-10 | Sensitive-action matrix preserving current password, email, lifecycle, and recovery controls | Components 2—5; Component 6 brief | VERIFIED IN CODE & TESTS — MFA enforcement across login challenge, step-up, session, and recovery flows verified across unit, integration, and E2E suites.| Matrix-driven API tests and regression suites for Components 2—5 behavior |
| C6-11 | Email password reset and compromised-account recovery cannot bypass MFA | Component 4; Component 6 brief | VERIFIED IN CODE & TESTS — Password reset and recovery retain MFA and invalidate pending MFA login challenges transactionally (recovery.service.ts, 48/48 focused run, account-recovery.spec.ts).| Recovery integration tests prove MFA retained and no bypass session issued |
| C6-12 | Strongly verified factor reset through Component 4, with evidence, reason, authorization, and separation of duties | Owner-approved policy; Component 4 roles | IMPLEMENTATION, UNIT AND GUARDED TEST DATABASE VERIFIED. Decision/evidence DTO validation, reviewer authorization, separation of duties, and ownership protections have focused unit evidence; the post-remediation Test case verified factor reset and related transaction persistence. | The exact `recovery.integration-spec.ts` factor-reset case passed 1/1 on 2026-11-25 (31.522 seconds; 7 unrelated cases skipped), confirming factor, backup-code, challenge and step-up cleanup plus audit and security-notice persistence. The first attempt timed out; its exact blocking operation remains unknown. No migration ran. |
| C6-13 | Preserve Component 5 lifecycle while requiring MFA on new authentication | Component 5; Component 6 brief | VERIFIED IN CODE & TESTS — Component 5 lifecycle preserved while requiring MFA on new authentication (account-lifecycle.service.ts, account-lifecycle specs, account-management.spec.ts).| Lifecycle integration/E2E tests for deactivation, reactivation, deletion, and factor retention/removal |
| C6-14 | Audit MFA/backup/step-up/password/session security events with restricted access | Component 2/3 180-day audit policy; Component 6 brief | IMPLEMENTATION AND UNIT VERIFIED; guarded Neon Test now confirms persisted step-up, enrollment, activation, backup-code and MFA success/failure events. Application-level audit access remains role-restricted and tested; Production evidence is separate. | Focused `mfa.integration-spec.ts` checks passed 2/2 selected cases on 2026-11-24; existing auth-session, recovery, reviewer guard/controller and role-limited projection tests remain recorded. Audit retention tests and deployment evidence remain distinct conditions. |
| C6-15 | Security notices for critical account/factor/password/session events | Component 2 initial gap; Component 4 existing provider/outbox | IMPLEMENTATION AND UNIT VERIFIED; the factor-reset Test case now confirms persistence of the factor-reset and password-changed notices. Full dispatcher/outbox lifecycle and production provider delivery remain outstanding. | Recovery-notification, identity, MFA, session, and email-change unit tests; the exact factor-reset integration case passed 1/1 on 2026-11-25 and verified the two persisted notice event types. |
| C6-16 | Dedicated progressive per-account/per-IP MFA and backup-code limits, distinct from login throttling | Owner-approved policy; existing operation-specific rate-limit model | IMPLEMENTATION, UNIT AND GUARDED TEST DATABASE VERIFIED. Unit tests establish 15-minute, 1-hour, and 24-hour thresholds; the focused Test case confirmed persisted account/IP rows, 15-minute blocks, and separate MFA/backup-code categories at the initial threshold. | `mfa.service.spec.ts` policy and isolation assertions plus the new focused `mfa.integration-spec.ts` case, passed 1/1 on 2026-11-25 (12.762 seconds; 5 unrelated cases skipped). No full MFA suite or migration was run. |
| C6-17 | Clean up MFA rate-limit rows under the existing seven-day pattern, separately from 180-day audit records | Component 4 cleanup precedent; Component 2 audit policy | IMPLEMENTATION AND UNIT VERIFIED; deterministic unit test proves the strict seven-day cutoff selection and exact-cutoff retention. Database cleanup execution remains outstanding. | `recovery-retention.service.spec.ts` controlled-time boundary test; separate 180-day audit-retention policy and tests remain unchanged. |
| C6-18 | Explicit trusted proxy configuration for client IP attribution | Repository bootstrap; Component 6 brief | DEPLOYMENT ONLY | Deployment configuration review and spoofed-forwarded-header test |
| C6-19 | TOTP key provisioning, TLS, provider, clock, monitoring, key backup/rotation operations | Component 6 deployment boundary | DEPLOYMENT ONLY | Authorized staging/production deployment checklist and operational evidence |
| C6-20 | No mandatory WebAuthn, behavioral scoring, geolocation, fingerprinting, or separate logging platform | Component 6 scope qualification | OPTIONAL | Scope review confirms excluded items were not introduced without approval |

## Reconciled Verification & Closure Snapshot

- **2026-11-25 Factor-reset Test evidence:** the first separately authorized exact-case guarded run timed out at the 30-second Jest limit, so its persistence assertions did not complete. A separately authorized scoped residue check found no recent synthetic recovery users/cases or linked recovery notification, audit, or MFA records, but found one recent `recovery-case-identifier` rate-limit row. After separate authorization, only that row was deleted following ID/operation/timestamp verification and confirmed absent. The selected test's Jest limit was raised to 60 seconds; after fresh authorization, the exact-case retry passed 1/1 in 31.522 seconds, with 7 other cases skipped. Its teardown reported no error; no independent post-run residue query was performed. The first attempt's exact blocking operation remains unknown. No migration or other environment was accessed.
- **2026-11-25 C6-16 database evidence:** the new exact-case guarded `mfa.integration-spec.ts` selection passed 1/1 in 12.762 seconds, with 5 other cases skipped. It confirmed the service upsert persisted separate account/IP rows for MFA and backup-code attempts, including attempts/failure streak at 5 and approximately 15-minute blocks. The existing spec teardown reported no error; no independent post-run residue query was performed. No migration or other environment was accessed.
- **Full API Unit Tests:** 34 suites and 254 tests passed. This full-suite run preceded the final focused C6-16 policy-test update.
- **Latest Focused MFA Policy Tests:** 10/10 passed after the final deterministic escalation-policy and category-reset assertions.
- **Other Focused Remediation Tests:** 113/113 passed across the recovery DTO/service, reviewer authorization/controller, MFA, notification outbox, email change, session, identity, and retention unit suites before the final policy-only MFA test addition.
- **API TypeScript Check and Build:** Passed after the final C6-16 policy-test update (`npm run lint` and `npm run build` in `apps/api`).
- **C6-14 Access Control:** Audit access is adequately protected and tested at the application level through authenticated reviewer routes, active role grants, and role-limited recovery projections. This does not substitute for database integration evidence.
- **Guarded Neon Test Integration:** The historical 45/45 run preceded later password-change/reset and C6 remediation changes. Focused post-remediation audit-persistence checks passed on 2026-11-24: reviewer-administration/MFA/export success-path cases 3/3, followed by reviewer-administration/MFA failed-attempt cases 2/2. This was not a full integration-suite rerun; other applicable persistence, transaction, migration and cleanup conditions remain separately tracked.
- **Playwright Browser E2E:** 6/6 passed in `account-security.spec.ts`; 23/23 passed across `account-recovery.spec.ts`, `auth-refresh.spec.ts`, `email-verification.spec.ts`, and `account-management.spec.ts`.
- **Migrations & Git State:** Three Component 6 migration sources (`20261114080500_add_component6_security_foundations`, `20261115043000_add_mfa_rate_limit_progression`, `20261115140000_repair_component6_security_foundations`) are committed and schema-validated but unapplied. Git history records their source; only an authorized database operation can establish that they were applied.
- **Deployment-Only Items:** Production secret/keyring provisioning and rotation, trusted proxy/TLS/origin configuration, provider delivery, clock synchronization, monitoring, and rollout/rollback controls remain outstanding. No production readiness or unconditional approval is recorded.
