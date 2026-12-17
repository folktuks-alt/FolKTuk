# FolkTuk — Project Progress and Handover

**Status:** CURRENT PROJECT RECORD
**Version:** 1.1
**Last updated:** 2026-12-16

## Required handover fields

Every implementation or reconciliation handover must record:

- Commit hash of the exact Git result.
- Migration identifier, if a migration file or database migration was involved; state explicitly when no migration was applicable.
- Target environment: Development, Test, Staging or Production, or explicitly state that no database environment was accessed.
- Verification evidence: tests, checks, builds, migration status or other concrete results that support the handover.
- Remaining gaps or deployment conditions, including whether explicit user authorization is still required.

Git and Neon are independent records. The handover must not describe a committed migration as applied unless Neon migration history or another concrete verification record confirms the target database application. Development, Test, Staging and Production credentials remain isolated, and Production migration requires explicit user authorization.

## Completed Components

| Component | Status | Evidence |
|---|---|---|
| 1 — Registration | Conditional approval | Registration implementation, validation and unit/browser evidence; exact standalone Module 1 baseline record unavailable |
| 2 — Authentication | Conditional approval | Session, refresh, password-change, audit and deployment-condition records |
| 3 — Account Verification | Conditional approval | Email verification/change implementation and guarded Test evidence |
| 4 — Account Recovery | Conditional approval | Recovery, reviewer, retention and browser/integration evidence |
| 5 — Account Management | Conditional approval — CLOSED | Lifecycle and legal-hold implementation; repository approval-pending text is outdated |
| 6 — Account Security | Conditional approval | MFA, step-up, recovery, audit, notification and rate-limit implementation with unit evidence |

## Verified aggregate evidence

- Personal-data export implementation: owner-authenticated request/list/download routes, 24-hour status/expiry, ZIP manifest and sensitive-data exclusions.
- Personal-data export focused unit/controller tests: 16 passed on 2026-11-20.
- Personal-data export focused M1-059 unit spec: 5/5 passed on 2026-11-21, including explicit allowlist and protected-decoy omission assertions.
- Personal-data export browser route test: 1 passed on 2026-11-20 using mocked API responses. It verifies readiness and the 24-hour availability presentation.
- Export completeness correction: removed the silent 5,000-record-per-category cap; the ZIP now contains account/profile, posts, comments, reactions, communities and notifications JSON files plus `README.txt`.
- Export reconciliation date: 2026-11-21.
- Successful export migration preserved: `20261120150000_add_personal_data_export`, applied to the approved Neon Test branch.
- Dedicated guarded database integration spec: `personal-data-export.integration-spec.ts`; 6/6 PASS.
- Latest full guarded integration run: export integration suite PASS.
- Latest full guarded integration run: 7 suites run, 3 passed / 4 failed; 55 tests run, 29 passed / 26 failed.
- Latest run suite outcomes: personal-data export PASS; authentication session PASS; MFA PASS.
- Latest run failures: profile privacy had seven Jest 5-second test timeouts; recovery had a Prisma interactive transaction timeout at 5,284 ms; email verification and account lifecycle test modules lacked a `PersonalDataExportService` provider.
- Focused guarded reruns (2026-11-22): profile/privacy 7/7 PASS, recovery 8/8 PASS, email verification 14/14 PASS, account lifecycle 4/4 PASS against the isolated guarded Neon Test branch. Fixture cleanup completed without reported cleanup failures.
- Latest four-suite aggregate: 33/33 guarded integration tests passed on 2026-11-22.
- Guarded security reruns (2026-11-22): auth-session 15/15, MFA 4/4, verification/email-change 14/14 and recovery 8/8 PASS; combined 41/41 guarded security tests passed with cleanup.
- Scoped guarded Test run (2026-11-24, after explicit authorization): local `.env.test` checks matched `APP_ENV=test`, project `divine-sun-22909949`, branch `br-holy-bird-zahrjdja`, database `neondb` and `sslmode=require`; secrets were not printed. The Neon metadata preflight passed. Four selected specs reported 35 tests total: 26 passed, 1 failed, 8 intentionally skipped (27 selected). `profile-privacy`, `recovery` and `auth-session` passed; the MFA concurrency assertion failed because its filtered selection omitted a prior test that created the baseline active session. Source review confirms MFA enrollment revokes the setup session. The failure is a test-order dependency in this filtered run, not a confirmed product defect. No teardown error was reported; no separate post-run database residue check was made. No migration ran.
- MFA selection follow-up (2026-11-24, after separate explicit authorization): changed only the concurrency integration test to capture its active-session baseline and assert one additional session. The guarded rerun passed 1 suite / 3 selected tests; the 2 M1-070 audit-verification tests remained intentionally skipped. No teardown error was reported; no separate post-run database residue check was made. No product behavior or migration changed.
- Final recovery rerun (2026-11-22): recovery 8/8 PASS after adding bounded 20-second interactive transaction options to the lost-email `decideCase` transaction. Recovery unit 20/20 PASS. No migration or schema change was required.
- Profile/privacy source already had 30-second setup/test limits. Recovery and email-verification `beforeAll` hooks now have explicit 30-second limits. Email/lifecycle modules already register `PersonalDataExportService`. Recovery decision transactions also use bounded options; no migration or schema change was made.
- Focused unit evidence: recovery 20/20, verification-email 6/6, lifecycle 5/5; API typecheck passed.
- Historical controlled Neon Test verification attempt (2026-11-21): the guarded preflight passed and verified project `divine-sun-22909949`, branch `br-holy-bird-zahrjdja` (`Test folktuk`). The attempt made one migration-status request, which could not reach the Test endpoint on port 5432 (P1001), and no migration or integration test was run. This historical limitation was subsequently reconciled by preserved evidence that `20261120150000_add_personal_data_export` was applied and the dedicated spec passed 6/6.
- Profile/privacy Test migration: `20261120130000_add_profile_interests` applied successfully; Prisma migration status reports all 23 migrations applied.
- M1-038 optional-phone migration `20261121160000_add_optional_phone_verification` was confirmed applied on the approved guarded Neon Test branch on 2026-11-21. The focused integration spec passed 5/5, including persisted verification, invalid-code handling, removal, authentication and cross-owner isolation.
- M1-038 optional Profile phone browser flow: focused mocked Playwright test passed 1/1 on 2026-11-21; API and web typechecks passed. The existing 4/4 phone-verification unit result was not rerun.
- M1-002 registration-field verification: focused `create-user.dto.spec.ts` passed 4/4 on 2026-11-21; the focused registration browser journey passed 1/1. Email, Folk ID, display name, password, date of birth and mandatory policy acceptance are covered.
- M1-062 represented identity implementation: Prisma enum and organization name fields were added; registration defaults to `INDIVIDUAL`, owner-bound profile updates validate organization names and reject other identity types, and public/search/profile displays include the explicit representation. Focused DTO 8/8, identity 34/34, users 5/5 and search 1/1 unit results passed; organization Profile browser edit 1/1 passed; API/web typechecks and Prisma schema validation passed.
- Guarded Neon profile/privacy integration: 1 suite / 7 tests passed on 2026-11-20 against the pinned Test project and `Test folktuk` branch.
- Focused Playwright profile/privacy browser routes: 1 spec / 6 tests passed on 2026-11-20; mocked API responses, not live database/browser verification.
- Final full API unit suite after privacy-consistency corrections: 34 suites, 263 tests passed on 2026-11-20.
- Focused profile/privacy correction suite: 7 suites, 25 tests passed on 2026-11-20.
- Web user journeys after privacy-consistency corrections: 8/8 passed on 2026-11-20 against the locally started Next server.
- API and web lint/typechecks and builds passed.
- Prisma schema validation passed.
- Latest focused MFA policy suite: 10 tests passed.
- Relevant Component 6 remediation and notification/retention unit tests passed.
- Focused password/MFA/session browser verification (2026-11-22): account-security 3/3 passed for MFA enrollment, password change/session revocation and device revocation.
- Focused recovery browser verification (2026-11-22): account-recovery 3/3 passed for generic acknowledgement, fragment reset and invalid/expired/reused reset links.
- Focused unit verification (2026-11-22): identity 34/34, auth-session 10/10, MFA 10/10 and recovery 20/20 passed; API typecheck passed.
- Existing guarded recovery 8/8 and auth-session evidence remain separate from the 33/33 four-suite aggregate.
- Focused post-remediation guarded reruns resolved the four affected suites: profile/privacy 7/7, recovery 8/8, email verification 14/14 and account lifecycle 4/4. The latest full guarded integration report remains non-green and must not be treated as successful full-suite evidence; other post-remediation suites remain outstanding where applicable.
- Production deployment/provider/key/configuration/monitoring evidence remains outstanding.

## M1-083 test-evidence reconciliation

- M1-083 is **SATISFIED as an evidence-maintenance criterion**: repository test scripts and CI cover API unit tests, Prisma validation/generation, build/type-check and Playwright browser suites. Component documents and the progress record preserve dated unit, guarded-Neon integration and browser evidence, including known failures and the scope of each run.
- This status means the required evidence is maintained; it does not mean every recorded test passes, establish complete M1-075 behavioral verification, or demonstrate production readiness. The historical full integration report remains non-green, and focused reruns establish only the suites actually rerun.
- Evidence reconciliation is recorded on working-tree changes based on HEAD `bca48ceafaec95f4810e219a729037f8226c71a7`; these documentation updates have not been staged or committed.
- The 2026-11-25 factor-reset verification has separate recorded attempts: the first authorized selection timed out at 30 seconds (1 failed; 7 unrelated cases skipped), while a separately authorized retry after raising only that test's timeout to 60 seconds passed 1/1 in 31.522 seconds (7 skipped). The retry's teardown reported no error; no independent post-run residue query was performed. The earlier scoped residue check found and removed one recent rate-limit row after separate authorization. The exact blocking operation in the first attempt remains unknown.
- The focused C6-16 database case passed 1/1 on 2026-11-25 (5 other cases skipped), verifying persisted account/IP MFA and backup-code escalation rows at the five-failure threshold. It is a separate run, not a full integration-suite result; teardown reported no error, with no independent post-run residue query.
- The pre-fix 2026-11-24 full Playwright run completed 46 tests with 45 passed and one auth-refresh failure. After the correction, the complete suite passed 46/46 across 7 files with 0 skipped. The pre-fix failure remains separately recorded; this mocked browser result does not establish live API/database consistency.
- A green full guarded integration suite is not established. A targeted guarded Test invocation was authorized on 2026-11-24 and had one valid-activation failure; further database-backed work requires fresh explicit authorization.
- Separate from that earlier one-test attempt, the authorized four-spec scoped run on 2026-11-24 passed the guarded preflight but was non-green (35 total: 26 passed, 1 failed, 8 intentionally skipped). The filtered MFA concurrency case depended on an earlier excluded test's session setup; its failure does not establish a product defect. The historical full-suite result remains distinct.
- After a test-only baseline-count correction, a separately authorized guarded rerun of `mfa.integration-spec.ts` passed 3/3 selected tests with 2 intentionally skipped M1-070 cases. The three other selected specs passed in the original run; across the two executions, all 27 non-excluded cases in the scoped selection have passing evidence. This does not turn the historical full integration report green or represent one combined execution.
- On 2026-11-25, the owner accepted this separate-run evidence; no consolidated rerun of the already-passing selection is proposed. Do not repeat completed M1-070 verification.
- Source-to-test reconciliation identified a specific M1-035/M1-036 gap: `PATCH /users/me` derives the target from `request.user.userId`, `UpdateProfileDto` has no target-user field, and the global validation pipe rejects unknown fields. The profile/privacy integration spec calls `UsersService.updateProfile` directly; the earlier passing live journey verified an owner update and a viewer's denied private-profile read, but not a viewer's attempted cross-owner update. A focused negative case was added to the existing guarded live journey: the authenticated viewer submits profile changes plus a forged owner `userId`, expects HTTP 400, then reloads both accounts and compares their full profile responses with the fixture snapshots. Its first authorized live attempt failed at a viewer heading assertion before sending the forged update or reaching either persisted-profile comparison. The source was adjusted to attempt the update on the viewer's authenticated profile page without the unnecessary return navigation. After a fresh explicit Test authorization, the focused journey passed 1/1: the forged update returned HTTP 400 and both persisted profiles matched their initial snapshots. This verifies the targeted case only; it is not broader integration or production-readiness evidence, and no implementation defect was identified.
- On 2026-11-22, the guarded Neon integration runner preflight passed and verified the pinned `Test folktuk` branch. This was a target check only: no migration and no database test suite was executed.

### Separate M1-083 evidence totals

- **API unit evidence:** the 34-suite/263-test run dated 2026-11-20 is a single aggregate; component-specific totals such as 129, 167, 178 and 254 tests are separate historical snapshots and are not added to it.
- **Guarded integration evidence:** the latest full report ran 7 suites / 55 tests and was 29/55 passing, 26/55 failing across four suites. It is preserved as non-green. Separate focused remediations passed profile/privacy 7/7, recovery 8/8, verification 14/14 and lifecycle 4/4. Security reruns passed 41/41 across auth-session, MFA, verification and recovery.
- **Browser evidence:** journeys 8/8, profile/privacy 6/6, and focused account-recovery/security management results are separate recorded runs. The Component 3 browser run was 20/22 overall and the Component 5 full run was 29/31 overall; neither is represented as fully green.
- **E2E status:** the complete mocked Playwright suite passed 46/46 after the auth-refresh correction. Mocked browser specs verify route/UI behavior only and do not establish live database persistence or live API connectivity; historical browser failures remain separately recorded.

