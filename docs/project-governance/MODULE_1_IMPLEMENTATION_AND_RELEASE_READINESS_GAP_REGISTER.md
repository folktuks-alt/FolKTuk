# FolkTuk — Module 1 Implementation and Release-Readiness Gap Register

**Status:** APPROVED
**Version:** 1.0
**Last updated:** 23 November 2026
**Approved:** 20 November 2026

## Purpose

This register assesses M1-001 through M1-085 against the repository's implementation and verification evidence. It does not change the approved requirements, component boundaries or approval statuses.

Authority:

- [`MODULE_1_FIRST_RELEASE_REQUIREMENTS_BASELINE_v1.0.md`](./MODULE_1_FIRST_RELEASE_REQUIREMENTS_BASELINE_v1.0.md)
- [`MODULE_1_OWNERSHIP_REGISTER.md`](./MODULE_1_OWNERSHIP_REGISTER.md)
- [`COMPONENT_APPROVAL_REGISTER.md`](./COMPONENT_APPROVAL_REGISTER.md)

Status meanings:

- **Implemented and verified** — implementation exists and available evidence confirms the behavior.
- **Implemented, not fully verified** — implementation exists, but persistence, end-to-end, provider or production evidence remains incomplete.
- **Partially implemented** — some required behavior exists, but a material part is absent or not verified.
- **Not implemented** — required capability was not found.
- **Blocked** — an external decision, service or approval prevents completion.
- **Deferred** — outside the established implementation scope.
- **Deployment-dependent** is a release condition, not a separate implementation status.

### Evidence traceability convention

Repository paths below are repository-relative. “Passed test” means a result is recorded in the repository's component completion/governance documents or in an identified suite run. “Test exists; pass status outstanding” means only that the test file or test name exists and has not been recorded as passed in the cited evidence. Recorded suite runs should be read as evidence on their recorded date, not as post-remediation evidence unless the record says it was rerun afterward.

Test names and spec files in the tables identify available test evidence; by themselves they do not prove that the test was run or passed. The following repository records report outcomes. A document's last-updated date is not treated as a test-run date unless the record explicitly says so.

| Repository evidence record | Outcome stated in the record | Date traceability and limitation |
|---|---|---|
| [`PROJECT_PROGRESS_AND_HANDOVER.md`](./PROJECT_PROGRESS_AND_HANDOVER.md) | Final full API unit suite: 34 suites / 263 tests; guarded profile/privacy integration: 7 tests; focused profile/privacy browser spec: 6 tests; API/web lint, builds and Prisma schema validation passed. | 2026-11-20 results are recorded. Browser route tests use mocked API responses and do not replace live API/database-browser verification. Historical component totals remain separate and must not be added. |
| [`COMPONENT_2_AUTHENTICATION_COMPLETION.md`](../COMPONENT_2_AUTHENTICATION_COMPLETION.md) | Focused identity unit tests: 26/26; other focused suites: 24/24; session integration: 14/14; combined authentication-session and verification integration: 20/20; focused browser authentication: 4/4; typecheck/build evidence. | No test-run date is stated. These are recorded component results, not a current rerun. |
| [`COMPONENT_3_ACCOUNT_VERIFICATION.md`](../COMPONENT_3_ACCOUNT_VERIFICATION.md) | API unit suite: 20 suites / 129 tests; Test branch guard: 6 tests; guarded integration: 2 suites / 26 tests; verification browser spec: 10 cases passed within a browser run of 20/22. | No test-run date is stated. The browser record is not an all-green full-browser result. |
| [`COMPONENT_4_ACCOUNT_RECOVERY.md`](../COMPONENT_4_ACCOUNT_RECOVERY.md) | API unit suite: 25 suites / 167 tests; guarded recovery integration: 1 suite / 7 tests; recovery browser spec: 6 tests; API/web checks recorded as passed. | No test-run date is stated. The integration result is the recorded guarded Test-branch run; it is not evidence of a post-remediation rerun unless explicitly identified as such. |
| [`COMPONENT_5_ACCOUNT_MANAGEMENT.md`](../COMPONENT_5_ACCOUNT_MANAGEMENT.md) | API unit suite: 27 suites / 178 tests; lifecycle integration: 1 suite / 4 tests; focused account-management browser spec: 3 tests. The record also includes full-browser runs with failures, alongside earlier/later partial passes. | No test-run date is stated. Do not characterize the full browser suite as green. Component 5 remains `CONDITIONAL APPROVAL — CLOSED`. |
| [`COMPONENT_6_ACCOUNT_SECURITY.md`](../COMPONENT_6_ACCOUNT_SECURITY.md) | Full API unit suite: 34 suites / 254 tests before the final policy-only update; latest focused MFA policy suite: 10/10; other focused remediation suites: 113/113; guarded integration: 45/45 pre-remediation; separately recorded focused browser totals include account-security 6/6, auth-refresh 4/4 and account-management 3/3. | No execution date is stated. The 45/45 database result is explicitly pre-remediation; post-remediation guarded database evidence remains outstanding. Historical browser totals remain separate and must not be combined as a single run. |
| [`profile-privacy.integration-spec.ts`](../../apps/api/src/identity/profile-privacy.integration-spec.ts) | Guarded Neon Test profile/privacy integration suite: 1 suite / 7 tests passed on 2026-11-20. | The run verified interests persistence, visibility transitions, search, follow semantics, private-community activity/comments, nested projections and reactions against the pinned Test branch. Browser persistence and production/deployment verification remain outstanding. |
| [Profile/privacy Playwright spec](../../apps/web/e2e/profile-privacy.spec.ts) | Focused mocked browser privacy suite: 6 tests passed on 2026-11-20. | Browser-route coverage verifies interest/visibility editing UI, PUBLIC/CONNECTIONS/PRIVATE rendering, private-follow behavior, search visibility, private-community/comment restrictions and privacy-safe nested/notification surfaces. It does not constitute database-backed persistence or live API verification. |
| [Personal data export unit/controller tests](../../apps/api/src/identity/personal-data-export.service.spec.ts) | 16 focused export/controller tests passed on 2026-11-20. | Unit/controller evidence covers owner routing, ZIP JSON category files and `README.txt`, exclusions, expiry, deleted accounts and cross-account denial. All category collections are unbounded rather than silently capped. It is mocked/unit evidence, not database-backed verification. |
| [Personal data export browser test](../../apps/web/e2e/profile-privacy.spec.ts) | 1 focused personal-export browser test passed on 2026-11-20. | It verifies the mocked request/download UI, ready state and 24-hour presentation only. It does not replace live API or database verification. |
| Personal-data export migration and integration evidence | The `20261120150000_add_personal_data_export` migration was applied to the approved Neon Test branch. The dedicated [`personal-data-export.integration-spec.ts`](../../apps/api/src/identity/personal-data-export.integration-spec.ts) passed 6/6 tests. | Reconciliation date: 2026-11-22. M1-056–M1-059 are **IMPLEMENTED AND VERIFIED** for the approved technical acceptance conditions. Live production/deployment evidence remains separate. |
| Latest supplied guarded integration report | 7 suites run: 3 suites passed and 4 suites failed; 55 tests run: 29 passed and 26 failed. Personal-data export, authentication session and MFA integration specs passed. Profile privacy had seven Jest 5-second test timeouts; recovery had a Prisma interactive transaction exceed 5 seconds at 5,284 ms; email verification and account lifecycle failed test-module compilation because `PersonalDataExportService` was not registered. | This was a guarded full integration run, not a successful full integration suite. It establishes dedicated export-spec pass evidence and identifies test/remediation failures described below. |
| Focused remediation integration run | Profile privacy 7/7, email verification 14/14, recovery 8/8 and account lifecycle 4/4 passed in the separate focused remediation run. | These suites are supporting M1 evidence only. They do not replace export request, authorization, expiry or exclusion acceptance evidence. |

