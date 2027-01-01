# FolkTuk — Module 1 Requirements-to-Component Ownership Register

**Status:** PROPOSED — PENDING USER APPROVAL
**Version:** v1.3
**Last updated:** 27 November 2026

## 1. Purpose and authority

This register maps every approved Module 1 first-release requirement to an existing component or an explicitly shared project responsibility.

The authoritative requirement source is [`MODULE_1_FIRST_RELEASE_REQUIREMENTS_BASELINE_v1.0.md`](./MODULE_1_FIRST_RELEASE_REQUIREMENTS_BASELINE_v1.0.md). It contains M1-001 through M1-085, 15 requirement categories and 12 acceptance criteria.

This document does not approve any requirement implementation, change an existing component, or establish production readiness.

## 2. Established component structure and approvals

| Component | Name | Established status |
|---|---|---|
| 1 | Registration | CONDITIONAL APPROVAL |
| 2 | Authentication | CONDITIONAL APPROVAL |
| 3 | Account Verification | CONDITIONAL APPROVAL |
| 4 | Account Recovery | CONDITIONAL APPROVAL |
| 5 | Account Management | CONDITIONAL APPROVAL — CLOSED |
| 6 | Account Security | CONDITIONAL APPROVAL |

[`COMPONENT_5_ACCOUNT_MANAGEMENT.md`](../COMPONENT_5_ACCOUNT_MANAGEMENT.md) is reconciled to the established status **CONDITIONAL APPROVAL — CLOSED**.

No Component 7 or additional component is established.

## 3. Complete M1-001–M1-085 ownership register

Implementation status meanings follow the approved baseline:

- **Implemented and verified** — source and relevant tests confirm the behavior.
- **Implemented, not fully verified** — source exists, but deployment, persistence or end-to-end evidence remains incomplete.
- **Partially implemented** — only some required behavior exists.
- **Not implemented** — the required capability was not found.
- **Blocked** — external decision, service or approval prevents completion.
- **Deferred** — explicitly outside the established implementation scope.

### A. Account creation and identity

| ID | Exact approved requirement | Owner / classification | Status | Repository evidence | Outstanding work or conditions |
|---|---|---|---|---|---|
| M1-001 | Eligible individuals can create FolkTuk accounts. | Component 1 — component-owned | Implemented and verified | `IdentityController.createUser/register`, `IdentityService.createUser`, unit tests “rejects underage registration” and “creates the account, acceptance history, consent, and token”, and the registration browser journey. | Standalone Component 1 approval/traceability record is not present; regional eligibility remains within M1-003. |
| M1-002 | Collect all required registration information, including date of birth and email. | Component 1 — component-owned | Implemented and verified | `CreateUserDto`, `createRegistration`, focused `create-user.dto.spec.ts` 4/4, registration service tests and the registration browser journey 1/1. | No additional field-completeness gap identified. A standalone Component 1 completion record remains separate governance evidence. |
| M1-003 | Enforce the approved minimum registration age and applicable regional restrictions. | Component 1 — component-owned | Implemented, not fully verified | Backend rejects ages under 15 in `IdentityService.createUser`; unit test “rejects underage registration”. Global first release was approved on 2026-11-22. No country/region field or geographic restriction mechanism exists and none is required for the approved global scope. | Verify that no applicable law, sanction, or service restriction introduces a required exception. Preserve minimum age 15 and do not invent an exclusion list or add registration geography fields. |
| M1-004 | Record acceptance of applicable terms and policies. | Component 1 — component-owned | Implemented and verified | `termsAccepted`, `privacyAccepted`, `PolicyAcceptance`, `MarketingConsentRecord`, and registration transaction tests. | Mandatory policy versions and deployed effective policy review remain separate release conditions. |
| M1-005 | Each account receives a unique, permanent internal account identifier. | Component 1 — component-owned | Implemented and verified | `User.id` uses a unique Prisma CUID-style identifier; registration transaction creates and returns the user ID. | Persistence integration evidence is not standalone; no dedicated Component 1 completion document. |
| M1-006 | Each account receives a unique Folk ID using the mandatory f@ prefix. | Component 1 — component-owned | Implemented; focused repository verification passed | Registration generates IDs from normalized first/last names; `Profile.username` remains database-unique; focused tests cover normalization, deterministic suffixes and retry after a simulated uniqueness race. | Live database uniqueness/concurrency was not exercised; `folkIdChangedAt` migration is source-only and unapplied. |
| M1-007 | Display Name remains separate from Folk ID. | Component 1 — component-owned | Implemented; focused repository verification passed | Registration accepts separate transient first/last inputs and a distinct Display Name; first/last inputs are not persisted separately. API unit and mocked browser tests cover generated-ID display and profile editing. | Existing IDs are preserved by the additive timestamp migration; live migration verification remains outstanding. |
| M1-008 | Prevent duplicate or conflicting identities according to approved rules. | Component 1 — component-owned | Implemented; focused repository verification passed | Duplicate email retains its privacy-safe acknowledgement; name collisions receive deterministic suffixes and database unique-conflict retries. | The database race path is unit-simulated; no live database or integration verification was performed for this task. |

### B. Email verification