## M1-056–M1-059 acceptance reconciliation

- M1-056: implemented and verified. Active-account eligibility is enforced in the service and focused unit coverage passes; dedicated export evidence is preserved.
- M1-057: implemented and verified. Route/session and cross-account checks pass in dedicated 6/6 evidence.
- M1-058: implemented and verified. Status, expiry, `no-store`, 410 and 404 protections pass in dedicated 6/6 evidence.
- M1-059: implemented and verified. Explicit allowlists and omission behavior pass unit 6/6 and guarded 6/6 evidence.

The reconciliation outcome is **M1-056–M1-059 are IMPLEMENTED AND VERIFIED** for the approved technical acceptance conditions. Migration and dedicated export evidence are preserved. Live production/deployment evidence remains separate.

## M1-063 and M1-064 reviewer-administrator reconciliation

- M1-063 is implemented and verified at repository authorization level: `REVIEWER_ADMINISTRATOR` is separate from community `ADMIN` and ordinary recovery roles, ordinary reviewer grants are restricted to active reviewer administrators, administrator grant/revoke requests require a distinct second approver, self-change is prohibited and last-administrator removal is blocked. Pending-request uniqueness is declared in Prisma and enforced by the partial unique index; serializable request creation transitions expired requests before replacement.
- M1-064 is implemented and verified at repository audit level: the existing `RecoveryAuditEvent` infrastructure records privilege-management actor, recipient, role, action, outcome and reason. Successful grant/state and audit changes are transactional; failed/rejected attempts do not change grant state, and failure-audit persistence errors are surfaced rather than silently ignored. Expired approval transitions and their failure audits are transactional.
- Focused verification: Prisma schema validation passed; 3 suites / 17 tests passed for reviewer-administration service, guard and controller behavior, including replay, rollback, failure-audit persistence, expired replacement/approval, concurrent duplicate protection and concurrent terminal-state audit consistency.
- Source includes a migration file for the role/model/audit schema changes, but no migration was executed and no live database state was changed.
- Initial reviewer-administrator provisioning and emergency recovery remain owner-approved protected infrastructure procedures. The separately approved Admin Frontend is not implemented; its existing-API limits are reconciled below.

## M1-065 Reviewer Administrator API catalog reconciliation

- Reviewer Administrator implementation commit: `8329c8552fb0db8e7f83c2b683a3c5ef6a1735d9` (`feat: implement reviewer administrator governance`).
- Migration `20261123043000_add_reviewer_administrator_governance` was committed as source and was unapplied in the earlier pre-M1-067 handover. M1-067 later applied it to guarded Neon Test on 2026-11-24.
- No database environment was accessed and no Neon operation was performed for this reconciliation.
- `IDENTITY_AUTHENTICATION_API.md` now inventories the four implemented Reviewer Administrator routes with their HTTP methods, paths, authentication and authorization guards, purpose, DTO request fields and successful response fields. Those entries were checked against the controller, guards, DTOs and service return values. Existing catalog entries were preserved.
- Repository-only controller-to-catalog consistency check completed. No tests, database checks or migrations were run; previously recorded Reviewer Administrator evidence remains 17/17 focused tests, Prisma schema validation and API type-check.
- M1-065 remains **implemented, not fully verified**: live frontend/API consistency and remaining browser/database evidence are outstanding. API versioning and OpenAPI conventions remain open owner decisions.
- Applying the migration and provisioning an initial reviewer administrator remain separate protected operational tasks. No account was provisioned; production migration requires explicit user authorization.

## M1-066 frontend integration reconciliation

- M1-066 scope remains frontend authentication and account-management experiences working with the API; the Admin Frontend is a separate, user-approved cross-component deliverable within Components 1–6.
- Repository implementation is established through `apps/web/lib/api.ts`, `apps/web/components/auth-context.tsx`, the authentication/account-security/account-management components, and route-aligned mocked Playwright journeys.
- Reused focused browser evidence: auth-refresh 4/4, account-security 3/3, account-management 3/3, and user journeys 8/8 passed. These totals are preserved separately; no historical aggregate is combined from the different recorded runs.
- Account-management and Component 2/6 evidence cover login/session hydration, refresh/401 handling, MFA and password/session flows, lifecycle deactivation/reactivation/deletion feedback, and policy acceptance at the frontend/API contract boundary.
- The pre-fix 2026-11-24 full Playwright run completed 46 tests in 7 files: 45 passed, 1 failed, 0 skipped. The failure exposed a stale-401 race that could start a redundant refresh after another request had already refreshed the in-memory token. `lib/api.ts` now retries a stale 401 once with the current token. The focused auth-refresh and profile/privacy specs passed 4/4 and 9/9, and the complete post-fix suite passed 46/46 with 0 skipped. Historical broader browser failures remain separately recorded.
- M1-066 status is **implemented, not fully verified**. Live deployed HTTPS origin, CORS/trusted-origin, secure refresh-cookie and production browser behavior remain external deployment evidence. No database environment was accessed and no migration or provider operation was performed.

## Admin Frontend contract and scope confirmation

