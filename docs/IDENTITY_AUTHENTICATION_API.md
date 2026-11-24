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

Verification credentials are fragments (`#token=...` or
`#flow=email-change&token=...`) in web links and are consumed by POST routes.

## Profile, phone and personal data

| Method | Path | Authorization | Purpose |
|---|---|---|---|
| PATCH | `/identity/profile` | JWT, owner | Update the authenticated user's Profile |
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
| GET | `/identity/recovery-review/cases/:caseId` | INVESTIGATOR or evidence/review/decision/appeal role | Read a scoped case |
| POST | `/identity/recovery-review/cases/:caseId/assign` | INVESTIGATOR | Assign a case |
| POST | `/identity/recovery-review/cases/:caseId/restrict` | INVESTIGATOR | Apply account recovery restriction |
| POST | `/identity/recovery-review/cases/:caseId/evidence/:evidenceId/review` | INVESTIGATOR or EVIDENCE_REVIEWER | Review evidence |
| POST | `/identity/recovery-review/cases/:caseId/decision` | DECISION_MAKER | Decide a case |
| POST | `/identity/recovery-review/cases/:caseId/appeals/:appealId/decision` | APPEAL_REVIEWER | Decide an appeal |
| PATCH | `/identity/recovery-review/cases/:caseId/legal-hold` | LEGAL_PRIVACY_OFFICER | Set or update a legal hold |
| POST | `/identity/account-management/:userId/legal-hold` | LEGAL_PRIVACY_OFFICER | Apply a lifecycle legal hold |
| POST | `/identity/account-management/:userId/legal-hold/release` | LEGAL_PRIVACY_OFFICER | Release a lifecycle legal hold |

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
