# FolkTuk — Project Progress and Handover

**Status:** CURRENT PROJECT RECORD
**Version:** 1.1
**Last updated:** 2026-12-19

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
- **Password gate:** The signed-in `/profile` route requires password re-authentication through `/identity/mfa/step-up`, with an optional MFA or backup code when enabled. Each protected activity read or profile update requires its own five-minute, purpose-bound assertion scoped to the user, active session and `profile.settings.access` resource; the API atomically consumes it for that operation.
- **Concrete reconciliation correction:** The primary `/users/me` update, protected activity read and compatibility `PATCH /identity/profile` update consume their own assertions and verify the active session. Each later profile operation requires fresh verification.
- **UI correction:** The initial activity read consumes the access assertion, and every Profile Settings save requests fresh password/MFA verification. The page invalidates local re-authenticated state at expiry and provides Cancel/reset behavior for Personal Information, Profile Photo, Folk ID and Privacy Settings without changing nested security, lifecycle, export or verification workflows.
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
| GitHub Actions PostgreSQL 18 Migration Rehearsal | In progress; local integrity checks pass, controlled replay not run | Historical replay/test now use Git `HEAD`; 34-migration inventory and session eligibility checks retained; all permitted local checks passed | Obtain authorization before publishing; verify publication; obtain separate dispatch authorization; inspect the disposable-PostgreSQL evidence; make a migration-adoption decision | Proposed session-activity and managed-media migration SQL remain unapplied and unverified. The rehearsal was not run. |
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
| GitHub Actions PostgreSQL 18 Migration Rehearsal | In progress; replay not run | PR #7 merge, canonical replay tooling, 34-migration inventory, strict historical checksum, and session-eligibility tests are reconciled locally | Obtain separate dispatch authorization, run the disposable replay, inspect evidence, and obtain migration-adoption approval | The replay remains unexecuted and proposed migration behavior is unverified |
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

## 2026-12-17 staging-integration controlled integration

### A. Work performed in this session

- Confirmed canonical HEAD `db7fc51d51939bcfb4c33a36ed420bf50f02c214` before integration.
- Confirmed staging-integration HEAD `51561a658e9b82c27b55bff7b6eb5229a346a617` and its existing dirty/untracked state.
- Verified the preservation manifest SHA-256 remained `b4ff0c79876af2044d694d74fa9ee6e8008963a661ba4a743c8366978844dd67`.
- Integrated 20 source-only files with no canonical equivalent, including MFA DTO/crypto/TOTP/refresh helpers, JWT guard tests, post-access implementation/tests, public-profile DTO, security settings UI, realtime socket, rehearsal compose, and staging-origin validation scripts.
- Used three-way conflict analysis for differing tracked source/canonical files. Conflicts were preserved rather than overwritten so newer canonical implementation and security behavior remain intact.
- Did not integrate the modified historical Component 6 migration, Playwright artifacts, generated TypeScript build-info, or test-result artifacts.
- Validation passed API lint, Prisma generate, API build, web lint, 12/12 post-access tests, 4/4 staging-origin tests, and JavaScript syntax checks.

### B. Workstream status register

| Workstream | Current status | Completed in this session | Remaining actions | Blockers/dependencies |
|---|---|---|---|---|
| GitHub Actions PostgreSQL 18 Migration Rehearsal | In progress; replay not run | Canonical rehearsal tooling remains reconciled; staging-origin validation was integrated | Obtain separate dispatch authorization and migration-adoption approval | Replay and database evidence remain outstanding |
| Controlled Git Worktree Reconsolidation | In progress; staging-integration source-only work integrated | MFA, post-access, web security, and staging validation source-only files integrated | Reconcile remaining tracked source/canonical conflicts in separate functional batches | Source/canonical implementations differ in Identity, posts, privacy, infrastructure and docs |

### C. Agreed plan and sequence

Phase 5A continued directly from the Phase 4B canonical state. No broad re-review was repeated. Genuine source/canonical conflict resolutions were left for specific implementation evidence because an overwrite would risk losing canonical security or approved behavior.

### D. Outstanding tasks and next action

1. Reconcile remaining tracked source/canonical feature conflicts in bounded batches.
2. Reconcile infrastructure and documentation conflicts after explicit file-level evidence review.
3. Obtain approval before Git staging, commits, pushes, database operations, workflow dispatch or worktree retirement.

**Next action:** Await the next approved reconciliation batch or authorization to resolve specific conflict groups.

### E. Decisions and approvals required

- No product or security decision was changed.
- Tracked source/canonical conflict resolution remains evidence-based.
- PostgreSQL 18 dispatch and migration adoption remain separately authorized.
- Git staging/commits/pushes remain outside this task.
- Worktree retirement remains separately authorized.

### F. Preservation and integrity

- The staging-integration worktree remains dirty at HEAD `51561a658e9b82c27b55bff7b6eb5229a346a617`; no source file was changed.
- The preservation snapshot remains unchanged.
- The modified historical Component 6 source copy was not integrated or changed.
- No database was accessed, no migration executed, no workflow dispatched, and no cloud or infrastructure setting changed.

## 2026-12-18 Phase 5B functional integration

### A. Reconciled application behavior

- Canonical HEAD remains `db7fc51d51939bcfb4c33a36ed420bf50f02c214`; Phase 5A work and all unrelated working-tree changes were preserved. No commit was created.
- The canonical Identity/MFA/session implementation was retained rather than replaced with the older source implementation. Canonical verification, policy acceptance, account lifecycle, step-up, session revocation, audit, and keyring protections remain authoritative.
- The Phase 5A `PostAccessService` is now registered and used by post feed/direct lookup, community post listing, and post search. It applies the existing active-author, public/owner, and mutual-`CONNECTIONS` rules consistently. One-way follows do not grant access.
- Restricted author identities are redacted in post feed, search, and community-post responses for private communities. Private-community membership alone does not bypass the author’s profile visibility.
- Community browse and community search now return public communities only. Private-community direct joining is denied by the API, and the community page no longer offers a Join action to a non-member. Existing non-member detail previews remain unchanged and return no posts, topics, or rules.
- Existing comment, reaction, and notification privacy checks were inspected and retained. The canonical WebSocket gateway was retained: it authenticates through the JWT guard, revalidates session/policy state on packet activity and outbound delivery, and scopes notifications to the intended user.
- The shared realtime socket helper is now used by the feed, post cards, and notification bell. Authentication token changes update/reconnect the socket; logout disconnects it; component cleanup removes only its own event listeners.
- No schema or migration changes were made.

### B. Refresh-successor key decision

- The canonical JWT-derived, purpose-separated refresh-successor encryption design is retained, as explicitly directed by the user. No `AUTH_REFRESH_RETRY_*` configuration or Staging/Production secret-management requirement was added.
- The source alternative offers independently rotatable refresh-retry keys and binds encrypted successors to the session, prior token hash, and idempotency key with authenticated additional data. Adoption would require versioned/backward-compatible decryption, environment validation and examples, an approved key provisioning/rotation procedure, and focused migration/compatibility tests. This is a separate future security-design decision; no keys were provisioned or changed.

### C. Verification and limits

- Focused API unit verification passed: 7 suites / 42 tests across post access, post feed, community access, search, comments, reactions, and WebSocket gateway behavior.
- API TypeScript lint and Nest build passed. Web TypeScript lint and Next.js production build passed.
- No database-backed integration test was run; no database, migration, external provider, workflow, cloud setting, or deployment was accessed.
- The separate refresh-retry key ring was not integrated. The source worktree and preservation snapshot were not modified; the source HEAD remains `51561a658e9b82c27b55bff7b6eb5229a346a617`.
- No staging, commit, push, merge, or worktree-retirement operation was performed.

### D. Remaining reconciliation

- Phase 5B application reconciliation is complete for the inspected identity, posts/privacy/access, community/search, and realtime surfaces.
- Infrastructure and remaining documentation reconciliation are still pending; the PostgreSQL 18 rehearsal remains unexecuted and separately authorized.
- Before changing private-community non-member detail previews from the existing limited-preview behavior to the source version’s 404 behavior, confirm the approved visibility contract. That source behavior was not adopted because it would change the existing canonical response contract.

## 2026-12-17 Phase 5C preservation recovery and source reconciliation

### A. Preservation recovery

- The previously reported 21 missing snapshot copies were a Windows long-path verification false positive: `Test-Path` could not resolve the deep paths. Long-path-aware SHA-256 verification established that all 76 original manifest copies already existed and matched their recorded hashes. No original copy needed restoration, and none was overwritten or removed.
- The additional untracked source migration [`20261127110000_add_folk_id_change_tracking/migration.sql`](../../apps/api/prisma/migrations/20261127110000_add_folk_id_change_tracking/migration.sql) was absent from the original manifest by path and hash. Its SHA-256, `c0146d0b3c31899de54c3ea80cb4eba0a1a576adf05a1a7b356f68625c4f3b22`, matches the tracked canonical migration. Git history records it in `d91e8e34` and `277fa849`. A supplemental copy and recovery record were added under `supplemental-recovery-20261217/`; the original manifest and checksum were not changed.
- Five staging-integration source entries differ from the original manifest's recorded source hashes, but their current contents are byte-identical to canonical: the PostgreSQL 18 rehearsal workflow, migration inventory and MFA migration specs, rehearsal script, and rehearsal utility spec. The source worktree was left untouched.

### B. Phase 5C source reconciliation

- No WebSocket-review files required integration. Its gateway, authentication, comment, reaction, test and lockfile behavior is already present in canonical; the differing gateway origin normalization and shared post-access/privacy implementation are stronger in canonical.
- No staging-baseline files required integration. Its 17 migration files, Staging migration workflow, Staging Compose file and health controller are already present in canonical. Its remaining identity, Prisma and staging-runtime variants are older or less restrictive; its database and operational documentation contains superseded or less complete environment-status statements. Canonical schema constraints, session/MFA fields and `Profile.folkIdChangedAt` were retained.
- The PostgreSQL 18 publication commit `277fa849` is an ancestor of canonical HEAD, and the publication worktree is clean. No publication files were reapplied.

### C. Verification and boundaries

- Preservation verification passed: 76/76 original snapshot copies exist and match their manifest SHA-256 values; the supplemental migration copy matches its recovery record; `manifest.json` remains at SHA-256 `b4ff0c79876af2044d694d74fa9ee6e8008963a661ba4a743c8366978844dd67`, matching `manifest.sha256`.
- API lint and build passed. Focused API verification passed: 12 suites / 100 tests. Web lint and production build passed. `git diff --check` passed. No schema changes were made, so Prisma generation/validation was not rerun.
- Source worktrees were not modified. Canonical HEAD remains `db7fc51d51939bcfb4c33a36ed420bf50f02c214`; only this handover record was changed for Phase 5C. No files were staged or committed; no push, migration, database access/write, workflow dispatch, cloud operation or worktree retirement occurred.

## Canonical release-readiness finalization

### A. Reconciliations

- Canonical starting and ending HEAD: `db7fc51d51939bcfb4c33a36ed420bf50f02c214`; the branch and existing dirty work were preserved.
- The legacy `/settings/security` page called removed `/identity/mfa/totp` endpoints and duplicated the current security interface. It now redirects to `/profile`, so access uses the canonical Profile Settings password gate.
- Updated the API user-service and privacy test fixtures to provide the required `StepUpService`. Added explicit coverage that profile updates do not proceed with an inactive assertion and that profile activity reads validate the session-bound access assertion.
- Updated the account-security browser tests for the Profile Settings password gate and disambiguated the password input from its show/hide control.
- Corrected stale Component 2 and Component 6 documentation that described password-change/session controls and security notices as absent. The Component 6 record now reflects the owner-approved single-use `profile.settings.access` policy; implementation and focused verification are recorded below.

### B. Focused verification

- API lint and build passed.
- Focused API identity/profile/step-up tests passed: **6 suites / 86 tests**.
- Focused API privacy/access/realtime tests passed: **9 suites / 55 tests**.
- Migration inventory and MFA migration-source tests passed: **2 suites / 16 tests**. The repository contains **33 migration directories**; Prisma schema validation passed. These checks read repository files only and do not establish which migrations are applied to any database.
- Web lint and production build passed.
- Exact Profile Settings and account-security Playwright specs passed: **19/19**. A prior broad filename selector also selected the guarded `live-profile-privacy.spec.ts`; that test was not run because its authorized fixture was not supplied. The exact focused rerun excluded it and passed.
- `git diff --check` is recorded after the final edits below.