- [FolkTuk Admin Frontend — Complete Product Requirements and Feature Specification](../product-requirements/ADMIN_FRONTEND_REQUIREMENTS.md) — **AUTHORITATIVE ADMIN FRONTEND REQUIREMENTS BASELINE — PENDING FORMAL APPROVAL**. This document preserves all ten administrative sections, complete features, security and technical requirements, testing/acceptance criteria, implementation sequence and definition of completion.
- Current-user reviewer-role discovery is implemented as `GET /identity/me/reviewer-roles`. It requires `JwtAuthGuard`, resolves only `request.user.userId`, returns only active/non-revoked `RecoveryReviewerGrant.role` values, returns `no-store`, and does not accept a target-user parameter.
- Authorized Reviewer Administrator ordinary-grant directory listing is implemented as `GET /identity/reviewer-administration/ordinary-grants`. It requires `JwtAuthGuard` plus `ReviewerAdministratorGuard`, supports bounded cursor pagination and ACTIVE/REVOKED/ALL plus ordinary-role filters, and exposes only grant IDs, recipient/grantor/revoke actors, role, status and timestamps. The `/admin/reviewers` UI consumes this API with status/role filtering and cursor pagination, without rendering profile, credential or unrelated audit data.
- Reviewer Administrator change-request history listing is implemented as `GET /identity/reviewer-administration/administrator-change-requests`. It requires `JwtAuthGuard` plus `ReviewerAdministratorGuard`, supports bounded cursor pagination and PENDING/APPROVED/EXPIRED/CANCELLED plus GRANT/REVOKE filters, and exposes only request identifiers, recipient/requester/approver identifiers, action, persisted status, reason and timestamps. The `/admin/reviewers` UI consumes it with status/action filtering and pagination; listing does not mutate pending-but-expired requests. Existing two-person approval, expiry and last-administrator rules remain unchanged.
- The Admin Frontend dependency mapping is completed in [`ADMIN_FRONTEND_API_DEPENDENCY_PROPOSAL.md`](./ADMIN_FRONTEND_API_DEPENDENCY_PROPOSAL.md). The mapping confirms the existing role/route boundaries and distinguishes confirmed reusable capabilities from missing or blocked dependencies.
- All ten requirement sections are mapped. Confirmed first-candidate reuse includes self-service account security, existing Investigator/recovery routes, existing Reviewer Administrator mutations, notifications, community read routes and privacy-safe health routes. Missing or blocked surfaces include general user administration, reports/moderation, general audit-log reads, role-specific queues beyond the Investigator queue, platform community administration and cross-domain dashboards/monitoring.
- M1-063/M1-064 Reviewer Administrator implementation is confirmed as present: the guard, four mutation routes, ordinary-role allowlist, two-person administrator-change requests, no-self-change, 24-hour expiry, last-administrator protection, partial unique pending-request protection, serializable request/approval transactions and transactional/failure audit handling are implemented. The migration source and guarded Test evidence are recorded; initial provisioning and production/deployment audit access remain external gates.
- `/admin/reviewers` integrates the existing ordinary grant/revoke, administrator-change request and eligible approval APIs. Ordinary-role options exclude `REVIEWER_ADMINISTRATOR`; administrator changes remain request-and-approval only. No standalone rejection/cancellation API exists, so no such UI action is offered. Client-side checks prevent self-change and participant/expired approval attempts, while server guards and approval/last-administrator rules remain authoritative. Reasons follow the existing 12–96-character DTO constraints.
- `/admin/security` now displays the authenticated user's own display name, Folk ID, email and account creation date, and reuses the owner-only session, password and MFA controls. Sessions identify the current device and support individual/bulk revocation and labels; password changes and MFA disablement retain step-up checks and receive confirmation. MFA enrollment and recovery-code regeneration are not offered on this page because their existing responses contain provisioning secrets or one-time recovery codes, which this UI is required not to display. No authorized security-activity read API was identified.
- Remaining Reviewer & Staff dependencies are reviewer activity and any separately approved known-user lookup. The current forms require a known user ID; no user search API is added or implied. The existing four write routes and both list routes must be reused and not broadened.
- `REVIEWER_ADMINISTRATOR` remains reviewer-assignment governance only. It does not imply general user-management, platform moderation, community administration or audit-log authority.
- The finite implementation order is: resolve the separately identified blocked cross-domain dependencies, continue the approved role-aware workflows on existing APIs, then verify and close each workflow. Self-only role discovery, Reviewer Administrator read APIs and Investigator queue pagination are implemented.
- The dependency mapping does not itself authorize implementation. Role discovery, reviewer list contracts and Investigator pagination are implemented as recorded above; the remaining blocked sections require separate explicit decisions and authorization. No new platform role or community/reviewer role expansion is permitted.
- Role discovery is implemented; the previously recorded proposal to implement it is superseded. The Admin Frontend work proceeds only within the individually authorized existing role and API boundaries.
- On 2026-11-25, the user approved the Admin Frontend as a mandatory first-controlled-release deliverable within existing Components 1–6. It is not Component 7 and does not alter component approval statuses. The approved areas are dashboard, user management, reports/moderation, reviewer administration, recovery/security oversight, audit logs, and admin account/session security. The interface must use existing roles, permissions, APIs, authentication, and audit behavior; it must not invent permissions or bypass backend authorization.
- The finite, design-only dependency proposal is recorded in [`ADMIN_FRONTEND_API_DEPENDENCY_PROPOSAL.md`](./ADMIN_FRONTEND_API_DEPENDENCY_PROPOSAL.md); it is not an approved API contract or implementation authorization.
- Existing backend reviewer roles are `INVESTIGATOR`, `DECISION_MAKER`, `EVIDENCE_REVIEWER`, `APPEAL_REVIEWER`, `LEGAL_PRIVACY_OFFICER`, and `REVIEWER_ADMINISTRATOR`. There is no `PLATFORM_ADMINISTRATOR` role. Community `ADMIN` is a separate community role, not platform administration.
- `PLATFORM_OWNER` is now implemented as a dedicated value in the existing `RecoveryReviewerRole`/`RecoveryReviewerGrant` authorization model and is recognized by the authenticated role-discovery contract and Admin Frontend context. A dedicated `PlatformOwnerGuard` requires an active, email-verified, non-recovery-restricted account with an unrevoked `PLATFORM_OWNER` grant and records failed authorization attempts in the recovery audit event model. The owner role does not grant Investigator, Legal Privacy Officer, Reviewer Administrator or community permissions, and it does not expose profile, message, credential or impersonation access. Existing ordinary-role grant/revoke DTOs and services continue to exclude `PLATFORM_OWNER`; no self-promotion endpoint or bootstrap credential was added.
- Platform Owner provisioning is a protected external operation documented in [`OPERATIONAL_PROCEDURES.md`](../OPERATIONAL_PROCEDURES.md). The Development role migration was applied on 2026-11-27; no owner grant has been applied. The procedure requires exact target and identity checks, an active/email-verified/non-recovery-restricted account, and one transactional `RecoveryReviewerGrant` row with `role = 'PLATFORM_OWNER'` and `revokedAt = null`. A unique `[userId, role]` constraint prevents duplicate grants. A one-time Development-only exception to the usual separate-operator rule was explicitly authorized for the same recipient/actor identity; it does not waive other safeguards or create a self-promotion mechanism. The read-only preflight matched the approved identity, confirmed the account active and recovery-unrestricted, and found no existing grant, but found `emailVerifiedAt` null. Provisioning stopped before any write: no grant or audit event was created. Recheck eligibility and obtain fresh explicit authorization before a later attempt. No unnecessary personal identity data is recorded here.
- Development nine-migration batch (2026-11-27): Neon metadata verified project `divine-sun-22909949`, branch `br-broad-dream-za0czd1o`, database `neondb`; the Development direct endpoint was `ep-rough-night-zaok6j3t.c-2.eu-west-2.aws.neon.tech`. After explicit authorization for the complete batch, `npm run prisma:migrate:deploy --workspace @folktuk/api` successfully applied all nine pending migrations, from `20261114080500_add_component6_security_foundations` through `20261127074100_add_platform_owner_role`. Post-run `prisma migrate status` found 28 migrations and reported the schema up to date. Read-only catalog checks confirmed expected MFA/export/reviewer tables, enum values and columns, and confirmed both pre-existing partial unique indexes remain intact; no user rows were read. `PLATFORM_OWNER` is now an enum value; no grant or account was provisioned. **Source provenance deviation:** HEAD at execution was `bca48ceafaec95f4810e219a729037f8226c71a7`; the final Platform Owner migration directory was untracked and was applied from the local working tree. It remains unstaged/uncommitted and must receive normal source-control review before any later environment deployment. No rollback or history resolution was attempted. Production, Test and Staging were not accessed. Details and migration/data-risk evidence are in [`OPERATIONAL_PROCEDURES.md`](../OPERATIONAL_PROCEDURES.md).
- **2026-11-29 source-control reconciliation:** `20261127074100_add_platform_owner_role/migration.sql` remains unchanged and untracked, with SHA-256 `30738AD207F93C57BA161AEC24421F930067F653549970438AD1D3EC3EA37077`. No equivalent migration appeared in the current branch or other migration directories. It is consistent with the approved `PLATFORM_OWNER` enum/guard/grant design and belongs in the reviewed source-control change set for the Platform Owner implementation. Git history and reflog do not establish an earlier historical commit or creator for this migration, so the provenance limitation remains unresolved rather than being inferred or rewritten. No file was staged or committed and no database operation occurred.
- Platform Owner Admin Frontend access provides the `/admin` overview and existing `/admin/security` self-account experience. Direct `/admin/recovery`, `/admin/reviewers`, and `/admin/users` access remains denied unless the account independently holds the exact required role. Reviewer Administration and recovery actions retain their existing backend guards and workflows.
- The approved [Platform Privacy, Security and Administrative Authority Policy](./PLATFORM_PRIVACY_SECURITY_AND_ADMIN_AUTHORITY_POLICY.md) is the authoritative reference for privacy/security principles and the `PLATFORM_OWNER`, `PLATFORM_GENERAL_MANAGER`, reviewer, investigation, moderation, appeal, legal/privacy and community authority boundaries. The policy does not create application roles or backend permissions: `PLATFORM_OWNER` and `PLATFORM_GENERAL_MANAGER` are not implemented application roles, `REVIEWER_ADMINISTRATOR` remains limited to reviewer-role management, and existing backend guards remain authoritative. The policy's `DECISION_MAKER` moderation scope does not create the currently missing moderation API or authorization contract.
- `REVIEWER_ADMINISTRATOR` does not implicitly grant recovery-case permissions: recovery routes check their individually assigned reviewer roles. The UI must not infer broader oversight authority from administrator status.
- The supported Reviewer Administrator routes are `GET /identity/reviewer-administration/ordinary-grants`, `POST /identity/reviewer-administration/ordinary-grants`, `DELETE /identity/reviewer-administration/ordinary-grants/:recipientUserId/:role`, `GET /identity/reviewer-administration/administrator-change-requests`, `POST /identity/reviewer-administration/administrator-change-requests`, and `POST /identity/reviewer-administration/administrator-change-requests/:changeId/approve`. All require JWT plus `ReviewerAdministratorGuard`; ordinary-grant and administrator-change-request listing are implemented.
- The supported Recovery Review routes are `GET /identity/recovery-review/cases` (INVESTIGATOR queue, up to 100 non-closed cases by default), `GET /cases/:caseId`, assignment, restriction, evidence review, case decision, appeal decision, and case legal-hold operations with their existing per-role guards. Case detail includes limited authentication and verification audit history; this is not a general audit-log API.
- Investigator recovery queue pagination is implemented and verified at the unit level by `GET /identity/recovery-review/case-queue`. It requires JWT, the Recovery Reviewer guard and `INVESTIGATOR`, uses `limit` 1–100 with default 50, preserves existing status/closed eligibility rules, and returns `{ items, limit, nextCursor }` ordered by `createdAt ASC, id ASC`. Its compound opaque cursor encodes `(createdAt, id)` and applies `createdAt > cursorCreatedAt OR (createdAt = cursorCreatedAt AND id > cursorId)`. Queue changes between requests are not snapshot-consistent.
- The role-aware Admin Frontend foundation is implemented under `/admin`, with role discovery through `GET /identity/me/reviewer-roles`, shared layout/navigation and pages for Recovery Review, Reviewer Administration and My Account & Security. `/admin/recovery` now loads `GET /identity/recovery-review/case-queue` with a 50-record page size, forwards opaque compound cursors unchanged, supports the existing case-status filter, and offers next/previous navigation. Its case-opening action calls the existing `GET /identity/recovery-review/cases/:caseId` route; the page renders only queue-projection fields and evidence metadata, not contact/replacement email, evidence contents or account history. `/admin/reviewers` integrates both existing reviewer directories, their filters and pagination, ordinary-role grant/revoke, administrator change requests and eligible approval. Role presentation is not authorization: existing backend guards remain authoritative.
- The recovery queue UI is a read/list and scoped case-opening workflow only. Assignment, restriction, evidence review and other case mutations are not implemented in this page; they remain governed by their existing APIs and role guards. The queue/detail routes required for this UI are available, so no additional case-discovery or case-detail API dependency remains for the Investigator queue.
- The existing `/users` API has no administrative user directory, search, or account-status/action surface. `/admin/users` now consumes only the existing `POST /identity/account-management/:userId/legal-hold` and `POST /identity/account-management/:userId/legal-hold/release` writes, gated in the frontend to `LEGAL_PRIVACY_OFFICER`; both backend routes still require JWT, `RecoveryReviewerGuard` and that exact role. The UI accepts a known user ID and one existing reason enum (`LEGAL_PROCESS`, `REGULATORY_REQUIREMENT`, `SAFETY_INVESTIGATION`, or `PRIVACY_OBLIGATION`), confirms each request and displays only a generic result. No user lookup, hold-status read, account data view, or result pagination is available. The route and service retain backend existence checks and audit behavior. No report/moderation controller or report model was found. No administrative audit-event query endpoint was found. The existing profile UI's MFA/session controls and `/identity` self-service routes are account-owner controls, not administrator operations.
- `/identity/me` itself still returns only authenticated user/profile data; role-aware navigation uses the separate `GET /identity/me/reviewer-roles` contract, which is consumed by `AuthContext`. Frontend access checks are presentation safeguards only.
- Confirmed blocked Admin Frontend dependencies remain the general administrative user directory/search, hold-status/account-status reads and account actions beyond known-ID legal holds; general reports/moderation; general audit-log query; role-specific recovery discovery beyond the Investigator queue; and approved cross-domain dashboard/monitoring data. The Reviewer Administrator grant and change-request read APIs, Investigator queue/list/detail, and narrow known-ID Legal Privacy Officer legal-hold UI are implemented. No blocked surface implies authorization to add roles, APIs or permissions.
- Focused Admin recovery Playwright verification (2026-11-26): 1 spec / 8 tests passed, covering loading, empty and populated queues, detail-route opening with restricted rendering, opaque-cursor traversal/final-page state, status filtering, API failure/retry, unauthorized access and expired-session/browser-storage behavior. Web TypeScript check passed. These mocked API tests establish UI/request behavior only; they do not establish live API/database or deployment behavior. No database environment was accessed and no migration was applicable.
- Focused Reviewer Administration Playwright verification (2026-11-26): 1 spec / 12 tests passed, covering Reviewer Administrator access and denial boundaries, both filtered paginated directories, loading/empty/error/retry states, ordinary grant/revoke DTO payloads and validation, administrator-change requests, participant/expiry approval restrictions, surfaced backend last-administrator rejection, expired session and browser-storage protection. Web TypeScript check passed. These mocked API tests establish UI/request behavior only; they do not establish live backend/database or deployment behavior. No database environment was accessed and no migration was applicable.
- Focused Admin User Management Playwright verification (2026-11-26): 1 spec / 7 tests passed, covering Legal Privacy Officer navigation, confirmed known-ID hold application and release with existing enum reasons, loading/success/error/retry behavior, denial for ordinary/Investigator/Reviewer Administrator roles, expired-session denial, and absence of user-directory/API substitution or credential storage. Web TypeScript check passed. These mocked API tests establish UI/request behavior only; they do not establish live backend/database or deployment behavior. No database environment was accessed and no migration was applicable.
- Focused Admin My Account & Security Playwright verification (2026-11-26): 1 spec / 6 tests passed, covering authenticated account display/navigation, current-session identification, confirmed individual/bulk revocation, step-up password change, step-up MFA disablement without rendering secret responses, loading/empty/error/retry states, expired-session denial and browser-storage protection. Web TypeScript check passed. These mocked API tests establish UI/request behavior only; they do not establish live backend/database or deployment behavior. No database environment was accessed and no migration was applicable.
- No tests, builds, lint, migrations, database queries, or environment access were performed for this scope mapping. Before implementation, the owner must decide whether to authorize the needed backend contract work within existing components or approve an explicitly limited frontend tranche with the remaining pages and acceptance criteria blocked.

## M1-067 database consistency reconciliation

- M1-067 verification and governance commit: `ef5f1b11c05c6aa79fd2e912cf10c3812cfaf8d5` (`test: verify M1-067 database consistency`).
- M1-067 scope is preservation of account and identity relationship integrity through Prisma relations, uniqueness constraints and transactional persistence.
- The exact pending migration was identified, its Test target was guarded and verified, and migration `20261123043000_add_reviewer_administrator_governance` was applied to the Neon Test branch on 2026-11-24. Subsequent migration status reports all 27 migrations applied.
- Focused guarded Test verification passed 3/3: migration recording, reviewer grant and administrator-change relations (including revoked-by and audit recipient links), invalid foreign-key rejection, and pending-request uniqueness with replacement after terminal expiration.
- Prisma schema validation and API type-check passed.
- No Development, Staging or Production database environment was accessed. No migration was applied outside Neon Test.
- Live rollout to other environments and deployment verification remain external.

## M1-068 shared identity and authorization integration

- M1-068 requires other first-release modules to consume identity and authorization capabilities consistently; the baseline does not require a central authorization matrix.
- Implementation and governance commit: `566ea4e` (`fix: align optional auth with identity policy`).
- Inspection found that `OptionalJwtAuthGuard` attached viewer identity after checking session and account activity, but did not enforce the recovery-restriction condition or current policy acceptance used by `JwtAuthGuard`.
- The optional guard now checks for an active, verified, unrestricted account session and current required policy acceptance before attaching viewer identity. Anonymous access remains allowed; invalid or ineligible supplied credentials do not receive viewer context.
- The focused `optional-jwt-auth.guard.spec.ts` passed 7/7, covering anonymous access, eligible viewer hydration, recovery-restricted session rejection, missing policy acceptance, invalid/expired tokens and malformed authorization headers. `git diff --check` passed.
- No database environment was accessed; no migration or provider operation was needed or performed.
- M1-068 is **implemented, not fully verified**. Broader cross-module and deployed integration evidence remains outstanding; no central authorization matrix was introduced.

## M1-069 error privacy reconciliation

- M1-069 requires that errors do not expose passwords, tokens, private information or internal implementation details.
- Governance reconciliation commit: `62c17fc` (`docs: reconcile M1-069 error privacy evidence`).
- Repository-only source review covered the Nest bootstrap/validation pipeline and API exception paths. No custom global exception filter returns unknown exception messages; Nest's default handling is used. Reviewed API exceptions use fixed, user-facing messages rather than interpolated credentials, tokens, private data or raw provider errors.
- Authentication and recovery use generic responses for unknown identities and invalid credentials/links. The email webhook maps rejected requests to a generic unavailable response; the phone-verification path returns a generic unavailable response; personal-data export and readiness failures also return generic unavailable responses.
- Reused recorded evidence rather than repeating tests: focused identity unit tests passed 34/34 and recovery unit tests passed 20/20 on 2026-11-22; the focused recovery browser journey passed 3/3 on 2026-11-22. Existing tests also cover the email-provider unavailable response and privacy-safe export/readiness failures; no suites were rerun for this reconciliation.
- No database environment or provider operation was accessed or performed.
- M1-069 remains **implemented, not fully verified**. Real production-provider failures and deployed error-response behavior remain external verification conditions; no repository implementation deficiency was identified.

## M1-070 audit record verification

- M1-070 implementation and verification commit: `008a64005d5908a5f64dff2d1e8b052a041f762b` (`test: verify M1-070 audit persistence`).
- M1-070 requires recording relevant sensitive and consequential operations. Repository writers and unit coverage already existed; the remaining deficiency was missing post-remediation database evidence for selected audit paths.
- Added focused persistence assertions to the existing guarded integration specs for service-generated reviewer-administration events, MFA events and personal-data-export events. The reviewer-administration test verifies successful ordinary grant/revoke, a failed duplicate grant, two-person administrator request/approval, and expiration/replacement audit records. MFA checks include step-up, enrollment, activation, backup-code, successful verification and rejected-proof events. Export checks cover request, archive readiness and download events.
- Guarded Neon Test verification completed on 2026-11-24: the three selected audit scenarios passed 3/3 in three specs. After adding failed-attempt assertions, the two affected selected cases passed 2/2 in two specs. No full integration suites were rerun.
- Reused existing post-remediation guarded Test evidence rather than repeating it: auth-session 15/15, recovery 8/8, verification/email-change 14/14 and account-lifecycle 4/4 from 2026-11-22 include persisted audit assertions. The earlier 17/17 reviewer-administration unit tests continue to cover transaction and audit-failure behavior.
- API integration test-source type-check passed; `git diff --check` passed. No migration was run. Only the approved Neon Test target was accessed; Development, Staging and Production were not accessed.
- M1-070 is **implemented and verified** in repository source and guarded Test evidence. Production rollout and operational audit access remain deployment conditions; Component 6's conditional approval is unchanged.