The reported component totals are historical evidence snapshots from different runs and must not be added together. Existing test files without a recorded outcome are “test exists; pass status outstanding.” Production/provider behavior, external retention and deployment controls are unverified unless a cited record explicitly confirms them. No current test-suite rerun is claimed by this register.

## Executive status

Components 1–6 remain conditionally approved as established. The repository is not production-ready on current evidence.

- Strongest recorded evidence: API unit, focused integration and browser results in the component records and the application-level privacy and role/authorization tests. These are historical outcomes; they are not current reruns or production evidence.
- M1-062 represented identity is implemented and verified for the approved first-release scope. M1-038 is implemented and verified; selection/configuration of a live SMS provider remains deployment readiness. Personal-data export M1-056–M1-059 is implemented and verified for the technical acceptance conditions.
- Approved profile/privacy decisions for M1-034 and M1-039–M1-043 are recorded in [`PROJECT_DECISIONS_REGISTER.md`](./PROJECT_DECISIONS_REGISTER.md); implementation and verification remain incomplete where repository evidence shows existing gaps.
- Major verification gaps: post-remediation guarded database reruns, applicable regional-scope identification, profile/API/browser consistency, operational monitoring sufficiency and production origin/cookie/key/clock evidence. M1-081 route documentation is reconciled and does not require OpenAPI; live phone-provider delivery remains a separate deployment-readiness condition.
- Major operational gaps: migration/rollback approval, external moderation/backup retention, provider configuration, trusted proxies, TOTP key provisioning and production monitoring.

## Evidence traceability index

The following identifies repository-relative implementation and test-source evidence by requirement category. Test names are not standalone pass reports; use the evidence ledger above for recorded outcomes and dates. Where a category-specific run is not recorded there, the tests listed below are existing test sources, not a claim that those exact assertions were rerun or passed.

| Category | Exact implementation paths | Test-source evidence and result qualification |
|---|---|---|
| M1-001–008 | `apps/api/src/identity/dto/create-user.dto.ts`, `apps/api/src/identity/identity.service.ts`, `apps/api/src/identity/identity.controller.ts`, `apps/api/prisma/schema.prisma`, `apps/web/app/register/page.tsx`, `apps/web/e2e/journeys.spec.ts` | Unit test sources include `rejects underage registration`, `requires both mandatory policy acceptances`, `checks Folk ID uniqueness and records policy consent separately from marketing`, `creates the account, acceptance history, consent, and token in one transaction`, and `acknowledges duplicate email and Folk ID`. The aggregate API suite result is in [`PROJECT_PROGRESS_AND_HANDOVER.md`](./PROJECT_PROGRESS_AND_HANDOVER.md); no standalone Component 1 result or dated browser pass is recorded. |
| M1-009–014 | `apps/api/src/identity/identity.service.ts`, `apps/api/src/identity/identity.controller.ts`, `apps/api/src/identity/verification-email.service.ts`, `apps/api/prisma/schema.prisma`, `apps/web/app/verify-email/page.tsx`, `apps/web/e2e/email-verification.spec.ts` | Test sources include token-hash/activation, expiry, replay and competing-consumption cases. [`COMPONENT_3_ACCOUNT_VERIFICATION.md`](../COMPONENT_3_ACCOUNT_VERIFICATION.md) records 2 guarded integration suites / 26 tests and 10 verification browser cases passed within a 20/22 browser run; no run date is stated. Live provider delivery remains outstanding. |
| M1-015–021 | `apps/api/src/identity/identity.service.ts`, `apps/api/src/identity/identity.controller.ts`, `apps/api/src/identity/auth-session.service.ts`, `apps/api/src/identity/password-hasher.ts`, `apps/api/src/identity/recovery.service.ts`, `apps/web/app/login/page.tsx`, `apps/web/components/security-settings.tsx` | Test sources cover generic invalid credentials, password/session revocation and recovery. [`COMPONENT_2_AUTHENTICATION_COMPLETION.md`](../COMPONENT_2_AUTHENTICATION_COMPLETION.md) records focused unit and integration results; Component 4 results are in [`COMPONENT_4_ACCOUNT_RECOVERY.md`](../COMPONENT_4_ACCOUNT_RECOVERY.md). No run dates are stated. Browser password-change and post-remediation guarded reruns remain outstanding. |
| M1-022–027 | `apps/api/src/identity/auth-session.service.ts`, `apps/api/src/identity/guards/jwt-auth.guard.ts`, `apps/api/prisma/schema.prisma`, `apps/web/components/security-settings.tsx`, `apps/web/e2e/auth-refresh.spec.ts`, `apps/web/e2e/account-security.spec.ts` | Session creation, refresh rotation/reuse, logout, revocation and expiry test sources are present; recorded suite outcomes are in [`COMPONENT_2_AUTHENTICATION_COMPLETION.md`](../COMPONENT_2_AUTHENTICATION_COMPLETION.md) and [`COMPONENT_6_ACCOUNT_SECURITY.md`](../COMPONENT_6_ACCOUNT_SECURITY.md). Their execution dates are not stated. Trusted-proxy/live-cookie verification remains outstanding. |
| M1-028–032 | `apps/api/src/identity/mfa.service.ts`, `apps/api/src/identity/mfa-rate-limit-policy.ts`, `apps/api/src/identity/step-up.service.ts`, `apps/api/src/identity/recovery-notification.service.ts`, `apps/api/src/identity/mfa-crypto.service.ts`, `apps/api/prisma/schema.prisma`, `apps/web/components/mfa-settings.tsx`, `apps/web/e2e/account-security.spec.ts` | Test sources cover progressive MFA blocks, challenge/backup-code/TOTP consumption, step-up audit and notifications. [`COMPONENT_6_ACCOUNT_SECURITY.md`](../COMPONENT_6_ACCOUNT_SECURITY.md) records 10 focused MFA tests and 113 other remediation unit tests; the 45-test guarded integration result is pre-remediation. No execution dates are stated. |
| M1-033–038 | `apps/api/prisma/schema.prisma`, `apps/api/src/identity/dto/create-user.dto.ts`, `apps/api/src/identity/dto/phone-verification.dto.ts`, `apps/api/src/identity/phone-verification.service.ts`, `apps/api/src/identity/identity.controller.ts`, `apps/web/components/phone-verification-settings.tsx`, `apps/web/app/profile/page.tsx` | M1-038 uses the injectable `PhoneVerificationProvider` token with a vendor-independent generic webhook adapter; the phone remains absent from registration DTO requirements. The optional profile UI and owner-only API flow are present. Focused unit 4/4; guarded Test integration 5/5 on 2026-11-21 confirmed the phone migration is applied, persisted verification, invalid-code handling, removal, unauthenticated denial and cross-owner isolation. Focused mocked browser journey 1/1 passed. Live provider selection/configuration remains deployment readiness; no live provider was configured or tested. |
| M1-039–M1-044 | `apps/api/prisma/schema.prisma`, `apps/api/src/users/users.service.ts`, `apps/api/src/users/privacy.service.spec.ts`, `apps/api/src/search/search.service.ts`, `apps/api/src/posts/posts.service.ts`, `apps/api/src/comments/comments.service.ts` | Privacy test sources cover mutual-connection, private-profile, follower and public-profile access. Focused guarded rerun on 2026-11-22 passed 7/7. Broader live frontend/database and deployment coverage remain unverified. |
| M1-052–M1-055 | `apps/api/src/identity/recovery.service.ts`, `apps/api/src/identity/recovery-review.controller.ts`, `apps/api/src/identity/recovery-notification.service.ts`, `apps/api/src/identity/recovery-retention.service.ts`, `apps/api/prisma/schema.prisma`, `apps/web/app/recover/` | Recovery test sources cover atomic reset/audit, independently reviewed MFA reset, compromise reports and scoped reviewer grants. Final guarded rerun on 2026-11-22 passed 8/8 after the lost-email decision transaction received bounded 20-second interactive timeout options. M1-055 notification provider/persistence evidence remains outstanding. |
| M1-056–M1-059 | Export service, routes, migration, unit/controller tests, a 6/6 focused unit spec, a 6/6 dedicated integration spec and a mocked-browser test exist. | The export implementation and all approved technical acceptance conditions are reconciled and verified. Live production/deployment evidence remains separate. |
| M1-060–M1-064 | `apps/api/src/identity/guards/jwt-auth.guard.ts`, `apps/api/src/identity/guards/optional-jwt-auth.guard.ts`, `apps/api/src/identity/guards/recovery-reviewer.guard.ts`, `apps/api/src/identity/account-legal-hold.controller.ts`, `apps/api/src/users/users.service.ts`, `apps/api/src/posts/posts.service.ts`, `apps/api/src/comments/comments.service.ts`, `apps/api/prisma/schema.prisma` | M1-062 now has explicit `ProfileRepresentationType` values, organization name data, owner-bound update validation, public/owner projections and search/display support. DTO/service/browser tests cover individual preservation, organization validation and invalid types. Migration `20261121173500_add_profile_represented_identity` was applied and persisted 4/4 guarded Test verification. |
| M1-065–M1-069 | `apps/api/src/main.ts`, `apps/api/src/app.module.ts`, `apps/api/src/identity/identity.controller.ts`, `apps/api/src/users/users.controller.ts`, `apps/api/src/prisma/prisma.service.ts`, `apps/web/lib/api.ts`, `apps/web/lib/types.ts`, `apps/web/e2e/` | Controller/DTO/unit/browser test sources exist. Browser run records and remaining integration verification are in the component records above. The baseline does not mandate OpenAPI or a central contract-test format. |
| M1-070–M1-075 | `apps/api/src/identity/audit-retention.service.ts`, `apps/api/src/identity/audit-retention.service.spec.ts`, `apps/api/src/identity/recovery-retention.service.ts`, `apps/api/src/identity/recovery-notification.service.spec.ts`, `apps/api/src/identity/mfa.service.spec.ts`, `apps/api/src/main.ts` | Test sources cover audit cutoffs, notification enqueue/delivery/retry and MFA audit/rate limiting. Component 6 records unit-level audit/access-control evidence; post-remediation database persistence and deployment verification remain outstanding. |
| M1-076–M1-080 | `apps/api/src/prisma/database-config.ts`, `apps/api/src/prisma/database-config.spec.ts`, `apps/api/src/identity/database-test-guard.spec.ts`, `apps/api/test/database-test-guard.cjs`, `apps/api/test/run-integration.cjs`, `.github/workflows/ci.yml`, `apps/api/src/identity/recovery-notification.service.ts` | Test sources cover environment isolation, separate Test branch selection, shared-branch rejection, production database-admin blocking and notification retries. Aggregate API unit outcomes are recorded in [`PROJECT_PROGRESS_AND_HANDOVER.md`](./PROJECT_PROGRESS_AND_HANDOVER.md); no dedicated dated M1-076–080 report is identified. Live provider/database failure drills remain unavailable. |
| M1-081–M1-085 | `docs/`, `docs/DATABASE_CONFIGURATION.md`, `docs/COMPONENT_*_*.md`, `apps/api/test/jest*.json`, `.github/workflows/ci.yml`, `docs/project-governance/` | Component documentation and controller/DTO sources exist; confirm endpoint coverage against M1-081, which does not prescribe OpenAPI. Test outcomes and limitations are recorded above. Some operational procedures and post-remediation evidence remain outstanding. |