### C. Operational and release limits

- No database was accessed; no migration was applied. The last documented Development migration status (28 applied) is historical evidence from 2026-11-27, not a current database status. No present applied/pending count is asserted.
- Staging runtime build/diagnostics/publication were not dispatched. The repository requires a protected `NEXT_PUBLIC_API_URL` value but does not establish that it points to an available, correctly configured API service. Keep the runtime build blocked until the authorized Staging owner verifies that service URL and the protected environment inputs.
- No source worktree or preservation-snapshot file was changed. The previous Phase 5C record contains the 76/76 snapshot hash result and original manifest checksum; this task did not modify those files.
- The owner approved the C6-09 single-use policy for `profile.settings.access`: each protected read/update consumes one session-bound assertion, and the next operation requires fresh verification. The policy conflict is resolved; this does not close unrelated Component 6 deployment or release conditions.
- No files were staged or committed; no push, database write/migration, workflow dispatch, cloud operation, external provider action, or worktree retirement occurred.

## Profile Settings single-use assertion correction

- **Approved behavior:** C6-09 applies to `profile.settings.access`. Each protected profile activity read and each profile update consumes a distinct five-minute, session-bound assertion atomically. A later protected operation requires fresh password and, when enabled, MFA or backup-code verification.
- **Backend and UI:** `/users/me/activity`, `/users/me`, and the compatibility `/identity/profile` update consume assertions. Profile entry uses its assertion for the initial activity read; each Profile Settings save requests a fresh assertion. The database-backed privacy integration spec now uses the identity service for fixture updates and supplies the new `UsersService` dependency; it was not run.
- **Focused verification:** API profile/identity/step-up unit tests passed **7 suites / 96 tests**. API lint and build passed. Web lint passed. Web production build passed standalone. The 41-test browser selection recorded 40 passes and one timeout for the personal-data-export gate; the exact timed-out export test passed immediately on a separate rerun, giving 41/41 focused browser test coverage across the selection and rerun.
- **Concurrent/fresh assertion verification:** The StepUpService unit suite passed and covers two concurrent uses of one profile assertion with exactly one success and one rejection, plus issuance and successful consumption of a second assertion after the first assertion was consumed.
- **Supplementary TypeScript check:** The all-spec `npx tsc --noEmit --incremental false -p apps/api/tsconfig.json` check is not the repository-supported API lint command. Before the latest typing corrections it reported 696 diagnostics; after correcting the partial-update DTO contract and in-scope Jest mock typing it reported 669 diagnostics. The latest run reported no diagnostics in the API implementation source or `profile-privacy.integration-spec.ts`, and no diagnostic in the step-up or identity-controller profile update changes. Remaining diagnostics are concentrated in existing and unrelated Jest mock inference across test suites. No repository-wide Jest typing refactor was undertaken.
- **Introduced issues corrected:** `UpdateProfileDto.legalName` was changed from required to optional so partial profile updates can be typed correctly. The in-scope users/privacy step-up mocks and step-up service harness received explicit Jest function signatures. The compatibility profile test DTO calls and stale assertion method mock were corrected.
- **Final DTO tightening:** `legalName` remains optional for partial profile updates, but supplied values retain string, non-empty and 200-character validation. A final focused rerun passed **3 suites / 62 tests** and API lint passed.
- **Issue isolated by rerun:** The combined browser/build run first showed a Next dev/production manifest race; production build was rerun standalone and passed. A later 41-test browser run had one timeout waiting for authentication on the personal-data-export case after 40 passes; that exact case passed in 22.8 seconds on immediate isolated rerun. This is recorded as test-execution evidence, not as a product defect established by the timeout.
- **Not run:** No guarded database integration or live privacy E2E was executed. These require explicit Test-database authorization or `LIVE_E2E_FIXTURES`; no database or external service was accessed.
- **Preservation and operations:** Canonical HEAD remains `db7fc51d51939bcfb4c33a36ed420bf50f02c214` on `reconciliation/represent-current-workspace`. Existing dirty and untracked work remains preserved. No files were staged or committed; no push, database write/migration, workflow dispatch, cloud operation, external provider action, or worktree retirement occurred.

## 2026-12-18 canonical finalization

- **Single-use correction finalized:** The approved C6-09 behavior is implemented in source, unit-tested, mocked-browser-tested, and documented. It requires a distinct assertion for each protected Profile Settings read/update and atomic replay rejection for concurrent reuse.
- **Final validation:** API lint/build and 7 focused API suites / 96 tests passed. Web lint passed, web production build passed standalone, and focused browser coverage passed across 40/41 selection plus 1/1 isolated rerun. `git diff --check` passed. Prisma schema validation passed on 2026-12-18; no schema or migration changed.
- **Genuine release blockers:** Guarded Neon Test integration and live privacy persistence remain not run, no migration is claimed as applied, production/Staging secret/provider/deployment checks remain outstanding, and the all-spec API TypeScript check remains noisy due unrelated repository-wide Jest mock typing diagnostics. These are not resolved implementation gaps unless separately authorized and verified.

## 2026-12-18 final reconciliation and closure

- **Canonical state:** Canonical HEAD remains `db7fc51d51939bcfb4c33a36ed420bf50f02c214` on `reconciliation/represent-current-workspace`. The staged count remains zero. The working tree remains intentionally dirty and includes existing modified and untracked reconciliation work; no unrelated existing file was discarded or overwritten.
- **Phase 5C status:** Reconciliation is complete. No additional WebSocket-review or staging-baseline work required integration; canonical implementations are newer or stricter for the reconciled security, realtime, migration and infrastructure surfaces. The PostgreSQL 18 publication commit `277fa8490a967239343ea3a3b11780a698dcee2e` is an ancestor of canonical HEAD and was not reapplied.
- **Source worktree preservation:** WebSocket review remains at `ed78f398e348750b4a3793cf796c6a190d934ddc` with its recorded dirty state. Staging baseline remains at `3efb5ec91df6b396b266b546326759d87b0ab8ea` with its recorded dirty/untracked state. Staging integration remains at `51561a658e9b82c27b55bff7b6eb5229a346a617` with its recorded dirty state. The publication worktree remains clean at `277fa8490a967239343ea3a3b11780a698dcee2e`. No source worktree was modified or retired.
- **Preservation recovery:** Direct verification found 21 of the 76 manifest snapshot copies absent. All 21 originals were verified against their manifest source hashes, restored only at their exact `snapshotRelativePath`, and immediately hash-verified. Long-path-safe final verification found **76/76 snapshot copies present and matching**. The manifest SHA-256 remains `b4ff0c79876af2044d694d74fa9ee6e8008963a661ba4a743c8366978844dd67`, and `manifest.sha256` matches `manifest.json`. No existing snapshot file was overwritten.
- **Component 6 closure:** The single-use `profile.settings.access` contract is implemented and consistent across source, unit tests, browser mocks, Component 6 documentation, the decisions register, and this handover. It is not reopened or redesigned.
- **Readiness boundary:** Implementation-focused validation is complete within the authorized local scope. Remaining release blockers are deployment/database/secret/provider/operator evidence, guarded live or Test-persistence verification, and deployment-only operational rehearsal; these require separate authorization and cannot be inferred from repository-only checks.
- **Authorization boundaries:** No files were staged or committed. No push, merge, rebase, reset, migration, database write, workflow dispatch, cloud operation, external provider action, branch deletion, or worktree retirement occurred during this reconciliation.

## 2026-12-18 API typing and pre-deployment readiness

- **Starting diagnostic artifact:** The existing `api-tsc-diagnostics-after.txt` contained 669 diagnostics and was byte-identical to the fresh regeneration at the start of this task.
- **Fresh all-spec check:** `npx tsc --noEmit --incremental false -p apps/api/tsconfig.json` was rerun and completed with **661 diagnostic lines**, exit code 2.
- **Diagnostic root cause:** 507 are `TS2345` argument/type mismatches, predominantly untyped Jest `jest.fn()` mocks whose resolved/rejected values infer `never` or implementation arguments become `unknown`. The remaining 154 lines are test typing, union narrowing, module-mode, and fixture/type issues; no production implementation diagnostic is reported in the final output.
- **Affected latest suites:** The final output has no diagnostics in `profile-privacy.integration-spec.ts`, the Profile/Step-up implementation, or the new single-use implementation. Remaining diagnostics remain in 48 test/spec files, with the largest concentrations in identity and MFA suites.
- **Actionable correction applied:** Added explicit typed Step-up mocks to the Identity compatibility and users/privacy suites. Added explicit Promise/void mock types to the Comments service suite, eliminating all comments-suite diagnostics. No compiler settings or test exclusions were weakened.
- **Broad typing experiment reverted:** A repository-wide replacement of `jest.fn()` with Promise-returning signatures produced 189 diagnostics and introduced incorrect sync-return typing, so it was reverted before verification. It was not retained.
- **Appropriate check boundary:** The repository-supported API lint remains `tsc --noEmit -p tsconfig.build.json` and excludes test files. The supplementary all-spec command is a repository-wide test typing check, not a passing project lint/build check.
- **Fresh verification:** Focused API profile/identity/MFA/step-up/comments suites passed **7 suites / 98 tests**. API lint and Nest build passed. Prisma validation and generation passed. Web lint and standalone production build passed. Exact Profile Privacy and Account Security browser specs passed **19/19**.
- **Historical evidence preserved:** Earlier profile/step-up verification was 7 suites / 96 tests and 3 suites / 62 tests; browser evidence was 40/41 plus an isolated 1/1 rerun. They are not presented as new runs.
- **Remaining actionable scope:** The all-spec test typing debt remains, currently 661 diagnostics across 45 test/spec files. It is actionable but broad and would require targeted typed fixture/mock correction across those suites. It does not indicate a production build or runtime defect in the supported lint/build.
- **Production readiness:** Local implementation and automated validation are substantially complete, but deployment readiness is not established. Guarded Neon Test integration and live privacy persistence remain not run; migration applied status and actual Staging/Production environment configuration are unverified; provider delivery, monitoring, alerting, recovery rehearsal and deployed API URL are outstanding; deployment remains unauthorized.

## API all-spec TypeScript remediation follow-up