## M1-071 sensitive-record access reconciliation

- M1-071 reconciliation commit: `4c2e112` (`docs: reconcile M1-071 access restrictions`).
- M1-071 is **implemented and verified at the application level**. `JwtAuthGuard` requires an active, verified, unrestricted account session and current policy acceptance; recovery-review and account-hold routes additionally require authenticated role-shaped reviewer grants; Reviewer Administrator routes require JWT plus an active reviewer-administrator grant; public profile projections omit email and expose legal name only to the profile owner.
- Focused reconciliation verification passed 5/5 suites and 25/25 tests: recovery-review controller role metadata, recovery-reviewer guard, Reviewer Administrator controller guards, Reviewer Administrator guard, and public/private profile privacy projections.
- Deployed authorization configuration and live database/browser verification remain external deployment evidence. No migration or database/provider operation was performed for this reconciliation.

## M1-072 repository data-minimization reconciliation

- M1-072 reconciliation commit: `20dd26b` (`docs: reconcile M1-072 data minimization`).
- M1-072 repository implementation and evidence are reconciled.
- Authentication, verification and audit records use bounded fields; raw passwords, tokens, cookies, authorization headers and raw IP addresses are not stored. Sessions and audits use sanitized device descriptions and purpose-separated keyed IP/identifier hashes where correlation is required.
- Recovery and MFA data use purpose-separated hashes or application-layer encryption with expiry and bounded retention. Recovery evidence and sensitive case fields are redacted or deleted by terminal-state retention, and legal holds exclude deletion/redaction.
- Authentication and verification audit events have an established 180-day cutoff. Recovery evidence, notifications, requests, rate limits, MFA challenges and assertions have scoped retention cleanup. Account lifecycle cleanup has a 30-day grace and 180-day lifecycle/hold evidence policy.
- Focused reconciliation verification passed 4/4 suites and 22/22 tests across audit retention, recovery retention, personal-data export and privacy projections.
- Focused retention verification is scheduled as repository unit evidence, but no database or deployment cleanup execution was performed.
- The approved-purpose data inventory, external moderation-record inventory and live backup-retention evidence remain unresolved deployment/legal-operational conditions. This reconciliation does not add or assume an additional collection purpose or an approved geographic rule.

## M1-073 secret protection reconciliation

- M1-073 reconciliation commit: `b608405` (`docs: reconcile M1-073 secret protection`).
- M1-073 repository implementation is reconciled. Passwords use scrypt, refresh/recovery values use purpose-separated HKDF/HMAC/AES-GCM paths, and TOTP secrets use independent versioned AES-256-GCM key material bound to user and factor identifiers.
- JWT configuration rejects missing, short and known placeholder secrets. Production and Staging require HTTPS origins and complete independent TOTP key rings; the keyring rejects missing/duplicate/noncanonical keys, active-version mismatch and JWT/JWT-derived key reuse.
- Environment and Test guards isolate database credentials and block Production database administration without a protected workflow.
- Focused reconciliation verification passed 5/5 suites and 78/78 tests across authentication crypto, TOTP crypto/keyring behavior, JWT/environment configuration, Neon database environment selection and the guarded Test database target.
- Live Production/Staging secret provisioning, key backup/rotation execution, webhook secrets and secret-manager isolation remain deployment-only evidence. No secret was provisioned or changed and no database/provider operation was performed.

## M1-074 input-validation reconciliation

- M1-074 reconciliation commit: `a11d2ed` (`docs: reconcile M1-074 input validation`).
- M1-074 reconciliation commit and verification: the Nest bootstrap uses a global `ValidationPipe` with `whitelist`, `forbidNonWhitelisted` and `transform`.
- DTO validation is implemented across registration, profile/privacy, recovery and other route surfaces, with class-validator constraints and class-transformer normalization for bounded strings, enums, arrays and query values.
- Focused reconciliation verification passed 3/3 suites and 17/17 tests for registration fields, profile privacy/represented identity and recovery-review decisions/evidence.
- No implementation defect was identified. Remaining browser/server edge consistency is included in M1-075 and subsequent live browser/deployment verification; no migration or database/provider operation was performed.

## M1-075 security-testing reconciliation

- M1-075 reconciliation commit: `23c20c7` (`docs: reconcile M1-075 security testing`).
- Follow-up M1-075 verification commit: `f730aca7b00765c85eebf81089ec0ba50d4e62bd` (`test: reconcile M1-075 verification evidence`). The exact guarded Test verification integration spec passed 14/14 after the diagnostic helper correction; no migration ran and no non-Test environment was accessed.
- M1-075 is **implemented, not fully verified** for production readiness.
-
- **Finite planning/checklist reconciliation completed:** repository evidence now distinguishes verified authentication/session/MFA, authorization/cross-resource denial, privacy projection and account-lifecycle cases from the genuinely outstanding M1-075 cases. The verified cases must not be repeated as unresolved.
- **Remaining repository verification:** one exact, owner-authorized consolidated post-remediation guarded-Test scope and any critical browser/API/Test journeys not already covered by the focused live profile/privacy result. This is verification work, not an identified implementation defect or authority to reopen Components 1–6.
- **Remaining external gates:** deployed HTTPS/CORS/cookie/trusted-proxy behavior, TOTP/JWT key provisioning and recovery, live provider delivery, monitoring/alerting and protected environment isolation. Mocked browser and repository unit evidence do not close these gates.
- Fresh repository verification completed on 2026-11-24: the full API unit suite passed 41/41 suites and 319/319 tests. The focused mocked Playwright account-security/account-recovery run passed 12/12 tests across MFA, password/session management, recovery links, lost-email and appeal journeys.
- Additional database-free checks on 2026-11-24 passed API identity-controller/JWT configuration tests 27/27 and API type-check. The mocked email-verification browser spec initially passed 8/10; its two failures were caused by a missing mock for the optional phone-status request. After adding that mock, the spec passed 10/10. This verifies mocked browser behavior, not live API/database consistency.
- One explicitly authorized guarded Test invocation targeted `verification.integration-spec.ts` on 2026-11-24. The Jest substring filter also selected `phone-verification.integration-spec.ts`: 2 suites / 19 tests ran, 18 passed and 1 failed. The phone-verification suite passed; the verification suite's valid-activation case returned HTTP 400 instead of the expected 201. The runner's available output does not establish the failure cause. Fixture cleanup completed without a reported cleanup error; no migration ran and no non-Test environment was accessed. Any further Test database run requires fresh explicit authorization.
- A separately authorized exact-path rerun selected only `src/identity/verification.integration-spec.ts`: 1 suite / 14 tests, 13 passed and the same valid-activation case failed with HTTP 400 instead of 201 (6.4 seconds). The result rules out the accidental neighboring-suite selection as the cause but does not identify the application/database failure. Cleanup completed without a reported error; no migration or other-environment access occurred. Any further Test run requires fresh explicit authorization.
- The first diagnostic command was interrupted without a recorded result; no active process remained, but completion could not be established, so it is not counted as test evidence.
- A reauthorized exact-path diagnostic run added pre-activation fixture-state assertions and a token-redacted response/state diagnostic. It ran 1 suite / 14 tests: 12 passed; two activation cases failed while creating their uniquely scoped fixtures because the guarded Test database endpoint was unreachable. The earlier HTTP 400 could not be diagnosed. No migration or other-environment access occurred; at that point, another Test run required restored connectivity and fresh authorization.
- After the user reported Test connectivity restored and explicitly authorized another exact-path run, `verification.integration-spec.ts` ran 1 suite / 14 tests and all 14 failed on Test database operations. Prisma reported that the Test endpoint could not be reached and teardown cleanup failed during DNS resolution (`EAI_AGAIN`); cleanup completion is unverified. No migration or other-environment access occurred. This run did not establish a code-level regression or current branch health; a subsequent run required fresh authorization.
- A later DNS-only check resolved the Test pooled hostname. After fresh authorization, an exact-path integration run completed 13/14; the sole failure came from the diagnostic helper using an unsupported second argument to Jest `expect`, so it did not print the activation response. The helper was corrected and API type-check passed.
- The latest freshly authorized exact-path run passed `verification.integration-spec.ts` 14/14 in 71.493 seconds, including valid activation and cleanup without a reported error. No migration or non-Test environment was accessed. The earlier HTTP 400 and connectivity failures were not reproduced; this focused result does not establish an all-integration-suite green result or live browser/API/database consistency.
- Full browser verification on 2026-11-24 first ran 46 tests in 7 files with 45 passed, 1 failed, and 0 skipped; the auth-refresh concurrency failure exposed a stale-401 race. After the client correction, focused reruns passed auth-refresh 4/4 and profile/privacy 9/9, including export download, and the complete post-fix suite passed 46/46 across 7 files with 0 skipped. The full suite used mocked API routes; it does not establish live API/database consistency.
- The browser run used Windows, Node.js 26.13.1, npm 11.20.0, Playwright 1.64.1 and Chrome for Testing/Chromium 156.0.8078.4; the required Chromium headless-shell executable was present. A first targeted rerun timed out waiting for the local web server before executing tests; after starting and verifying the server, the affected specs passed. No API server, database, migration, Staging or Production environment was accessed.
- Preserved historical evidence remains relevant: guarded Neon integration reruns passed profile/privacy 7/7, recovery 8/8, email verification 14/14 and account lifecycle 4/4; security reruns passed auth-session 15/15, MFA 4/4, verification 14/14 and recovery 8/8. The historical latest full guarded report remains 29/55 passing and 26/55 failing across 7 suites and must not be represented as green.
- The focused post-remediation activation/email-verification integration spec passes 14/14 on guarded Test. Browser evidence includes the pre-fix full run of 45/46, post-fix focused reruns of auth-refresh 4/4 and profile/privacy 9/9, and the post-fix full run of 46/46 across 7 files with 0 skipped. These browser runs use mocked API routes and do not prove live consistency. The 10/10 email browser result is also mocked. Any further database-backed run requires fresh explicit authorization for its exact guarded target.
- No migration or database/provider operation was performed during the 2026-11-24 unit/browser reconciliation.
- On 2026-11-25, after fresh authorization, the guarded runner selected only `recovery.integration-spec.ts` test `resets MFA only when an independently reviewed recovery decision explicitly authorizes it`. Its first run timed out at the 30-second Jest limit (1 failed; 7 other cases skipped); its persistence assertions did not complete. After raising only this test's timeout to 60 seconds and receiving fresh authorization, a focused retry passed 1/1 in 31.522 seconds (7 skipped). The retry's scoped teardown reported no error, but no independent residue query followed it. No migration or non-Test environment was accessed.
- A separately authorized read-only check on the pinned Neon Test target found no recent synthetic recovery users or compromised-account cases, and no linked recovery notification, audit, or MFA records. It found one recent `recovery-case-identifier` rate-limit row. After separate authorization, only that row was deleted after rechecking its ID, operation, and timestamp; the exact row was then confirmed absent. No other records were deleted. The timeout's exact blocking operation and complete fixture cleanup remain unverified.
- Source-only review found several sequential database operations in the selected case; `completePasswordReset` allows up to 20 seconds for its transaction, with up to 10 seconds to acquire it, while the initial Jest test limit was 30 seconds. The first failure output does not identify which awaited operation exceeded the test limit. Only this test's Jest limit was raised to 60 seconds; the retry completed in 31.522 seconds, but the first attempt's exact blocking operation remains unknown. No application or database root cause was established.
- On 2026-11-25, after fresh authorization, the focused C6-16 `mfa.integration-spec.ts` case passed 1/1 in 12.762 seconds (5 unrelated cases skipped). It confirmed persisted account/IP rows and 15-minute blocks for both MFA and backup-code categories after the service upsert. The existing spec teardown reported no error; no independent post-run residue query was performed. No migration or non-Test environment was accessed.

## M1-076 failure-handling reconciliation

- M1-076 reconciliation commit: `5ffe53b` (`docs: reconcile M1-076 failure handling`).
- M1-076 repository handling is reconciled. Verification/recovery delivery fails closed to privacy-safe unavailable responses; notification dispatch retries boundedly, requeues interrupted sending work and exposes only bounded failure codes; database readiness returns a non-sensitive unavailable state.
- Focused reconciliation verification passed 3/3 suites and 15/15 tests across verification-email provider failures, recovery notification retry/final-failure behavior and health readiness/liveness behavior.
- Live provider outage, database outage and authentication-service interruption drills remain deployment-only. No live provider or database failure was induced.

## M1-077 transaction-integrity reconciliation

- M1-077 reconciliation commit: `8588302` (`docs: reconcile M1-077 transaction integrity`).
- M1-077 repository transaction integrity is reconciled across registration/identity, email change, password/recovery, MFA, lifecycle and Reviewer Administrator operations.
- Consequential state changes use Prisma transactions, row locks where required, bounded interactive transaction options, conditional updates and atomic audit/session/token transitions. Unit evidence also covers rollback-style state preservation and duplicate/replay/concurrency rejection.
- Focused reconciliation verification passed 6/6 suites and 98/98 tests across identity, email-change, recovery, MFA, account-lifecycle and reviewer-administration services.
- Live guarded-database concurrency and post-remediation database consistency remain verification conditions requiring explicit Test authorization. No database environment or migration was accessed.

## M1-078 monitoring reconciliation