## Requirement-by-requirement findings

### A. Account creation and identity

| ID | Requirement | Implementation status | Evidence | Gap/release condition |
|---|---|---|---|---|
| M1-001 | Eligible individuals can create FolkTuk accounts. | Implemented and verified | `IdentityController.createUser`, `IdentityService.createUser`, registration unit tests and `journeys.spec.ts` registration case. | Standalone Component 1 completion record remains absent; regional eligibility is separately assessed by M1-003. |
| M1-002 | Collect all required registration information, including date of birth and email. | Implemented and verified | `CreateUserDto`, `createRegistration`, `create-user.dto.spec.ts`, underage/policy/account-creation service tests and the registration browser journey. Focused verification on 2026-11-21: DTO 4/4 and registration browser journey 1/1 passed. | No standalone Component 1 completion document remains, but the registration-field acceptance evidence is complete for M1-002. |
| M1-003 | Enforce minimum age and applicable regional restrictions. | Implemented, not fully verified | Global first release was approved on 2026-11-22. Minimum age 15 is enforced in `IdentityService.createUser`; the underage-registration test exists and registration UI states the age limit. Repository inspection found no country/region field or geographic restriction mechanism. | Worldwide availability is subject to applicable laws, sanctions/service restrictions and operational capability. No country exclusion list or registration geography field is approved. Verify any legal restriction dependency separately; no additional implementation is established without verified evidence. |
| M1-004 | Record terms and policy acceptance. | Implemented and verified | `PolicyAcceptance`, `MarketingConsentRecord`, registration transaction and unit tests. | Effective deployed policy versions remain a release condition. |
| M1-005 | Each account receives a unique permanent internal identifier. | Implemented and verified | `User.id`, Prisma CUID default and transaction-created account. | Persistence/race verification is not a standalone Component 1 record. |
| M1-006 | Unique Folk ID with mandatory f@ prefix. | Implemented and verified | `CreateUserDto` regex, unique `Profile.username`, unit uniqueness tests. | Database integration uniqueness/race evidence could be stronger. |
| M1-007 | Display Name remains separate from Folk ID. | Implemented and verified | `CreateUserDto`, `Profile.displayName` and `Profile.username`; registration tests. | No additional gap identified. |
| M1-008 | Prevent duplicate/conflicting identities according to approved rules. | Implemented, not fully verified | Registration email/Folk ID duplicate checks and privacy-safe acknowledgement tests. | Database race protection lacks a dedicated standalone verification record. |

### B. Email verification

| ID | Requirement | Implementation status | Evidence | Gap/release condition |
|---|---|---|---|---|
| M1-009 | Send verification message after registration. | Implemented, not fully verified | `IdentityService.sendVerification`, `VerificationEmailService`, registration unit/browser tests. | Live provider delivery and migration/deployment verification remain outstanding. |
| M1-010 | Securely generate, store and validate verification credentials. | Implemented and verified | High-entropy tokens, SHA-256 storage, purpose/side binding and unit/integration tests. | Production provider delivery and migration application remain deployment conditions. |
| M1-011 | Expired credentials cannot activate an account. | Implemented and verified | `IdentityService.verifyEmail` expiry checks and unit tests for expired challenges. | Live database/provider verification remains deployment-dependent. |
| M1-012 | Verification credentials are single-use. | Implemented and verified | Conditional transactional consumption and replay tests. | No additional implementation gap identified. |
| M1-013 | Account cannot activate before verification succeeds. | Implemented and verified | `PENDING_VERIFICATION`, `emailVerifiedAt` login checks and unverified-account tests. | Live database activation evidence remains deployment-dependent. |
| M1-014 | Resend verification under appropriate limits. | Implemented and verified | `resendVerification`, independent resend limits and verification unit/E2E coverage. | Live provider delivery remains deployment-dependent. |

### C. Authentication and credentials