| ID | Exact approved requirement | Owner / classification | Status | Repository evidence | Outstanding work or conditions |
|---|---|---|---|---|---|
| M1-009 | Send an email verification message after registration. | Component 3 — component-owned | Implemented, not fully verified | `IdentityService.sendVerification`, `VerificationEmailService`, registration transaction tests and email-verification browser tests. | Live provider delivery and prepared migration/deployment are not claimed as completed. |
| M1-010 | Verification credentials must be securely generated, stored and validated. | Component 3 — component-owned | Implemented and verified | High-entropy tokens, SHA-256-only storage, purpose/side binding, conditional consumption and unit/integration coverage. | Production provider delivery and migration application remain deployment conditions. |
| M1-011 | Expired verification credentials cannot activate an account. | Component 3 — component-owned | Implemented and verified | `verifyEmail` expiry checks and unit tests for expired activation challenges. | Live database/provider verification remains a deployment condition. |
| M1-012 | A verification credential cannot be successfully consumed more than once. | Component 3 — component-owned | Implemented and verified | Conditional token update under transaction and unit tests for previously consumed/replayed challenges. | No additional implementation gap identified. |
| M1-013 | An account cannot become active before required email verification succeeds. | Component 3 — component-owned | Implemented and verified | Registration sets `PENDING_VERIFICATION`; login requires `emailVerifiedAt`; unit and browser tests cover unverified access. | Live database activation evidence remains deployment-dependent. |
| M1-014 | Users can request another verification message under appropriate limits. | Component 3 — component-owned | Implemented and verified | `resendVerification`, independent source/email limits and verification-email unit/E2E coverage. | Live provider delivery and resend provider behavior remain deployment-dependent. |

### C. Authentication and credentials

| ID | Exact approved requirement | Owner / classification | Status | Repository evidence | Outstanding work or conditions |
|---|---|---|---|---|---|
| M1-015 | Users can sign in using Folk ID or email and password. | Component 2 — component-owned | Implemented and verified | `IdentityService.login` queries email or `profile.username` and verifies the password; unit/integration/browser evidence exists. | Deployed origin/cookie behavior remains outstanding. |
| M1-016 | Passwords are stored using an appropriate secure password-hashing mechanism. | Component 2 — component-owned | Implemented and verified | Argon-style password hashing implementation and unit tests assert plaintext/hash separation. | Password-hash deployment review is not separately required if repository implementation remains unchanged. |
| M1-017 | Users can securely terminate their authenticated session. | Component 2 — component-owned | Implemented and verified | Logout and session revocation unit/integration/E2E evidence. | Deployed cookie behavior remains a deployment condition. |
| M1-018 | Failed sign-in attempts are handled without exposing sensitive account information. | Component 2 — component-owned | Implemented and verified | Generic invalid-credentials response and dummy password-hash behavior; unit tests cover unknown identifiers and wrong passwords. | Live abuse-monitoring evidence remains operational. |
| M1-019 | Apply suitable rate limits and protections against automated authentication abuse. | Component 2 — component-owned | Implemented and verified | Separate IP/identifier login failure limits and unit/integration tests. | Operational lockout monitoring and production proxy attribution remain deployment conditions. |
| M1-020 | Authenticated users can securely change their passwords. | Components 2 and 4 — shared/cross-component | Implemented and verified | `PATCH /identity/password` verifies current password and step-up, updates the hash and revokes sessions, refresh tokens and MFA challenges atomically. Identity unit 34/34, auth-session unit 10/10, password browser 1/1 and guarded auth-session 15/15 passed on 2026-11-22. | Live/deployed cookie behavior remains separate. |
| M1-021 | Users can recover account access through a verified and protected process. | Components 2 and 4 — shared/cross-component | Implemented and verified | Purpose-bound recovery tokens, generic acknowledgement, session reset and replay protection are implemented. Recovery unit 20/20, recovery browser 3/3 and guarded recovery 8/8 passed on 2026-11-22. | Live provider delivery remains outstanding. |

### D. Session and device management

| ID | Exact approved requirement | Owner / classification | Status | Repository evidence | Outstanding work or conditions |
|---|---|---|---|---|---|
| M1-022 | Successful authentication creates a securely managed session. | Component 2 — component-owned | Implemented and verified | `AuthSessionService.createSession`, persisted refresh/session records and integration tests. | Deployed secure-cookie verification remains outstanding. |
| M1-023 | Protected operations require valid authentication. | Component 2 — component-owned | Implemented and verified | `JwtAuthGuard`, active-session/status/policy checks and unit/controller tests. | No additional implementation gap identified. |
| M1-024 | Sessions expire according to approved security policies. | Component 2 — component-owned | Implemented and verified | Seven-day idle and 30-day absolute expiry are implemented and tested. | Production/session cleanup operations remain deployment conditions. |
| M1-025 | Users can terminate their sessions securely. | Component 2 — component-owned | Implemented and verified | Individual session, other-session and logout revocation unit/integration/E2E evidence. | Deployed refresh-cookie behavior remains outstanding. |
| M1-026 | Relevant credential or account-security changes invalidate sessions where required. | Component 2 — component-owned | Implemented and verified | Password, MFA, email-change and recovery flows revoke sessions/refresh tokens transactionally. Guarded auth-session 15/15, MFA 4/4, verification 14/14 and recovery 8/8 passed on 2026-11-22. | Live deployed-cookie behavior remains separate. |
| M1-027 | The system supports session/device security information needed for first-release protection. | Component 2 — component-owned | Implemented, not fully verified | Session model stores sanitized browser/OS, keyed IP hash, last refresh and device label; unit and browser evidence exists. | Trusted-proxy deployment configuration and live IP attribution remain unverified. |

### E. Account security