- M1-078 reconciliation commit: `dcea26a` (`docs: reconcile M1-078 monitoring`).
- M1-078 repository monitoring/diagnostics are reconciled; no in-repository implementation gap was identified.
- `/health/live` reports process liveness without infrastructure details, `/health/ready` checks database readiness and returns privacy-safe HTTP 503 data, and Docker Compose configurations use `/health/ready` as the API healthcheck.
- Existing logging and failure paths avoid sensitive payload logging. The focus is privacy-safe availability and operational diagnostics, not an invented metrics or dashboard product.
- Live alerting, dashboards, production diagnostics, monitoring-sufficiency checks and the selected operator/monitoring target remain authorized-deployment evidence.

## M1-079 retry and interruption reconciliation

- M1-079 reconciliation commit: `64ade58` (`docs: reconcile M1-079 retry recovery`).
- M1-079 repository recovery behavior is reconciled. Refresh rotation preserves an encrypted successor for a bounded same-key retry and uses row locks plus replay/reuse prevention. Consequential recovery and token operations remain transactional.
- Recovery notification dispatch claims pending work atomically, retries boundedly, requeues interrupted `SENDING` work and marks terminal interrupted/failed deliveries with bounded failure codes.
- Focused reconciliation verification passed 3/3 suites and 19/19 tests across auth-session retry/same-key behavior, recovery notification retry/interruption behavior and refresh/recovery encryption.
- Live provider-outage, database interruption and deployed recovery drills remain authorized operational evidence. No live outage or database/provider operation was performed.

## M1-080 environment-isolation reconciliation

- M1-080 reconciliation commit: `981c2bc` (`docs: reconcile M1-080 environment isolation`).
- M1-080 is **implemented and verified**.
- Environment-specific configuration, strict APP_ENV/NODE_ENV parity, separate Neon Test branch guards and Production database-administration blocking are implemented. Ordinary CI receives no database credentials.
- Focused reconciliation verification passed 2/2 suites and 51/51 tests across database environment selection and guarded Test branch identity.
- No migration or database operation was performed. Enabling a protected, human-approved Production migration workflow remains separate explicit authorization and deployment work; it must not be conflated with M1-080 satisfaction.

## M1-081 API-documentation reconciliation

- M1-081 reconciliation commit: `0d36cbc` (`docs: reconcile M1-081 API documentation`).
- M1-081 reconciliation source review found the supported identity, users, recovery, legal-hold and reviewer-administrator route inventory consistent with current Nest controllers.
- Focused reconciliation verification passed 4/4 suites and 27/27 tests across identity, recovery-review, Reviewer Administrator and user/profile surfaces.
- Live provider, deployment, cookie/origin and migration evidence remain outside API documentation. The inventory is a route/authorization record, not an OpenAPI generation claim.

## M1-082 configuration-documentation reconciliation

- M1-082 reconciliation commit: `0d21071` (`docs: reconcile M1-082 configuration documentation`).
- M1-082 is **implemented and verified** for repository configuration documentation.
- `DATABASE_CONFIGURATION.md` reconciles environment-specific runtime/Prisma URLs, Neon branch isolation, Test and Staging host guards, TOTP key provisioning and Production migration blocking.
- Development, Test, Staging and Production environment examples contain placeholders only. Staging migration/direct-host and production key/origin fields preserve the protected deployment boundaries.
- No real secret or credential was added. Live environment provisioning, secret-manager configuration and deployment verification remain external authorization-dependent work.

## M1-083 evidence-ledger reconciliation

- M1-083 reconciliation commit: `4122c41` (`docs: reconcile M1-083 evidence ledger`).
- Fresh 2026-11-24 evidence is recorded separately:
  - API unit suite: 41 suites / 319 tests passed.
  - Focused account-security/account-recovery Playwright: 12/12 passed.
  - M1-071: 5 suites / 25 tests passed.
  - M1-072: 4 suites / 22 tests passed.
  - M1-073: 5 suites / 78 tests passed.
  - M1-074: 3 suites / 17 tests passed.
  - M1-076: 3 suites / 15 tests passed.
  - M1-077: 6 suites / 98 tests passed.
  - M1-079: 3 suites / 19 tests passed.
  - M1-080: 2 suites / 51 tests passed.
  - M1-081: 4 suites / 27 tests passed.
- Historical evidence remains separately classified: guarded Neon integration reruns, 2026-11-20 unit/browser totals, and the non-green 7-suite/55-test full integration report.
- The first authorized 2026-11-24 guarded Test invocation ran 2 suites / 19 tests because the Jest filename filter also matched the phone-verification spec; 18 passed and the valid activation-verification case failed (HTTP 400 rather than 201). A separately authorized exact-path rerun selected only the verification suite: 1 suite / 14 tests, 13 passed and the same case failed (HTTP 400). The cause remains unknown. The mocked email-verification browser spec passed 10/10 after its missing optional-phone API mock was added. These results are not combined with other runs.
- A further authorized exact-path diagnostic run passed 12/14; two activation cases could not create fixtures because the Test endpoint was unreachable. No root cause for the preceding HTTP 400 is established.
- After connectivity was reported restored, another authorized exact-path run failed all 14 tests on Test database operations; teardown cleanup also failed during DNS resolution, so cleanup completion is unverified. No migration or other-environment access occurred.
- A later authorized exact-path run passed the verification integration spec 14/14 on Test after the diagnostic helper was corrected; cleanup completed without a reported error. This supersedes the earlier failing focused runs as the latest result, but not as historical evidence.
- Full Playwright run (2026-11-24, before the auth-refresh correction): `START_WEB_SERVER=true npm run test:e2e --workspace @folktuk/web -- --output <isolated session directory>`. It ran all 46 tests across 7 files on Windows with Node.js 26.13.1, npm 11.20.0, Playwright 1.64.1 and Chrome for Testing/Chromium 156.0.8078.4: 45 passed, 1 failed, 0 skipped. The failure was `auth-refresh.spec.ts`'s concurrent-401 case: a delayed request received 401 after another request refreshed the token and caused an unnecessary third refresh. The trace confirmed three refresh requests; no browser-installation failure occurred.
- After correcting the shared API client to retry stale 401 responses with the current token, the affected `auth-refresh.spec.ts` rerun passed 4/4 and `profile-privacy.spec.ts` passed 9/9, including the personal-data-export download. The post-fix full rerun used `START_WEB_SERVER=true npm run test:e2e --workspace @folktuk/web -- --output <isolated session directory>` and passed 46/46 across 7 files with 0 skipped in 4.9 minutes. Playwright exited successfully and recorded a passed result; the Next.js web-server child emitted an npm lifecycle exit-code-1 message during teardown. Port 3001 was free and no web-server process remained afterward; the child exit cause was not established. A first targeted rerun timed out waiting for `webServer` and executed zero tests; subsequent reruns used a verified responsive local Next.js server.
- The full run used mocked browser/API routes and a local Next.js server; it did not access a database, run migrations, or access Staging/Production. The 46/46 post-fix browser result is separate from historical per-run totals and from the 14/14 focused Test verification result. It does not establish live combined browser/API/database evidence; any broader guarded Test run requires fresh explicit authorization.

## M1-084 operational-procedure reconciliation

- M1-084 reconciliation commit: `f23d030` (`docs: reconcile M1-084 operational procedures`).
- M1-084 is **implemented; live execution remains outstanding**.
- `OPERATIONAL_PROCEDURES.md` consolidates migration/rollback, TOTP provisioning/rotation/lost-key recovery, reviewer operations, notification/provider/scheduled-job failure handling, account deletion/backup lifecycle and incident evidence.
- The procedures explicitly require target authorization and prohibit migration, Production access, provider actions or backup changes as repository actions by themselves.
- Live operator rehearsal, key backup/recovery execution, provider/backup verification and incident evidence remain deployment-only. The document establishes procedure coverage, not that procedures were executed.

## Outstanding work

1. M1-071–M1-085 repository evidence has been serially reconciled. M1-072's repository inventory and retention evidence are documented; approved-purpose validation and external moderation/backup inventory evidence remain outstanding. Do not treat this list as a direction to restart M1-072.
2. M1-003 global scope is approved (2026-11-22). Worldwide availability is subject to applicable laws, sanctions/service restrictions and operational capability. Preserve minimum age 15; do not add geographic registration fields or invented exclusion lists.
3. M1-051 external backup/moderation-retention evidence is DEFERRED to deployment readiness. In-repository lifecycle, legal-hold and audit-retention behavior remains partially implemented and tested; no moderation model or backup integration was introduced.
4. M1-078 repository monitoring and diagnostics are reconciled: privacy-safe liveness/readiness endpoints and Docker readiness integration are implemented, with preserved focused 3/3 health-controller evidence. No additional in-repository implementation gap is identified. The exact remaining release blocker is deployment-only: live alerting, operational dashboards, production diagnostics and monitoring-sufficiency evidence require an authorized deployed environment and operator-provisioned monitoring target. No external service or infrastructure was introduced.
5. M1-083's evidence-maintenance criterion is satisfied; all outcomes remain separated by run, including the historical 7-suite/55-test non-green report. The focused post-remediation factor-reset and C6-16 Test cases passed 1/1 each on 2026-11-25. This does not make the historical aggregate green. M1-075's finite reconciliation leaves only: an exact consolidated post-remediation guarded-Test scope, critical live browser/API/Test journeys not already covered by the focused profile/privacy journey, and external deployed HTTPS/cookie/provider/key/monitoring gates. No completed suite is to be repeated and no new implementation gap is inferred.
6. M1-080 environment isolation is implemented and verified; no remaining isolation gap is identified. The protected, human-approved Production migration workflow is a separate deployment authorization.
7. Complete M1-079 authorized provider-outage/recovery and deployed-environment interruption drills. M1-084 repository procedures are reconciled in [`OPERATIONAL_PROCEDURES.md`](../OPERATIONAL_PROCEDURES.md); live operator rehearsal, key backup/recovery execution, provider/backup verification and incident evidence remain deployment-only.
8. Staging application support pins the pooled/direct hosts and database name to the owner-confirmed Staging branch identity. Provision the Staging runtime and protected GitHub `staging` environment, configure and verify required reviewers, main-only deployment restrictions and isolated environment secrets before any migration. No Staging migration or live database verification is claimed.

## M1-085 outstanding-conditions reconciliation

- M1-085 reconciliation commit: `974119a` (`docs: reconcile M1-085 outstanding conditions`).
- M1-085 is **IMPLEMENTED AND VERIFIED** as a governance requirement: unresolved limitations and dependencies are recorded in the baseline, ownership, gap, component, database and handover records.
- Serial reconciliation completed M1-071–M1-084 repository evidence. M1-071–M1-074, M1-076–M1-081 and M1-080 environment isolation have focused handovers; M1-075 remains not fully verified; M1-083's evidence-maintenance criterion is satisfied; M1-084 live execution remains outstanding.
- The latest repository handover remains not ready for Production. It is not an approval to migrate, provision privileged accounts, deploy Staging/Production or access external providers/databases.
- **Resolved and verified:** M1-062 migration/persistence evidence; M1-080 environment isolation; M1-081 API documentation; M1-082 configuration documentation; M1-084 repository operational procedures.
- **Implemented, awaiting external verification:** M1-078 monitoring evidence, M1-079 recovery drills, provider delivery, deployed TLS/cookie/origin behavior, TOTP provisioning and backup/moderation retention evidence.
- **Satisfied as evidence maintenance:** M1-083 now records dated unit, integration and E2E outcomes, including non-green results, skips and scope. This does not convert the historical full integration result to green or close M1-075.
- **Genuinely outstanding:** post-remediation database/browser consistency evidence, selected live provider/deployment verification and the external backup/moderation, legal, monitoring and operational evidence listed in the gap register.
- The Component 5 `approval-pending` statement is no longer an outstanding M1-085 condition. [`COMPONENT_APPROVAL_REGISTER.md`](./COMPONENT_APPROVAL_REGISTER.md) and [`PROJECT_DECISIONS_REGISTER.md`](./PROJECT_DECISIONS_REGISTER.md) establish Component 5 as **CONDITIONAL APPROVAL — CLOSED**; no reopening is authorized.

## Next approved actions

The 2026-11-21 M1-038 Test verification was explicitly authorized and used only the guarded Test branch. Further database operations require further user authorization.

The export migration, 6/6 dedicated export integration evidence and latest guarded export-suite PASS are preserved. M1-056–M1-059 are **IMPLEMENTED AND VERIFIED** for the technical acceptance conditions.

M1-038 is **IMPLEMENTED AND VERIFIED**. The guarded Test run confirmed the migration and persisted owner-scoped verification; the focused Profile browser journey passed. Phone is not part of registration. The generic provider interface and HTTP webhook adapter are vendor-independent. Live SMS provider selection/configuration/delivery remains deployment readiness; no live provider is selected, configured or authorized.

M1-081 is **IMPLEMENTED AND VERIFIED**. [`IDENTITY_AUTHENTICATION_API.md`](../IDENTITY_AUTHENTICATION_API.md) reconciles identity/authentication, profile/phone, export, session, recovery-review and legal-hold routes with authorization conventions and verification-token handling.

M1-082 is **IMPLEMENTED AND VERIFIED** for configuration documentation. [`DATABASE_CONFIGURATION.md`](../DATABASE_CONFIGURATION.md), the environment examples and component governance records cover environment selection, Neon pooled/direct endpoints, test isolation, secret handling, email delivery, optional phone delivery and production TOTP configuration. Live deployment provisioning remains separate.