| ID | Requirement | Implementation status | Evidence | Gap/release condition |
|---|---|---|---|---|
| M1-015 | Sign in using Folk ID or email and password. | Implemented and verified | `IdentityService.login`, unit/integration/browser tests. | Deployed origin/cookie behavior remains outstanding. |
| M1-016 | Store passwords with secure hashing. | Implemented and verified | Repository-relative implementation: `apps/api/src/identity/password-hasher.ts`; test source: `apps/api/src/identity/identity.service.spec.ts` checks that stored hashes do not contain plaintext and that the password verifies. Suite outcomes are recorded in the evidence ledger above; no requirement-specific run date is stated. | No separate password-hash deployment issue identified. |
| M1-017 | Users can securely terminate sessions. | Implemented and verified | Logout/session revocation service and unit/integration/E2E evidence. | Deployed cookie behavior remains deployment-dependent. |
| M1-018 | Failed authentication does not expose sensitive information. | Implemented and verified | Generic invalid-credentials response and dummy hash tests. | Live abuse-monitoring evidence remains operational. |
| M1-019 | Apply authentication abuse protection. | Implemented and verified | IP/identifier login rate limits and unit/integration tests. | Lockout monitoring and trusted-proxy production attribution remain. |
| M1-020 | Authenticated users can securely change passwords. | Implemented and verified | `PATCH /identity/password` verifies current password and step-up, atomically updates the password and revokes MFA challenges/sessions/refresh tokens. Identity unit 34/34, auth-session unit 10/10, focused password browser 1/1 and guarded auth-session integration 15/15 passed on 2026-11-22. | Live/deployed cookie behavior remains deployment evidence. |
| M1-021 | Password recovery is verified and protected. | Implemented and verified | Recovery service/UI, purpose-bound reset tokens, replay protection and session invalidation are implemented. Recovery unit 20/20, focused recovery browser 3/3 and guarded recovery integration 8/8 passed. | Live email/provider delivery remains outstanding; protected recovery database behavior is verified. |

### D. Session and device management

| ID | Requirement | Implementation status | Evidence | Gap/release condition |
|---|---|---|---|---|
| M1-022 | Successful authentication creates a managed session. | Implemented and verified | `AuthSessionService.createSession`, refresh/session persistence and integration tests. | Secure deployed cookie verification remains outstanding. |
| M1-023 | Protected operations require valid authentication. | Implemented and verified | `JwtAuthGuard`, active-session/status/policy checks and unit/controller tests. | No additional implementation gap identified. |
| M1-024 | Sessions expire according to approved policies. | Implemented and verified | Seven-day idle and 30-day absolute expiry implementation/tests. | Production cleanup verification remains deployment-dependent. |
| M1-025 | Users can terminate sessions securely. | Implemented and verified | Individual, other-session and logout revocation evidence. | Deployed refresh-cookie behavior remains outstanding. |
| M1-026 | Credential/security changes invalidate sessions where required. | Implemented and verified | Password, MFA, email-change and recovery transaction paths revoke sessions and refresh tokens. Auth-session 15/15, MFA 4/4, verification 14/14 and recovery 8/8 guarded reruns passed on 2026-11-22. | Live deployed-cookie and trusted-proxy behavior remain deployment evidence. |
| M1-027 | Session/device security information is supported. | Implemented, not fully verified | Browser/OS descriptions, keyed IP hash, device label and last-refresh fields/tests. | Trusted-proxy configuration and live IP attribution remain unverified. |

### E. Account security

| ID | Requirement | Implementation status | Evidence | Gap/release condition |
|---|---|---|---|---|
| M1-028 | Notify users about account-security events. | Implemented, not fully verified | `RecoveryNotificationService`, password/MFA/session notice unit tests, and guarded recovery/email/lifecycle integrations cover event paths. | Live provider delivery and post-remediation notification persistence/cleanup remain outstanding. |
| M1-029 | Record relevant authentication/account-security events. | Implemented and verified | MFA/password/session/recovery audit writers and 41 focused guarded tests prove persisted audit outcomes across auth-session, MFA, verification and recovery suites. | Production audit retention/monitoring remains deployment evidence. |
| M1-030 | Support first-release account-security policy. | Implemented and verified | TOTP, backup codes, MFA login challenge, step-up and disablement are verified by MFA 4/4 guarded integration plus browser/unit evidence. | Live key provisioning/provider/deployment controls remain separate. |
| M1-031 | Protect authentication/recovery against abuse. | Implemented and verified | Login/MFA/recovery limits, replay protection and progressive MFA policy are covered by 41 focused guarded tests and unit policy tests. | Production proxy attribution and live abuse monitoring remain deployment evidence. |
| M1-032 | Safeguard consequential account changes. | Implemented and verified | Step-up, password/email/lifecycle/recovery protections are covered by auth-session 15/15, MFA 4/4, verification 14/14 and recovery 8/8 guarded reruns plus browser/unit evidence. | Live provider/deployment behavior remains separate. |

### F. Profile management

| ID | Requirement | Implementation status | Evidence | Gap/release condition |
|---|---|---|---|---|
| M1-033 | Create a personal profile with each account. | Implemented and verified | Registration creates `Profile`; unit/browser registration evidence. | No standalone Component 1 profile completion record. |
| M1-034 | Support approved profile fields. | Implemented, not fully verified | Username/Folk ID, display name, legal name, bio, avatar and banner exist. Interests use a flexible bounded text list in the DTO, Prisma `Profile.interests`, owner profile editor and public/owner profile projections. Guarded Test database coverage and focused mocked browser coverage passed for create/update/remove/deduplication/retrieval and validation. | Live browser persistence and production/deployment verification remain outstanding. |
| M1-035 | Allow permitted profile updates. | Implemented and verified | `/users/me` is the frontend owner-update route; `/identity/profile` is a compatibility owner-update route. Both use `UpdateProfileDto` and `IdentityService.updateProfile`, with unit/browser coverage. | Broader live API/database consistency remains a verification condition, not a duplicate implementation gap. |
| M1-036 | Only authorized users modify their own profile. | Implemented and verified | JWT guard supplies `userId`; neither update route accepts a target user ID, and both update the authenticated account's profile. | No direct cross-owner mutation path exists; live/database-negative coverage remains separate verification evidence. |
| M1-037 | Keep private contact information protected. | Implemented, not fully verified | Email excluded from public profile; legal name owner-only; privacy unit tests. Verified phone data is private and owner-only, with masked status and no public-profile exposure. | Broader endpoint-by-endpoint verification remains incomplete. |
| M1-038 | Optional phone number can be added and verified. | Implemented and verified | Optional Profile UI, private Profile fields, owner-only request/confirm/status/remove routes, hashed challenge codes and injectable vendor-independent provider abstraction. `CreateUserDto` does not require phone data. Focused unit 4/4; guarded Test integration 5/5 on 2026-11-21 confirms applied migration, persisted state and owner isolation; mocked browser flow 1/1. | Live SMS provider selection, configuration and delivery are deployment readiness only; no provider is selected, configured or authorized at this stage. |

### G. Privacy and visibility

| ID | Requirement | Implementation status | Evidence | Gap/release condition |
|---|---|---|---|---|
| M1-039 | Users control approved profile visibility. | Implemented, not fully verified | `PUBLIC`, `CONNECTIONS`, `PRIVATE` storage and access enforcement exist. The DTO and owner profile editor expose and validate the existing enum, with `PUBLIC` preserved as the Prisma default. Guarded Test database and focused mocked browser coverage passed across PUBLIC/CONNECTIONS/PRIVATE states. | Live persistence and production/deployment verification remain outstanding. |
| M1-040 | Users manage approved search-discoverability settings. | Implemented, not fully verified | Profile visibility controls search/profile/post filtering, and no separate discoverability setting was added. Guarded Test database coverage passed for PRIVATE exclusion and PUBLIC visibility; focused browser route coverage passed for public and private search. | Live API result and CONNECTIONS-search edge verification remain outstanding. |
| M1-041 | Users control relevant interaction permissions. | Implemented, not fully verified | Existing follow, private-community, private-post and profile visibility rules are available. Guarded Test coverage passed comment/reaction access and focused browser route coverage passed privacy surfaces. | Broader live endpoint/browser verification remains outstanding. |
| M1-042 | Apply approved follow-request and audience rules. | Implemented, not fully verified | Immediate follow/unfollow and mutual-connection checks remain unchanged. The guarded Test suite passed one-way-follow denial and mutual-CONNECTIONS access assertions; focused browser coverage passed immediate private-follow behavior and nested/notification surfaces. | No follow-request workflow was added. Live API and remaining browser evidence remain outstanding. |
| M1-043 | Privacy settings enforce consistently across API/frontend. | Implemented, not fully verified | Profile activity, comments, nested follower/following profiles and notification actors are covered by guarded Test database assertions and focused mocked browser coverage. | Broader live endpoint-by-endpoint and production/browser privacy coverage remain outstanding. |
| M1-044 | Unauthorized users cannot access protected contact/account information. | Implemented, not fully verified | Public profile projections and privacy unit tests. | Phone absent and broad endpoint verification is incomplete. |