- **Canonical state:** Started on `reconciliation/represent-current-workspace` at `db7fc51d51939bcfb4c33a36ed420bf50f02c214`, with zero staged files and 91 dirty status entries. The earlier handover's 57-entry estimate was stale. At the end of this follow-up, the branch and HEAD were unchanged, no files were staged, and the worktree had 93 status entries. Existing modifications and untracked files were preserved.
- **Diagnostic verification:** The user's prior all-spec evidence was 661 diagnostics. The resumed command `npx tsc --noEmit --incremental false -p apps/api/tsconfig.json` initially reproduced 37 diagnostics with the then-present Jest declaration augmentation. That augmentation was inspected, found to globally widen mock method signatures, and removed. The unaugmented check then exposed 187 `TS2345` mock typing errors. Targeted unsuppressed checks reduced them through 135, 121, 102, 79, 51, 10 and finally **0 diagnostics**, exit 0. No permissive Jest augmentation, suppression, exclusion, or strictness reduction remains.
- **Root causes corrected:** In-scope test fixtures had default `jest.fn()` mocks, causing resolved values to infer as `never` and mock implementations to use `UnknownFunction`. Other defects included incomplete session/union narrowing, nullable integration fixture shapes, unsupported ES2022 `Error` options under the configured ES2021 target, callback argument types, and a CJS test guard with no declaration.
- **Corrections made:** Added the precise `apps/api/test/database-test-guard.d.cts` declaration; corrected the JWT guard spec to exercise the current guard/Prisma session lookup contract; typed mock return values and callbacks in the Identity, MFA, email-change, recovery, reviewer-administration, privacy, user, post-access, posts, gateway, phone-verification, personal-data-export and retention specs; and fixed the affected integration fixtures. Touched specs include `account-lifecycle.integration-spec.ts`, `auth-session.integration-spec.ts`, `auth-session.service.spec.ts`, `audit-retention.service.spec.ts`, `email-change.service.spec.ts`, `identity.service.spec.ts`, `jwt-auth.guard.spec.ts`, `mfa-rate-limiter.integration.spec.ts`, `mfa.integration-spec.ts`, `mfa.service.spec.ts`, `personal-data-export.service.spec.ts`, `phone-verification.service.spec.ts`, `recovery-notification.service.spec.ts`, `recovery-retention.service.spec.ts`, `recovery-review.controller.spec.ts`, `recovery.integration-spec.ts`, `verification.integration-spec.ts`, `privacy.service.spec.ts`, `users.service.spec.ts`, `post-access.service.spec.ts`, `posts.service.spec.ts` and `posts.gateway.spec.ts`. `apps/api/test/jest-type-safety.d.ts` was removed and is not retained. API all-spec TypeScript config remains ESM/Bundler for Jest `import.meta`, while the build config explicitly retains CommonJS/Node output.
- **Fresh verification:** Full API all-spec TypeScript check: **0 diagnostics, exit 0**. Affected API unit selection: **15 suites / 168 tests passed**. API lint passed; Nest production build passed; Prisma schema validation passed; `git diff --check` passed. The guarded database integration specs were not run.
- **Remaining engineering gap:** None identified in the authorized API all-spec typing remediation. This result is limited to repository code and automated local checks; it does not establish database-backed or deployment readiness.
- **Release conditions:** No database environment was accessed and no migration status was queried. Guarded Neon Test integration, live privacy persistence, migration applied-status verification, actual Staging/Production API URL and secret/provider checks, deployment, monitoring/alerting, and recovery controls remain unverified or outstanding. Deployment remains unauthorized.
- **Preservation and operations:** No files were staged or committed; no push, branch/ref change, migration, database write, cloud/workflow action, deployment, snapshot change, or worktree retirement occurred. The preservation snapshot was not accessed or modified in this follow-up.

## 2026-12-18 remaining source-worktree reconciliation

- **Canonical state:** Branch `reconciliation/represent-current-workspace`; HEAD `db7fc51d51939bcfb4c33a36ed420bf50f02c214`; zero staged files; **93 dirty status entries** at final pre-handover verification. Existing canonical modifications and untracked files were preserved.
- **Worktree state:** Verified registered roots and heads for the canonical repository, `FolkTuk-staging-integration` at `51561a658e9b82c27b55bff7b6eb5229a346a617`, `FolkTuk-staging-baseline` at `3efb5ec91dfb6b396b266b546326759d87b0ab8ea`, `FolkTuk-websocket-review` at `ed78f398e348750b4a3793cf796c6a190d934ddc`, and `FolkTuk-postgres18-rehearsal-publication` at `277fa8490a967239343ea3a3b11780a698dcee2e`. Publication is a strict ancestor of canonical HEAD. No worktree was modified or retired.
- **Final worktree counts:** Canonical 93 status entries and zero staged; staging integration 104 status entries and zero staged; staging baseline 43 status entries and zero staged; WebSocket review 11 status entries and zero staged; PostgreSQL rehearsal publication zero status entries and zero staged. Staging baseline and WebSocket review remain detached at their recorded heads. No worktree has a staged change.
- **Preservation verification:** The source-preservation manifest at `.copilot/session-state/8bb6e992-d28e-46ad-b7be-b7142101fba5/files/folktuk-source-preservation-20261215T170412Z-32d6c04c-5cc8-468d-92ff-c7ab6013c4e0/manifest.json` remains present and its SHA-256 is `b4ff0c79876af2044d694d74fa9ee6e8008963a661ba4a743c8366978844dd67`. Prior long-path-safe verification remains 76/76 snapshot copies matching. The snapshot was not modified.

| Source worktree | Compared paths | Hash-equal with canonical | Canonical-mismatched or stale/superseded | Missing in canonical | Resolution |
|---|---:|---:|---:|---:|---|
| Staging integration | 96 | 25 | 71 | 0 | 20 source-only MFA, post-access, realtime, rehearsal, staging-origin and public-profile items were already integrated. Remaining differences are older canonical variants or explicitly excluded deployment/key-ring content. |
| Staging baseline | 40 | 22 | 18 | 0 | Migration, Docker and health/JWT baseline files were already present or superseded by newer canonical implementation. |
| WebSocket review | 11 | 4 | 7 | 0 | Already superseded canonical guard, gateway, post, reaction and test implementations were retained. |
| PostgreSQL rehearsal publication | 0 dirty/untracked entries | N/A | N/A | 0 | Clean publication commit is already an ancestor of canonical and was not reapplied. |

- **Staging integration reconciliation:** Exact hash comparison found no unrecorded source path absent from canonical. The 25 equal paths include the Folk ID migration, MFA DTO/crypto/TOTP/refresh helpers, migration inventory/rehearsal tooling, public-profile DTO, realtime socket, and staging-origin validation scripts. The 71 mismatches were semantically compared. Canonical implementations were retained for registration/identity, MFA, session, guard, post access, gateway and post/reaction behavior because they are newer and stricter, including policy acceptance and the single-use step-up contract.
- **Proposed migration reconciliation:** Canonical and staging-integration copies of `20261211143000_add_auth_session_last_activity`, `20261213150000_add_mfa_verification_attempts`, `20261214010000_add_mfa_attempt_reservations`, and `20261214020000_backfill_auth_session_last_activity` are semantically identical after normalizing CRLF/LF line endings. Canonical migration bytes and migration history were retained unchanged. No migration was applied or modified.
- **Staging integration exclusions:** The source `.env.staging.example` and Docker/workflow variants introduce refresh-retry key-ring and deployment inputs. They are intentionally excluded because this task does not authorize new Staging/Production refresh-retry secrets or external deployment. The source `apps/web/app/settings/security/page.tsx` duplicate is stale; canonical routes use the Profile Settings environment and password gate. Historical Component 6 migration SQL additions remain excluded or preserved as historical source-only content, not substituted for canonical migrations.
- **Staging baseline reconciliation:** Exact migration copies and baseline Docker/health content are already present or older than canonical. Canonical application modules, Prisma configuration, JWT guard, gateway, database config and JWT/TOTP keyring implementations are retained because they include newer environment guards and session/MFA behavior.
- **WebSocket review reconciliation:** `posts.gateway.ts` source differences are superseded by canonical packet/session revalidation and policy checks. Canonical CORS parsing via `new URL(WEB_APP_URL).origin` is retained over the source raw-origin value. Canonical post/reaction implementations include newer privacy, post-access and response behavior. Source test differences were accounted for and no unique passing behavior was missing.
- **Publication reconciliation:** `277fa8490a967239343ea3a3b11780a698dcee2e` is clean and an ancestor of canonical. No publication files or commit history were reapplied or modified.
- **Fresh canonical verification:** Full API all-spec TypeScript check passed **0 diagnostics, exit 0**. API lint passed, API production build passed, Prisma schema validation passed, and `git diff --check` passed.
- **Completion status:** All remaining source work has been accounted for. No valuable compatible implementation was found that is both absent from canonical and safe to integrate under the authorized scope. Final folder consolidation is complete; no source worktree content was integrated in this pass because source-only differences were already present or intentionally superseded/excluded. Existing worktrees remain intact.
- **Preservation and operations:** No source worktree was edited. No files were staged or committed, no branch/ref or worktree state changed, no database/migration/cloud/workflow/deployment/provider operation occurred, and the preservation snapshot was not modified.

## 2026-12-19 approved Admin Frontend verification and test-gap correction

- **Selected workstream:** Existing approved Admin Frontend implementation and verification only. This did not reopen Components 1-6 or add blocked admin directory, moderation, general audit-log, role-specific recovery discovery, platform community, or cross-domain dashboard capabilities.
- **Starting checkpoint:** Canonical HEAD `8d7e21988b2ef569fb6be5b615c59169e464f8bd` on `reconciliation/represent-current-workspace`.
- **Gap found:** The complete mocked 39-test Admin browser selection initially exposed three failures in retry/navigation timing: the recovery retry mock depended on an unreliable request-count threshold under React Strict Mode, the security loading test asserted a simultaneously loaded MFA label rather than the independent retry state, and the Legal Privacy Officer test did not wait explicitly for client-side navigation.
- **Correction:** Updated only the three affected Playwright specs:
  - `apps/web/e2e/admin-recovery.spec.ts` now uses an explicit success-armed retry mock and accepts the initial effect/retry request count boundary.
  - `apps/web/e2e/admin-security.spec.ts` now observes the independent retry states without racing the MFA loading label.
  - `apps/web/e2e/admin-users.spec.ts` now waits for `/admin/users` before asserting the role-specific page.
- **Fresh verification:** The complete existing Admin browser selection passed **39/39**. Web TypeScript lint passed. Web production build passed. `git diff --check` passed. No API implementation or database behavior changed.
- **Remaining blockers:** General user directory/search, reports/moderation, general audit logs, non-Investigator recovery discovery, platform community operations, and cross-domain dashboard/monitoring data remain blocked pending explicit owner product/security decisions and approved contracts. Guarded database, live provider, deployed origin/cookie/TOTP/key/monitoring, and external operational evidence remain separately gated.
- **Git state:** Only the three corrected Playwright spec files are modified. No files were staged or committed. No push, migration, database/cloud/provider/deployment/worktree operation occurred.

## 2026-12-19 managed-media required-first-release implementation plan

- **Superseding decision:** Managed-media infrastructure is required for first production release. The previous deferral is superseded.
- **Profile scope:** Profile picture and banner uploads are mandatory first-release features. External profile image URL entry/editing is prohibited.
- **Requirements mapping:** M1-034 maps profile picture/banner uploads to the shared profile responsibility connected to Component 1. The owner explicitly approved post-image uploads for the existing Posts module and community-image uploads for the existing Communities module for first release. Existing text posts, community text and link-sharing behavior remain preserved. “Component 7” is not an approved component label.
- **Approved architecture:** NestJS API and Next.js web runtime move to Cloud Run. GCS quarantine and approved buckets, Neon media metadata, Pub/Sub notifications, and a ClamAV Cloud Run scanner run in `europe-west2`. The modular monolith remains approved; the scanner is a bounded external worker, not an API architecture rewrite.
- **Approved cost control:** Combined Staging managed-media budget ceiling is USD $20/month across GCS, Pub/Sub, Cloud Run, data transfer and scanner operations. GCP budget alerts are required at 50%, 80% and 100%. The ceiling cannot be increased without explicit owner authorization.
- **Implementation plan:** [MANAGED_MEDIA_IMPLEMENTATION_PLAN.md](./MANAGED_MEDIA_IMPLEMENTATION_PLAN.md) records the storage, upload authorization, validation, quarantine, scanning, metadata, delivery, deletion, recovery, configuration, test and release acceptance plan.
- **Platform engine architecture:** [MEDIA_AND_REALTIME_ENGINE_ARCHITECTURE.md](./MEDIA_AND_REALTIME_ENGINE_ARCHITECTURE.md) establishes the FolkTuk Media Engine and Real-time Communications Engine. It covers future chat, attachments, WebRTC voice/video, SFU routing, live streaming and conference rooms without making them first-release commitments.
- **Post/community assessment:** Post/community images share storage, validation, scanning, metadata and delivery primitives. The owner has approved post/community image uploads for first release; implementation is pending and remains mapped to the existing Posts/Communities modules.
- **Complete implementation plan:** [`MANAGED_MEDIA_IMPLEMENTATION_PLAN.md`](./MANAGED_MEDIA_IMPLEMENTATION_PLAN.md) records storage, upload authorization, validation, quarantine, scanning, callback, delivery, deletion, recovery, configuration, tests and acceptance criteria.
- **Genuine provisioning decisions remaining:** project identity
  `project-b34c4fa4-3cc5-4cf6-95b` is confirmed, but billing-account association
  and Staging spend authorization remain separate. Exact bucket names,
  service-account identities, Cloud Run domains/DNS, secrets, Pub/Sub
  topic/subscription names, production budget and production deployment timing
  require separate authorization. No live GCP resource or billing action is
  authorized now.
