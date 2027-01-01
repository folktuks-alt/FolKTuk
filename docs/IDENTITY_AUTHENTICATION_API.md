# FolkTuk Identity and Authentication API

**Status:** Release documentation inventory
**Base path:** API origin, for example `http://localhost:3000`
**Source of truth:** Nest controllers and DTO files under `apps/api/src/identity` and `apps/api/src/users`

This document reconciles the supported identity, authentication, account, profile,
session, MFA, recovery and data-rights routes. It does not replace the approved
Module 1 requirements or component completion records.

## Authorization conventions

- `Public`: no JWT is required.
- `JWT`: `JwtAuthGuard` requires a valid active session and current policy acceptance.
- `Optional JWT`: `OptionalJwtAuthGuard` allows anonymous access; when a bearer
  token is supplied, it adds viewer identity only for an active, verified,
  unrestricted session with current policy acceptance.
- `Reviewer`: requires `JwtAuthGuard`, `RecoveryReviewerGuard`, and the listed role.
- Unknown or invalid state must be handled by the API's privacy-safe error responses.
- Verification tokens are not accepted or returned as API query parameters.
- Refresh authentication uses the refresh cookie; browser code must not store the refresh token.

## Health and readiness

| Method | Path | Authorization | Purpose |
|---|---|---|---|
| GET | `/health/live` | Public | Report process liveness without infrastructure details |
| GET | `/health/ready` | Public | Check database readiness; return HTTP 503 with privacy-safe status on failure |

Docker Compose uses `/health/ready` for API readiness. The response does not expose
database host, credentials, stack traces or other implementation details.

## Identity and authentication

| Method | Path | Authorization | Purpose |
|---|---|---|---|
| POST | `/identity/register` | Public | Create a pending-verification account |
| POST | `/identity/signup` | Public | Registration compatibility alias |
| POST | `/identity/login` | Public | Sign in with Folk ID or email and password |
| POST | `/identity/mfa/login/verify` | Public, MFA challenge | Complete an MFA login challenge |
| GET | `/identity/mfa/status` | JWT | Read MFA status |
| POST | `/identity/mfa/step-up` | JWT | Issue a step-up assertion |
| POST | `/identity/mfa/enrollment` | JWT | Start MFA enrollment |
| POST | `/identity/mfa/enrollment/confirm` | JWT | Confirm MFA enrollment |
| POST | `/identity/mfa/disable` | JWT | Disable MFA |
| POST | `/identity/mfa/backup-codes/regenerate` | JWT | Regenerate backup codes |
| POST | `/identity/password-recovery` | Public | Start password recovery |
| POST | `/identity/password-recovery/complete` | Public | Complete password recovery |
| POST | `/identity/recovery-cases` | Public | Submit a recovery case |
| POST | `/identity/recovery-cases/:caseId/access` | Public, case credential | Read recovery-case status |
| POST | `/identity/recovery-cases/:caseId/confirm-email` | Public, case credential | Confirm recovery case email evidence |
| POST | `/identity/recovery-cases/:caseId/appeals` | Public, case credential | Submit a recovery appeal |
| POST | `/identity/refresh` | Refresh cookie | Rotate and return a new access token |
| POST | `/identity/logout` | JWT | Terminate the current session |
| PATCH | `/identity/password` | JWT | Change the authenticated user's password |

### Registration and Folk ID

`POST /identity/register` and its `/identity/signup` compatibility alias accept
`firstName`, `lastName`, `displayName`, `email`, `dateOfBirth`, `password`,
`termsAccepted`, `privacyAccepted` and optional `marketingConsent`. A
client-supplied `folkId` is not accepted. The API normalizes the transient
first/last name inputs and returns a generated Folk ID for a newly created
account; the inputs are not stored as separate profile fields. Display Name
remains independently supplied and changing it does not change Folk ID.

The generated ID uses `f@` followed by normalized name parts separated by a
dot. Name parts are decomposed, lowercased and reduced to ASCII letters and
digits; unsupported characters are removed, and registration is rejected if
either part becomes empty. Collisions receive deterministic numeric suffixes.
`Profile.username` remains the database-enforced unique value. A privacy-safe
duplicate-account acknowledgement does not return a Folk ID.

The owner may edit the current `Profile.username` through `PATCH /users/me`
(or the equivalent authenticated `PATCH /identity/profile`) using the
`username` field; the Profile Settings UI labels this field “Folk ID”. The API
normalizes and validates the prefix, allowed characters and local-part length,
derives the target user only from the authenticated principal, and enforces a
persisted 30-day change interval. Duplicate values return a conflict response.
Submitting the current Folk ID does not consume the interval. Profile
relationships and ownership remain tied to immutable `User.id`.