### H. Account status and lifecycle

| ID | Requirement | Implementation status | Evidence | Gap/release condition |
|---|---|---|---|---|
| M1-045 | Maintain clearly defined account statuses. | Implemented and verified | `AccountStatus`, lifecycle transitions and integration/unit tests. | Component 5 remains closed. |
| M1-046 | Users can deactivate accounts. | Implemented and verified | `AccountLifecycleService.deactivate`, session revocation, audit, UI and integration/browser tests. | Live email/provider and production migration conditions remain. |
| M1-047 | Support account reactivation. | Implemented and verified | Password sign-in reactivation, integration/browser evidence. | Deployment/live verification remains. |
| M1-048 | Users can request permanent deletion. | Implemented and verified | Deletion API/UI and 30-day scheduling tests. | Backup/moderation-retention evidence remains deployment-dependent. |
| M1-049 | Users can cancel deletion in 30-day grace period. | Implemented and verified | Cancellation and expired-grace integration/browser evidence. | No additional implementation gap identified. |
| M1-050 | Process eligible active-data deletion after grace period. | Implemented and verified | Scheduled worker, legal-hold check and purge logic/integration tests. | Backup/provider and external operational verification remain. |
| M1-051 | Apply approved backup/moderation/legal-hold retention. | Partially implemented / external evidence deferred | Application retention evidence: `apps/api/src/identity/account-lifecycle.service.ts` applies the 30-day deletion grace and 180-day lifecycle audit/released-hold cleanup, `apps/api/src/identity/audit-retention.service.ts` applies 180-day authentication/verification audit cleanup, `apps/api/src/identity/recovery-retention.service.ts` applies separate recovery and seven-day rate-limit cleanup, and `apps/api/src/identity/account-lifecycle.integration-spec.ts` includes the passed test `schedules deletion for exactly 30 days, cancels within grace, and rejects cancellation after the deadline`, plus `purges only fixture lifecycle records older than 180 days and preserves recent and active holds`. Unit boundary tests include `deletes only audit events strictly older than 180 days` and `retains an event exactly at the 180-day cutoff`. | Application-enforced lifecycle, legal-hold and in-database audit retention remains implemented and tested. External backup retention and moderation-record retention evidence is explicitly deferred to deployment readiness; no external backup service, moderation-record model or operational retention implementation is added or assumed in this release record. |

### I. Account recovery and support

| ID | Requirement | Implementation status | Evidence | Gap/release condition |
|---|---|---|---|---|
| M1-052 | Users can initiate account recovery. | Implemented and verified | Recovery endpoints/UI/unit/browser evidence and guarded recovery 8/8 passed on 2026-11-22. | Live email/provider delivery remains. |
| M1-053 | Recovery requests require identity verification. | Implemented and verified | Evidence review, replacement-email confirmation, role-reviewed decisions and guarded recovery 8/8 passed. | Reviewer procedures/live operations remain deployment conditions. |
| M1-054 | Recovery credentials resist reuse, expiry and unauthorized access. | Implemented and verified | Hashed/purpose-bound/expiring tokens, locks, replay tests and guarded recovery 8/8 passed. | Live provider delivery remains deployment evidence. |
| M1-055 | Notify users of recovery/credential changes. | Implemented, not fully verified | Recovery notification outbox and unit/browser evidence. | Provider delivery and post-remediation database delivery remain outstanding. |

### J. Data rights

| ID | Requirement | Implementation status | Evidence | Gap/release condition |
|---|---|---|---|---|
| M1-056 | Users can request personal-data export. | Implemented and verified | The authenticated request route creates an owner-scoped PENDING request and READY ZIP only for `ACTIVE` accounts. Unit coverage now verifies rejection of `PENDING_VERIFICATION`, `DEACTIVATED`, `PENDING_DELETION` and `DELETED` states. The migration and 6/6 dedicated spec preserve database/owner/archive evidence. | No remaining implementation or acceptance gap identified. Live production/deployment verification remains outside the technical requirement. |
| M1-057 | Verify identity/session before export. | Implemented and verified | `JwtAuthGuard` protects request/list/download routes and export lookup is owner-scoped. The 6/6 dedicated HTTP integration spec verifies missing, invalid, revoked and expired sessions plus cross-account denial. | Live deployed-origin/cookie evidence remains deployment-only. |
| M1-058 | Protect export access/status/expiry/download. | Implemented and verified | PENDING/READY/EXPIRED/FAILED status, 24-hour availability, owner-scoped lookup, `no-store`, HTTP 410 expiry and cross-account denial are implemented and evidenced. | No remaining implementation or acceptance gap identified. |
| M1-059 | Apply lawful/privacy exclusions. | Implemented and verified | Explicit allowlists omit credential, MFA, audit, other-user contact and notification actor/target relations. Unit 6/6 and dedicated 6/6 integration evidence verify archive and omission behavior. | No approved exclusion category found outside the implemented allowlist/manifest remains an invented requirement. |

### Personal-data export acceptance reconciliation (2026-11-21)

| Acceptance condition | Evidence class | Finding |
|---|---|---|
| Eligible active account can request an export | Implementation + unit + browser + guarded HTTP/database | Supported by owner-authenticated request/list/download routes, active-status enforcement and unit coverage for all non-active statuses, plus 1 mocked-browser test and the 6/6 dedicated HTTP integration spec. |
| Identity and active session are verified before processing/release | Implementation + controller + guarded HTTP/database | `JwtAuthGuard` is applied to request, list and download routes. The dedicated 6/6 export HTTP spec passed active owner request/download and denied missing, malformed, revoked and persisted-expired sessions; cross-account download was denied. |
| Export status, 24-hour expiry and unauthorized downloads are protected | Implementation + unit + guarded HTTP/database | PENDING/READY/EXPIRED/FAILED and 24-hour expiry are implemented. The HTTP spec passed authenticated ZIP download, actual `Cache-Control: no-store`, HTTP 410 expired download and HTTP 404 cross-account download. |
| Lawful/privacy exclusions are applied | Implementation + unit + manifest + guarded HTTP/database | ZIP arrays use explicit field allowlists. Unit evidence confirms protected decoy fields and all manifest exclusion notices are absent from JSON. Guarded integration confirms archive categories and notification privacy. No ineligible category is permitted through the export projections. |

Reconciliation outcome: M1-056–M1-059 are collectively **IMPLEMENTED AND VERIFIED** for the approved technical acceptance conditions. The migration and dedicated 6/6 integration evidence are preserved. Deployment/provider configuration remains separate operational evidence, not a failure of these technical requirements.

### K. Identity and authorization foundations