- **Component 7 reconciliation:** Repository authority establishes fixed Components 1-6 and no Component 7. The owner-approved text/image/link scope is reconciled to existing Posts/Communities functionality: post and community images are first-release scope, and no new component is created.
- **Regional and pricing assessment:** Official GCS documentation confirms `EUROPE-WEST2`/London availability. Official Cloud Run documentation confirms `europe-west2` availability, subject to its regional/Tier 2 pricing. GCS storage, Cloud Run compute, Pub/Sub throughput and network transfer require a billing-account-specific estimate and actual usage assumptions before provisioning. The approved USD $20 Staging ceiling remains a planning and alerting limit, not a guarantee against overspend.
- **DigitalOcean direction:** The prior DigitalOcean application-runtime direction is superseded in favor of Cloud Run for API and web. DigitalOcean is not an active coexistence dependency. GCP billing, regional cost and live deployment remain outside repository implementation until separately authorized.
- **No external operations:** No GCS, Cloud Run, Pub/Sub, billing, Neon, database, migration or provider action occurred.
- **Technical contracts:** Source inspection confirms an isolated `MediaModule`, provider interfaces, Prisma media model source, local test storage, Sharp processing, GCS/Pub/Sub/ClamAV adapters and live-delivery source. GCS, Pub/Sub and ClamAV live provider infrastructure remains unimplemented and unverified.
- **Community URL preservation:** Existing community text, links and URL fields remain preserved; only external profile-picture/banner URL entry/editing is prohibited.
- **Phase 1 implementation:** An isolated `MediaModule` provides domain categories, lifecycle transitions, provider interfaces, profile step-up authorization, post/community resource authorization and attachment routes. Prisma schema/source migration artifacts are added, but the migration remains unapplied.
- **Phase 2 implementation:** Local test storage, Sharp image processing, test scanner freshness behavior, processing-event acknowledgment/retry contracts, duplicate-event claiming, stuck/abandoned recovery and private delivery cache-control are implemented. GCS, Pub/Sub, real ClamAV and live delivery remain unimplemented.
- **Phase 3 implementation:** Production-oriented GCS, Pub/Sub and ClamAV adapters are implemented and mock-tested. GCS uses ADC, private quarantine/approved buckets and V4 signed URLs. Pub/Sub uses pull subscription ADC and ack/nack. ClamAV uses OIDC-authenticated HTTP, timeout and fresh-signature fail closed behavior. Live provider verification remains blocked.
- **Phase 4 frontend:** Profile picture/banner upload, publish and removal; community-post image attachment; community image attachment; public profile managed-media delivery; invalid-file and retry behavior are implemented and covered by eight mocked Playwright journeys. Live GCS/Pub/Sub/ClamAV provider execution remains unverified.
- **Frontend helper:** `uploadMediaFile` and `completeMediaUpload` implement the provider-neutral upload-session, signed PUT and completion contracts. Profile, post and community upload UI is implemented and mock-tested; live GCS configuration and end-to-end verification remain unavailable.
- **Dependency corrections:** Targeted compatible upgrades moved Next to 15.5.31, engine.io-client to 6.6.9, ws to 8.23.4, @nestjs/cli to 12.0.15, socket.io-adapter to 2.5.9 and cross-spawn to 7.1.2. Remaining high findings require breaking Prisma 6 downgrade or Next 16 migration; they are not silently applied.
- **Dependency audit:** Current `npm audit` reports 27 findings — 2 low, 21 moderate, 4 high, 0 critical. The critical finding was removed by compatible upgrades. Remaining high findings require a breaking Prisma 6 downgrade or Next 16 migration and are recorded for separate approval.
- **Community post creation:** Implemented. `CreatePostDto` accepts `communityId`; `PostsService.create` requires the authenticated user to be the community creator or an `ADMIN`, `MODERATOR` or `MEMBER`. Eligible Visitors/non-members are denied. Private-community membership is enforced. Platform reviewer/platform-owner roles are not considered.
- **Community update finding:** Resolved within the existing community creator/`ADMIN` role policy. `PATCH /communities/:id` and `CommunitiesService.update` enforce the specific-community role boundary; creator, admin and ordinary-member tests pass.
- **Central module register:** [MANAGED_MEDIA_ENGINE_MODULE_REGISTER.md](./MANAGED_MEDIA_ENGINE_MODULE_REGISTER.md) is the authoritative progress and handover record for the Managed Media Engine. It records completed Phase 1 foundations, verified resource-binding corrections, partial provider work and unapplied migration status.
- **Staging readiness checklist:** [MANAGED_MEDIA_STAGING_READINESS_CHECKLIST.md](./MANAGED_MEDIA_STAGING_READINESS_CHECKLIST.md) is the definitive readiness record. It concludes that Staging is not ready because live GCP, migration, recovery, cost and operational evidence remain unavailable.
- **Staging approval package:** Resource inventory, deployment/dependency plan, IAM/security matrix, cost/budget assessment, migration rehearsal plan, operational recovery/rollback plan and external approval register are complete for repository-side preparation. They do not authorize provisioning or spending.
- **Staging approval package:** The definitive checklist links the resource inventory, deployment/dependency plan, IAM/security matrix, cost assessment, migration rehearsal plan, operational recovery/rollback plan and external approval register. The package is complete for repository-side preparation; it does not authorize provisioning or deployment.
- **Staging preparation closure:** Repository-side infrastructure approval-preparation is complete. ST-01 billing/budget, ST-03 GCS and ST-04 Pub/Sub have live evidence. ST-05 API GCS/PubSub IAM is partial; ST-06, ST-07, ST-09, ST-10, ST-11 and ST-12 retain separate implementation or live-evidence gates.
- **Overall staging reconciliation:** The current classification is **STAGING PREPARED — LIVE EXECUTION PENDING**. Billing/budget, GCS buckets and Pub/Sub resources are live; the database secret, scanner, migration, deployment and end-to-end recovery remain pending.
- **Master staging reconciliation:** [STAGING_MASTER_RECONCILIATION_PLAN.md](../staging/STAGING_MASTER_RECONCILIATION_PLAN.md) is the central repository coordination record for ST-01 through ST-12 and both GCP and Neon staging. It does not add or expand approval scope.
- **Live Neon read-only evidence (2026-12-25):** The approved pooled Staging host connected successfully to `neondb`. The `_prisma_migrations` ledger contains 10 completed baseline migrations through `20261103093000_add_feed_indexes`; no migration was executed and the managed-media migration remains unapplied.
- **Live GCP evidence (2026-12-25):** Project `project-b34c4fa4-3cc5-4cf6-95b` is ACTIVE and billing-enabled under `billingAccounts/015399-7E64D1-E11ABC`. WIF pool/provider and publisher/deployer impersonation bindings are live; Artifact Registry `folktuk-staging` exists. Publisher/deployer/API/Web identities and Secret Manager names were reconciled from live inventory. `billingbudgets.googleapis.com` is enabled. Budget `26714a62-4581-4059-9dde-6dba11a1dee1` exists for USD $20 with 50/80/100% current-spend thresholds.
- **Budget and ST-07 follow-up (2026-12-25):** The USD $20 project budget `26714a62-4581-4059-9dde-6dba11a1dee1` was created with 50/80/100% current-spend thresholds and is live-listed. ST-07 database secret `folktuk-staging-database-url` was created with enabled version 1 and API-runtime secretAccessor. Migration direct URL and origins remain separate.
- **ST-07 origin/direct preparation (2026-12-25):** Web origin `https://staging.folktuk.com`, API origin `https://api-staging.folktuk.com`, private scanner/no public scanner DNS and direct host `ep-autumn-dew-zat0182t.c-2.eu-west-2.aws.neon.tech` are resolved for review. No direct secret, DNS record or origin resource was changed.
- **ST-07 DNS/direct verification (2026-12-26):** Direct Neon host accepted read-only connection to `neondb`. DNS lookups found no resolved record for `staging.folktuk.com` or `api-staging.folktuk.com`; no DNS or secret change occurred.
- **ST-04 settings approval (2026-12-25):** Pub/Sub settings approved as 60-second ack deadline, 10/600-second backoff, 5 maximum delivery attempts, 7-day processing/dead-letter retention and review subscription `folktuk-staging-media-dead-letter-review`. Settings approval itself did not authorize provisioning; GCS/PubSub provisioning was later separately approved and completed.
- **Live GCS/Pub/Sub evidence (2026-12-25):** Both private regional buckets, two Pub/Sub topics, processing/review subscriptions and quarantine OBJECT_FINALIZE notification are live. Processing settings and dead-letter forwarding IAM are verified. API runtime subscription IAM and end-to-end delivery/recovery remain pending.
- **GCP project verification:** The owner confirmed GCP project ID `project-b34c4fa4-3cc5-4cf6-95b` and project number `471360516161` on 2026-12-20. ST-01 billing/budget, ST-03 GCS and ST-04 Pub/Sub have live evidence; ST-02, ST-06, ST-07, ST-09, ST-10, ST-11 and ST-12 retain separate gates.
- **ST-09 decision (2026-12-25):** Disposable PostgreSQL 18 rehearsal publication/dispatch was explicitly denied. No commit, push or workflow dispatch occurred and no live Neon migration was performed.
- **ST-09 completion (2026-12-26):** GitHub-hosted run `51937793327` passed the disposable PostgreSQL 18 rehearsal. It applied 29 canonical and 4 proposed migrations, preserved synthetic data/relationships, passed session and MFA rehearsal and verified Prisma schema parity. It did not modify Neon.
- **ST-10 access check (2026-12-26):** The owner approved controlled Staging migration execution. GitHub CLI authenticated as `folktuks-alt`; the GitHub `staging` environment has both database secret names, a `main`-only deployment-branch policy and required reviewer protection. Live Neon still has 10 applied baseline migrations. Neon Console was signed out and no target backup/snapshot evidence was available; migration was not dispatched. Resume with read-only Neon target and backup verification, then use the protected workflow and required reviewer gate.
- **ST-10 Neon verification and dispatch (2026-12-26):** Signed-in Neon Console verified project `FolkTuk` (`divine-sun-22909949`), Staging branch `Folktuk staging` (`br-gentle-heart-zaxgxkkr`) in London, database `neondb`, and parent `folktuk production` (`br-hidden-wind-za492twl`). Neon shows rolling 6-hour PITR but no snapshot/schedule; the owner explicitly accepted this recovery mode and the production-parent lineage for the migration. A read-only case-insensitive email duplicate check returned 0 groups. GitHub `main` commit `77c77a02644315279eb3b76d64e7f3d01256170c` contains 33 migrations; 10 are applied and 23 pending. The worktree-only managed-media migration is not in this `main` batch. Authorized workflow run `51947160126` was dispatched and is waiting for the required GitHub environment reviewer; no migration step has started. The owner confirmed to retain collaborator `SCOTHUBS` as the configured reviewer; environment protection was not changed.
- **ST-10 workflow outcome (2026-12-26):** Run `51947160126` passed the configured reviewer gate but failed before Prisma connected because GitHub's protected `STAGING_DATABASE_URL` did not satisfy the repository's `sslmode=verify-full` requirement. The direct URL was not yet validated. A read-only Staging ledger check confirmed 10 applied migrations, zero unfinished and zero rolled-back; no migration SQL ran. Correct the protected URL SSL modes only after explicit approval, then rerun through the protected workflow.
- **ST-10 secret correction and retry (2026-12-26):** With explicit owner authorization, replaced only the GitHub `staging` environment secrets `STAGING_DATABASE_URL` and `STAGING_DIRECT_URL` using verified local Staging credentials, preserving username/password and setting `sslmode=verify-full`. Both pooled and direct endpoints passed read-only probes for `neondb` on `br-gentle-heart-zaxgxkkr`. Secret values were never printed or read back. No Production or GCP secret changed. Retry run `51952354584` on `main` commit `77c77a02644315279eb3b76d64e7f3d01256170c` is waiting for required reviewer `SCOTHUBS`; no migration steps have started.
- **ST-10 migration verified (2026-12-26):** Retry run `51952354584` completed successfully after required reviewer approval. It applied all 23 migrations pending on `main` commit `77c77a02644315279eb3b76d64e7f3d01256170c` (33 total). Read-only Staging checks confirmed 33 applied, zero unfinished, zero rolled-back, expected schema columns and email index, and zero stale session-backfill rows. No production branch was modified. The unmerged worktree-only managed-media migration was not included. Neon Staging remains a child of the production branch; inherited-data sanitization is unverified and must be resolved before application traffic.
- **ST-09 aggregate-only data-isolation check (2026-12-26):** A read-only PostgreSQL transaction connected through the repository-guarded Staging pooled endpoint to `neondb`; the server confirmed `transaction_read_only=on`, and TLS certificate verification was enabled. Aggregate results: 3 users, 3 profiles, 4 posts, 3 comments, 1 community; 2 users have password hashes; no date-of-birth or profile phone/legal-name/avatar/banner values; zero queried session, refresh-token, MFA, email-verification, password-recovery, recovery-token, account-recovery-case or personal-data-export rows. No email, name, identifier, content, hash or token values were retrieved. The results do not prove the remaining values are synthetic or sanitized. No writes, migration or Production connection occurred; treat Staging data as production-derived pending approved sanitization evidence or owner classification.
- **ST-01 approved scope (2026-12-24):** The owner approved billing-account association and the USD $20/month Staging spending boundary with 50/80/100% notification thresholds. The approval does not authorize API enablement, resource creation, IAM/WIF, secret creation, deployment, migration or spending beyond the ceiling. The exact billing account and live billing implementation remain external follow-up.
- **Decision 3 approval and execution:** ST-03 names and provisioning were approved; both private `europe-west2` Standard buckets are live with uniform access, public-access prevention and the quarantine 7-day lifecycle. Runtime signed-upload/delivery verification remains pending.
- **Decision 4 approval and execution:** ST-04 names, settings and provisioning were approved. Both topics, processing/review subscriptions and GCS notification are live; API runtime delivery/recovery verification remains pending.
- **Decision 5 preparation history (2026-12-20):** The API/scanner runtime, publisher/deployer and WIF identities and permission scopes were prepared from repository evidence. The earlier preparation status was pending; it is superseded by the owner decision below. No separate Pub/Sub processor identity is justified.
- **Decision 5 IAM evidence:** [`STAGING_IAM_AND_SECURITY_MATRIX.md`](./STAGING_IAM_AND_SECURITY_MATRIX.md) records proposed GCS permissions including quarantine `storage.objects.create`, API-runtime `iam.serviceAccounts.signBlob`, the three Secret Manager IDs referenced by the deployer workflow, mandatory and conditional Cloud Run permissions, and separate GCS/dead-letter forwarding identities. Live identity, grant, signing, WIF and service-agent verification remains outstanding.
- **Decision 5 owner decision (2026-12-21):** ST-05 is APPROVED IN PRINCIPLE — SUBJECT TO LIVE VERIFICATION. This approves the proposed model only; it does not authorize identity or IAM changes, WIF configuration, API enablement, billing or secret changes, resource provisioning/deployment, or database/migration work. No live configuration was changed.
- **Decision 6 owner-review package:** ST-06 remains PENDING overall. ST-06-A is **APPROVED — DESIGN ONLY**; ST-06-B is **APPROVED — PROVISIONAL DESIGN ONLY, SUBJECT TO LIVE VALIDATION**. GitHub-hosted run `51361404807` completed real Docker build and clean/EICAR, malformed, stale-signature, daemon-unavailable, missing-signature and startup-failure checks. Live Cloud Run, ingress/IAM, resource/cost and operational verification remain pending. ST-06-C, ST-06-E and ST-06-F remain pending; Staging remains NOT STAGING-READY.
- **ST-06 C–F consolidation:** Repository signature-state digest/contract, bounded startup timeout and Docker verification harness are repository work. GitHub-hosted run `51361404807` completed actual container build and clean/EICAR, malformed, stale-signature, daemon-unavailable, missing-signature and startup-failure checks. Live provenance, Cloud Run, live recovery, monitoring/cost and operational rehearsal remain blocked or live-verification-required. The external approval register contains the consolidated C–F owner questions and separate authorization boundaries.
- **Repository Staging deployment workflow:** `.github/workflows/staging-deployer.yml` now implements repository-side API/Web/scanner deployment sequencing, WIF authentication, immutable image checks, Secret Manager references and safe fail-closed input validation. `.github/workflows/staging-runtime.yml` provides `deploy-staging` mode and reuses the publisher/deployer workflows. It was not executed.
- **Scanner container:** `services/clamav-scanner/` implements a repository-owned ClamAV HTTP `/health` and `/scan` service on port 8080. GitHub-hosted run `51361404807` passed actual Docker build and clean/EICAR, malformed, stale-signature, daemon-unavailable, missing-signature and startup-failure checks. Live Cloud Run, signature provenance and operational behavior remain unverified.
- **Provider independence:** The architecture and module register now distinguish FolkTuk-owned media business logic from Google GCS/Pub/Sub/Cloud Run/IAM/Secret Manager adapters. Migration to another provider requires adapter/deployment replacement and object/metadata/event/retention/recovery migration evidence, not engine-core rewrite.
- **Earlier ST-05 proposal superseded:** The earlier proposal stated that the API signer did not need quarantine `storage.objects.create` and proposed Artifact Registry reads for the deployer. Source reconciliation supersedes those statements: the API service account signs the quarantine V4 PUT and needs `storage.objects.create` on that bucket; the deployer workflow passes image digests and performs no registry pull, so deployer Artifact Registry read is not justified. Its `actAs` scope remains limited to the exact API, scanner and Web runtime service accounts attached by the workflow.
- **ST-05 approval-in-principle boundary (2026-12-21):** The owner approved the least-privilege model subject to live verification. This approves the proposal only; applying IAM bindings, configuring WIF, provisioning, spending, deployment and database/migration actions each require separate explicit authorization. The authoritative matrix distinguishes required, conditional, unnecessary and live-unverified permissions. ST-04 remains approved; no GCP or database action occurred.
- **ST-05 live reconciliation (2027-01-01):** Created scanner runtime service account `folktuk-staging-scanner@project-b34c4fa4-3cc5-4cf6-95b.iam.gserviceaccount.com`, without GCS/Pub/Sub/database/Secret Manager roles. Verified deployer ActAs on that account. Added only project custom role `folktuk_staging_service_deployer` to the deployer and `roles/iam.serviceAccountOpenIdTokenCreator` on the deployer service-account resource. Existing WIF, API GCS/Pub/Sub, Secret Manager, publisher, deployer and runtime bindings were preserved. No Cloud Run service was created.
- **ST-06 repository-only reconciliation (2027-01-02):** Hosted scanner verification remains run `51361404807`. Repository scanner source, workflow identity alignment, fail-closed signature/daemon behavior and API `/health/ready` scanner integration were reconciled. 16 focused health/scanner/workflow tests pass. Live Cloud Run, signature egress/provenance, OIDC/invoker verification and operational evidence remain external.
- **ST-04 live-policy reconciliation (2027-01-02):** 11 focused Pub/Sub consumer/dead-letter tests pass. Live processing subscription policy confirms 60-second ack, five attempts, seven-day retention and dead-letter routing; consumer IAM and review subscription are live. End-to-end GCS finalize delivery/recovery remains external.
- **Consolidated external ST-11 package (2027-01-02):** Live reconciliation found no Cloud Run services, no image digests and no domain mappings. GCS/PubSub, secrets, runtime identities and the deployer custom role are live. Required deployment approval covers scanner, API and Web candidates, exact invoker/ActAs/IAM scopes, Cloud Run-generated DNS/TXT/A/CNAME records, TLS, CORS/cookies, GCS/PubSub smoke tests and Scanner → API → Web traffic promotion. Secret values and database credentials are not included in the package. This is a pre-deployment snapshot; the publisher and deployment outcomes below supersede its service/image status.
- **ST-11 MFA configuration (2027-01-02):** Active-version label configuration is confirmed: Secret Manager secret `folktuk-staging-mfa-active-version`, version `1`, has payload `v1`; GitHub `Staging` environment variable `MFA_TOTP_ACTIVE_KEY_VERSION` is `v1`; and the `main` deployer workflow passes it to the API as `MFA_TOTP_ACTIVE_KEY_VERSION`. The existing `validateMfaTotpKeyConfiguration()` was invoked using the API Jest/`ts-jest` setup. A temporary check captured Secret Manager version `1` of `folktuk-staging-mfa-keyring` and `folktuk-staging-jwt-secret` directly in memory, suppressed child-process output, and supplied active label `v1`. **Result: PASS** — entry `v1` exists, all keyring entries are valid 256-bit values, entry uniqueness passes, and key material is independent of JWT-derived keys. No keyring content or key material was printed, logged, persisted, or included in artifacts; the temporary spec was removed and in-memory references cleared. No secret, GitHub variable, IAM, DNS, infrastructure, deployment or migration state was changed.
- **ST-11 deployment attempt (2027-01-02):** Approved run `53294654031` passed protected input validation and then stopped at pre-release traffic capture because `folktuk-media-scanner-staging` was absent. No Cloud Run candidate was deployed. Repository recovery logic was corrected to support explicit absent-service baselines for initial deployment while retaining fail-closed handling for unrelated missing or unreadable services. Rollback skips services with no prior allocation and reports incomplete recovery if such a service was already promoted; it does not claim full rollback. 10 recovery tests and 3 Staging workflow contract tests pass.
- **ST-11 first-service creation correction (2027-01-02):** PR #19 merged as `bc94e9e0010aab1bc0ec08a03510ebb91714b28f`. It removes unsupported `--no-traffic` from first creation, keeps new services private through authenticated readiness, and delays public API/Web access until candidate verification.
- **ST-11 scanner startup failure and follow-up (2027-01-02):** Approved run `53303877803` passed protected input validation and absent-baseline capture, created private Scanner revision `folktuk-media-scanner-staging-00001-pev`, then failed at Cloud Run startup readiness. Revision logs show `clamd` could not lock `/dev/null`, exited before creating `/run/clamav/clamd.ctl`, and the container never listened on port 8080. API/Web and promotion steps were skipped. Read-only inspection confirmed the Scanner service is `Ready=False`, has no latest-ready revision or primary traffic allocation, uses the approved scanner runtime identity/image digest, and has an empty service IAM policy; API/Web services remain absent. Recovery failed because the newly created service had no baseline allocation. A follow-up local correction adds `LogFileUnlock yes` and safely captures an explicitly unready, no-primary-traffic baseline; it verifies no traffic remains rather than fabricating rollback. No deployment retry has occurred. A preceding dispatch `53303579616` was canceled before protected input validation and deployment steps.
- **ST-05 deployer policy-read permission (2027-01-02):** Added only `run.services.getIamPolicy` to the existing `folktuk_staging_service_deployer` custom role after owner delegation to choose the least-risk option. The existing project-level custom-role binding remains limited to `folktuk-staging-deployer@...`; this read-only permission adds no invocation or policy-mutation rights. It enables the deployment workflow to preserve unrelated service IAM bindings while managing exact Staging invoker policies.
- **ST-11 Scanner correction and deployment retry (2027-01-02; supersedes the preceding pending-retry status):** PR #20 merged as `1754cdad2796dcaa7ac70f8a6304bec739943182` after required review and successful CI, including hosted real-container verification `53306138532`. Protected publisher run `53308007066` successfully built and published immutable API (`sha256:b01240caed336d7d069c75c21de41c9d83ad67a12a07e52717ed593e6e4701fc`), Web (`sha256:42c68cf62f0aac0291f781b47244b62f77ed7d4e75948dcae8569812c1ef6a3e`) and Scanner (`sha256:870d41ff3ceca4aeb784a604723f3ced75afa86d799e4b3621a3734838afa486`) images. Protected deployment run `53308728546` passed input validation and baseline capture but failed at the Scanner Cloud Run deploy step. New revision `folktuk-media-scanner-staging-00002-gub` failed with `HealthCheckContainerError`; Cloud Logging reports `Memory limit of 1024 MiB exceeded with 1065 MiB used` and a failed startup TCP probe on port 8080. API/Web deployment, traffic promotion and public access were skipped; baseline restoration passed. Read-only inspection confirms the Scanner service is still private, unready, has no latest-ready revision or traffic, uses the dedicated scanner identity and published digest, and has no service IAM bindings. It remains the only Cloud Run service; API/Web are absent. No IAM, secrets, DNS or other infrastructure configuration was changed. The runtime wrapper dispatch `53307529221` failed before creating jobs; no deployment action ran, so the existing protected publisher/deployer workflows were used directly. **Blocker:** decide whether to investigate memory reduction within the approved 1 GiB limit or approve a revised limit; do not retry until the decision is recorded. No Production access or secret material exposure occurred.
- **ST-11 Scanner memory-limit decision (2027-01-02):** Following the observed Cloud Run OOM at 1,065 MiB against the 1,024 MiB limit, the owner approved increasing Staging Scanner memory to 2 GiB only. Preserve 1 vCPU, max 2 instances, concurrency 2, 30-second timeout, min 0/scale-to-zero and full signature coverage. The approved workflow change is pending PR review; the live service remains on the failed 1 GiB revision. The USD $20/month ceiling is unchanged; actual memory and cost sufficiency remain unverified. No Production or unrelated infrastructure changes are authorized.
- This owner decision resolves the preceding 1 GiB-versus-higher-memory choice; implementation, PR review and protected deployment remain pending.
- **Independent verification:** YAML for Compose and four Staging workflows parsed locally. The current workflow contract test passed 3/3, including diagnostic-only deployer permissions and normal deployment image inputs. Media/database/migration focused tests passed 47/47, deployment recovery tests passed 8/8, and API lint/typecheck/build passed. ST-10 main-branch migrations are now live-verified by run `51952354584`; GCP application deployment and operational verification remain unavailable.
- **Owner decision register:** `STAGING_EXTERNAL_APPROVAL_REGISTER.md` contains 12 numbered decisions with current statuses, including ST-05 approved in principle subject to live verification and ST-06-A approved as design only. ST-06 remains pending overall; no status authorizes unrelated provisioning, spending, deployment or migration.
- **Approval package documents:** [`STAGING_INFRASTRUCTURE_RESOURCE_INVENTORY.md`](./STAGING_INFRASTRUCTURE_RESOURCE_INVENTORY.md), [`STAGING_DEPLOYMENT_DEPENDENCY_PLAN.md`](./STAGING_DEPLOYMENT_DEPENDENCY_PLAN.md), [`STAGING_IAM_AND_SECURITY_MATRIX.md`](./STAGING_IAM_AND_SECURITY_MATRIX.md), [`STAGING_COST_AND_BUDGET_ASSESSMENT.md`](./STAGING_COST_AND_BUDGET_ASSESSMENT.md), [`MANAGED_MEDIA_MIGRATION_REHEARSAL_PLAN.md`](./MANAGED_MEDIA_MIGRATION_REHEARSAL_PLAN.md), [`STAGING_OPERATIONAL_RECOVERY_PLAN.md`](./STAGING_OPERATIONAL_RECOVERY_PLAN.md), and [`STAGING_EXTERNAL_APPROVAL_REGISTER.md`](./STAGING_EXTERNAL_APPROVAL_REGISTER.md) establish the exact repository-side approval package.
- **Staging readiness corrections:** Sharp decoding now rejects truncated/malformed media, GCS promotion verifies exact generation/content type and rolls back on cleanup failure, delivery verifies approved metadata, profile deletion clears profile references and Pub/Sub unavailable messages fail closed. 7 readiness suites / 55 tests pass.
- **Workflow correction verification:** Staging runtime workflow, Compose and four workflow YAML files parse locally. The focused contract test verifies the diagnostic-only deployer call has no image inputs, grants the reusable workflow's required `contents: read`/`id-token: write` permissions, cannot enter the deployment job, and preserves required image inputs for normal deployment. It also verifies the normal caller passes all three immutable digests.
- **Build correction:** Added the direct `app/not-found.tsx` route; API/Web lint and the Web build now complete.