M1-062 is **IMPLEMENTED AND VERIFIED** for first-release source and guarded Test behavior. The approved scope is preserved: profiles may represent the controlling user's own individual identity or an organization managed by an authorized controlling user; they may not represent another individual in the first release. On 2026-11-21 direct and pooled Test endpoints recovered from an initial transient P1001; migration status confirmed `20261121173500_add_profile_represented_identity` as the sole pending migration, and it was applied. Prisma now reports all 26 migrations applied. Focused guarded Test verification passed 4/4 for migration recording, existing-profile backfill/ownership, individual preservation and organization persistence.

## Next verification actions

1. **Executed 2026-11-24 after explicit authorization:** the target was Neon project `divine-sun-22909949`, owner-confirmed Test branch `Test folktuk` (`br-holy-bird-zahrjdja`) and user-confirmed database `neondb`. Local `.env.test` identity/path/SSL checks passed without exposing credentials, and the guarded metadata preflight verified the branch. The exact commands executed were:

   ```powershell
   npm run test:integration --workspace @folktuk/api -- --check
   npm run test:integration --workspace @folktuk/api -- --testNamePattern '^(?!.*(?:password change revokes all persisted sessions and refresh tokens atomically|requires a second factor before creating a session and accepts one backup code|persists the audit event for a rejected MFA proof|blocks source-address and candidate-token floods independently|atomically resets a password, consumes the token, revokes sessions, and persists the audit|requires confirmed replacement email and independent human review before atomically restoring a lost-email account|resets MFA only when an independently reviewed recovery decision explicitly authorizes it|does not restrict an account on compromise report alone and records denial, appeal, and review outcomes)).*$' --runTestsByPath src\identity\profile-privacy.integration-spec.ts src\identity\auth-session.integration-spec.ts src\identity\mfa.integration-spec.ts src\identity\recovery.integration-spec.ts
   npm run test:integration --workspace @folktuk/api -- --testNamePattern '^(?!.*(?:requires a second factor before creating a session and accepts one backup code|persists the audit event for a rejected MFA proof)).*$' --runTestsByPath src\identity\mfa.integration-spec.ts
   ```

   The first command selected `profile-privacy`, `auth-session`, `mfa` and `recovery`, excluding the eight named M1-070 audit-verification cases; the completed verification, lifecycle, reviewer-administrator, personal-data-export, phone-verification and represented-identity specs were omitted. Its result was 4 suites / 35 total tests, 26 passed, 1 failed and 8 intentionally skipped (27 selected). The failed case was `permits at most one concurrent login using the same TOTP counter`: its one-success/one-rejection assertions passed, but the active-session count expected 2 and received 1 because the filter omitted a prior test that created the baseline session; MFA enrollment had revoked the setup session. This was a test-order dependency, not a confirmed product defect. The test-only correction captures the active-session count before the concurrent logins and asserts one additional session. The separately authorized second command then passed 1 suite / 3 selected tests, with 2 M1-070 cases intentionally skipped. Together with the three passing suites from the first command, all 27 non-excluded cases have passing evidence across separate executions; the initial failure remains preserved. No teardown error was reported, but no independent residue check was performed. No migration or other environment was accessed. This scoped evidence is not a full integration-suite or production-readiness pass; any further Test run requires fresh explicit authorization.
2. **Focused live journey passed; broader evidence remains:** a live browser/API/Neon Test journey was added for part of M1-043, M1-066, M1-075 and M1-083. It uses two unique Test-only fixtures: an active, verified profile owner initially visible as `PUBLIC`, and an active, verified non-following viewer. The owner changes visibility to `PRIVATE` and adds a unique interest marker through the browser against the real local API, verifies the saved state after reload and the runner queries the exact Profile row for persistence. In a separate browser context, the viewer sees the public profile and then receives a privacy-safe 403 without the private marker, username or display name in the response. The 2026-11-25 authorized run passed 1/1. This is one focused live consistency journey, not a full integration or production-readiness pass.

   **Harness and safety controls:** `npm run test:live-e2e --workspace @folktuk/api` invokes the dedicated runner and focused spec. Before any database write, it checks that required local ports are available, refuses Next.js environment files that could add unapproved variables, pins the target to Neon project `divine-sun-22909949`, Test branch ID `br-holy-bird-zahrjdja` / branch name `Test folktuk`, database `neondb`, and requires SSL for the pooled and direct URLs. It rejects Development, Staging and Production database variables in the runner environment or `.env.test`; the API starts only with an explicit Test allow-list and ignores environment files. The API allow-list is `APP_ENV`, `NODE_ENV`, the guarded-runner flag, Test pooled/direct URLs and project/branch IDs, the Test MFA rate-limit value, ephemeral `JWT_SECRET` and TOTP keyring/version, local `WEB_APP_URL`, and blank email/phone webhook settings. `TEST_NEON_API_KEY` remains in the runner/metadata guard only and is not passed to API, web, Jest or browser processes. The Playwright worker receives `NODE_ENV`, local API origin, synthetic fixture data and run-specific output-directory values; the Next server receives `NEXT_PUBLIC_API_URL`, the run-specific Next directory and sanitized settings with database/auth/provider secrets blank; the browser receives only its minimal OS environment and `NODE_ENV=test`. API and web origins are local `127.0.0.1`; JWT/TOTP keys are ephemeral; email/phone webhooks are disabled. The runner does not migrate.

   Fixture creation, persisted-state verification and cleanup are isolated in the API-side CommonJS helper. Cleanup is limited to the two generated user IDs, their linked records/audit events, and the exact rate-limit keys derived from the ephemeral test key; leftover users, profiles, policies, sessions, refresh tokens, audit events or rate-limit rows fail the runner. The Playwright worker receives only synthetic fixture credentials and local API origin; the Next server and browser receive sanitized environments. Next.js and Playwright output use run-specific directories, traces are disabled, and pre-existing `.next`/test-result artifacts are preserved. The runner attempts API shutdown and fixture/temporary-output cleanup in `finally`, including after handled interruption; successful cleanup is not assumed when the runner reports an error.

   **Live execution evidence (2026-11-25, exact command `npm run test:live-e2e --workspace @folktuk/api`; Test target only):** the 11:49 run completed login and profile navigation, then failed because `PATCH /users/me` returned HTTP 400. The generated synthetic interests contained full UUIDs exceeding the DTO's 30-character maximum. Their generated suffixes were shortened to 16 UUID characters. The 11:53 run then observed the profile update return HTTP 200 with `PRIVATE`, but after reloading the owner profile the expected `Visibility: PRIVATE` text was absent. The 11:58 run confirmed the refresh endpoint returned HTTP 201 after reload, but the authenticated owner link still did not reappear; the subsequent activity-response wait was cancelled when the browser context closed. Source inspection identified the response-contract defect: `GET /identity/me` returned the JWT guard's `JwtPayload` (`userId`, `sid`, `email`) while `AuthProvider` expects the full `User` (`id`, `createdAt`, `profile`). On refresh, this also left the Profile page's `user?.id` effect key undefined, preventing its activity fetch. `GET /identity/me` was corrected to obtain the active, verified, unrestricted current-user record with the login profile fields. Focused controller/service tests passed 49/49 and the API build passed after this correction.

   The separately authorized 12:18 rerun passed **1/1 test in 1 file, 0 failures, 0 skipped**. It verified authenticated owner/viewer login and navigation, the local HttpOnly refresh cookie, the initial public profile response, successful private profile update, refresh HTTP 201, current-user and policy responses HTTP 200, refreshed display name, activity HTTP 200, private visibility/interests after reload, and the non-following viewer's privacy-safe 403 without private profile details. The runner's exact-row Test database persistence assertion and fixture cleanup both completed without error; its process exited successfully. Independent local checks afterward found no listener on ports 3000/3001 and no run-specific output directories.

   The 12:01 attempt did not launch Playwright: API readiness timed out after 120 seconds, and the runner reported `Transaction API error: Unable to start a transaction in the given time.` Its `finally` cleanup also failed with that transaction error. Under separate owner authorization, a 12:08 CET recovery checked only synthetic `live-e2e-*` users created between 11:00 and 11:05 UTC on the pinned Test branch. Exactly one untouched owner/viewer pair matched the harness seed; the guarded cleanup helper removed those two user IDs and verified zero user, profile, policy, session, refresh-token and audit-event residue. No test or migration was run during recovery. Rate-limit residue was not independently queried because the failed attempt never started the API/browser and its ephemeral rate-limit key was not retained. The API readiness/transaction failure remains unexplained. No Production/Development/Staging access occurred; the runner reported no surviving local listeners or run-specific output directories after exit.

   Non-database evidence after the response-contract correction: identity controller/service tests passed 49/49; API build passed; the changed live browser spec passed a file-scoped TypeScript check; Playwright collection found exactly 1 test in 1 file; fixture helper `node --check` passed. A whole-web `tsc --noEmit` attempt failed on `apps/web/app/layout.tsx` with TS2882 for the side-effect import `./globals.css`; no unrelated configuration change was made. Earlier harness evidence (web/API type checks, 17/17 target-guard tests and all CommonJS syntax checks) remains historical and is not a live-pass result.

   The exact target remains Neon project `divine-sun-22909949`, Test branch `Test folktuk` (`br-holy-bird-zahrjdja`), database `neondb`. The scoped live journey passed on that Test target before the new negative case was added. The earlier 12:01 API readiness/transaction timeout is preserved as a failed attempt and was not reproduced in the successful 12:18 rerun; its cause is unknown. This evidence covers only the original focused journey, not all M1-075/M1-083 or production readiness. HTTPS, deployed secure-cookie behavior, email/SMS providers, migrations, Staging and Production remain out of scope. The previously selected four-spec integration set will not be rerun because its non-M1-070 selected tests already have passing evidence across separate executions.

   **New cross-owner negative-case runs (2026-11-25):** The first separately authorized `npm run test:live-e2e --workspace @folktuk/api` run started the single focused test but failed at the viewer-heading assertion after navigating back to `/profile` from the owner's public profile. The forged `PATCH /users/me`, expected HTTP 400, and both persisted-profile comparisons were not reached. The runner reported no fixture-cleanup or API-shutdown error; a local listener check found no API/web process on ports 3000/3001, but no independent post-run database residue query was performed. The test was adjusted to attempt the forged update while the viewer is still on the authenticated `/profile` page established by login, removing the unnecessary return navigation. Following fresh explicit authorization, the same command passed **1/1 test, 0 failures, 0 skipped**. The viewer's forged update returned HTTP 400; subsequent authenticated activity responses for both owner and viewer matched their pre-attempt profile snapshots. The remainder of the focused journey also passed, and the runner exited successfully after its scoped cleanup. The focused fixture-helper syntax check, TypeScript check, Playwright collection (1 test), and `git diff --check` passed. The earlier failed attempt and the previous 1/1 pass before this negative case was added remain distinct evidence; this result verifies only the focused journey and does not establish full M1-075/M1-083 coverage or production readiness.

## 2026-11-27 Folk ID generation and editing

- **Approved decision:** Registration generates the mandatory `f@` Folk ID from transient first/last name inputs using normalized ASCII letters/digits and a dot separator. Deterministic numeric suffixes resolve collisions. Display Name remains separate; first/last inputs are not stored separately; existing Folk IDs and immutable `User.id` values are preserved. Owners may edit Folk ID through Profile Settings no more than once every 30 days. Folk ID is never derived from date of birth, email or phone.
- **Implementation:** The registration DTO no longer accepts client Folk ID; the server normalizes name parts, rejects unsupported-only parts, checks candidate availability and retries only a profile-username unique-constraint conflict. Existing `Profile.username @unique` remains the concurrency backstop. Registration returns and displays the generated ID for newly created accounts. Self-profile updates validate the ID, lock the profile row in a transaction, enforce the persisted cooldown and translate duplicate unique conflicts to a useful HTTP conflict. A no-op ID submission does not alter the cooldown timestamp. Ownership continues to derive from the JWT principal.
- **Migration source:** `20261127110000_add_folk_id_change_tracking` adds `Profile.folkIdChangedAt`, backfilled from each existing profile's `createdAt`; it does not update `username`. **The migration is not applied.** Apply it through the separately approved migration procedure before deploying the cooldown-enforcing application code.
- **Focused verification (2026-11-27):** The five selected API unit suites passed **69/69 tests**; after the final Folk ID assertion updates, `identity.service.spec.ts` was rerun and passed **44/44**. API type-check/build passed. Prisma client generation and schema validation passed. Web type-check passed. Mocked Playwright registration passed **1/1**; Profile Settings Folk ID edit and duplicate-error cases passed **2/2**. These browser tests use mocked API responses. The unit test simulates a database unique-conflict race; no database-backed concurrency or persistence test was run.
- **Environment and change-control boundary:** No database connection, read, write, migration, account creation or role change occurred. Development, Test, Staging and Production were not accessed. No files were staged or committed. Component approval states and unrelated working-tree changes are unchanged.
- **Remaining condition:** The migration must be applied in an explicitly authorized target environment before code deployment. Live uniqueness/cooldown persistence verification remains outstanding and was intentionally not attempted under the no-database-operation boundary.

## 2026-11-27 Active-but-unverified email verification recovery