| ID | Requirement | Implementation status | Evidence | Gap/release condition |
|---|---|---|---|---|
| M1-060 | Distinguish authenticated account from other identity concepts. | Implemented and verified | JWT `userId/sid`, account/profile models and guards. | No additional implementation gap identified. |
| M1-061 | Establish resource ownership. | Implemented and verified | `Profile.userId`, post/comment author IDs, notification recipient and session ownership checks/tests. | Broader endpoint audit can verify every resource family. |
| M1-062 | Distinguish a person or organization represented by a profile from the account controlling it. | Implemented and verified | `Profile.userId` remains the controlling User; `Profile.representationType` explicitly distinguishes `INDIVIDUAL` and `ORGANIZATION`; `organizationName` stores optional organization identity information. Registration defaults existing/new personal profiles to `INDIVIDUAL`, profile updates are owner-bound, organization names are required for organization profiles, and invalid types cannot pass validation. Public, owner, search and profile display projections expose the representation safely. | Migration `20261121173500_add_profile_represented_identity` was applied successfully to guarded Neon Test on 2026-11-21 after preflight and sole-pending checks passed. Focused guarded persistence verification passed 4/4: applied migration record, existing-profile backfill/ownership, individual default preservation and organization persistence. |
| M1-063 | Restrict administrative actions to appropriately authorized personnel. | Implemented and verified (repository authorization) | `reviewer-administration.controller.ts`, `reviewer-administrator.guard.ts`, `reviewer-administration.service.ts`, the `REVIEWER_ADMINISTRATOR` role and reviewer administrator change-request model enforce the platform boundary. Ordinary roles remain separate from community `ADMIN`. Two-person approval prevents self-grant, self-revoke and last-administrator removal. The partial unique index is represented in Prisma schema and migration source; serializable creation/approval and terminal expiration prevent stale or concurrent requests bypassing the boundary. | Initial provisioning and emergency recovery remain owner-approved protected infrastructure procedures. The future Admin Frontend is outside scope. |
| M1-064 | Record consequential privileged operations. | Implemented and verified (repository audit evidence) | Existing `RecoveryAuditEvent` infrastructure records actor, recipient, role, action, outcome and reason. Successful ordinary grant/revoke and administrator change actions are transactionally consistent with grant state; rejected and failed attempts write failure audit records without changing state. Failure-audit persistence errors are surfaced explicitly. Expired-request transitions and their audit records are atomic. Focused replay, rollback, audit-failure and expiration/concurrency coverage passed 17/17 tests. | Live database persistence and operational audit access remain deployment verification. No real administrator account or Neon change was provisioned. |

### L. Integration and API consistency

| ID | Requirement | Implementation status | Evidence | Gap/release condition |
|---|---|---|---|---|
| M1-065 | Identity operations consistently exposed through API. | Implemented, not fully verified | The four Reviewer Administrator routes are documented in `IDENTITY_AUTHENTICATION_API.md` with controller-verified methods, paths, guards, request fields and successful response fields; repository-only controller-to-catalog consistency was checked. | Live frontend/API consistency and remaining browser/database evidence require verification. API versioning and OpenAPI conventions remain open; the baseline does not prescribe OpenAPI or a particular API-contract format. |
| M1-066 | Frontend authentication/account-management works with API. | Implemented, not fully verified | Shared `lib/api.ts`, `AuthProvider`, authentication/account-security/account-management components and mocked browser journeys are reconciled. Focused browser evidence passed auth refresh 4/4, account security 3/3, account management 3/3 and user journeys 8/8; API/web route surfaces are represented in source and the existing API catalog. | Live deployed-origin/cookie behavior and separately recorded broader browser inconsistencies remain external or separately authorized verification evidence. No implementation gap is inferred solely from historical full-suite failures or absent deployment evidence. |
| M1-067 | Account/identity database relationships maintain integrity. | Implemented, not fully verified | Prisma relations, unique constraints and transactions. | Post-remediation database coverage remains incomplete. |
| M1-068 | Other modules consume identity/authorization consistently. | Implemented, not fully verified | App module integrates identity with feature modules and guards. | Cross-module consistency needs verification; the baseline does not require a central authorization/contract matrix. |
| M1-069 | Errors avoid passwords/tokens/private/internal details. | Implemented, not fully verified | Generic login/recovery responses and privacy projections/unit tests. | Broad endpoint error review and production provider errors remain. |

### M. Audit, privacy and security

| ID | Requirement | Implementation status | Evidence | Gap/release condition |
|---|---|---|---|---|
| M1-070 | Record sensitive/consequential operations. | Implemented, not fully verified | Auth, verification, lifecycle, recovery and MFA audit writers; unit/integration assertions. | Post-remediation database verification remains outstanding. |
| M1-071 | Restrict access to security records and sensitive account information. | Implemented and verified (application-level controls evidenced) | Authenticated session guards, reviewer-grant guards and role-shaped projections restrict existing security/recovery records; public profile projections omit private fields. Component 6 records application-level audit access as role-restricted and unit-tested in [`COMPONENT_6_ACCOUNT_SECURITY.md`](../COMPONENT_6_ACCOUNT_SECURITY.md). | The baseline does not require a general audit-record endpoint or platform-wide role matrix. Deployed authorization configuration and post-remediation database verification remain operational/verification conditions, not new feature requirements. |
| M1-072 | Minimize collected/retained data. | Implemented, not fully verified | Sanitized audit fields and bounded retention are evidenced. | Verify collection and retention against approved purposes. The baseline does not prescribe a particular data-inventory format, and export is assessed separately under M1-056–M1-059. |
| M1-073 | Protect credentials/tokens/keys/secrets. | Implemented, not fully verified | Hashes, HMACs, TOTP keyring, environment/CI separation. | Production key provisioning/rotation/live secret isolation remain. |
| M1-074 | Validate untrusted input at system boundaries. | Implemented and verified | Nest validation pipe, `whitelist`, `forbidUnknownValues`/unknown-property handling and DTO validation. | Browser/server edge consistency remains in future endpoint reviews. |
| M1-075 | Test authentication/authorization/privacy/lifecycle. | Implemented, not fully verified | Full unit suite, component integration/browser suites and guard tests. | Post-remediation database and remaining browser failures require reruns. |

### N. Reliability and operational readiness

| ID | Requirement | Implementation status | Evidence | Gap/release condition |
|---|---|---|---|---|
| M1-076 | Safely handle email/database/authentication failures. | Implemented, not fully verified | Provider unavailable handling, notification retry, transaction rollback/unit tests. | Live provider/database failure drills remain unverified. |
| M1-077 | Prevent inconsistent account states. | Implemented, not fully verified | Transactions and conditional updates in registration/email/password/recovery/MFA/lifecycle. | Post-remediation database concurrency evidence remains outstanding. |
| M1-078 | Provide safe monitoring/diagnostics. | Implemented; external deployment verification outstanding | Structured logger/warning/error paths without sensitive payload logging; public `/health/live` and database-checked `/health/ready` endpoints; Docker readiness healthcheck. Focused `health.controller.spec.ts` 3/3 passed. | No in-repository implementation gap is identified for M1-078; the exact remaining gap is deployment monitoring evidence. Live alerting, operational dashboards, production diagnostics and monitoring-sufficiency checks require an authorized deployed environment, selected operational tooling and an operator-provisioned monitoring target. The baseline does not prescribe a specific metrics, alerting or dashboard implementation, and no external service was introduced. |
| M1-079 | Support safe retries and recovery from interruptions. | Implemented; external operational verification outstanding | Refresh same-key retry preserves the successor, and conditional token consumption prevents replay; password recovery and consequential operations use bounded database transactions and conditional updates; the recovery-notification encrypted outbox retries failed delivery, requeues interrupted `SENDING` records and exposes terminal failure codes without sensitive payload logging. Existing unit evidence covers refresh retry, notification retry/final failure and recovery transaction behavior. | No in-repository implementation defect was identified. The exact remaining gap is authorized operational evidence: provider-outage recovery and production-environment interruption drills must be performed against the deployed provider/database and reconciled with actual monitoring and recovery procedures. No live outage or Production/Neon database operation was performed. |
| M1-080 | Isolate development/test operations from production. | Implemented and verified | Environment-specific files; strict env parity; separate guarded Test Neon branch; production admin command blocking; ordinary CI receives no production credentials. Existing database configuration and guarded integration-runner evidence verify the isolation controls. | No M1-080 implementation or verification gap remains. Enabling the protected, human-approved Production migration workflow is separate deployment authorization and must not be conflated with environment isolation. |

### O. Documentation and release readiness