The backward-compatible migration source
`20261127110000_add_folk_id_change_tracking` adds `Profile.folkIdChangedAt` and
backfills existing rows from `Profile.createdAt`; it does not alter existing
Folk IDs. The migration has not been applied and must be applied before
deploying code that enforces the cooldown.

## Sessions and account lifecycle

| Method | Path | Authorization | Purpose |
|---|---|---|---|
| GET | `/identity/sessions` | JWT | List owner sessions |
| PATCH | `/identity/sessions/:sessionId` | JWT, owner | Update a session label |
| DELETE | `/identity/sessions/others` | JWT | Revoke sessions except the current session |
| DELETE | `/identity/sessions/:sessionId` | JWT, owner | Revoke one session |
| POST | `/identity/account/deactivation` | JWT | Deactivate the account |
| POST | `/identity/account/deletion` | JWT | Request permanent deletion |

## Email and policy verification

| Method | Path | Authorization | Purpose |
|---|---|---|---|
| POST | `/identity/verify-email` | Public | Consume an activation verification token |
| POST | `/identity/resend-verification` | Public | Request another verification message |
| GET | `/identity/verification-status` | JWT | Read email and email-change verification status |
| POST | `/identity/email-change` | JWT | Request an email change |
| DELETE | `/identity/email-change` | JWT | Cancel a pending email change |
| POST | `/identity/email-change/confirm` | Public, purpose-bound challenge | Confirm one email-change address |
| PATCH | `/identity/marketing-consent` | JWT | Update marketing consent |
| GET | `/identity/policies` | JWT | Read policy acceptance status |
| POST | `/identity/policies/accept` | JWT | Accept applicable policies |
| GET | `/identity/me` | JWT | Read the current authentication identity |
| GET | `/identity/me/reviewer-roles` | JWT | Read the authenticated user's active reviewer-role grants |

The reviewer-role response is `{ "roles": RecoveryReviewerRole[] }`.
It contains only active, non-revoked roles from `RecoveryReviewerGrant` for
the server-authenticated principal. An authenticated account with no active
reviewer grant receives `{ "roles": [] }`. The route has no target-user parameter
and does not accept or infer another user's identity. `JwtAuthGuard` remains
required, and role discovery is not authorization: every administrative
operation still requires its existing backend guard.

The response is not cacheable (`Cache-Control: no-store`) because role
revocations must not leave stale navigation state. The route does not return
profiles, credentials, grant reasons or internal authorization records.

Verification credentials are fragments (`#token=...` or
`#flow=email-change&token=...`) in web links and are consumed by POST routes.

## Profile, phone and personal data

| Method | Path | Authorization | Purpose |
|---|---|---|---|
| PATCH | `/identity/profile` | JWT, owner, active `profile.settings.access` step-up assertion | Update the authenticated user's Profile |
| GET | `/identity/profile/phone` | JWT, owner | Read masked private phone status |
| POST | `/identity/profile/phone/request` | JWT, owner | Request an optional phone challenge |
| POST | `/identity/profile/phone/confirm` | JWT, owner | Confirm a phone challenge |
| DELETE | `/identity/profile/phone` | JWT, owner | Remove a verified or pending phone |
| POST | `/identity/data-export/request` | JWT, owner | Request a personal data export |
| GET | `/identity/data-export` | JWT, owner | List owner exports |
| GET | `/identity/data-export/:id/download` | JWT, owner | Download an available owner export |

Profile representation uses `INDIVIDUAL` or `ORGANIZATION`. Individual profiles
default to `INDIVIDUAL`; organization profiles require `organizationName`.

## User/profile and follow routes

| Method | Path | Authorization | Purpose |
|---|---|---|---|
| POST | `/users/:id/follow` | JWT | Follow a user |
| DELETE | `/users/:id/follow` | JWT | Unfollow a user |
| GET | `/users/:id/follow` | JWT | Read follow status |
| GET | `/users/:id/followers` | Optional JWT | List followers |
| GET | `/users/:id/following` | Optional JWT | List followed users |
| PATCH | `/users/me` | JWT, owner | Update the owner Profile |
| GET | `/users/me/activity` | JWT, owner | Read owner activity |
| GET | `/users/:id` | Optional JWT | Read a public/profile view |
| GET | `/users/:id/profile` | Optional JWT | Read a public/profile projection |

## Recovery reviewer routes

All routes below require `JwtAuthGuard` and `RecoveryReviewerGuard`.