| ID | Exact approved requirement | Owner / classification | Status | Repository evidence | Outstanding work or conditions |
|---|---|---|---|---|---|
| M1-028 | Notify users about relevant account-security events. | Component 6 — component-owned | Implemented, not fully verified | `RecoveryNotificationService` encrypted retrying outbox and security-notice unit tests; guarded email/recovery/lifecycle suites cover event paths. | Live provider delivery and production notification persistence remain outstanding. |
| M1-029 | Record relevant authentication and account-security events. | Component 6 — component-owned | Implemented and verified | MFA/password/session/recovery audit writers are proven by auth-session 15/15, MFA 4/4, verification 14/14 and recovery 8/8 guarded reruns. | Production retention/monitoring remains deployment evidence. |
| M1-030 | Support the approved first-release account-security policy. | Component 6 — component-owned | Implemented and verified | TOTP, backup codes, MFA login, step-up and disablement are proven by MFA 4/4 guarded integration plus unit/browser evidence. | Live key/provider/deployment controls remain separate. |
| M1-031 | Protect authentication and recovery operations against abuse. | Component 6 — component-owned | Implemented and verified | MFA/login/recovery limits and replay protection are proven by 41 guarded tests across auth-session/MFA/verification/recovery. | Production proxy attribution and live abuse monitoring remain separate. |
| M1-032 | Apply appropriate verification and safeguards to consequential account changes. | Component 6 — component-owned | Implemented and verified | Step-up, password, MFA, email-change and recovery safeguards are proven by 41 guarded tests plus browser/unit evidence. | Live provider/deployment behavior remains separate. |

### F. Profile management

| ID | Exact approved requirement | Owner / classification | Status | Repository evidence | Outstanding work or conditions |
|---|---|---|---|---|---|
| M1-033 | Create the personal profile associated with an account. | Shared profile responsibility connected to Component 1 — shared | Implemented and verified | Registration creates `Profile`, unit and browser registration journeys verify profile creation. | Standalone profile-governance owner assignment remains proposed. |
| M1-034 | Support approved fields such as Display Name, biography, interests and profile image. | Shared profile responsibility connected to Component 1 — shared | Partially implemented; managed profile/uploads pending | Profile supports text fields and bounded interests. Legacy avatar/banner URL fields are not an approved first-release implementation; external URL entry/editing must be removed. The complete managed-media plan requires authenticated profile/post/community uploads, GCS quarantine/approved buckets, validation, ClamAV scanning, Neon metadata and private short-lived delivery. | Managed-media implementation, migration authorization, guarded integration, browser upload coverage and production/deployment verification remain outstanding for profile, post and community media. |
| M1-035 | Allow users to update permitted profile information. | Shared profile responsibility connected to Component 1 — shared | Implemented and verified | `PATCH /users/me` is the frontend owner-update route; `PATCH /identity/profile` is a compatibility owner-update route. Both use `UpdateProfileDto` and owner-bound profile updates. The compatibility route now forwards and enforces the active `profile.settings.access` step-up assertion; unit and browser evidence cover permitted fields. | Broader deployed API consistency remains a verification condition, not a duplicate implementation gap. |
| M1-036 | Only authorized users can modify their own profile. | Shared profile responsibility connected to Component 1 — shared | Implemented and verified | `JwtAuthGuard` supplies `request.user.userId`; neither owner update route accepts a target user ID. Both owner update routes require the authenticated profile principal and the primary route/compatibility route enforce the session-bound Profile Settings step-up assertion. | No direct cross-owner mutation path exists; live/database-negative coverage remains separate verification evidence. |
| M1-037 | Keep private contact information protected by default. | Shared profile/privacy responsibility — shared | Implemented, not fully verified | Email is excluded from public projections and legal name is owner-only; unit privacy tests verify this. Verified phone data is private and owner-only, with masked status and no public-profile exposure. | Broader endpoint-by-endpoint verification remains incomplete. |
| M1-038 | Allow a phone number to be added optionally and verified if provided. | Shared profile/privacy responsibility across Components 1 and 3 — shared | Implemented and verified | Optional owner-profile UI; private Profile fields; owner-only request/confirm/status/remove routes; hashed challenges; injectable `PhoneVerificationProvider` with vendor-independent generic webhook adapter. Phone is not required in `CreateUserDto`. Focused unit 4/4; guarded Test integration 5/5 on 2026-11-21 confirms applied migration, persisted verified state and owner isolation; mocked browser flow 1/1 passed. | Live SMS provider selection/configuration/delivery is deployment readiness only; no live provider was configured or tested. |

### G. Privacy and visibility