### Consolidated ST-11 external deployment authorization package (2027-01-02)

- Live Cloud Run inventory is empty: no Scanner, API or Web service exists.
- Artifact Registry repository `folktuk-staging` exists, but no image
  inventory or immutable digest is live-verified.
- Live runtime identities:
  - API `folktuk-staging-api-runtime@project-b34c4fa4-3cc5-4cf6-95b.iam.gserviceaccount.com`
  - Web `folktuk-staging-web-runtime@project-b34c4fa4-3cc5-4cf6-95b.iam.gserviceaccount.com`
  - Scanner `folktuk-staging-scanner@project-b34c4fa4-3cc5-4cf6-95b.iam.gserviceaccount.com`
- Live deployer identity:
  `folktuk-staging-deployer@project-b34c4fa4-3cc5-4cf6-95b.iam.gserviceaccount.com`
- Live GCS buckets: `folktuk-staging-media-quarantine` and
  `folktuk-staging-media-approved`.
- Live Pub/Sub: finalize/dead-letter topics and processing/dead-letter-review
  subscriptions are provisioned.
- Live secrets: database URL, JWT, MFA active version and MFA keyring resource
  names exist. Secret values remain protected and unprinted.
- No Cloud Run domain mapping, resolved Staging hostname or live TLS
  certificate is evidenced.