| Method | Path | Required recovery role | Purpose |
|---|---|---|---|
| GET | `/identity/recovery-review/cases` | INVESTIGATOR | List the review queue |
| GET | `/identity/recovery-review/case-queue` | INVESTIGATOR | List the bounded cursor-paginated review queue |
| GET | `/identity/recovery-review/cases/:caseId` | INVESTIGATOR or evidence/review/decision/appeal role | Read a scoped case |
| POST | `/identity/recovery-review/cases/:caseId/assign` | INVESTIGATOR | Assign a case |
| POST | `/identity/recovery-review/cases/:caseId/restrict` | INVESTIGATOR | Apply account recovery restriction |
| POST | `/identity/recovery-review/cases/:caseId/evidence/:evidenceId/review` | INVESTIGATOR or EVIDENCE_REVIEWER | Review evidence |
| POST | `/identity/recovery-review/cases/:caseId/decision` | DECISION_MAKER | Decide a case |
| POST | `/identity/recovery-review/cases/:caseId/appeals/:appealId/decision` | APPEAL_REVIEWER | Decide an appeal |
| PATCH | `/identity/recovery-review/cases/:caseId/legal-hold` | LEGAL_PRIVACY_OFFICER | Set or update a legal hold |
| POST | `/identity/account-management/:userId/legal-hold` | LEGAL_PRIVACY_OFFICER | Apply a lifecycle legal hold |
| POST | `/identity/account-management/:userId/legal-hold/release` | LEGAL_PRIVACY_OFFICER | Release a lifecycle legal hold |

### Investigator recovery queue pagination

`GET /identity/recovery-review/case-queue` requires `JwtAuthGuard`,
`RecoveryReviewerGuard` and `INVESTIGATOR`.

| Parameter | Values | Default | Purpose |
|---|---|---|---|
| `status` | existing `AccountRecoveryCaseStatus` values | all statuses except `CLOSED` | Preserve existing queue eligibility |
| `limit` | integer 1–100 | `50` | Bound database and response page size |
| `cursor` | compound base64url keyset | none | Continue after the final returned `(createdAt, id)` position |

The response is `{ "items": [...], "limit": number, "nextCursor": string | null }`.
Items retain the existing Investigator queue field projection.

The database query orders by `createdAt ASC, id ASC`, validates a compound
cursor against the same status eligibility filter and applies
`createdAt > cursorCreatedAt OR (createdAt = cursorCreatedAt AND id > cursorId)`.
It fetches `limit + 1` rows and returns the first `limit` rows. The next cursor
is a base64url encoding of the final returned `createdAt` and `id`, or `null`
on a final page. Consecutive traversal of unchanged data neither duplicates
nor omits records. Queue changes between requests are not snapshot-consistent:
inserts, removals or status changes may affect subsequent pages.
No record count is returned.

## Reviewer administrator routes

All routes below require `JwtAuthGuard` and `ReviewerAdministratorGuard`.
The JWT guard requires a valid bearer token, active session and current policy
acceptance. The reviewer-administrator guard requires an active, verified,
non-recovery-restricted account with an active platform `REVIEWER_ADMINISTRATOR` grant.
Community `ADMIN` and ordinary recovery-reviewer grants do not provide this
authority.

| Method | Path | Authorization | Purpose |
|---|---|---|---|
| POST | `/identity/reviewer-administration/ordinary-grants` | JWT + `ReviewerAdministratorGuard` | Grant an ordinary recovery reviewer role |
| DELETE | `/identity/reviewer-administration/ordinary-grants/:recipientUserId/:role` | JWT + `ReviewerAdministratorGuard` | Revoke an ordinary recovery reviewer role |
| POST | `/identity/reviewer-administration/administrator-change-requests` | JWT + `ReviewerAdministratorGuard` | Request a reviewer-administrator grant or revocation for separate approval |
| POST | `/identity/reviewer-administration/administrator-change-requests/:changeId/approve` | JWT + `ReviewerAdministratorGuard` | Approve a pending reviewer-administrator change request |

### Reviewer grant directory

| Method | Path | Authorization | Purpose |
|---|---|---|---|
| GET | `/identity/reviewer-administration/ordinary-grants` | JWT + `ReviewerAdministratorGuard` | List ordinary reviewer grants |

### Reviewer administrator change-request directory

| Method | Path | Authorization | Purpose |
|---|---|---|---|
| GET | `/identity/reviewer-administration/administrator-change-requests` | JWT + `ReviewerAdministratorGuard` | List reviewer-administrator grant/revoke requests |

