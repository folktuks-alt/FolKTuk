# Authentication session data

This note documents the implemented authentication-session schema,
refresh-token history, audit events, and PostgreSQL constraints, along with
retention procedures and policy decisions that remain to be resolved. Component
2 is conditionally approved and closed for development; this is not
production-readiness approval. See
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
- **Audit events:** Retain for 180 days provisionally, subject to legal review.
  A scheduled cleanup may delete events older than that period. Audit records
  are independent of session cleanup: deleting a user or session nulls the
  optional foreign key rather than deleting the audit event.

The `AuthRefreshToken` indexes support session-scoped expiry checks and
retry-window cleanup. The standalone expiry index is intentionally omitted:
token history is retained according to session cleanup, not purged by token
expiry. `AuthSession` expiry indexes support terminal-session cleanup.

## Privacy and account-status notes

Audit records must not contain passwords, raw tokens, cookies, authorization
headers, or raw IP addresses or login identifiers. Where correlation is
necessary, use purpose-separated keyed HMAC digests, keep keys outside the
database, and restrict audit access to authorized security/operations roles.
Record only bounded event types, outcomes, reasons, and sanitized context.

The current `AccountStatus` values are `ACTIVE`, `PENDING_VERIFICATION`,
`DEACTIVATED`, `PENDING_DELETION`, and `DELETED`; there is no suspension state
or separate suspension model in the inspected schema. Authentication must
reject ineligible existing statuses. Whether the product requires a distinct
temporary suspension state, and whether it belongs in `AccountStatus` or a
separate restriction model with its own reason/expiry/history, remains an
account-management decision. Do not add `SUSPENDED` until that decision is
confirmed.