| ID | Requirement | Implementation status | Evidence | Gap/release condition |
|---|---|---|---|---|
| M1-081 | Document identity/authentication API. | Implemented and verified | [`IDENTITY_AUTHENTICATION_API.md`](../IDENTITY_AUTHENTICATION_API.md) reconciles the route surface across identity, users, recovery-review and legal-hold controllers, including authorization roles and fragment-token behavior. | Route documentation is source-reconciled; future controller changes must update this inventory. Live provider/deployment behavior remains separate. |
| M1-082 | Document configuration/environment variables. | Implemented and verified | `DATABASE_CONFIGURATION.md`, governance records and environment examples document database/runtime, Test guards, secrets, email delivery, optional phone delivery and TOTP configuration. | Deployment provisioning verification remains; no configuration-documentation implementation gap remains. |
| M1-083 | Maintain unit/integration/E2E evidence. | Partially satisfied | Unit, integration and browser evidence is maintained separately. Existing dated totals include 34 suites/263 API unit tests, 7 suites/55 guarded integration tests, 33/33 focused post-remediation integration tests, 41/41 security reruns and separate recorded browser outcomes. Historical component and full-run totals are not added together. The 2026-11-22 guarded preflight confirmed `Test folktuk`; no suite rerun or migration was executed. | No named rerun is justified by the evidence comparison. The M1-083 gap is stale aggregate presentation and unresolved historical full-suite/browser failures. Any future live or combined profile/API/database/browser verification requires explicit authorization and must not include migration or Production access. |
| M1-084 | Document account-security/lifecycle procedures. | Implemented; live execution outstanding | Component 2–6 operational and deployment sections are supplemented by [`OPERATIONAL_PROCEDURES.md`](../../OPERATIONAL_PROCEDURES.md), covering migration/rollback boundaries, TOTP provisioning/rotation/lost-key recovery, reviewer operations, notification/scheduled-job handling, deletion/backup lifecycle and incident evidence. | Live operator rehearsal, key backup/recovery execution, provider/backup verification and incident evidence remain deployment-only. Documentation does not establish that the procedures were executed. |
| M1-085 | Record unresolved limitations/dependencies/release conditions. | Implemented and verified | Component docs and governance progress/decision records. | Keep records current after verification/approval. |

## Consolidated implementation gaps

1. M1-062 implementation and guarded Test migration/persistence verification are complete.
2. M1-003 global scope is approved (2026-11-22); minimum age 15 remains unchanged. Applicable laws, sanctions/service restrictions and operational capability remain legal verification dependencies.
3. M1-081 is reconciled by `IDENTITY_AUTHENTICATION_API.md`; M1-078 repository implementation is reconciled, with only authorized-deployment monitoring evidence remaining.
4. M1-034 and M1-039–M1-043 now have implementation, guarded Test database and mocked-browser evidence. Their remaining gaps are broader live verification and deployment evidence, not implementation of a separate discoverability or permission framework.
5. Staging application support is implemented as a separate environment capability and pins the owner-confirmed branch host/database identity. Protected deployment provisioning, reviewer configuration and live database verification remain external dependencies. This does not reopen M1-080 or change any component approval.

## Consolidated verification gaps

- The latest guarded full integration report is partially failing: 7 suites / 55 tests, 3 suites / 29 tests passed and 4 suites / 26 tests failed. It must not be represented as successful. Focused reruns on 2026-11-22 subsequently passed independently: profile/privacy 7/7, recovery 8/8, email verification 14/14 and account lifecycle 4/4 against guarded Neon Test.
- Profile privacy remediation: the latest report recorded seven Jest 5-second test timeouts, but current source already had 30-second suite/test limits. Focused guarded rerun on 2026-11-22 passed 7/7 with cleanup.
- Recovery remediation: the latest report recorded a 5,340 ms interactive-transaction timeout in a lost-email `decideCase` test. The transaction now uses bounded recovery options (`maxWait` 10 seconds, timeout 20 seconds), preserving locks and atomicity. Recovery unit 20/20 and guarded rerun 8/8 passed on 2026-11-22.
- Email verification remediation: the latest report recorded missing `PersonalDataExportService` provider registration. Current source already registers the provider, and an explicit 30-second `beforeAll` limit was added. Focused guarded rerun passed 14/14 with cleanup.
- Account lifecycle remediation: the latest report recorded missing `PersonalDataExportService` provider registration. Current source already registers the provider. Focused guarded rerun passed 4/4 with cleanup.
- M1-056–M1-059: implementation and dedicated export evidence are preserved and reconciled. The export migration is applied, the focused unit suite 6/6 passes and the dedicated spec 6/6 passes; M1-056–M1-059 are **IMPLEMENTED AND VERIFIED** for the technical acceptance conditions.
- Focused integration remediation verification (2026-11-22): profile/privacy required no timeout correction under current source. Recovery and email verification `beforeAll` hooks now have explicit 30-second limits. `PersonalDataExportService` registration is already present in email/lifecycle modules. The lost-email decision transaction received bounded options. Recovery unit 20/20, verification-email unit 6/6, lifecycle unit 5/5 and API typecheck passed. Database-backed guarded reruns resolved profile/privacy 7/7, recovery 8/8, email verification 14/14 and account lifecycle 4/4; the 33/33 aggregate is verified.
- Resolve recorded browser-suite failures and verify profile/privacy frontend-to-API journeys. Component 3 records 20/22 overall; Component 5 records full-suite failures. No all-green full browser run is established here.
- M1-003 global scope is approved; verify only established laws, sanctions or service restrictions rather than inventing regional rules or registration fields.
- M1-034 interests, M1-039 visibility and M1-040–M1-043 privacy behavior have guarded Test and focused mocked-browser evidence. Remaining work is broader live frontend/API/database verification and production/deployment evidence, not a separate discoverability or permission framework.
- M1-081 endpoint coverage is reconciled in `IDENTITY_AUTHENTICATION_API.md`; M1-078 requires only authorized-deployment monitoring evidence, not a new in-repository monitoring product.
- Confirm durable audit/retention behavior where live database-backed post-remediation evidence is outstanding, including M1-064/M1-070.
- M1-051 external backup and moderation-retention evidence is deferred to deployment readiness; no repository implementation or external evidence source was added.

## Remaining-gap classification

The following table consolidates the remaining non-verified, partial or missing baseline items. It does not convert deployment or verification evidence gaps into additional product requirements.