Query parameters:

| Parameter | Values | Default | Purpose |
|---|---|---|---|
| `status` | `PENDING`, `APPROVED`, `EXPIRED`, `CANCELLED` | `PENDING` | Filter by persisted request status |
| `action` | `GRANT`, `REVOKE` | all actions | Filter by administrator change action |
| `limit` | integer 1–100 | `50` | Bound page size |
| `cursor` | opaque request ID cursor | none | Continue from the last returned request |

The response is `{ "items": [...], "nextCursor": string | null }`. Each item
contains `id`, `recipientUserId`, `requesterUserId`, `approverUserId`,
`action`, persisted `status`, `reason`, `createdAt`, `expiresAt` and
`resolvedAt`. It does not return user profiles, email addresses or credentials.

Requests are ordered by `createdAt DESC, id DESC`. Listing does not mutate
persisted status: a pending-but-expired request remains server-authoritative
until the existing expiry/approval logic transitions it. Successful list reads
produce a bounded `reviewer_administrator_change_directory_read` audit event.
Invalid cursors return a privacy-safe HTTP 400. The response is `no-store`.

Query parameters:

| Parameter | Values | Default | Purpose |
|---|---|---|---|
| `status` | `ACTIVE`, `REVOKED`, `ALL` | `ACTIVE` | Filter by the current grant status |
| `role` | `INVESTIGATOR`, `DECISION_MAKER`, `EVIDENCE_REVIEWER`, `APPEAL_REVIEWER`, `LEGAL_PRIVACY_OFFICER` | all ordinary roles | Filter by an approved ordinary role |
| `limit` | integer 1–100 | `50` | Bound page size |
| `cursor` | opaque grant ID cursor | none | Continue from the last returned grant |

The response is `{ "items": [...], "nextCursor": string | null }`. Each item
contains `id`, `recipientUserId`, `role`, `status`, `grantedById`,
`grantedAt`, `revokedById` and `revokedAt`. It does not return email,
profile, credential or unrelated audit data.

Grants are ordered by `grantedAt DESC, id DESC`. `REVIEWER_ADMINISTRATOR`
is never an ordinary-role filter or directory item. Successful list reads
produce a bounded `reviewer_grant_directory_read` audit event. Invalid
cursors return a privacy-safe HTTP 400.

Request bodies and successful response fields are defined by the controller's
DTOs and service results:

| Operation | Request | Successful response fields |
|---|---|---|
| Grant ordinary role | JSON: `recipientUserId` (1–128 characters), `role` (`INVESTIGATOR`, `DECISION_MAKER`, `EVIDENCE_REVIEWER`, `APPEAL_REVIEWER` or `LEGAL_PRIVACY_OFFICER`), and non-whitespace `reason` (12–96 characters) | `granted`, `recipientUserId`, `role` |
| Revoke ordinary role | Path: `recipientUserId`, `role` (`INVESTIGATOR`, `DECISION_MAKER`, `EVIDENCE_REVIEWER`, `APPEAL_REVIEWER` or `LEGAL_PRIVACY_OFFICER`); JSON: non-whitespace `reason` (12–96 characters) | `revoked`, `recipientUserId`, `role` |
| Request administrator change | JSON: `recipientUserId` (1–128 characters), `action` (`GRANT` or `REVOKE`), and non-whitespace `reason` (12–96 characters) | `requestId`, `status`, `expiresAt` |
| Approve administrator change | Path: `changeId`; no request body | `approved`, `recipientUserId`, `action` |

The ordinary-role grant and revoke routes do not accept
`REVIEWER_ADMINISTRATOR`; that role uses the separate change-request flow.
An administrator-change request does not itself change a grant. A distinct
eligible reviewer administrator must approve it; self-change and approval by
the requester or recipient are prohibited. Requests expire after 24 hours and
expired requests cannot be approved.
For all three operations accepting a `reason`, the 12–96-character constraint
applies before the controller trims the value; the input must contain at least
one non-whitespace character.

## Request validation

The global validation pipe enables whitelist and forbidden-unknown-property
validation and transforms DTO values. Supported request shapes are defined in
the DTO classes under `apps/api/src/identity/dto` and
`apps/api/src/users/dto`.

## Deployment and evidence boundaries

- Live provider delivery, production cookies/origins/TLS and migration rollout are deployment evidence.
- The API inventory is documentation for the current supported route surface; it is not an OpenAPI generation claim.
- Protected operations require the active-session and policy checks implemented by the canonical guards.
- This document should be reconciled whenever identity controller routes or authorization requirements change.