| ID | Exact approved requirement | Owner / classification | Status | Repository evidence | Outstanding work or conditions |
|---|---|---|---|---|---|
| M1-039 | Users can control approved profile-visibility settings. | Shared profile/privacy responsibility — shared | Implemented and verified | Prisma stores `PUBLIC`, `CONNECTIONS` and `PRIVATE`; `UsersService.ensureProfileAccess` and privacy tests enforce access. Profile Settings includes a visibility editor and owner update API field. | Live deployed consistency remains an environment verification condition. |
| M1-040 | Users can manage approved search-discoverability settings. | Shared profile/privacy responsibility — shared | Partially implemented | Profile visibility and search/profile filters affect discovery, but no explicit discoverability setting or dedicated test was found. | Confirm required discoverability semantics and add explicit setting/workflow if approved. |
| M1-041 | Users can control relevant interaction permissions. | Shared profile/privacy responsibility — shared | Partially implemented | Follow and community/private-post controls exist, but no general interaction-permission model was found. | Approved interaction-permission scope is not represented explicitly. |
| M1-042 | Apply approved follow-request and audience rules. | Shared profile/privacy responsibility — shared | Partially implemented | Public profile and mutual-connection checks exist; follow/upsert and private profile tests exist. | No follow-request approval workflow or fully explicit follow-audience policy was found. |
| M1-043 | Privacy settings must be enforced consistently across relevant API and frontend operations. | Shared profile/privacy responsibility — shared | Partially implemented | Privacy unit tests cover public profiles, owner/legal-name access, connections/private profiles, search and posts/comments. | Profile visibility editor, discoverability, interaction settings and frontend/API consistency remain incomplete. |
| M1-044 | Unauthorized users cannot access protected contact or account information. | Shared profile/privacy responsibility — shared | Implemented, not fully verified | Public profile projections omit email and private legal name; privacy tests reject unauthorized private/connection access. | Phone information is not implemented; integration evidence and broader endpoint-by-endpoint verification remain outstanding. |

### H. Account status and lifecycle

| ID | Exact approved requirement | Owner / classification | Status | Repository evidence | Outstanding work or conditions |
|---|---|---|---|---|---|
| M1-045 | Maintain clearly defined account statuses. | Component 5 — component-owned | Implemented and verified | `AccountStatus` and lifecycle transitions cover ACTIVE, DEACTIVATED, PENDING_DELETION and status tests. | Component 5 remains closed; no implementation reopening is authorized. |
| M1-046 | Users can deactivate their accounts under approved rules. | Component 5 — component-owned | Implemented and verified | `AccountLifecycleService.deactivate`, password confirmation, session revocation, audit and browser/lifecycle integration tests. | Deployment email and production migration conditions remain. |
| M1-047 | Support the approved account-reactivation process. | Component 5 — component-owned | Implemented and verified | Password sign-in reactivation and lifecycle integration/browser tests. | Component 5 remains closed; deployment/live verification is outstanding. |
| M1-048 | Users can request permanent account deletion. | Component 5 — component-owned | Implemented and verified | Deletion request service/controller/UI and 30-day scheduling integration tests. | Backup and external moderation/retention evidence remains deployment-dependent. |
| M1-049 | Users can cancel deletion during the 30-day grace period. | Component 5 — component-owned | Implemented and verified | Scheduled grace period and cancellation-on-sign-in unit/integration/browser evidence. | No additional implementation gap identified. |
| M1-050 | Process eligible active-data deletion after the grace period. | Component 5 — component-owned | Implemented and verified | Daily deletion worker, legal-hold check and cascade/purge logic with integration tests; scheduled records complete within seven days after deadline. | Legal-hold, backup and provider deployment evidence remain outstanding. |
| M1-051 | Apply approved backup, moderation-record and legal-hold retention rules. | Component 5 — component-owned | Partially implemented / external evidence deferred | Legal holds and lifecycle 180-day cleanup exist; no separate moderation-record model or backup cleanup implementation exists. | Per the approved readiness choice, external backup and moderation-record retention evidence is deferred to deployment readiness. No moderation model or external backup integration is added. |

### I. Account recovery and support

| ID | Exact approved requirement | Owner / classification | Status | Repository evidence | Outstanding work or conditions |
|---|---|---|---|---|---|
| M1-052 | Users can initiate account recovery. | Component 4 — component-owned | Implemented and verified | Password recovery and recovery-case endpoints, unit/browser evidence and guarded recovery 8/8 passed on 2026-11-22. | Live email delivery remains deployment-dependent. |
| M1-053 | Recovery requests require appropriate identity verification. | Component 4 — component-owned | Implemented and verified | Case evidence, replacement-email confirmation, role-reviewed decisions and guarded recovery 8/8 passed. | Reviewer procedures/live operations remain deployment conditions. |
| M1-054 | Recovery credentials must be protected against reuse, expiry and unauthorized access. | Component 4 — component-owned | Implemented and verified | Hashed/expiring/purpose-bound tokens, row locks, replay tests and guarded recovery 8/8 passed. | Live provider delivery remains outstanding. |
| M1-055 | Notify users of relevant recovery and credential changes. | Component 4 — component-owned | Implemented, not fully verified | Recovery notification outbox, case/password/MFA notices and unit/browser evidence. | Provider delivery and post-remediation database delivery remain outstanding. |

### J. Data rights

| ID | Exact approved requirement | Owner / classification | Status | Repository evidence | Outstanding work or conditions |
|---|---|---|---|---|---|
| M1-056 | Users can request an eligible export of their personal data. | Shared personal-data export responsibility | Implemented and verified | Owner-authenticated request/list/download routes, persisted export model, active-account eligibility guard and dedicated 6/6 guarded integration evidence exist. | No remaining technical implementation gap. Production/deployment verification remains separate. |
| M1-057 | Verify identity and session before processing or releasing an export. | Shared personal-data export responsibility | Implemented and verified | `JwtAuthGuard`, owner-scoped lookup and dedicated 6/6 route/session tests cover missing, invalid, revoked, expired and cross-account access. | No remaining technical implementation gap; deployed cookie/origin behavior remains separate. |
| M1-058 | Protect export access, status, expiry and unauthorized downloads. | Shared personal-data export responsibility | Implemented and verified | Status/expiry/protected-download implementation and dedicated 6/6 HTTP/header tests cover 24-hour availability, `no-store`, 410 and 404. | No remaining technical implementation gap. |
| M1-059 | Apply approved legal and privacy exclusions. | Shared personal-data export responsibility | Implemented and verified | Explicit allowlists, unit 6/6 and 6/6 guarded integration evidence verify omissions and protected decoys. | No remaining technical implementation gap; no external legal exclusion was invented. |