- ST-10 migration is complete: run `53144822332` applied managed-media
  migration `20261219000000_add_managed_media_foundation`; read-only ledger
  verification found 34/34 applied.

External deployment approval must authorize, in sequence:

1. Publish or verify immutable Scanner, API and Web image digests.
2. Apply service-specific invoker/runtime IAM without broad project roles.
3. Deploy Scanner with the live scanner runtime identity, private IAM
   authentication, scale-to-zero and a 30-second timeout.
4. Deploy API with the live API runtime identity and exact Secret Manager
   references.
5. Deploy Web with the live Web runtime identity and
   `NEXT_PUBLIC_API_URL=https://api-staging.folktuk.com`.
6. Configure Cloud Run domain mappings and DNS/TXT records for
   `staging.folktuk.com` and `api-staging.folktuk.com`.
7. Verify TLS, CORS, cookies, GCS signed operations and Pub/Sub end-to-end
   processing/recovery.
8. Verify Scanner → API → Web candidate traffic in that order, then promote
   100 percent only after readiness and rollback evidence.
- **Phase 4 validation:** 15 focused API suites / 98 tests pass; full API suite 68 suites / 561 tests pass with 1 skipped; 8 media-upload Playwright journeys and 9 existing user journeys pass; API/Web lint/build and Prisma validation pass; `git diff --check` passes. GitHub-hosted run `51361404807` completed container-level scanner verification; live GCP/Pub/Sub/ClamAV deployment and operational verification remains unavailable.

### Definitive first-release release-readiness checklist

| Area | Current status | Close condition |
|---|---|---|
| Canonical implementation and reconciliation | Complete | Canonical checkpoint and handover evidence are retained |
| API all-spec TypeScript/lint/build | Pass for repository state | Full check and supported lint/build remain green |
| Prisma schema | Pass | Schema validates; no media migration is inferred or applied |
| Web lint/build | Pass for repository state | Production build passes |
| Profile text/links | Implemented | Existing profile and privacy behavior remains verified |
| Profile picture/banner uploads | Frontend and local contracts implemented; live provider verification pending | Mocked upload/publish/removal journeys pass; GCS, quarantine, scan and live delivery remain unverified |
| External profile image URL fields | API/frontend editing removed; legacy stored values preserved | Migration/clearance remains separately authorized; no database value was changed |
| Post-image uploads | Frontend and local contracts implemented; live provider verification pending | Mocked community-post image journey passes; preserve text/link behavior and live GCS/Pub/Sub/ClamAV verification remains |
| Community-image uploads | Frontend and local contracts implemented; live provider verification pending | Mocked community image journey passes; preserve existing community text, links and URL fields |
| Managed media infrastructure | Required; implementation pending | GCS/PubSub/CloudRun/ClamAV/provisioning and live end-to-end verification |
| Combined Staging media budget | Approved planning ceiling: USD $20/month | 50/80/100 percent alerts and budget controls configured before provisioned spend |
| Guarded Neon Test integration | Outstanding external gate | Separate exact-target authorization and traceable green scope |
| Live privacy/profile persistence | Outstanding external gate | Separate guarded fixture and pinned-Target authorization |
| Migration applied-status verification | Complete for the approved ST-10 `main` batch: 33/33 applied | The worktree-only managed-media migration is not on `main` or applied; publish and obtain separate Staging authorization before applying it |
| Staging data isolation | Open: aggregate check found populated user/profile/content tables; sanitization/provenance not established | Provide approved sanitization evidence or owner classification before application traffic |
| Staging/Production API URLs | Outstanding external gate | Exact HTTPS origins, CORS/cookie behavior and trusted proxy evidence |
| Secrets and provider delivery | Outstanding external gate | Protected environment configuration and live provider evidence |
| Monitoring and recovery | Outstanding external gate | Live scanner, Pub/Sub, GCS, backup and operator evidence |
| Deployment | Not authorized | ST-10 `main` migrations are applied; no application deployment is authorized |
| Production release recommendation | **Not ready** | Aggregate-only Staging check cannot establish sanitization of production-parent data; managed-media migration, deployment and external operational evidence remain incomplete |

## 2026-12-18 final consolidation acceptance review

- **Acceptance state:** Canonical HEAD remains `db7fc51d51939bcfb4c33a36ed420bf50f02c214` at the `reconciliation/represent-current-workspace` branch; zero staged entries remain. Canonical status contains **93 status entries**: 72 tracked modified files and 21 untracked files/directories. This matches the reconciled state reported by the immediately preceding reconciliation pass.
- **Dirty-entry classification:** 69 entries are authorized API implementation/specification reconciliation work, 3 are canonical project documentation/handover changes, and 21 are authorized untracked implementation, test, fixture, rehearsal, or staging-origin support files. No generated build artifact, discarded temporary file, or unresolved in-scope change was found. No pre-existing unrelated dirty file was identified as disposable; all existing work was preserved.
- **Tracked implementation classification:** The tracked 69 entries comprise API source/spec/configuration, Web source/E2E, and documentation. The API and Web changes are connected to the reconciled identity, MFA, privacy, post-access, search, community, realtime and TypeScript work. The 3 documentation entries are [COMPONENT_2_AUTHENTICATION_COMPLETION.md](../COMPONENT_2_AUTHENTICATION_COMPLETION.md), [COMPONENT_6_ACCOUNT_SECURITY.md](../COMPONENT_6_ACCOUNT_SECURITY.md), and [PROJECT_DECISIONS_REGISTER.md](./PROJECT_DECISIONS_REGISTER.md).
- **Untracked classification:** The 21 untracked entries are source-only reconciliation or implementation artifacts already identified in the worktree accounting: MFA DTO/crypto/TOTP/refresh helpers, MFA/post-access source and tests, public-profile DTO, realtime socket, database test guard typing, Profile Settings UI folder, rehearsal Compose/tooling, staging-origin validators, and the source `apps/web/app/settings/` folder. They were not discarded or silently excluded.
- **Source reconciliation acceptance:** The staging-integration, staging-baseline, WebSocket-review and PostgreSQL-publication worktrees remain intact at `51561a658e9b82c27b55bff7b6eb5229a346a617`, `3efb5ec91dfb6b396b266b546326759d87b0ab8ea`, `ed78f398e348750b4a3793cf796c6a190d934ddc`, and `277fa8490a967239343ea3a3b11780a698dcee2e`. The hash matrix and focused diffs establish that source-only files not already equal are older variants or excluded deployment/key-ring variants. The four proposed migration copies are semantically identical after CRLF/LF normalization.
- **Preservation acceptance:** The preservation manifest SHA-256 remains `b4ff0c79876af2044d694d74fa9ee6e8008963a661ba4a743c8366978844dd67`. The snapshot and manifest were not modified.

### Acceptance verification evidence