- **Approved scope:** The existing verification resend flow may issue an activation challenge to an unverified account in `PENDING_VERIFICATION` or `ACTIVE` status. Confirmation records the verified timestamp and preserves an already-active status. Existing verified-email guards and privacy-safe responses remain unchanged.
- **Implementation:** The resend lookup and locked transaction admit only those two statuses while `emailVerifiedAt` is null. The existing token hashing, expiry, one-time consumption, resend cooldown, rate limits, delivery audit and HTTPS mailer are reused. No schema change or migration is required.
- **Focused verification:** `identity.service.spec.ts` passed **47/47 tests**; API type-check passed. `git diff --check` passed, with an existing line-ending warning for `docs/COMPONENT_6_ACCOUNT_SECURITY.md`.
- **Operational boundary:** No database was accessed, no account was changed, and no email was sent during implementation. The web preview is served at `http://localhost:3001`; the API is intentionally not started because its scheduled jobs can process unrelated queued notifications or lifecycle work. The preview therefore does not imply live API-backed interactions.

## 2026-11-29 Profile Settings reconciliation

- **Approved UI scope:** Profile Settings uses exactly Personal Information, Profile Photo, Folk ID, Contact Information, Password & Security, Privacy Settings and Account Management in that order. Sections begin collapsed and the existing frontend uses mutually exclusive expansion.
- **Password gate:** The signed-in `/profile` route requires password re-authentication through `/identity/mfa/step-up`, with an optional MFA or backup code when enabled. The backend issues a five-minute, purpose-bound assertion scoped to the user, active session and `profile.settings.access` resource. Protected activity and profile-update operations re-check that assertion and the active session.
- **Concrete reconciliation correction:** `PATCH /identity/profile`, a compatibility owner-update route, previously lacked step-up enforcement. It now accepts `X-Step-Up-Assertion` and calls the same active assertion validation used by `PATCH /users/me`.
- **UI correction:** Profile Settings now invalidates the local re-authenticated state when the assertion expires and provides Cancel/reset behavior for Personal Information, Profile Photo, Folk ID and Privacy Settings without changing nested security, lifecycle, export or verification workflows.
- **Verification boundary:** Focused unit/browser checks are recorded only after execution. No database, migration, deployment, email, SMS or server-started background operation was performed for this reconciliation.
- **Remaining items:** The Profile Folk ID cooldown migration remains unapplied unless separately authorized, live persistence remains outstanding, and deployment/provider conditions are unchanged.

## 2026-11-29 Staging runtime preparation

- Staging Compose now includes both the API and web application services. The web image receives `NEXT_PUBLIC_API_URL` as a build argument, while runtime database access remains limited to `STAGING_DATABASE_URL`.
- `.github/workflows/staging-migrate.yml` now fails closed when the protected Staging pooled or direct database secret is absent.
- `.github/workflows/staging-runtime.yml` was added as a manual `main`-branch Staging build-and-verification workflow. It references the protected `staging` GitHub environment, requires runtime, JWT, TOTP and origin inputs, validates Compose and builds both Docker images. It does not deploy to a host or claim live Staging operation.
- Source validation passed for API and web lint/build. Docker and live GitHub/Neon configuration were not accessed, so Compose startup, migration application and live deployment remain externally unverified.
- **WebSocket runtime follow-up:** `PostsGateway` now uses the canonical `JwtAuthGuard` validation at handshake and rechecks authorization before packets and outbound events. It rejects missing/invalid credentials, invalid sessions, ineligible accounts and stale policy acceptance; revoked sockets are disconnected and removed. Notifications are recipient-scoped, and post/comment/like events are broadcast only for published, publicly visible content. An initial combined Jest run had 35 passing tests and one failing gateway test because of a mock call-sequence error; after correcting the fixture, the gateway suite passed 10/10 and the final gateway/posts-service run passed 15/15. Comments, reactions and JWT-security suites passed in the initial run. API build, typecheck and test-source typecheck passed.
- **Engine.IO follow-up:** The lockfile resolves the production path `socket.io@4.8.4` → `engine.io@6.6.13`, satisfying the patched-version floor within Socket.IO's `~6.6.0` range. The install summary still reports six dependency findings; they were not triaged in this scoped change.
- **Boundary:** No database, migration, deployment, GitHub environment, Staging, or Production operation was performed. The database-backed authentication-session suite was not rerun; no live Staging behavior is claimed.

## Project Plan Adherence, Workstream Continuity and Reporting Requirements

**Recorded:** 2026-12-16
**Status:** Standing project execution and handover requirements

This section supplements the dated project history above. It does not replace or reopen completed work, alter approved product or architecture decisions, or authorize implementation or external operations.

### Plan adherence and change control

The approved project plan and its agreed execution sequence control subsequent work. For every agreed task:

1. Do not independently abandon, indefinitely defer, replace, reorder, or silently omit it.
2. A technical obstacle affecting one task does not automatically suspend unrelated approved workstreams.
3. Do not restart completed investigations or repeat verification unless new evidence establishes a genuine need.
4. Preserve previous decisions, approvals, completed work, and outstanding actions.
5. If a scope, sequence, architecture, tooling, or execution change is being considered, first record the existing approach, reason for change, supporting evidence, impact on other tasks and dependencies, and proposed alternative.
6. Obtain the user's approval before implementing a material plan change. Silence, an obstacle, or an assistant recommendation is not authorization.

### Mandatory active workstreams

Both workstreams remain active until each is independently completed and verified. Work on one does not remove or suspend the other.

#### Workstream A — GitHub Actions PostgreSQL 18 Migration Rehearsal

**Status as of 2026-12-16:** In progress; workflow review and controlled replay remain outstanding.

- **Completed in this governance update:** Recorded the agreed GitHub Actions path and outstanding sequence. No workflow review, publication, dispatch, or rehearsal was performed.
- The manually triggered rehearsal workflow and supporting scripts/configuration exist in `C:\Users\uaeR\Projects\FolkTuk-staging-integration`. They have not been published to GitHub or dispatched.
- The local rehearsal was not run because no isolated PostgreSQL 18 runtime was available. This does not change the agreed execution approach: use the controlled GitHub Actions workflow with a disposable PostgreSQL 18 service. Do not substitute a local Docker-installation requirement unless the user approves that plan change.
- The rehearsal inventory is the 29 canonical migrations plus four proposed December migrations, 33 total. Preserve the committed historical Component 6 repair migration and its checksum.
- Phase 2B read-only evidence found the original repair migration recorded in Development and Test. Staging and Production migration histories remain unverified. The proposed session-activity column default and backfill may reset the recorded activity age of existing sessions and require specific testing.
- No Neon Development, Test, Staging, or Production database may be used as the disposable rehearsal target.

**Remaining actions, in order:**

1. Complete a read-only review of the existing workflow, rehearsal scripts, configuration, migration inventory, and related tests.
2. Identify and correct only confirmed workflow or test defects; preserve migration order, historical SQL, checksum verification, replay checks, synthetic-data requirements, and database-backed MFA verification.
3. Produce the review report and wait for the required authorization.
4. After authorization, publish the approved workflow changes to GitHub and verify they are present.
5. Obtain separate authorization before manually dispatching the workflow.
6. Run the controlled rehearsal against its disposable PostgreSQL 18 service and retain the result and evidence artifact.
7. Report the outcome, then obtain a migration-adoption decision before integrating the proposed migrations.

**Dependencies/blockers:** Workflow review and approval are outstanding. A local PostgreSQL 18 runtime is unavailable, but the approved GitHub Actions approach does not depend on installing one. Persistent Neon access is neither a rehearsal target nor authorized by this plan.

#### Workstream B — Controlled Git Worktree Reconsolidation

**Canonical destination:** `C:\Users\uaeR\Projects\FolkTuk`
**Source worktrees:** `C:\Users\uaeR\Projects\FolkTuk-staging-integration`, `C:\Users\uaeR\Projects\FolkTuk-staging-baseline`, and `C:\Users\uaeR\Projects\FolkTuk-websocket-review`
**Status as of 2026-12-16:** In progress; source work is preserved, but reconciliation and verification are incomplete.

- **Completed in this governance update:** Recorded the verified preservation snapshot and remaining reconciliation scope. No source changes were integrated.
- The Phase 1 preservation snapshot is complete and verified outside the project folders at `C:\Users\uaeR\.copilot\session-state\8bb6e992-d28e-46ad-b7be-b7142101fba5\files\folktuk-source-preservation-20261215T170412Z-32d6c04c-5cc8-468d-92ff-c7ab6013c4e0`. Its manifest SHA-256 is `b4ff0c79876af2044d694d74fa9ee6e8008963a661ba4a743c8366978844dd67`.
- The source worktrees contain divergent changes and must not be copied wholesale. The canonical checkout remains the destination; preserve its existing history and valid work.
- The canonical checkpoint recorded for this workstream is branch `reconciliation/represent-current-workspace`, HEAD `d91e8e34c3c44196c1a35a94aff5c71f64d03776`. Preserve all subsequent user changes and report the current status before and after each integration task.

**Remaining actions, in order:**

1. Reconcile relevant application, authentication/security, and WebSocket changes, resolving overlapping edits deliberately.
2. Reconcile infrastructure and GitHub Actions changes without changing cloud configuration or dispatching workflows.
3. Reconcile tests, database-related files, and documentation against the approved architecture and decisions.
4. Preserve canonical migration history and the original Component 6 repair migration. Do not blindly import the four proposed December migrations or the modified historical migration.
5. Verify integrated application behavior, tests, builds, migration inventory, documentation, and Git status.
6. Account for the preserved source changes and provide evidence that no valid work was lost.
7. Obtain approval before retiring any redundant worktree; do not retire one as part of reconciliation.

**Dependencies/blockers:** Divergent and overlapping source changes require file-level reconciliation. Preservation is complete, but reconciliation is not. Rehearsal or other technical obstacles do not suspend this workstream.

### Mandatory progress and handover report format

Every Copilot progress report, task-completion report, and handover report must include all sections below, even when the session focuses on only one workstream:

**A. Work performed in this session** — List actual actions, files inspected or changed, commands/tests run, and evidence obtained. Distinguish completed actions from attempts and unsuccessful results.

**B. Workstream status register** — Include both Workstream A and Workstream B, each with current status, work completed in this session, specific remaining actions, and blockers/dependencies. Use evidence-based statuses such as Not started, In progress, Blocked, Awaiting user approval, or Completed and verified. Do not infer completion from intent, a proposed command, or partial results.

**C. Agreed plan and sequence** — State whether the work followed the approved plan. If scope or sequence changed, state the reason, evidence, impact, and approval status.

**D. Outstanding tasks and next action** — List unfinished actions in execution order and identify one specific next action.

**E. Decisions and approvals required** — Request only genuinely outstanding decisions or authorizations; do not reopen decisions already approved.

**F. Preservation and integrity** — State whether unrelated work was preserved and whether files, databases, Git history, branches, workflows, or infrastructure changed. Disclose unsuccessful verification and incomplete evidence.

### Cross-session continuity

- At session end, update this existing progress and handover document with material progress, decisions, evidence, and newly discovered blockers; do not create a duplicate handover document.
- Carry forward unfinished work and dependencies, including both mandatory workstreams, until each is independently completed and verified.
- Preserve historical records and prior outcomes, including failures and limitations. Add dated updates rather than silently rewriting history or repeating completed investigations.
- Do not declare worktree reconsolidation complete merely because files were copied; completion requires verification and accounting for preserved source work.
- Do not treat this governance record as authorization to implement either workstream, access a database, run a migration, publish or dispatch a workflow, or retire a worktree.

## 2026-11-27 Development Resend delivery troubleshooting

- **Implementation correction:** Resend requires a `User-Agent` header. The mailer now sends `FolkTuk-API/0.0.1` only to Resend; generic HTTPS webhook headers and payloads remain unchanged. Focused mailer/configuration tests passed **28/28**, API type-check passed, and `git diff --check` passed.
- **Delivery attempt:** One authorized Development resend request was attempted. The application recorded `delivery_failed`; the Resend dashboard showed no event. The account remains active and unverified, and the unused activation token was removed. No retry was made.
- **Provider diagnosis:** A read-only HTTPS `GET /domains` request, with the required User-Agent and the local secret supplied only as bearer authorization, returned HTTP **400** with `validation_error: API key is invalid`. The key was not displayed. Replace the Development key locally, restart the API, and obtain fresh authorization before another real resend.
- **Operational boundary:** The API was stopped after the failed attempt. No migration or account-status change was made. Development scheduled jobs were enabled while the API was running, as explicitly authorized; no claim is made about unrelated scheduled work. The web preview remains at `http://localhost:3001`.

## 2026-12-16 PostgreSQL 18 rehearsal correction implementation update

This is a later status update to the earlier 2026-12-16 workstream entries above. It records work authorized for the staging-integration worktree only; it does not authorize publication, dispatch, migration execution, or worktree retirement.

### A. Work performed in this session