### K. Identity and authorization foundations

| ID | Exact approved requirement | Owner / classification | Status | Repository evidence | Outstanding work or conditions |
|---|---|---|---|---|---|
| M1-060 | Distinguish the authenticated account from other identity concepts. | Shared identity/authorization responsibility across Components 1–6 | Implemented and verified | JWT `userId/sid`, account and profile records are distinct; guards bind requests to the active account. | No additional implementation gap identified. |
| M1-061 | Correctly establish who owns a profile, post or other resource. | Shared identity/authorization responsibility — shared | Implemented and verified | Profile `userId`, post/comment `authorId`, notification recipient and session ownership checks; unit tests cover owner mutations. | Broader endpoint audit would verify every resource family. |
| M1-062 | Distinguish a person or organization represented by a profile from the account controlling it. | Shared identity/authorization responsibility — shared | Implemented and verified | `Profile.userId` remains the controlling User; `ProfileRepresentationType` distinguishes `INDIVIDUAL` and `ORGANIZATION`; `organizationName` stores organization identity. Existing/new profiles default to `INDIVIDUAL`; owner-bound updates require an organization name for organization profiles and reject invalid types. Public, owner, search and profile display projections include representation safely. | Migration `20261121173500_add_profile_represented_identity` was applied to guarded Neon Test on 2026-11-21 after status confirmed it was the sole pending migration. Prisma reports all 26 migrations applied; focused Test persistence/backfill verification passed 4/4. |
| M1-063 | Restrict administrative actions to appropriately authorized personnel. | Shared identity/administrative authorization — shared | Implemented and verified (repository authorization evidenced) | Recovery and legal-hold reviewer grants, active role-route guards and community `ADMIN`/`MEMBER` roles provide scoped authorization. A dedicated `REVIEWER_ADMINISTRATOR` role is separate from community and ordinary reviewer roles; it may manage only ordinary reviewer assignments. Administrator grant/revoke changes require a distinct second administrator, prohibit self changes and preserve the last active administrator. Security review added CUID-safe identifiers, a schema-declared partial unique index for pending changes and serializable request creation/approval. Expired requests are terminally transitioned before replacement. | Initial provisioning and emergency recovery remain protected infrastructure operations. The user-approved Admin Frontend is a cross-component deliverable within Components 1–6, not a new component; implementation is pending confirmation of the API gaps recorded in the handover. |
| M1-064 | Record consequential privileged operations appropriately. | Shared identity/audit responsibility — shared | Implemented and verified (repository evidence) | Existing `RecoveryAuditEvent` infrastructure records actor, recipient, role, action, outcome and reason for ordinary reviewer grants/revokes and reviewer-administrator changes; successful state/audit changes are transactional, and failed/rejected attempts do not change grant state. Failure-audit persistence errors now surface explicitly rather than being swallowed. Expired approval transitions and failure audits are transactional. Focused unit coverage passed 17/17; a guarded Neon Test integration check confirmed persisted service-generated grant, revoke, request, approval, expiration and failed-attempt audit events on 2026-11-24. | Production persistence and operational audit access remain deployment verification. No real administrator account is provisioned. |

### L. Integration and API consistency

| ID | Exact approved requirement | Owner / classification | Status | Repository evidence | Outstanding work or conditions |
|---|---|---|---|---|---|
| M1-065 | Identity operations are consistently exposed through the approved API. | Shared frontend/API/database integration — shared | Implemented, not fully verified | Identity controller exposes registration, login, MFA, recovery, verification and lifecycle endpoints; the owner update routes share one DTO and service implementation. The four Reviewer Administrator routes are reconciled in `IDENTITY_AUTHENTICATION_API.md` against controller methods, DTOs, service results, `JwtAuthGuard` and `ReviewerAdministratorGuard`; repository-only route-to-catalog consistency was checked. | Live frontend/API consistency and remaining browser/database evidence require verification. The baseline does not require OpenAPI as a separate contract format. |
| M1-066 | Frontend authentication and account-management experiences work with the API. | Shared frontend/API/database integration — shared | Implemented, not fully verified | Shared `lib/api.ts`, `AuthProvider`, authentication/account-security/account-management UI components and mocked Playwright journeys exist. Focused browser evidence passed 4/4 for auth refresh, 3/3 for account security, 3/3 for account management, and 8/8 for the recorded user journeys. | Remaining live deployed-origin/cookie verification and the separately recorded broader browser inconsistencies remain external or separately authorized verification evidence; no repository implementation deficiency is established. |
| M1-067 | Account and identity relationships maintain integrity. | Shared frontend/API/database integration — shared | Implemented and verified | Prisma relations, unique constraints and transactional services maintain users, profiles, sessions and verifications. Migration `20261123043000_add_reviewer_administrator_governance` was applied to guarded Neon Test on 2026-11-24. A focused database-consistency spec passed 3/3, covering migration recording, reviewer grant/change relations (including revoked-by and audit recipient links), invalid foreign-key rejection and pending-request uniqueness with terminal expiration replacement. | Live environment rollout and production/deployment persistence remain separate external conditions. |
| M1-068 | Other first-release modules consume identity and authorization capabilities consistently. | Shared frontend/API/database integration — shared | Implemented, not fully verified | App module integrates identity with posts, comments, reactions, communities, users, notifications and search; shared guards are reused. `OptionalJwtAuthGuard` now enforces the active, verified, unrestricted-session and current-policy conditions before attaching viewer identity. Its focused spec passes 7/7. | Broader cross-module and deployed integration evidence remains outstanding. The baseline does not require a central authorization/contract matrix. |
| M1-069 | Errors do not expose passwords, tokens, private information or internal implementation details. | Shared frontend/API/database integration — shared | Implemented, not fully verified | Repository-only review of the Nest exception pipeline and API exception paths found no dynamic password, token, private-data or internal-error details in client error responses. Login/recovery/link responses are generic; email and phone provider adapters normalize delivery failures; export and health endpoints return generic unavailable responses. Existing focused identity and recovery evidence is recorded in the handover. | Production provider failures and deployed error-response behavior remain unverified. |

