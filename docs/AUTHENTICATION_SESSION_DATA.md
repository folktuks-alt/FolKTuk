# Authentication session data

This note documents the implemented authentication-session and verification
schema, refresh-token history, audit events, and PostgreSQL constraints, along
with retention procedures and policy decisions. Component 2 is conditionally
approved for development and Testing, not production-readiness approval. See
[Component 2 Authentication Completion](COMPONENT_2_AUTHENTICATION_COMPLETION.md)
for the recorded evidence and outstanding conditions.

## Database constraints

Prisma's schema does not express these arbitrary `CHECK` constraints. They are
implemented in
[`20261106211500_add_authentication_sessions`](../apps/api/prisma/migrations/20261106211500_add_authentication_sessions/migration.sql).

### `AuthSession`

- `absoluteExpiresAt > createdAt`.
- `idleExpiresAt > createdAt`.
- `idleExpiresAt <= absoluteExpiresAt`.
- If `revokedReason` is non-null, `revokedAt` must be non-null.

Refresh logic must cap `idleExpiresAt` at `absoluteExpiresAt`. The expiry
ordering constraints do not replace runtime validation against the current
time.

### `AuthRefreshToken`

- `expiresAt > createdAt`.
- An unconsumed token (`consumedAt IS NULL`) has no
  `idempotencyKeyHash`, `retryUntil`, or successor encryption fields.
- A consumed token has an `idempotencyKeyHash` and `retryUntil`; the retry
  deadline is no earlier than `consumedAt` and no later than 60 seconds after
  it.
- Successor encryption fields
  (`successorCiphertext`, `successorNonce`, `successorAuthTag`, and
  `successorKeyVersion`) are either all non-null or all null. They may be
  cleared after the retry deadline while the consumed token history remains.

These are row-local checks. In the rotation transaction, application logic
must additionally ensure a new token's expiry does not outlive its session's
idle or absolute expiry. `tokenHash` remains unique, and refresh history must
not be deleted token-by-token merely because `expiresAt` has passed.

## Retention and cleanup

- **Sessions:** Reject use immediately after revocation, idle expiry, or
  absolute expiry. Cleanup only terminal sessions, and only after their retry
  windows have elapsed. A post-terminal session-history retention duration has
  not been approved; choose and document it before implementing cleanup.
- **Revoked sessions:** Keep the revoked session and its refresh-token history
  together until session cleanup. Do not clear revocation state as a cleanup
  shortcut.
- **Refresh-token history:** Retain consumed and revoked token rows for the
  lifetime of their session so reuse checks can consult the session's full
  token history. Session deletion cascades to its refresh-token rows.
- **Encrypted successor responses:** Clear all successor ciphertext, nonce,
  authentication tag, and key-version fields once `retryUntil` has passed.
  Keep the consumed token's hashes and rotation timestamps until session
  cleanup. Retry encryption keys must be held separately from the database
  and access to them restricted.
- **Audit events:** The owner confirmed 180-day retention. A daily scheduled
  cleanup deletes only events with `createdAt` strictly earlier than the
  execution time minus 180 days; an event exactly at the cutoff is retained.
  Audit records are independent of session cleanup: deleting a user or session
  nulls the optional foreign key rather than deleting the audit event.

The `AuthRefreshToken` indexes support session-scoped expiry checks and
retry-window cleanup. The standalone expiry index is intentionally omitted:
token history is retained according to session cleanup, not purged by token
expiry. `AuthSession` expiry indexes support terminal-session cleanup.

## Email verification and change

The prepared
[`20261108121500_add_email_change_verification`](../apps/api/prisma/migrations/20261108121500_add_email_change_verification/migration.sql)
migration extends `EmailVerificationToken` with an explicit `purpose` and
email-change request/side references. Existing activation rows default to
`ACTIVATION`; activation creation, resend, and consumption are explicitly
purpose-filtered. Email-change challenges use the same token table, are stored
as SHA-256 token hashes, and are bound to one pending request and one address
side. Both challenges have independent random tokens, a 24-hour expiry, and
one-time transactional consumption. Request and challenge rows are serialized
with row locks; a partial unique index allows at most one pending request per
user.

The email update, verified timestamp, request completion, and session/refresh
token revocation occur in the same transaction. A second case-insensitive
unique index on `lower("User"."email")` protects finalization from conflicting
addresses and concurrent account creation. The migration must be checked for
pre-existing case-insensitive email duplicates before deployment.

`VerificationAuditEvent` is distinct from `AuthAuditEvent`. Its bounded event
type/outcome/reason fields track verification requests, confirmation delivery
and consumption, completion/cancellation/expiry/rejection, and security
throttles. It stores no email address, proposed address, challenge, or token
hash. When request-source correlation is useful, it stores only a
purpose-separated keyed HMAC. The existing 180-day audit retention applies to
both audit tables; the scheduled cleanup removes both at the same cutoff.
Terminal email-change requests clear the proposed address, and verification
status returns only the email verification state, pending flag, expiry, and
two confirmation booleans.

## Privacy and account-status notes

Audit records must not contain passwords, raw tokens, cookies, authorization
headers, or raw IP addresses or login identifiers. Where correlation is
necessary, use purpose-separated keyed HMAC digests, keep keys outside the
database, and restrict audit access to authorized security/operations roles.
Record only bounded event types, outcomes, reasons, and sanitized context.

The current `AccountStatus` values are `ACTIVE`, `PENDING_VERIFICATION`,
`DEACTIVATED`, `PENDING_DELETION`, and `DELETED`; there is no suspension state
or separate suspension model in the inspected schema. Authentication rejects
ineligible statuses. The owner decided account suspension is not required for
Component 2; do not add `SUSPENDED` as part of this component.