- Confirmed the source worktree is `C:\Users\uaeR\Projects\FolkTuk-staging-integration`, branch `integration/staging-infrastructure`, HEAD `51561a658e9b82c27b55bff7b6eb5229a346a617`, one commit ahead of its upstream. The existing dirty and untracked work was preserved.
- Updated `.github/workflows/postgres18-migration-rehearsal.yml`, `scripts/postgres18-migration-rehearsal.mjs`, `apps/api/src/prisma/migration-inventory.spec.ts`, `apps/api/src/prisma/mfa-verification-migration.spec.ts`, and `scripts/postgres18-rehearsal-utils.spec.mjs`; added the missing canonical `apps/api/prisma/migrations/20261127110000_add_folk_id_change_tracking/migration.sql`.
- The runner now checks the exact 29 canonical plus four proposed migrations, records fuller migration-ledger data, asserts Component 6 keys and indexes, and stages synthetic old/recent sessions around the proposed activity-column and backfill migrations. It fails the rehearsal if old sessions are left appearing recently active. Failure details and per-phase logs are retained in the evidence artifact. The workflow's three GitHub Actions are pinned to commit SHAs, its PostgreSQL 18 Alpine image is pinned to an OCI digest, and Node.js/npm are pinned and checked as 24.22.2/11.19.1; checkout credential persistence is disabled.
- The source migration inventory has 33 directories. The added Folk ID migration matches the canonical committed Git blob SHA-256 `c0146d0b3c31899de54c3ea80cb4eba0a1a576adf05a1a7b356f68625c4f3b22`.
- `node --check` passed for both changed JavaScript files. The workflow parsed as YAML, the manual-only trigger/read-only permission/PostgreSQL 18 service checks passed, and all 10 embedded Bash scripts passed `bash -n`. The rehearsal utility tests passed **4/4**.
- `npx prisma validate --config scripts/prisma-rehearsal.config.ts` passed. This validates the schema and rehearsal configuration; it does not connect to a database.
- The focused API test run produced **23 passed, 1 failed**: the existing strict Component 6 checksum assertion expected `4081c428cf7b94d69fd23d3dbbd7fd117959c893395978b2ca99ee7e6a0353e8` but the pre-existing source worktree file hashes to `3f6fe4c08dffde2c3cdf95e9439074b32c56f11b8e81df0bb16fbc6eedb4c797`. With only that assertion excluded, **23 passed, 1 skipped**. The assertion was not weakened.
- The canonical handover document was updated with this progress and both workstream statuses.

### B. Workstream status register

| Workstream | Current status | Completed in this session | Remaining actions | Blockers/dependencies |
|---|---|---|---|---|
| GitHub Actions PostgreSQL 18 Migration Rehearsal | In progress; blocked before publication | Implemented the authorized workflow, runner, inventory, evidence, and regression-test corrections; static checks and safe focused tests ran | Resolve the pre-existing historical-migration checksum mismatch through an authorized decision; rerun the full strict checks; obtain authorization to publish and verify the workflow; obtain separate authorization to dispatch; inspect the disposable-PostgreSQL evidence and obtain a migration-adoption decision | The source worktree's historical Component 6 repair migration differs from its committed checksum. No PostgreSQL replay was run, so existing-session behavior remains unverified. |
| Controlled Git Worktree Reconsolidation | In progress; not advanced in this session | No reconciliation was performed; the previously verified preservation snapshot and its evidence remain recorded above | Reconcile application/security/WebSocket changes; reconcile infrastructure/workflows; reconcile tests/database/docs; preserve canonical migration history; verify integrated behavior and account for all source changes; obtain approval before retiring worktrees | Source worktrees remain divergent; the historical migration discrepancy must be handled without losing valid work. |

### C. Agreed plan and sequence

Work followed the user-authorized, targeted correction scope in the staging-integration worktree. No scope or sequence change was proposed. The workflow was not published or dispatched, and no database operation was performed.

### D. Outstanding tasks and next action

1. Obtain a decision on how to handle the already-modified source Component 6 migration; do not rewrite or restore it as part of this correction task.
2. After that issue is resolved through an authorized path, rerun the strict migration-integrity and focused workflow checks.
3. Obtain authorization before publishing the workflow; verify publication before requesting separate dispatch authorization.
4. After authorized dispatch, review the run and evidence artifact, then obtain a migration-adoption decision.
5. Continue Workstream B independently through its listed reconciliation and verification steps; this rehearsal blocker does not suspend it.

**Next action:** The user reviews this report and decides how the pre-existing historical-migration mismatch should be resolved. No publication or dispatch is authorized by this update.

### E. Decisions and approvals required

- A decision is required on the pre-existing Component 6 migration mismatch before the strict workflow test can pass. Its SQL was not changed in this task.
- Separate authorization is required before workflow publication and again before manual dispatch.
- Migration adoption remains a later decision, after the controlled rehearsal results are available.
- Worktree retirement remains subject to approval after reconsolidation evidence is presented.

### F. Preservation and integrity

- No application/database migration was executed; no Neon or other persistent database was accessed.
- The workflow was neither published nor dispatched. No Git staging, commit, push, merge, branch/history change, infrastructure change, or worktree retirement occurred.
- No historical migration SQL was edited. The source Component 6 file remains in its pre-existing modified state and continues to fail the strict committed-checksum assertion. The actual PostgreSQL session-activity behavior remains unverified because the rehearsal was not run.
- Existing source-worktree changes were preserved. In the canonical checkout, only this progress-document entry was changed by this task; unrelated pre-existing modifications and untracked files remain untouched.

## 2026-12-16 Git HEAD migration source and session eligibility correction

This later update supersedes the earlier checksum-blocker status for the rehearsal package. The prior entry remains as historical evidence of the original failure and correction work.

### A. Work performed in this session

- Confirmed `git show HEAD:apps/api/prisma/migrations/20261115140000_repair_component6_security_foundations/migration.sql` returns the original **5,223-byte** blob with SHA-256 `4081c428cf7b94d69fd23d3dbbd7fd117959c893395978b2ca99ee7e6a0353e8`.
- Confirmed the source worktree copy remains **6,542 bytes** with SHA-256 `3f6fe4c08dffde2c3cdf95e9439074b32c56f11b8e81df0bb16fbc6eedb4c797`. Its pre-existing diff adds four conditional primary-key blocks for `MfaFactor`, `MfaBackupCode`, `MfaLoginChallenge`, and `StepUpAssertionUse`; the committed migration already declares those keys in its table definitions. The source copy was not modified. The preservation manifest records this hash, and the staging-integration `tracked-unstaged.patch` retains the added SQL (SHA-256 `47837ec6a511b9e01a774226645d325bbab7f3d7505280b7b1c8f1804040be79`).
- Updated `scripts/postgres18-migration-rehearsal.mjs` to read the Component 6 migration bytes directly from Git `HEAD`, verify the strict expected checksum, and use those bytes in the isolated migration copies and checksum report. The inventory remains 29 canonical migrations, including Folk ID change tracking, plus four separate timestamp-ordered proposed migrations: **33 total**.
- Updated `apps/api/src/prisma/migration-inventory.spec.ts` so the strict checksum assertion reads the committed Git blob rather than the modified worktree file. The original Component 6 schema and primary-key assertions remain in place.
- Strengthened the runner and `apps/api/src/prisma/mfa-verification-migration.spec.ts` to capture session creation, refresh, idle/absolute expiry, revocation, user status, and eligibility before the proposed migrations and compare them afterward. The fixtures include old, recent, absolute-expired, and revoked sessions. The rehearsal fails if session state changes, a previously ineligible session becomes eligible, or existing activity values are not restored to `lastRefreshedAt`.
- Validation passed: focused API tests **24/24**; the isolated strict Component 6 checksum test **1 passed, 9 skipped**; rehearsal utility tests **4/4**; Node syntax checks; workflow YAML and 10 embedded Bash syntax checks; and Prisma rehearsal config/schema validation. `git diff --check` returned success with existing line-ending warnings in unrelated files.
- The canonical handover document was updated. No PostgreSQL rehearsal, migration command, database connection, publication, or dispatch was performed.

### B. Workstream status register

| Workstream | Current status | Completed in this session | Remaining actions | Blockers/dependencies |
|---|---|---|---|---|
| GitHub Actions PostgreSQL 18 Migration Rehearsal | In progress; local integrity checks pass, controlled replay not run | Historical replay/test now use Git `HEAD`; 33-migration inventory and session eligibility checks retained; all permitted local checks passed | Obtain authorization before publishing; verify publication; obtain separate dispatch authorization; inspect the disposable-PostgreSQL evidence; make a migration-adoption decision | The proposed session-activity SQL's real PostgreSQL behavior remains unverified. The rehearsal was not run. |
| Controlled Git Worktree Reconsolidation | In progress; unchanged | No reconciliation performed; previous preservation snapshot and its evidence remain intact | Reconcile application/security/WebSocket changes; reconcile infrastructure/workflows; reconcile tests/database/docs; verify and account for all source changes; obtain approval before retiring worktrees | Worktrees remain divergent; this session did not advance reconciliation. |

### C. Agreed plan and sequence

Work followed the authorized local-correction and validation scope. No scope or sequence change was proposed. The modified historical source copy was preserved, and all replayed Component 6 bytes now come from Git `HEAD`.

### D. Outstanding tasks and next action

1. Obtain user authorization before publishing the rehearsal workflow corrections.
2. Verify publication, then obtain separate user authorization before dispatch.
3. If dispatched, inspect the run and evidence artifact, including session activity/eligibility results; do not adopt proposed migrations without the required decision.
4. Continue Workstream B independently through its reconciliation and verification sequence.

**Next action:** Await user authorization to publish. Do not dispatch or start a rehearsal under this local-validation task.

### E. Decisions and approvals required

- Publication requires separate user authorization.
- Manual dispatch requires separate user authorization after publication.
- Migration adoption remains a later decision based on controlled rehearsal evidence.
- Worktree retirement remains subject to approval after reconciliation evidence is presented.

### F. Preservation and integrity

- The original committed Component 6 migration is unchanged. The modified working copy, its pre-existing SQL additions, and the external preservation evidence remain intact.
- The four proposed December migrations remain separate additions; no migration SQL or database schema was changed.
- No persistent database was accessed. No migration/rehearsal command, workflow publication/dispatch, staging, commit, push, merge, rebase, reset, clean, infrastructure change, or worktree removal occurred.
- The source and canonical worktrees' existing modifications and untracked work were preserved. The source worktree has no staged changes; the handover document remains an already-modified file in the canonical checkout.

## 2026-12-17 Canonical worktree reconciliation

### A. Work performed in this session

- Phase 4A was completed read-only, establishing merge base `3efb5ec91df6b396b266b546326759d87b0ab8ea`, 68 canonical-only commits, 17 incoming commits, and 276 net overlapping paths.
- Phase 4B created backup ref `backup/canonical-pre-main-20261217` at the pre-integration canonical HEAD `d91e8e34c3c44196c1a35a94aff5c71f64d03776`.
- Preserved and checkpointed the five canonical documentation modifications and `scripts/postgres18-migration-integrity-evidence.sql` in commit `4012e9d536435e5246fa1bdae1e91138cb1cd354`.
- Merged merged `origin/main` commit `804427a0aaac627a8c62bdde71f5e46462e4b73e` into the canonical branch as merge commit `0e82679c78062b080cc0e23c78c70e08c4f4a15d`.
- Resolved ordinary merge conflicts by retaining canonical Identity, MFA, staging, Prisma, WebSocket, and documentation work while adding merged-main infrastructure fixes and WIF workflow modes.
- Normalized the canonical Folk ID migration to the exact LF bytes pinned by PR #7. Its SHA-256 is `c0146d0b3c31899de54c3ea80cb4eba0a1a576adf05a1a7b356f68625c4f3b22`.
- Reconciliation validation passed API lint, Prisma generate/validate, API build, 24/24 focused migration/MFA tests, and 4/4 rehearsal utility tests.

### B. Workstream status register

| Workstream | Current status | Completed in this session | Remaining actions | Blockers/dependencies |
|---|---|---|---|---|
| GitHub Actions PostgreSQL 18 Migration Rehearsal | In progress; replay not run | PR #7 merge, canonical replay tooling, 33-migration inventory, strict historical checksum, and session-eligibility tests are reconciled locally | Obtain separate dispatch authorization, run the disposable replay, inspect evidence, and obtain migration-adoption approval | The replay remains unexecuted and proposed migration behavior is unverified |
| Controlled Git Worktree Reconsolidation | In progress; canonical merge completed | Verified merge of `origin/main`, five-document and SQL evidence checkpoint, conflict reconciliation, and local API validation | Continue source-worktree reconciliation where approved, reconcile remaining worktree evidence, verify integrated behavior, and obtain approval before worktree retirement | The staging integration, staging baseline, WebSocket review, and source worktrees remain independently divergent |

### C. Agreed plan and sequence

This work followed the approved Phase 4A to Phase 4B sequence. It made only local canonical-branch reconciliation changes. No scope or architecture decision was replaced.

### D. Outstanding tasks and next action

1. Continue source-worktree reconciliation in finite implementation groups.
2. Verify remaining canonical application and browser behavior.
3. Present reconciliation evidence for worktree retirement before any branch or worktree removal.
4. Keep migration rehearsal, database access, workflow dispatch, deployment, and infrastructure changes separately authorized.

**Next action:** Await a specific Phase 4C reconciliation assignment after preserving this canonical checkpoint.

### E. Decisions and approvals required

- Manual PostgreSQL 18 rehearsal dispatch remains separately authorized.
- Migration adoption remains separately approved after evidence.
- Database access and migration deployment remain separately authorized.
- Worktree retirement remains separately authorized.

### F. Preservation and integrity

- PR #7 merge commit `804427a0aaac627a8c62bdde71f5e46462e4b73e` is now merged as an ancestor of the canonical branch.
- The original committed Component 6 repair migration remains unchanged. The external preservation snapshot remains intact.
- Existing source worktrees and branches were not deleted, reset, cleaned, or retired.
- No Neon, Staging, Test, Development or Production database was accessed.
- No migration command, rehearsal execution, workflow dispatch, deployment, cloud, or infrastructure change occurred.