### M. Audit, privacy and security

| ID | Exact approved requirement | Owner / classification | Status | Repository evidence | Outstanding work or conditions |
|---|---|---|---|---|---|
| M1-070 | Record relevant sensitive and consequential operations. | Shared audit/privacy/security responsibility — shared | Implemented and verified | Audit writers cover authentication/session, verification, lifecycle, recovery, MFA, personal-data export and reviewer-administration operations. Existing post-remediation guarded Neon Test evidence covers auth-session, recovery, verification and lifecycle events. Focused guarded Test checks on 2026-11-24 confirmed persisted MFA success/failure, export request/ready/download, and reviewer grant/revoke, administrator request/approval/expiration and failed-attempt events. Unit tests cover transactional and audit-failure behavior. | Production rollout and operational audit access remain separate deployment conditions; no Production database was accessed. |
| M1-071 | Restrict access to security records and sensitive account information. | Shared audit/privacy/security responsibility — shared | Implemented and verified (application-level controls evidenced) | JWT/reviewer guards and role-shaped recovery review; public profile projections remove private fields. | Deployed authorization configuration and post-remediation database verification remain operational/verification conditions. |
| M1-072 | Collect and retain only information necessary for approved purposes. | Shared audit/privacy/security responsibility — shared | Repository reconciliation identifies bounded profile/session/audit/recovery/MFA fields and purpose-separated hashes or encryption. Authentication/verification, recovery, MFA and lifecycle retention boundaries are documented and unit-tested. | Verify the repository inventory against approved purposes and complete external moderation/backup data-inventory evidence. |
| M1-073 | Protect credentials, tokens, keys and environment secrets. | Shared audit/privacy/security responsibility — shared | Password scrypt hashing, purpose-separated HMAC/HKDF/AES-GCM, versioned TOTP keyring and environment separation are implemented; focused crypto/JWT/database guards passed 5 suites / 78 tests. | Live Production/Staging key and secret provisioning, backup/rotation rehearsal and secret-manager isolation remain deployment-dependent. |
| M1-074 | Validate untrusted input at appropriate system boundaries. | Shared audit/privacy/security responsibility — shared | Nest global `ValidationPipe` uses whitelist, non-whitelisted-property rejection and transformation; registration, profile/privacy and recovery DTO suites passed 3 suites / 17 tests. | Remaining browser/server edge validation remains covered by M1-075 and live verification. |
| M1-075 | Test authentication, authorization, privacy and account-lifecycle protections. | Shared audit/privacy/security responsibility — shared | Fresh 2026-11-24 full API unit suite passed 41 suites / 319 tests; focused account-security/account-recovery Playwright passed 12/12; API identity-controller/JWT tests passed 27/27 and API type-check passed. The mocked email-verification browser spec passed 10/10 after adding its optional-phone mock. Guarded verification, profile/privacy, auth-session, MFA, recovery, lifecycle and factor-reset evidence is preserved separately. The latest exact-path verification run passed 14/14, and the focused live profile/privacy/API journey plus forged cross-owner case passed 1/1 each. | The finite gap register now separates closed verified cases from remaining work: a consolidated exact post-remediation guarded-Test scope, critical browser/API/Test journeys not already covered by the live profile/privacy journey, and deployed HTTPS/cookie/provider/key/monitoring gates. No additional implementation gap or repeated completed suite is inferred. |

### N. Reliability and operational readiness