| Requirement(s) | Status and missing evidence | Classification | Responsible existing owner |
|---|---|---|---|
| M1-005, M1-006, M1-008 | Component 1 persistence/race evidence is not collected as a standalone release record; live uniqueness/persistence completeness needs verification. | First-release verification blocker | Component 1 |
| M1-003 | Global scope is approved and minimum age 15 is implemented with underage-test evidence. No geographic control or registration geography field exists. Verify applicable laws, sanctions, service restrictions and operational capability. | First-release legal verification/deployment dependency | Component 1 |
| M1-009–M1-011, M1-013–M1-014 | Provider delivery, migration/deployment, live expiry/activation and resend behavior remain unverified. M1-010–M1-013 core implementation is otherwise recorded. | Deployment-only condition / first-release security verification | Component 3 |
| M1-015, M1-017, M1-022, M1-024–M1-025 | Deployment cookie, origin, cleanup and refresh-cookie behavior needs live verification. | Deployment-only condition | Component 2 |
| M1-018–M1-019 | Live abuse-monitoring, lockout monitoring and trusted-proxy attribution evidence remain incomplete. | Deployment-only condition / first-release security verification | Component 2 |
| M1-020 | Password-change implementation is unit, browser and guarded-DB verified; deployed cookie behavior remains a deployment condition. | Deployment-only condition | Components 2 and 4 |
| M1-021 | Recovery implementation is unit, browser and guarded-DB verified; live provider delivery remains outstanding. | Deployment-only condition / first-release provider verification | Components 2 and 4 |
| M1-026, M1-027 | Session invalidation is verified by the 41 guarded tests; device/IP trusted-proxy live attribution remains outstanding. | Deployment-only condition / first-release security verification | Component 2 |
| M1-028–M1-032 | MFA/security technical behavior is guarded, unit and browser verified; notification delivery, key/provider, proxy and production monitoring remain deployment evidence. | Deployment-only condition / first-release operational verification | Component 6 |
| M1-034, M1-039–M1-043 | Interests and visibility implementation is present; Test migration, 7-profile/privacy integration tests and 6 mocked-browser tests pass. Remaining live browser/API, broader endpoint and deployment evidence is incomplete. | First-release verification gap / security/privacy verification | Shared profile/privacy responsibility |
| M1-035, M1-036 | Profile update routes and DTO share one owner-bound implementation; live cross-owner-negative and deployed API/database verification remain outstanding but no duplicate route implementation gap remains. | First-release verification gap | Shared profile/privacy responsibility |
| M1-037, M1-044 | Public projections protect email/legal name and profile privacy tests exist, but broad endpoint-by-endpoint integration remains unverified. M1-038 phone privacy and owner isolation are verified. | First-release security/privacy blocker | Shared profile/privacy responsibility |
| M1-038 | Optional profile phone addition, challenge verification, Test persistence, authentication and owner isolation are implemented and verified. | Deployment-only condition: live SMS provider selection/configuration/delivery | Shared Components 1 and 3 |
| M1-046–M1-050 | Lifecycle implementation is substantially verified, but live provider/migration/deployment evidence remains. | Deployment-only condition | Component 5 |
| M1-051 | Legal-hold and in-database retention exist. External backup and moderation-record retention evidence is explicitly deferred to deployment readiness. | First-release operational dependency / deployment evidence deferred | Component 5 and external moderation/backup operations |
| M1-055 | Recovery notification outbox exists, but provider delivery and post-remediation database delivery remain unverified. | Deployment-only condition | Component 4 |
| M1-056–M1-059 | Migration, unit, browser and dedicated integration evidence pass and all approved technical acceptance conditions are reconciled. M1-056–M1-059 are IMPLEMENTED AND VERIFIED. | Export capability | Shared personal-data export responsibility |
| M1-062 | Implemented and verified in source and guarded Neon Test. Migration is applied; 4/4 focused persistence/backfill checks pass. | Implementation and Test evidence complete | Shared identity/authorization responsibility |
| M1-063 | Dedicated reviewer-administrator authorization, ordinary reviewer management, two-person administrator changes, last-administrator protection, concurrency-safe pending uniqueness and terminal expiration are implemented in repository source. Initial provisioning/emergency recovery remain protected infrastructure work. | Implemented; external provisioning outstanding | Shared identity/administrative authorization responsibility |
| M1-064 | Existing audit infrastructure captures privilege-management actor, recipient, role, action, outcome and reason; success and expiration transitions are transactional, rejected attempts do not change privilege state, and audit persistence failures are surfaced. Live database persistence and audit access remain deployment evidence. | Repository implementation verified; live persistence outstanding | Shared identity/audit responsibility |
| M1-065 | The Reviewer Administrator routes are reconciled in the API catalog and repository route-to-catalog consistency was checked. Live frontend/API consistency and remaining browser/database evidence are not established. | Repository catalog evidence reconciled; first-release integration verification remains | Shared frontend/API/database responsibility |
| M1-066 | Frontend/authentication account-management source and focused browser evidence are reconciled. Live deployed-origin/cookie behavior remains outstanding. | Implementation repository evidence complete; deployment verification remains | Shared frontend/API/database responsibility |
| M1-067–M1-069 | Database integrity, cross-module consistency and broad error privacy need post-remediation and live verification. | First-release verification blocker | Shared frontend/API/database responsibility |
| M1-070–M1-075 | Sensitive audit coverage is substantial, but post-remediation persistence and live scoped-access/security testing remain incomplete. | First-release security/privacy blocker | Shared audit/privacy/security responsibility |
| M1-076–M1-077 | Failure handling and transaction integrity exist, but live provider/database failure and database-concurrency evidence remain outstanding. | First-release operational blocker | Shared reliability/operational responsibility |
| M1-078 | Structured logs and privacy-safe liveness/readiness endpoints exist; live alerting and deployment monitoring sufficiency require authorized external/deployment evidence, not a new repository implementation. | Deployment verification blocker | Shared reliability/operational responsibility |
| M1-079 | Refresh, recovery-token and notification retry paths are implemented and unit-covered; authorized provider-outage and deployed-environment interruption drills remain outstanding. | Deployment verification blocker | Shared reliability/operational responsibility |
| M1-081 | Supported identity/authentication routes are reconciled in `IDENTITY_AUTHENTICATION_API.md`, including authorization and token-handling conventions. | Implemented and verified | Project-wide documentation/release governance |
| M1-082 | Configuration is documented; real deployment provisioning and secret verification remain. | Deployment-only condition | Project-wide documentation/release governance |
| M1-083 | Test evidence is reconciled by test type and run. The historical non-green full integration report and historical non-green full-browser runs remain unresolved, but no named rerun is justified by the evidence comparison. | Partially satisfied; first-release evidence blocker | Project-wide documentation/release governance |
| M1-084 | Repository account-security/lifecycle procedures are consolidated; live operator rehearsal, key backup/recovery, provider/backup verification and incident execution remain deployment-only. | Implemented; external execution outstanding | Project-wide documentation/release governance |
| M1-085 | Outstanding conditions are recorded and reconciled across the baseline, ownership, component and handover records. The outdated Component 5 approval-pending statement is resolved as superseded by its closed conditional approval. | Implemented and verified | Project-wide documentation/release governance |

## Operational/deployment conditions

- Protected production migration workflow with human approval.
- Development/Test/Staging/Production credential isolation.
- Staging application support is implemented and pins the owner-confirmed endpoint/database identity; configure protected environment reviewers and verify deployment secrets before any migration.
- Separate Neon Test branch and pinned Test project guard.
- Production HTTPS/TLS, origins and secure cookies.
- Email and notification provider configuration.
- TOTP keyring provisioning, backup and rotation.
- Clock synchronization and monitoring.
- Backup expiry and moderation record retention.
- Operational provisioning of authorized reviewers/personnel for the existing scoped actions.
- External staging or production deployment evidence.
- Live evidence for provider delivery, production origins/cookies, trusted-proxy behavior, and failure/recovery procedures.

## Dependencies

- M1-020 and M1-021 depend on Components 2/4/6 session/MFA/recovery behavior.
- M1-033–M1-044 depend on shared profile/privacy ownership connected to Component 1.
- M1-050–M1-051 depend on lifecycle, legal-hold and external retention systems.
- M1-056–M1-059 depend on implementation and verification of approved export scope, privacy/legal accountability and export evidence.
- M1-062–M1-064 depend on the existing identity, ownership, authorization and audit responsibilities; no new component or entity architecture is established here.
- M1-065–M1-069 depend on API contract and shared frontend/database consistency.
- M1-076–M1-080 depend on provider, database and deployment operations.
- M1-081–M1-085 depend on documentation and formal release governance.

## Recommended resolution sequence

1. Proceed from the approved register and preserve Ownership Register v1.2 and Components 1–6 as established; do not infer implementation or deployment authorization.
2. M1-038 is IMPLEMENTED AND VERIFIED; live provider selection/configuration/delivery remains separate deployment readiness.
3. M1-062 is implemented and verified, including guarded Test migration and persisted backfill.
4. Preserve M1-003 global scope and age 15; verify applicable legal/sanctions/service restrictions and operational capability.
5. Obtain authorized-deployment evidence for M1-078 monitoring sufficiency; M1-051 external backup/moderation evidence remains deferred to deployment readiness.
6. Complete remaining post-remediation verification outside the now-verified 41 security/session tests, including M1-064–M1-075 and applicable browser/deployment evidence.
7. Obtain authorized live execution evidence for M1-084 operational procedures; repository procedures are consolidated in `OPERATIONAL_PROCEDURES.md`.
8. Complete deployment-only provider, TLS/cookie, proxy, key, clock, migration and rollout evidence.
9. Reconcile stale component evidence and documentation discrepancies without reopening Component 5, whose status remains `CONDITIONAL APPROVAL — CLOSED`.

## Final status

Module 1 is **not yet release-ready**. Components 1–6 retain their established conditional statuses, and Component 5 remains `CONDITIONAL APPROVAL — CLOSED`.

The register does not claim production readiness or change component approvals.