- **API all-spec TypeScript:** Fresh rerun: **0 diagnostics, exit 0**.
- **Affected API suites:** Fresh rerun: **15 suites / 168 tests passed**.
- **API lint:** Passed.
- **API production build:** Passed.
- **Prisma schema validation:** Passed.
- **Web lint:** Passed.
- **Web production build:** Passed.
- **Exact local browser journeys:** **19/19 passed** for Profile Privacy and Account Security specs.
- **Guarded live browser boundary:** The live-profile spec was not accepted as passing evidence because `LIVE_E2E_FIXTURES` was not supplied. The live test is intentionally fail-closed and requires separate guarded fixtures; it was excluded from the 19/19 local rerun.
- **Whitespace:** `git diff --check` passed.

### Functional gap assessment

- Identity, MFA, recovery, lifecycle and session behavior remain covered by the reconciled source and focused unit/spec evidence. Guarded database behavior remains separately unverified.
- Reciprocal follow authorization is implemented for `CONNECTIONS` profiles and posts using the same mutual-follow predicate across profile, feed, direct-post, community, search, reaction and notification surfaces.
- Post search and community feed use canonical public/owner/reciprocal author conditions, direct lookup applies publication, author and private-community membership checks, and search excludes private communities.
- Restricted author identities are redacted in post response serialization for private-community views.
- Public community browsing/search remains visibility-limited in the canonical community/search implementations.
- No in-scope functional defect, missing implementation, or unresolved reconciliation gap was found during this acceptance pass.

### Remaining external release blockers

- Guarded Neon Test integration and live privacy persistence remain not run.
- Migration applied status and live provider delivery remain unverified.
- Staging/Production secrets, API URL verification, deployment, monitoring, alerting and recovery rehearsal remain external prerequisites.
- No database, migration, cloud, provider, workflow or deployment action was performed during acceptance.
- **Conclusion:** Final source consolidation and acceptance review is complete for repository-local implementation and automated validation. Existing source worktrees and dirty canonical work are preserved.

## 2026-12-20 media scanner and deployment verification handover

- **Scanner boundary:** The API now sends only processed image bytes to the
  scanner. The HTTP service accepts the full approved 10 MiB decoded image after
  Base64 encoding, bounds request size and concurrent scans, uses independent
  private temporary paths, and removes scan files after completion, scanner
  failure or client cancellation. Response codes are fixed and do not expose
  paths or ClamAV diagnostics.
- **Readiness and fail-closed behavior:** Startup requires a successful
  signature update, installed main signatures and a fresh daily database.
  Periodic update failures keep health unready until a later update succeeds.
  Health requires fresh signatures and a responsive daemon. The API adapter
  validates exact result/status pairings and requires daemon readiness for its
  health check.
- **Deployment workflow at this verification point:** Scanner, API and Web
  revisions were deployed with tagged candidate URLs and readiness probes, but
  cross-service automatic rollback was still a gap. The later
  **Staging deployment rollback and recovery hardening** section below records
  the repository implementation that closes this gap; live Cloud Run behavior
  and recovery rehearsal remain unverified.
- **Provider-independence record:** The architecture now includes an evidence-
  based replacement matrix for object storage, events, hosting, secrets,
  malware scanning and FolkTuk-owned Sharp processing. Managed GCP services
  remain the first-release direction; self-management is not assumed to be
  cheaper and requires measured total-cost and operations evidence.
- **Focused evidence:** API lint/type-check and build passed. All API media
  suites passed: 12 suites / 82 tests. Scanner JavaScript and shell syntax
  passed; all four Staging workflow YAML files parsed. GitHub-hosted run
  `51361404807` completed actual Docker build and clean/EICAR, malformed,
  stale-signature, daemon-unavailable, missing-signature and startup-failure
  checks. Live Cloud Run, ingress/IAM, resource/cost and operational evidence
  remain pending. Workflow tests are local/static and do not prove live WIF,
  IAM or Cloud Run behavior.
- **Approval and operation boundary:** ST-04 remains approved and ST-05 remains
  pending. The $20/month Staging planning ceiling and all four media categories
  are unchanged. No GCP provisioning, billing, IAM/WIF, secret, deployment,
  database or migration operation occurred. No changes were staged, committed
  or pushed.

## Staging deployment rollback and recovery hardening

- **Workflow behavior:** The deployer now captures and validates the Scanner,
  API and Web primary traffic allocations before candidate deployment. All
  tagged no-traffic candidates must pass readiness before the existing
  Scanner-then-API-then-Web promotion sequence begins.
- **Recovery behavior:** A promotion attempt is tracked before the Cloud Run
  update command. On failure, the helper restores every attempted service in
  reverse order, including the service whose update may have applied despite a
  failed command. The workflow then retries and verifies all three captured
  allocations in an `always()` recovery step. Split percentages are restored
  exactly; each service receives an independent result, and partial/failed
  recovery keeps the workflow failed with an explicit report. No revision is
  deleted. Staging deployer jobs are serialized.
- **Automated evidence:** Offline Node simulations cover baseline capture and
  invalid state, every promotion stage, per-service and multiple restoration
  failures, split allocations, original-error preservation, candidate-free
  restoration targets, workflow-level retry and final candidate verification.
  The tests use injected fake operations and do not invoke Google Cloud.
- **Verification:** Recovery simulations passed 8/8; the targeted API Staging
  workflow configuration suite passed 13/13. API TypeScript lint passed, all
  four Staging workflow YAML files parsed, every inline Bash step passed
  `bash -n`, and both recovery JavaScript files passed `node --check`.
- **Release boundary:** Repository implementation and simulation do not prove
  live Cloud Run behavior or a live recovery rehearsal. A forced runner
  termination before the `always()` recovery step can execute still requires
  operator inspection. No GCP, IAM/WIF, billing, secret, deployment, database,
  migration, commit or push operation occurred in this task.

## 2026-12-27 Staging demo-data cleanup preparation (owner task label ST-09)

- **Task-label reconciliation:** The existing Staging approval register uses
  ST-09 for the completed disposable PostgreSQL migration rehearsal. The owner
  uses ST-09 for this separate demo-cleanup task. This entry records the
  owner-labeled cleanup work and does not change the existing ST-09 rehearsal
  or ST-10 migration status. The previously accepted PITR-only mode was scoped
  to the ST-10 migration and does not approve or establish recovery for cleanup.
- **Owner classification:** The owner confirmed that all three accounts and
  their associated Staging content are demo data and in scope for removal. This
  supersedes the 2026-12-26 pending-classification wording and the tentative
  account-preservation assumption. No account is to be retained.
- **Read-only scope evidence:** On the repository-guarded Staging endpoint, a
  read-only transaction verified `neondb` and `transaction_read_only=on`.
  Current counts and relationships match the confirmed scope: 3 users,
  3 profiles, 4 posts, 3 comments, 1 community and 1 membership. The FK scan
  also found 3 dependent post likes, no unexpected external authors/members,
  no legal holds, and no account audit/recovery references. The Staging
  `MediaAsset` table is absent; external object storage was not inspected.
  Identifiers were read to establish the exact target set; names, emails,
  credentials, hashes and post/comment contents were not queried.
- **Database blast radius:** A separate guarded, read-only Staging catalog
  check confirmed `neondb` and `postgres` are both connectable databases on the
  branch; only the `neondb` database identity was queried. Neon restore applies
  to the whole branch, so both databases and their schemas/data are in scope,
  and connections are interrupted during restore.
- **Recovery capability and limits:** Neon branch-expiration documentation
  says children cannot be created from an expiring branch. This directly
  explains why **Create child branch** was disabled on the temporary target,
  which expires Jan 25, 2027, 8:48 AM GMT+1; the project has five of ten Free
  plan branches, so quota is not the likely cause. Neon documents creating
  children from any existing branch and its Restore API accepts another
  branch's `source_branch_id`; this is documented support, not a completed
  project rehearsal. The Console source selector showed only the parent.
  Detailed option comparison and the exact next authorization gate are in
  [STAGING_OPERATIONAL_RECOVERY_PLAN.md](STAGING_OPERATIONAL_RECOVERY_PLAN.md).
- **Plan and cost preflight (2026-12-27):** Neon Console identified the project
  plan as Free and showed four project branches before rehearsal. After
  creating the target branch, the count is five. Project usage evidence
  showed approximately 2.1 CU-hours, 110.9 MB storage and 0 GB history for the
  current period; public Free-plan limits are 10 branches, 100 CU-hours and
  1 GB storage. The proposed two temporary branches plus a possible
  restore-preservation branch would remain below the branch quota if the
  current count is unchanged. No paid spend is expected while usage remains
  within the included limits, but usage is delayed and an exact operation cost
  was not established. The Console identified the account as an organization
  admin. Branch names, ancestry and name collisions were subsequently checked
  read-only; effective create/restore permissions were not exercised.
- **Read-only preflight resumed (2026-12-27, owner direction):** From the
  project row-actions menu, project Settings and the in-app Branches link
  opened the branch list. It showed four branches: `folktuk production`,
  archived `Folktuk development`, `Folktuk staging`, and archived
  `Test folktuk`. Staging `br-gentle-heart-zaxgxkkr` is a child of
  `folktuk production` (`br-hidden-wind-za492twl`); this was read from Staging
  branch metadata without opening the Production branch. The proposed names
  `st09-recovery-target-20261227` and `st09-recovery-source-20261227` were not
  present in the listed branches. The project UI showed the Create child
  branch control and Staging's Restore control enabled, but neither was
  invoked; this does not independently prove server-side operation permission.
- **Staging restore-page check (2026-12-27):** The branch-specific
  Backup & Restore page reconfirmed six-hour PITR, with earliest restore time
  Dec 27, 2026, 2:44:44 AM GMT+1 at inspection. It reported no snapshots and
  no schedule; snapshots are available only for root branches. Its source
  selector showed `folktuk production`, and no restore control was activated.
  Official API documentation supports cross-branch restore, but this project
  has not exercised that operation.
- **Rehearsal stopped on failed child-creation check (2026-12-27):** With
  renewed owner authorization, Neon created `st09-recovery-target-20261227`
  (`br-rough-mode-za3giia7`) as a child of Staging
  `br-gentle-heart-zaxgxkkr`. The target is set to auto-expire Jan 25, 2027,
  8:48 AM GMT+1, within the documented 30-day backup-retention limit. The
  target overview showed **Create child branch** disabled. In accordance with
  the stop condition, no child source was created, no synthetic database
  marker was written, and no restore was attempted. The target was preserved;
  its Console usage showed 0 CU-hours and 0 kB storage/history at inspection,
  and the project branch count was five. No paid spend was observed.
- **Navigation boundary:** The first attempt still unexpectedly opened the
  default `folktuk production` overview (`br-hidden-wind-za492twl`), and the
  project Settings page showed default-branch metadata while reaching the
  in-app branch list. These were metadata-only views under the owner's renewed
  read-only preflight direction. No Production database connection, query,
  write, restore, or resource change occurred. Only the single authorized
  disposable target branch was created; no child source branch was created.
- Console-created branches default to one-day expiration; API/CLI branches do
  not expire unless configured, and branch expiration permanently deletes the
  branch. The GCP ST-08 planning ceiling is not Neon billing authorization.
  Extending the history window is project-wide, not Staging-only.
- **External media:** The managed-media readiness record reports the quarantine
  and approved GCS buckets provisioned, with a seven-day quarantine lifecycle.
  This is existing evidence, not a new GCS inventory or settings check. Neon
  database restore does not restore GCS objects. The live Staging database has
  no `MediaAsset` table; its managed-media migration remains unapplied, so
  object ownership/state cannot currently be reconciled from that database.
  The current account finalizer does not invoke the media service or delete GCS
  objects; the managed-media plan describes intended lifecycle behavior, not a
  live-verified account-deletion integration. No objects were listed,
  downloaded, or changed.
- **Readiness decision:** **NOT READY pending an authorized rehearsal.** The
  disabled child-creation control is explained by the target's expiration
  configuration, and Neon documents the nested-branch and cross-branch API
  capabilities. No child source, marker write or restore has occurred, so
  recovery is not demonstrated and cleanup remains pending. The target
  `st09-recovery-target-20261227` (`br-rough-mode-za3giia7`), parent
  `br-gentle-heart-zaxgxkkr`, database `neondb`, remains retained with its
  Jan 25, 2027 expiry. See the canonical recovery plan for the recommended
  rehearsal and required approval.