| ID | Exact approved requirement | Owner / classification | Status | Repository evidence | Outstanding work or conditions |
|---|---|---|---|---|---|
| M1-076 | Handle email, database and authentication-service failures safely. | Shared reliability/operational responsibility — shared | Implemented, not fully verified | Provider unavailable handling, notification retry/status transitions, transaction rollback and unit tests. Focused reconciliation passed 3 suites / 15 tests on 2026-11-24 across provider, notification retry and health readiness. | Live provider/database/authentication failure drills remain unverified. |
| M1-077 | Prevent inconsistent account states during consequential operations. | Shared reliability/operational responsibility — shared | Transactions and conditional updates cover registration, password/email/recovery/MFA/lifecycle operations. Focused reconciliation passed 6 suites / 98 tests. | Live guarded-database concurrency and post-remediation consistency verification remain outstanding. |
| M1-078 | Provide sufficient monitoring and diagnostics without exposing sensitive data. | Shared reliability/operational responsibility — shared | Implemented; external deployment verification outstanding | Structured service logs and failure logging exist without event payload leakage. Privacy-safe `/health/live` and database-checked `/health/ready` endpoints and Docker readiness healthcheck are implemented; focused 3/3 health-controller unit evidence passed. No repository implementation gap is identified for a specific metrics, alerting or dashboard product because the approved baseline does not prescribe one. | Live alerting, operational dashboards, production diagnostics and deployment monitoring sufficiency require an authorized deployed environment, operational tooling and an operator-provisioned monitoring target. This external dependency must not be approximated with unapproved infrastructure or new services. |
| M1-079 | Support safe retries and recovery from interrupted operations. | Shared reliability/operational responsibility — shared | Implemented; external operational verification outstanding | Refresh rotation preserves a same-key successor for replay-safe retry; consumed recovery tokens and consequential password/reset changes use transactional locking and conditional updates; the encrypted recovery-notification outbox retries failed delivery and recovers interrupted `SENDING` records, with unit coverage for success retry and terminal failure. | The remaining gap is operational, not an identified in-repository recovery implementation defect: authorized provider-outage recovery and production-environment interruption drills must demonstrate recovery against the deployed provider and database environment. No live outage, production interruption or provider access was performed. |
| M1-080 | Prevent development and test operations from affecting production data. | Shared reliability/operational responsibility — shared | Implemented and verified | Environment-specific config, strict APP_ENV/NODE_ENV parity, guarded Test Neon project/branch isolation, production database administration blocking and ordinary-CI credential isolation prevent development/test operations from selecting or using production data. Focused database configuration and guarded runner evidence verify the isolation controls. | No repository isolation gap remains. The protected, human-approved production migration workflow is separate release/deployment work and requires an approved GitHub environment, protected credentials and explicit Production authorization; it does not change M1-080 satisfaction. |

### O. Documentation and release readiness

| ID | Exact approved requirement | Owner / classification | Status | Repository evidence | Outstanding work or conditions |
|---|---|---|---|---|---|
| M1-081 | Document supported identity and authentication endpoints. | Project-wide documentation/release governance — shared/project-wide | Implemented and verified | [`IDENTITY_AUTHENTICATION_API.md`](../IDENTITY_AUTHENTICATION_API.md) reconciles identity, users, recovery-review and legal-hold routes, authorization conventions and verification-token handling. | Reconcile this inventory when controller routes or authorization requirements change. |
| M1-082 | Document required configuration and environment variables. | Project-wide documentation/release governance — shared/project-wide | Implemented and verified | `DATABASE_CONFIGURATION.md`, environment templates and component governance records document database/runtime, test-guard, secret, email, phone and TOTP configuration. The optional phone webhook pair is now reconciled with the environment examples. | Ensure real deployment values remain outside source and verify deployment provisioning. |
| M1-083 | Maintain evidence of relevant unit, integration and end-to-end tests. | Project-wide documentation/release governance — shared/project-wide | Partially satisfied | Repository test scripts and CI cover API unit, Prisma, build/type-check and Playwright browser suites. Dated evidence is kept separate by type and run: the historical 34-suite/263-test API unit result and 7-suite/55-test guarded integration report remain distinct; 33/33 and 41/41 are separate post-remediation aggregates. On 2026-11-24, API unit tests passed 41 suites / 319 tests, focused security/recovery browser tests passed 12/12, mocked email-verification browser tests passed 10/10, and the latest exact guarded Test verification integration run passed 14/14. | No all-suite green result is established. The latest focused integration pass does not resolve historical full-suite/browser failures or missing live combined browser/API/database evidence. Further Test access requires fresh explicit authorization. |
| M1-084 | Document relevant account-security and lifecycle procedures. | Project-wide documentation/release governance — shared/project-wide | Implemented; live execution outstanding | Component 2–6 documents cover recovery, MFA, lifecycle, retention and deployment conditions. [`OPERATIONAL_PROCEDURES.md`](../OPERATIONAL_PROCEDURES.md) now consolidates migration/rollback boundaries, TOTP provisioning/rotation/lost-key recovery, reviewer operations, notification/scheduled-job handling, deletion/backup lifecycle and incident evidence requirements. | The repository procedures are documented, but live operator rehearsal, key backup/recovery execution, provider/backup verification and incident evidence remain deployment-only. These actions require explicit authorization and must not be inferred from documentation. |
| M1-085 | Record unresolved limitations, dependencies and release conditions. | Project-wide documentation/release governance — shared/project-wide | Implemented and verified | Component completion, baseline, database, open-decision and progress documents record and reconcile outstanding conditions. The handover separately distinguishes resolved, external-verification, authorized-action and genuinely outstanding conditions. | Keep records current after any future approval or deployment verification; do not relist superseded conditions such as the Component 5 approval-pending statement. |

## 4. Ownership summary

| Ownership area | Requirement ranges |
|---|---|
| Component 1 | M1-001–008 |
| Component 2 | M1-015–020; M1-022–027 |
| Component 3 | M1-009–014 |
| Component 4 | M1-020–021; M1-052–055 |
| Component 5 | M1-045–051 |
| Component 6 | M1-028–032 |
| Shared profile/profile-privacy responsibility | M1-033–044 |
| Shared personal-data export responsibility | M1-056–059 |
| Shared identity/authorization responsibility | M1-060–064 |
| Shared frontend/API/database integration | M1-065–069 |
| Shared audit/privacy/security responsibility | M1-070–075 |
| Shared reliability/operational responsibility | M1-076–080 |
| Project-wide documentation/release governance | M1-081–085 |

## 5. Implementation and evidence summary

- Registration, authentication, verification, recovery and lifecycle areas have substantial unit, integration or browser evidence.
- Component 6 has strong unit evidence, but post-remediation database persistence and deployment evidence remain outstanding.
- Profile privacy enforcement exists; M1-038 optional phone is implemented and verified, with live provider selection/configuration remaining deployment readiness. Profile visibility editing, discoverability and interaction-permission workflows need reconciliation.
- Personal-data export M1-056–059 implementation and dedicated evidence are reconciled and verified for the technical acceptance conditions.
- General administrative authorization is only partially represented by scoped reviewer and community roles.
- API documentation is reconciled in `IDENTITY_AUTHENTICATION_API.md`; OpenAPI is not mandated by M1-081. Remaining work is live frontend/API consistency and, where required, a separately approved contract format.
- Monitoring, live provider verification and production deployment evidence remain operational conditions.

## 6. Shared responsibilities

### Profile and privacy

M1-033–M1-044 require one accountable shared owner connected to Component 1. Existing profile, user/privacy and frontend code currently span registration and account-management surfaces.

### Personal-data export

M1-056–M1-059 have a shared implementation responsibility. Account deletion under Component 5 remains lifecycle behavior and does not satisfy export.

### Authorization and integration

M1-060–M1-069 require shared ownership across identity, resource modules and API/front-end integration. Existing owner checks and session guards must not be described as a complete general role system unless a baseline decision establishes one.

### Audit, reliability and release

M1-070–M1-085 require shared accountability across Components 2–6 and project operations/documentation.

## 7. Outstanding implementation and verification work

1. Complete live profile visibility, discoverability and interaction/privacy verification; repository DTO, model and route implementations are present.
2. Complete remaining live API/database verification for owner-bound profile updates; the duplicate route implementation gap is reconciled.
3. M1-038 is IMPLEMENTED AND VERIFIED; record live provider selection/configuration/delivery separately as deployment readiness.
4. Preserve M1-056–059 implementation/technical verification; verify only remaining deployment evidence outside the technical acceptance conditions.
5. Establish the general administrative authorization scope and complete audit coverage where required.
6. Reconcile actual route and frontend/API behavior against the existing API inventory; do not introduce OpenAPI or a central contract format unless separately approved.
7. Add or complete database-backed post-remediation verification for applicable Components 3–6 flows.
8. Complete browser-suite consistency work and deployment/provider verification.
9. Complete production monitoring, key, proxy, TLS, backup and rollback evidence.

## 8. Deployment and operational conditions

- Neon Test/development/production environment isolation.
- Production migration approval and protected human-controlled deployment.
- Live email, recovery and security-notification provider verification.
- TOTP key provisioning, rotation and recovery.
- Trusted proxies, TLS, secure cookies and deployed origin behavior.
- Clock synchronization and monitoring.
- Backup expiry and moderation-retention evidence.
- Operational reviewer/admin provisioning and audit monitoring.

## 9. Documentation discrepancies

- [`COMPONENT_5_ACCOUNT_MANAGEMENT.md`](../COMPONENT_5_ACCOUNT_MANAGEMENT.md) is reconciled to CONDITIONAL APPROVAL — CLOSED.
- Privacy and terms pages remain drafts pending legal/product approval; deletion and lifecycle statements have been reconciled with the implemented 30-day grace-period lifecycle and external retention remains deployment-dependent.
- Component 6 completion records contain pre-remediation totals and should not be substituted for post-remediation database evidence.

## 10. Final outstanding-work summary

The following requirements are not fully supported by repository evidence:

- M1-003: global scope approved 2026-11-22; legal/sanctions/service-restriction verification remains outstanding.
- M1-039–M1-042: profile and privacy controls.
- M1-051: backup/moderation external evidence deferred to deployment readiness.
- M1-056–M1-059: personal-data export implementation/dedicated evidence is reconciled and verified for technical acceptance conditions; deployment evidence remains separate.
- M1-062: explicit individual/organization representation is implemented and verified; migration and persisted Test verification are complete.
- M1-063–M1-064: reviewer-administrator authorization and privileged-action accountability are implemented at repository level; live provisioning and database/audit persistence remain external verification.
- M1-065: Reviewer Administrator routes are reconciled and repository route-to-catalog consistency is verified; broader live frontend/API consistency and browser/database evidence remain outstanding.
- M1-066: frontend/authentication account-management implementation and focused browser evidence are reconciled; live deployed-origin/cookie verification remains external.
- M1-067: account and identity relationship integrity is implemented and verified in guarded Neon Test; live environment rollout remains external.
- M1-068: optional viewer identity now follows the canonical session and policy-acceptance requirements; broader integration evidence remains.
- M1-069: repository error-response review is complete; production-provider and deployed error-response verification remains.
- M1-071–M1-073: general audit access, data inventory and live secret operations.
- M1-078: authorized-deployment monitoring/alerting/dashboard evidence remains outstanding.
- M1-079: authorized provider-outage and interrupted-operation recovery evidence remains outstanding.
- M1-081: reconciled supported identity/authentication API documentation is complete.
- M1-084: repository procedures are consolidated; live operator, key, backup and incident execution remains deployment-only.

Conditional component approval is not production readiness and does not convert missing or partially implemented requirements into implemented and verified.

## 11. Governance and approval status

**Document status:** **PROPOSED — PENDING USER APPROVAL**

Approval of this register will establish ownership mapping only. It will not:

- Change Component 1–6 approvals.
- Mark a requirement implementation complete.
- Establish production readiness.
- Authorize Component 7 or any additional component.
- Authorize migrations, database-writing tests or production deployment.