- **Preparation boundary:** No transaction procedure was executed; no database
  write, restore, snapshot, deployment or traffic change occurred. The one
  authorized temporary target branch was created and retained as described
  above. Production branch/project metadata was viewed as described above, but
  no Production database was connected to or queried. Demo cleanup still
  requires separate written authorization after recovery readiness and the
  exact target/dependency checks are reviewed.
- **Lifecycle constraint:** The existing account finalizer requires an elapsed
  deletion schedule, checks legal holds and writes a lifecycle audit event.
  The normal request/finalization flow also sends scheduled and completion
  notices.
  Immediate demo cleanup must not silently bypass the normal grace/retention
  behavior; an authorized transaction must preserve required audit evidence and
  explicitly define the approved path and its notification side effects.
- **Next approval gate:** Obtain explicit approval for the bounded API
  rehearsal, including clearing expiry on the exact temporary target, creating
  one child source, writing one synthetic marker in target `neondb`, restoring
  only that target with a named preservation branch, read-only verification,
  and deleting only the exact rehearsal branches after success. On failure,
  preserve branches and stop. Demo cleanup and any GCS inventory still require
  separate authorization.

## 2026-12-28 Authorized Neon recovery-rehearsal attempt

- **Authorization:** The owner explicitly authorized the bounded child-source
  rehearsal against the named temporary target, with a requirement to preserve
  all branches and stop if any step fails.
- **Verified and changed:** Signed-in Neon Console confirmed project
  `divine-sun-22909949`, target `br-rough-mode-za3giia7`
  (`st09-recovery-target-20261227`), Staging parent
  `br-gentle-heart-zaxgxkkr`, Free plan, and five branches. Target usage was
  0.02 CU-hours and 34.8 MB storage at inspection. Expiry was removed from
  this target only. The named child source was created as
  `br-sweet-water-zazsgvy0`; its Console flow created one compute endpoint
  despite the approved plan's no-compute requirement. It is set to expire
  Dec 29, 2026, 9:10:40 AM GMT+1. Project branch count is now six.
- **Initial stop:** The no-compute requirement was not met. At that point, no
  database connection or write, marker, restore, or branch deletion had
  occurred. The owner subsequently approved continuing with the existing
  compute endpoint, without changing the Free plan or other endpoints.
- The ST-09 disposable PostgreSQL migration rehearsal remains separately
  complete per its approval register. Controlled Git worktree reconsolidation
  remains in progress and was not advanced in this task.

### Recovery rehearsal follow-up — restore access remains blocked

- The target SQL Editor was set to `neondb`; a read-only preflight returned
  `current_database() = neondb`, `transaction_read_only = off`, and no existing
  marker table. The approved marker table and one synthetic marker row were
  written only on target `br-rough-mode-za3giia7`. A read-only query confirmed
  one target marker. The source `br-sweet-water-zazsgvy0` was queried
  read-only in `neondb`; the marker table was absent there.
- The target Backup & Restore UI's source selector is disabled at
  `folktuk production`; no Restore control was activated. The documented
  cross-branch Restore API is needed, but this session has no `NEON_API_KEY`
  or `neonctl` client. No API call or restore was attempted.
- **Current status:** Recovery remains NOT READY. Both rehearsal branches are
  retained; target expiry is `Never`; source expires Dec 29, 2026, 9:10:40 AM
  GMT+1. No restore, branch deletion, demo cleanup, Staging database query,
  Production database access, or `postgres` contents access occurred.
- **Next gate:** Make an authorized Neon API credential available securely to
  the execution environment, not in chat. Then restore only the target from
  the named source with a unique preservation name, verify the marker is
  absent and original Staging unchanged, and delete only the rehearsal
  branches after successful evidence capture. If any operation fails, retain
  branches and stop.

### Read-only Neon API investigation follow-up (2026-12-29)

- Operator-provided output from the fixed read-only branches GET reported HTTP
  400 at approximately 11:56 CET and identifier `a71846667d2e0b70-AMS`.
  Content type, error fields, and branch array were unavailable. The diagnostic
  did not identify which header supplied the identifier; its format resembles
  a Cloudflare Ray ID, but neither its source nor a Neon request ID is
  confirmed. The response establishes an HTTP rejection, not a network/TLS
  failure or its underlying cause.
- Local checks found no process-scoped `NEON_API_KEY` and no installed
  `neonctl`; no Neon request was made during this investigation. A separate
  one-request read-only script,
  `%TEMP%\folktuk-neon-api-readonly-investigation.ps1`, is prepared but has not
  been run. Official CLI documentation supports
  `neon branches list --project-id divine-sun-22909949 --output json` and
  environment-based API-key authentication; no CLI installation occurred.
- Current existence, parent, state, and expiry for the three relevant branches
  remain unverified. The source's recorded expiry was Dec 29, 2026 at 9:10:40
  AM GMT+1 and has passed; do not infer that it remains available. Recovery
  and demo cleanup remain NOT READY/pending. Next gate is a successful
  read-only branch-list response followed by verification of current branch
  metadata. Do not restore or change branch state until separately authorized.

### Neon Console branch metadata check (2026-12-29)

- Owner signed in to the Neon Console; read-only inspection showed **5
  branches** in project `divine-sun-22909949`. Staging
  `br-gentle-heart-zaxgxkkr` is listed with expiry `Never` and parent
  `folktuk production`. Recovery target `br-rough-mode-za3giia7` is listed
  with expiry `Never` and parent Staging.
- Recovery source `br-sweet-water-zazsgvy0` was not present in the displayed
  branch list. Its current existence and reason for absence are unverified;
  do not equate absence from this list with a confirmed deletion or expiry.
  The target overview displayed one database and one compute endpoint; the
  branch's explicit operational status was not shown.
- The target Backup & Restore view showed a six-hour history window sourced
  from `folktuk production`; no Restore or Preview action was used. No
  Production database or database contents were opened. No resource was
  modified. Recovery remains NOT READY and demo cleanup remains pending.
- The prior recovery authorization names the now-unlisted source. Do not
  recreate a source or perform recovery/cleanup under that authorization;
  resolve the API issue and obtain explicit authorization for any changed
  procedure.

### Staging demo-data cleanup readiness (2027-01-01)

- Repository assessment reconciled the historical aggregate evidence:
  3 users, 3 profiles, 4 posts, 3 comments, 1 community and 1 community
  membership. A read-only FK scan previously found 3 post likes, no unexpected
  external authors/members, no legal hold and no account
  audit/recovery reference. It did not expose row values and is not a live
  pre-cleanup snapshot.
- The owner has classified all three Staging accounts and associated
  community/content as demo data. No account identities or ownership values
  are to be inferred for cleanup; exact IDs must be reverified live after
  approval.
- The current Prisma schema verifies cascade behavior for profiles, posts,
  comments, reactions, memberships, sessions, MFA, recovery tokens, and
  media when the managed-media migration is present. Community deletion
  cascades memberships and community media and detaches posts. Post deletion
  cascades comments, likes/reactions and post media. Audit events and some
  recovery records detach or remain according to set-null/retention rules.
- The existing account finalizer is unsuitable as the bulk cleanup mechanism:
  it requires PENDING_DELETION, enforces the 30-day grace period, preserves
  legal holds and sends notices, but has no bulk community/media scope and
  does not invoke GCS cleanup. The normal finalizer must not be used merely to
  accelerate the demo cleanup without separate approval.
- The live Staging schema lacks MediaAsset in the recorded evidence, but the
  migration and code exist in the repository. A cleanup procedure must
  preflight both database metadata and exact GCS object ownership; it must not
  assume that absence of a table proves absence of objects or vice versa.
- Required database procedure: stop writes, verify exact allowlisted IDs and
  aggregates, lock and validate every dependent relation, abort on unexpected
  references, preserve configured audit/lifecycle records, delete scoped
  posts/comments/likes/memberships/community/media references, then delete
  profiles/security records and users in a transaction. GCS reconciliation is
  separate and must use exact object keys/generations with idempotent,
  auditable operations.
- Recovery remains unverified. The existing target
  `br-rough-mode-za3giia7` is not an independent backup and does not protect
  GCS. The previous source `br-sweet-water-zazsgvy0` is absent from current
  known evidence and its disposition is unverified. No independent database
  export or GCS manifest is evidenced.
- Readiness verdict: NOT READY. Blockers are a successful recovery/backup
  gate, live exact-scope verification, a separately approved cleanup
  transaction and audit policy, a tested environment-pinned implementation,
  and separately approved GCS inventory/deletion. No cleanup or live database
  operation was performed during this assessment.

### Staging demo-cleanup tooling implementation (2027-01-01)

- Added `scripts/staging-demo-cleanup.mjs` and
  `scripts/staging-demo-cleanup.test.mjs`. The tool defaults to dry-run,
  pins the approved Staging project/branch/pooled endpoint/database, accepts
  exact record-ID allowlists only and rejects non-Staging database variables.
- Database execution requires explicit owner authorization and exact scope.
  It verifies legal holds, external references and unexpected records inside
  one transaction, writes lifecycle audit evidence and reports before/after
  counts. Repeat execution is idempotent.
- GCS planning is separate and performs no object operation. Media cleanup
  remains blocked unless separate GCS evidence is supplied.
- Synthetic tests cover planning, exact scope, legal hold, external reference,
  rollback-before-delete, repeat execution and GCS planning. No live database
  or GCS operation was performed.

### Live Staging demo cleanup completion (2027-01-01)

- Live Staging cleanup completed for project `divine-sun-22909949`, branch
  `br-gentle-heart-zaxgxkkr`, database `neondb`.
- Before: 3 users, 3 profiles, 4 posts, 3 comments, 1 community,
  1 membership and 3 post likes. After: zero for every scoped aggregate.
- Exact deleted user IDs are
  `cmvwrybns0000ukwc66bcf7jp`,
  `cmvxg73z30000ncwcb4fypmo7`, and
  `cmvy41kju00007wwc8h1nt1b8`. Associated exact profile, post, comment,
  community, membership and like records were deleted by the same verified
  transaction.
- Two earlier execute attempts hit transaction timeout and were verified
  rolled back unchanged. The successful operation ID was
  `staging-demo-cleanup-1798804074077`, with started/completed lifecycle audit
  events.
- Read-only post-verification found no users, profiles, posts, comments,
  communities, memberships or likes and no active legal holds. Exact GCS
  profile/post/community prefixes contained zero objects. No GCS deletion was
  required.
- Production remained untouched. No branch, billing, IAM, secret or deployment
  change occurred. The unresolved recovery source is not a blocker for this
  completed Staging database cleanup.

### ST-11 repository remediation (2027-01-01)

- Repository-level ST-11 remediation was completed without publishing,
  merging or provisioning external resources.
- Pub/Sub duplicate delivery handling now tracks every delivery for an event
  ID and validates malformed event payloads. Targeted tests pass.
- Migration inventory/rehearsal verification now explicitly checks
  managed-media columns, indexes and foreign keys.
- PR #16 published the managed-media implementation to `main` at merge commit
  `275b7e8d2ae04e0e690c805237dccf2ae6242f4d`. Protected workflow run
  `53144822332` applied migration
  `20261219000000_add_managed_media_foundation` successfully.
- Read-only verification found 34/34 migrations applied, 0 rolled back,
  `MediaAsset` present and all managed-media indexes/foreign keys/enums present.
- Deployer and runtime workflows now validate the approved
  `staging.folktuk.com` web origin, `api-staging.folktuk.com` API origin and
  `folktuk.com` cookie site.
- API build, web build, Prisma validation, API lint, focused migration/PubSub
  tests, origin tests and workflow YAML parsing pass.
- Live GCP evidence confirms no Cloud Run services are deployed and no scanner
  service account or scanner runtime identity exists. DNS API/domain zones are
  not configured. This is a historical pre-provisioning snapshot and is
  superseded by the later ST-11 deployment evidence above.
- Live residual Staging evidence found no users, profiles, posts, comments,
  communities, memberships, engagements, sessions, MFA, recovery, export,
  verification or media records; only two lifecycle audit events remain.
- ST-11 external work remaining is IAM, DNS, scanner provisioning and deployment
  approval. Publication and the managed-media migration are complete.
