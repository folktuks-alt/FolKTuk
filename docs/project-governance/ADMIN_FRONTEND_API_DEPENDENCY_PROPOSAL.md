# FolkTuk Admin Frontend — First-Release Scope and API Dependency Proposal

**Status:** FINITE DEPENDENCY MAPPING — IMPLEMENTED WORKFLOWS RECONCILED; REMAINING DEPENDENCIES REQUIRE APPROVAL  
**Date:** 2026-11-26  
**Boundary:** Existing Components 1–6; no new component, role, or implied permission

## 1. Purpose and scope boundary

This proposal converts the user-approved Admin Frontend deliverable into a
finite first-controlled-release candidate scope. It is not itself an
authorization for proposed workflows, role assignments, API contracts,
database changes, migrations, Test execution, or deployments. Individually
authorized implementation status is reconciled below; unresolved candidate
work remains subject to explicit approval.

The interface must use existing roles and authorization behavior. Backend
guards remain authoritative; frontend route protection is only a usability
layer. No `PLATFORM_ADMINISTRATOR` role currently exists, and community
`ADMIN` is not platform administration.

## 2. Existing roles and exact current permissions

| Existing role | Current authorized actions |
|---|---|
| `INVESTIGATOR` | List the recovery queue; read role-shaped case details; assign a case; restrict an account in a recovery case; review case evidence. |
| `EVIDENCE_REVIEWER` | Read role-shaped case details and review case evidence. |
| `DECISION_MAKER` | Read role-shaped case details and decide a recovery case. |
| `APPEAL_REVIEWER` | Read role-shaped case details and decide an appeal. |
| `LEGAL_PRIVACY_OFFICER` | Apply/release an account legal hold for a known user ID and set a legal hold on a known recovery case. Current routes do not provide this role a case list or case-detail read. |
| `REVIEWER_ADMINISTRATOR` | Grant/revoke ordinary reviewer roles and request/approve reviewer-administrator grants/revocations, subject to existing two-person, no-self-change, expiry, and last-administrator rules. This role does not implicitly grant recovery-case permissions. |
| `PLATFORM_OWNER` | Dedicated platform-level authorization grant for the Admin Frontend foundation and future explicitly guarded platform operations. It does not grant reviewer, recovery, legal-hold, moderation, private-profile, private-message or impersonation capabilities by itself. |
| Community `ADMIN` | Community membership role only; no platform-administration permission is established by that role. |
| `PLATFORM_ADMINISTRATOR` | Not used. `PLATFORM_OWNER` is the dedicated authorized platform role. |

## 3. Proposed first-release classification

These are recommendations for owner review, not approved scope decisions.

### Mandatory candidate scope

1. **Secure admin entry and role-aware navigation.** Recognize only the
   authenticated user's active existing reviewer roles. Show no Admin content
   or actions to a user with no such role. Every operation must still be
   enforced by its existing backend guard.
2. **Minimal Admin Dashboard.** Provide a role-aware landing page and navigation
   to supported first-release workflows. The only operational queue summary
   proposed for this release is the Investigator recovery queue. Do not show
   global account, report, moderation, or audit counts.
3. **Investigator recovery-review workflow.** Provide the Investigator queue,
   case details, assignment/restriction, and evidence-review actions already
   authorized by the backend. Show only the role-shaped case fields returned
   by the API.
4. **Reviewer Administration.** Provide ordinary reviewer grant/revoke and
   two-person reviewer-administrator change workflows, including read-only
   lists needed to discover current grants and pending requests.
5. **Administrator's own account/session security.** Reuse the existing
   account-owner MFA, password, and session controls. This does not grant
   staff the ability to manage another person's credentials or sessions.

### Recommended deferral until a later release

- Cross-domain dashboard summaries for accounts, reports, moderation, and
  general audit activity. Their source APIs and authorization scope are not
  available. Deferral itself requires owner approval because the original
  Admin Frontend description mentions these summaries.

### Not sufficiently defined for approval

- **General user management:** The approved role authorized to search/view
  accounts and the exact permitted account actions/data fields are unspecified.
  Existing legal-hold and recovery restriction operations are narrowly scoped
  and do not establish a general user-management permission.
- **Reports and moderation:** No report model, queue, decision lifecycle,
  moderation action set, appeal rules, or existing role-to-action mapping was
  found. Community `ADMIN` and `REVIEWER_ADMINISTRATOR` must not be assumed to
  authorize platform moderation.
- **General audit-log browsing:** Audit writes exist, but no general read API
  or approved role/event visibility and redaction matrix exists.
- **Non-Investigator recovery work queues:** Existing roles have case-specific
  read/action permissions, but only Investigators have a queue endpoint.
  Queue membership, assignment rules, and case-existence visibility for
  Evidence Reviewers, Decision Makers, Appeal Reviewers, and Legal Privacy
  Officers need explicit approval. The Legal Privacy Officer currently has
  legal-hold write routes but no case-list or case-detail read.
- **Platform-wide administrator access:** No such role or permission exists.
  This proposal does not add one.

## 4. Mandatory workflow dependency-to-acceptance matrix

| Workflow and purpose | Existing role and exact actions | Existing API support | Missing dependencies | Security and audit requirements | Measurable acceptance criteria |
|---|---|---|---|---|---|
| **Admin entry and role-aware navigation:** prevent ordinary users from viewing Admin content and expose only supported role-specific routes. | Any current authenticated account may view its own role result; only users with active roles from the existing `RecoveryReviewerRole` enum receive corresponding Admin navigation. There is no umbrella admin role. | `JwtAuthGuard` validates the active session and policy state on protected routes. Each existing reviewer route has its own role guard. `GET /identity/me` returns user/profile data but no roles. | Candidate `GET /identity/me/reviewer-roles` contract below. The UI must fail closed if role discovery fails. | Return only the current user's role enum values. Never trust a client-supplied user ID or role. Backend operation guards remain mandatory. No role data in URL, browser storage, or logs. | Authenticated account with no active reviewer grants receives an empty role list and no Admin content/actions. Each active role sees only its approved navigation. Expired/invalid sessions follow existing auth behavior. Direct API calls by unauthorized roles are denied regardless of UI state. |
| **Minimal dashboard and Investigator queue:** present supported operational work without implying platform-wide metrics. | `INVESTIGATOR`: list cases, filter by existing case status, read permitted case details, and use only Investigator-authorized case actions described below. | `GET /identity/recovery-review/cases` preserves the existing Investigator array contract; `GET /identity/recovery-review/case-queue` provides bounded compound-cursor pagination ordered by `createdAt ASC, id ASC`. Queue access is audited. | No Investigator pagination dependency remains. No global overview endpoint exists. | Retain Investigator guard and the existing queue-access audit. Do not infer total counts from incomplete lists or display cross-domain summaries. | Status filters accept only existing enum values. With compound-cursor pagination, fixtures spanning multiple pages are fully traversed without duplicates or omissions. Non-Investigators cannot read queue data. Dashboard displays no unsupported global totals. |
| **Recovery case processing and case-specific security oversight:** investigate recovery cases and perform authorized case actions. | `INVESTIGATOR`: read case, assign, restrict, review evidence. `EVIDENCE_REVIEWER`: read its role-shaped case response and review evidence. `DECISION_MAKER`: read its role-shaped response and decide. `APPEAL_REVIEWER`: read its role-shaped response and decide appeals. `LEGAL_PRIVACY_OFFICER`: set a hold on a known case ID, but has no current list/detail read permission. | Existing routes: paginated `GET /identity/recovery-review/case-queue`; `GET /identity/recovery-review/cases/:caseId`; `POST .../:caseId/assign`; `POST .../:caseId/restrict`; `POST .../:caseId/evidence/:evidenceId/review`; `POST .../:caseId/decision`; `POST .../:caseId/appeals/:appealId/decision`; `PATCH .../:caseId/legal-hold`. The separate account legal-hold routes require a known user ID. Case details return role-shaped fields; Investigator/Decision Maker can receive limited authentication/verification history. | Role discovery is needed for navigation. Investigator queue pagination is implemented. A role-scoped queue or equivalent case-discovery contract and approved visibility rules are needed before the other roles can have complete UI workflows. Legal-hold context access needs a separate decision; no broader read permission is implied. | Keep every existing route guard and response projection. Do not render absent fields as if present or fetch other roles' data through alternate endpoints. Preserve existing audit records for queue access, case reads, decisions, evidence reviews, restrictions, and legal-hold actions. Never expose passwords, tokens, MFA secrets, or decrypted evidence beyond the existing role-shaped API response. | For each approved role, tests prove allowed actions succeed and disallowed direct API calls are denied. Case response fields match that role's approved projection. Each sensitive mutation produces the expected persisted audit record. Test every approved critical workflow end-to-end after separate Test-target authorization. |
| **Reviewer Administration:** manage reviewer assignments and administrator changes safely. | `REVIEWER_ADMINISTRATOR`: grant/revoke only ordinary roles (`INVESTIGATOR`, `DECISION_MAKER`, `EVIDENCE_REVIEWER`, `APPEAL_REVIEWER`, `LEGAL_PRIVACY_OFFICER`); request/approve `REVIEWER_ADMINISTRATOR` grant/revocation through the existing two-person process. No self-change, requester/recipient approval, or removal of the last administrator. | Existing two guarded list routes and four guarded mutation routes under `/identity/reviewer-administration`. DTO reasons are 12–96 characters and non-whitespace; requests expire after 24 hours. Successful changes are transactional with audit writes; failed audit persistence is surfaced. The `/admin/reviewers` UI now integrates both lists, filters, pagination, ordinary-role grant/revoke, administrator-change requests and eligible approval. | No additional backend dependency for the current Reviewer Administration interface. No general user search exists, so grant/revoke forms require a known user ID; separately approved reviewer activity or general user lookup remains out of scope. | Use `ReviewerAdministratorGuard` on every read/write. Preserve two-person rules, active-recipient checks, no self-change, expiry and last-admin protection. Keep actor, recipient, role/action, outcome, and reason audit behavior. List responses must not expose unrelated profile or credential data. | Active Reviewer Administrator can list/filter pages and perform the existing actions. Ordinary users and users without an active Reviewer Administrator grant are denied. Tests prove filters and pagination, role bounds, no cross-role data, no self-change, two distinct approvers, expiry, last-admin protection, and persisted success/failure audit outcomes. |
| **Administrator's own account/session security:** let an administrator secure their own account without creating privileged access to others' accounts. | Any authenticated user manages only their own account/session under the existing identity guard; no staff role grants cross-user password, MFA, or session access. | Existing `/identity` session, password, MFA status, step-up, enrollment, disable, backup-code regeneration, and logout endpoints. The functional `/admin/security` page reuses current-user profile data and the shared `MfaSettings` and `SecuritySettings` controls for account details, session management, password changes, MFA status and MFA disablement. | No separate Admin API is needed. The Admin page does not expose MFA enrollment or recovery-code regeneration because those existing responses contain provisioning secrets or one-time recovery codes, which the page is required not to display. No administrative impersonation or credential reset workflow. | Preserve fresh step-up, current-password/MFA proofs, session ownership, revocation, audit, and secret handling. Password/code inputs are masked; no credentials or authentication payloads are persisted in browser storage. | Admin can view their own account and MFA status, change their password, manage their sessions and disable MFA through the existing owner-only APIs. Cross-user session/security requests are rejected. Revoked/expired sessions lose access. No secrets appear in URLs, logs, persistent browser storage, or unrelated API responses. |

## 5. Candidate API contract specifications

These specifications are proposals only. They are not approved API contracts.

### 5.1 Current-user role discovery

- **Candidate route:** `GET /identity/me/reviewer-roles`
- **Authorization:** Existing `JwtAuthGuard`; resolve the subject from the authenticated request only. Apply its current active-session and policy-acceptance behavior.
- **Response:** `200 { "roles": RecoveryReviewerRole[] }`, containing only active, non-revoked roles for the caller. An authenticated user with no active reviewer grant receives `200 { "roles": [] }`.
- **Excluded fields:** No target-user parameter, user profile, email, grant reason, secrets, or invented capability/permission names. No `PLATFORM_ADMINISTRATOR`.
- **Denial:** Missing/invalid session follows current `JwtAuthGuard` denial behavior. Do not return role data for inactive, unverified, restricted, or policy-ineligible sessions. Role discovery is not authorization; every action still uses its existing server guard.
- **Caching:** Candidate response should be non-cacheable (`Cache-Control: no-store`) so revocations do not leave stale navigation state. The API guard remains authoritative even if a client holds stale UI state.
- **Focused tests:** unauthenticated denial; empty roles for authenticated ordinary user; exact inclusion of active roles; exclusion of revoked grants; no cross-user lookup; denied ineligible sessions; response contains only the role list; stale role UI cannot bypass operation guards.

### 5.2 Ordinary reviewer-grant listing

- **Candidate route:** `GET /identity/reviewer-administration/ordinary-grants`
- **Authorization:** `JwtAuthGuard` plus the existing `ReviewerAdministratorGuard`.
- **Query:** `status=ACTIVE|REVOKED|ALL` (default `ACTIVE`); optional `role` restricted to the five ordinary reviewer roles; `limit` integer 1–100 (default 50); optional opaque `cursor`.
- **Ordering/pagination:** Stable keyset order `grantedAt DESC, id DESC`; response is `{ "items": [...], "nextCursor": string | null }`. Do not return an unbounded total count. Invalid status/role/limit/cursor returns 400.
- **Item fields:** `recipientUserId`, `role`, `grantedById`, `grantedAt`, `revokedById`, and `revokedAt`. Do not return email, profile, credentials, or unrelated audit history. `REVIEWER_ADMINISTRATOR` is not a valid ordinary-role filter.
- **Denial:** No valid session returns 401 under the existing guard behavior; no active eligible Reviewer Administrator returns 403 and retains the guard's failure-audit behavior. Do not reveal whether a particular user or grant exists to a denied caller.
- **Read audit proposal:** Record successful list access in `RecoveryAuditEvent` with the actor, requested filter scope, an access event type, and success outcome. Exact event-type spelling is proposed for review, not fixed here.
- **Focused tests:** 401/403; active versus revoked filters; each ordinary role filter; rejection of `REVIEWER_ADMINISTRATOR`; page boundaries and stable no-duplicate/no-omission traversal; no profile/credential leakage; successful read audit; failure-audit persistence surfaced.

### 5.3 Reviewer-administrator change-request listing

- **Candidate route:** `GET /identity/reviewer-administration/administrator-change-requests`
- **Authorization:** `JwtAuthGuard` plus the existing `ReviewerAdministratorGuard`.
- **Query:** `status=PENDING|APPROVED|EXPIRED|CANCELLED` (default `PENDING`); optional `action=GRANT|REVOKE`; `limit` integer 1–100 (default 50); optional opaque `cursor`.
- **Ordering/pagination:** Stable keyset order `createdAt DESC, id DESC`; response is `{ "items": [...], "nextCursor": string | null }`; no unbounded total count. Invalid filters/limits/cursors return 400.
- **Item fields:** `id`, `recipientUserId`, `requesterUserId`, `approverUserId`, `action`, persisted `status`, `reason`, `createdAt`, `expiresAt`, and `resolvedAt`. Do not return user emails, profiles, credentials, or unrelated records. A persisted `PENDING` request past `expiresAt` remains server-authoritative and must not be approvable; listing must not silently mutate its status.
- **Denial:** Same 401/403 and Reviewer Administrator failure-audit behavior as the ordinary-grant list. The approval endpoint independently enforces the existing two-person, expiry, and last-administrator rules.
- **Read audit proposal:** Record successful list access in `RecoveryAuditEvent`, scoped to the actor and filters. Exact event-type spelling is proposed for review.
- **Focused tests:** 401/403; each status/action filter; pending-but-expired display without state mutation; stable pagination; no unrelated user data; successful read audit; approval still rejects requester/recipient, expired requests, and last-administrator removal.

### 5.4 Recovery queue pagination

- **Implemented route:** `GET /identity/recovery-review/case-queue`, preserving the current `GET /identity/recovery-review/cases` array contract.
- **Authorization:** Existing `JwtAuthGuard` plus `RecoveryReviewerGuard` requiring `INVESTIGATOR`; no role expansion.
- **Query/response:** Existing `status` enum filter, `limit` 1–100 (default 50), opaque cursor, and `{ "items": existing queue item shape[], "limit": number, "nextCursor": string | null }`.
- **Ordering:** Stable oldest-first order `createdAt ASC, id ASC`; default excludes `CLOSED`, preserving current behavior. No total count.
- **Denial/audit:** Existing queue-access denial and successful access audit semantics remain. Invalid query values and invalid/out-of-filter cursors return 400.
- **Focused verification:** recovery service, controller, DTO and reviewer-guard suites passed 50/50 focused tests, covering traversal, empty/final pages, bounds, invalid inputs, filters, ordering and Investigator role metadata.

This additive route is a candidate only. If the owner prefers another route or
pagination contract, settle that before implementation; do not silently change
the current response shape.

## 6. Dependency-to-workflow matrix

| Dependency | Workflows blocked or limited | Current state | Approval needed |
|---|---|---|---|
| Current-user role discovery | Admin entry, role-specific navigation, all Admin pages | Implemented as `GET /identity/me/reviewer-roles` and consumed by `AuthContext` and the role-aware Admin layout. | No role-discovery dependency remains for the implemented Admin routes. Backend operation guards remain authoritative. |
| Reviewer-grant and change-request lists | Reviewer Administration | Both guarded paginated read APIs and existing mutation routes are integrated by `/admin/reviewers`; the UI uses established response fields and filters. | No additional backend dependency remains for this interface. General user lookup and reviewer activity are separate, unapproved capabilities. |
| Complete Investigator queue pagination | Dashboard and Recovery Review | Implemented by `GET /identity/recovery-review/case-queue` with `limit` 1–100, default 50, existing status eligibility and `createdAt ASC, id ASC` traversal. The existing `/cases` array contract remains available. | No implementation dependency remains. Live browser/database verification is separate if required. |
| Non-Investigator recovery work queues | Evidence, decision, appeal, and legal-hold workflows | Actions/detail are guarded, but there is no corresponding role-specific queue; Legal Privacy Officer also lacks case detail read | Approve which cases each role may discover and the assignment/visibility rules, or explicitly defer those UI workflows. |
| User directory/status/actions | User Management | `/admin/users` implements only existing account legal-hold apply/release operations for a known user ID, gated to `LEGAL_PRIVACY_OFFICER`. There is still no general administrative user API. | Approve operation-by-operation which existing role may read/search/act and which minimal fields are visible; do not broaden legal-hold access. |
| Report/moderation lifecycle | Reports and Moderation | No report model, queue, actions, or role mapping | Approve report states, actions, appeal/retention rules, content projection, audit events, and mapping to existing roles. |
| Audit read access | Audit Logs and general security oversight | Audit writers exist; no general query route or visibility matrix | Approve event categories, existing roles allowed to read each, redaction, filters, pagination, and retention boundaries. |
| Cross-domain dashboard data | Account/moderation summaries | No authorized summary sources or API | Approve deferral or define source fields, role scope, and aggregation semantics. |

## 7. Smallest finite implementation sequence after approval

The sequence below records the original dependency-resolution order. The
implemented role-aware shell, Investigator queue, and Reviewer Administration
workflows are reconciled in sections 9–11; remaining candidate work still
requires explicit approval.

1. **Close scope decisions.** Approve the mandatory candidate set, explicitly
   defer or define the unresolved workflows, and set the role/visibility matrix
   using existing roles only.
2. **Freeze the contracts.** Approve role discovery, reviewer lists, and the
   Investigator queue pagination contract. Resolve non-Investigator queue
   visibility before including those workflows. No code changes in this step.
3. **Implement only approved backend dependencies.** Add the approved read
   routes in existing identity/recovery modules; retain current write routes,
   guards, persistence, and audit behavior. Add focused unit/controller tests.
   No schema or migration change is proposed by this document; if later source
   review shows one is required, stop for separate approval.
4. **Verify approved backend contracts.** Run targeted mocked tests first.
   Any guarded Test database integration requires separate explicit
   authorization for its exact target and test selection. Verify role denial,
   pagination, data minimization, audit persistence, and cleanup.
5. **Implement the approved frontend tranche.** Build the role-aware shell,
   minimal dashboard, approved recovery/reviewer workflows, and self-service
   security reuse. Do not render unresolved workflows as functional pages.
6. **Verify, document, and close.** Add role-specific browser/E2E cases,
   accessibility/responsive and error-state checks, security review, evidence
   reconciliation, and explicit outstanding-dependency records. Do not claim
   the full Admin Frontend is complete while any mandatory workflow remains
   blocked.

## 8. Decisions requiring owner approval

1. Approve, amend, or reject the mandatory first-release candidate scope and
   the proposed deferral of cross-domain dashboard summaries.
2. Decide whether user management, reports/moderation, and general audit-log
   browsing are deferred or required now. For any included workflow, specify
   which existing role may perform each operation and the allowed data/actions.
   Do not add a role or infer permission from community `ADMIN`.
3. Role discovery is implemented using the existing self-only contract;
   future contract changes require owner approval.
4. Reviewer list contracts and audit behavior are implemented and consumed by
   the Reviewer Administration frontend. Any extension requires owner approval.
5. Investigator queue pagination is implemented using the existing guarded
   additive route; future contract changes require owner approval.
6. Decide whether/how non-Investigator recovery roles receive case discovery,
   especially the Legal Privacy Officer's case-hold workflow. Existing
   permissions do not establish a queue/read permission.

**This proposal does not authorize implementation. Existing Reviewer
Administration and Investigator queue contracts have been implemented and
individually authorized; remaining candidate work, roles, schemas, migrations,
database operations and deployments still require their applicable explicit
approval.**

## 9. Finite ten-section dependency mapping

This section converts the proposal into a finite implementation dependency
register. It does not approve the missing contracts or create any role,
permission, API, schema or moderation workflow.

### 9.1 Reviewer Administrator implementation reconciliation

The M1-063/M1-064 implementation is already present and must not be
reclassified as missing work.

| Existing implementation | Confirmed behavior | Remaining limitation |
|---|---|---|
| `ReviewerAdministratorGuard` | Requires JWT plus an active, verified, unrestricted account with an active `REVIEWER_ADMINISTRATOR` grant. Ordinary reviewer grants and community `ADMIN` do not satisfy it. | Initial protected provisioning/emergency recovery remains an infrastructure procedure. Deployed authorization/production audit access is not repository implementation work. |
| `POST /identity/reviewer-administration/ordinary-grants` | Grants only the five ordinary reviewer roles. Requires 12–96-character reason, active/verified/unrestricted recipient and no self-grant. Success and failure state/audit behavior are implemented. | The ordinary-grant list API is now implemented; no general user search is provided. |
| `DELETE /identity/reviewer-administration/ordinary-grants/:recipientUserId/:role` | Revokes an active ordinary reviewer role, records actor/recipient/reason and rejects self-revoke. | No ordinary-grant history/list API. |
| `POST /identity/reviewer-administration/administrator-change-requests` | Creates 24-hour grant/revoke requests, rejects self-change, prevents duplicate pending requests and atomically transitions expired requests before replacement. | The change-request list API is now implemented; no standalone rejection/cancellation route is implemented. |
| `POST /identity/reviewer-administration/administrator-change-requests/:changeId/approve` | Requires a distinct eligible approver, rejects requester/recipient approval and replay, and protects the last active Reviewer Administrator from revocation. | The change-request list/detail API is implemented for listing; no standalone rejection/cancellation route is implemented. |
| `RecoveryReviewerGrant` and `ReviewerAdministratorChangeRequest` schema | Store active/revoked ordinary grants and two-person administrator changes. The pending partial unique index prevents duplicate pending recipient/action requests. | Migration source is reconciled and the migration is recorded/applied on the approved guarded Neon Test branch; production rollout remains a deployment gate. |
| Transactional audit and failure handling | Grant/revoke state and successful audit writes are transactional. Failure audits are created outside or around failed operations and failure-audit persistence errors are surfaced instead of silently ignored. Expired approval transitions and concurrent terminal-state outcomes are handled with serializable/transactional safeguards and tests. | Deployed audit access and production audit persistence remain external verification; no known implementation defect is established. |

The repository/unit/integration evidence for M1-063/M1-064 includes:
three focused unit suites / 17 tests plus the `reviewer-administrator.integration-spec.ts`
database consistency evidence. The migration source is
`20261123043000_add_reviewer_administrator_governance`; the approved Test
branch migration record is preserved separately from deployment. No repeated
test execution is required by this reconciliation.

| Section | Confirmed existing capabilities | Missing or incomplete dependency | Existing authorization boundary | Required backend work before the section is complete |
|---|---|---|---|---|
| **1. Admin Dashboard** | The Investigator queue is available; the Reviewer Administrator routes and account-security routes exist. Existing notifications and health endpoints can support narrow operational presentation. | No general summary contract and no approved role-to-dashboard-summary matrix. Global totals for users, verification, communities, content, reports or moderation are unavailable. Reviewer change requests have a guarded role-scoped list, not a global pending-work source. | Only role-shaped existing guards may expose each item. No umbrella administrator role exists. | Add only approved role-aware summary/list contracts. The first-release dashboard must not derive totals from capped lists or unauthorized cross-domain data. |
| **2. User Management** | `/admin/users` provides only the existing `LEGAL_PRIVACY_OFFICER` apply/release account legal-hold operations for a known user ID. Public/profile and self-profile routes retain their existing non-administrative privacy rules; account deactivation/deletion remains owner self-service. | No administrative user directory/search, hold-status read/list, account-status search, user verification-admin workflow, account activation/suspension/restoration contract, or general account-security overview contract. The page has no user-result pagination and does not display account details. | Legal-hold writes require `JwtAuthGuard + RecoveryReviewerGuard + LEGAL_PRIVACY_OFFICER`; other roles do not receive User Management navigation or route access. No existing role establishes general user-management authority. | General User Management remains blocked until the owner approves exact permissions, data fields and operations. Reuse only the existing guarded legal-hold writes; no role or account-action invention. |
| **3. Reviewer & Staff Management** | The `/admin/reviewers` interface integrates the ordinary-grant and administrator-change-request directories, filters, cursor pagination, ordinary grant/revoke, administrator-change requests and eligible approval. The four M1-063/M1-064 mutations and two directory APIs remain guard-protected. Grants, revokes, request expiry, distinct approvers, last-administrator protection and transactional audit behavior remain backend-enforced. | Remaining capabilities are reviewer activity and general user lookup; current forms require a known user ID. | `JwtAuthGuard + ReviewerAdministratorGuard` for all existing management routes. Ordinary role filters exclude `REVIEWER_ADMINISTRATOR`. Two-person, no-self-change, expiry and last-administrator rules remain mandatory. | Reuse the implemented directories and mutation routes; do not reimplement or broaden authorization. Any reviewer activity or user-lookup addition requires separate approval. |
| **4. Recovery & Account Security** | Investigator queue/detail, assignment, restriction and evidence routes; evidence/decision/appeal role-specific routes; case and account legal-hold routes; role-shaped case projections; existing audit writers. The Investigator queue now has bounded compound-cursor pagination. | No role-scoped queue exists for non-Investigator roles; Legal Privacy Officer has hold writes but no current case discovery; complete dashboard categories need approved queries. | `JwtAuthGuard + RecoveryReviewerGuard` with individual role requirements. A Reviewer Administrator does not gain recovery permissions. | Resolve and approve role-scoped discovery for each non-Investigator role before adding those workflows. Preserve existing case-detail projections and actions. |
| **5. Reports & Moderation** | Public posts, comments, profiles and communities exist, but there is no platform report/moderation implementation. | No report model, report submission/list/detail, assignment, moderation decision, appeal, dismissal/warning/removal/escalation, policy lifecycle or role mapping. | Existing community `ADMIN` is community-scoped only. Existing reviewer roles and `REVIEWER_ADMINISTRATOR` have no established platform-moderation authority. | Entire section is blocked pending an explicit platform moderation decision and new authorized contracts. Do not adapt community membership or reviewer roles into moderation permissions. |
| **6. Community Management** | Community directory/detail/list/join/leave routes and community/member models exist. Community creator and `CommunityMemberRole` distinction is represented. | No platform-administrator community status/search, cross-community moderation, membership-dispute, community-administrator review or cross-community audit contract. | Community routes use JWT or Optional JWT plus resource ownership/member behavior implemented by existing services. Community `ADMIN` is not platform administration. | Define no cross-community privilege without an approved existing-role mapping and explicit authorization. Reuse existing community read routes only where privacy and role rules permit. Add only separately approved platform operations. |
| **7. Audit Logs & Administrative Activity** | Audit models and writers exist for authentication, verification, lifecycle, recovery, MFA, exports and reviewer-administration operations. | No general audit-query route, approved actor/target/action/category/outcome visibility matrix, field-redaction contract or retention-aware pagination contract. | Current guards protect specific operational routes, not a general audit log. No role has an existing approved right to browse all audit categories. | Entire general audit browse section is blocked until event categories, allowed roles, projections/redaction, pagination and retention rules are approved. Reuse existing audit models and writers; do not expose raw records. |
| **8. Notifications & Alerts** | Authenticated notification list/read/read-all routes exist; recovery and security notification records exist; notification type and status models exist. | The notification surface is owner/account-oriented, not an established administrative task/approval source. No priority, escalation, acknowledgement or admin-alert contract exists. | `notifications` routes require JWT and operate on the authenticated recipient. Existing recovery notifications do not establish permission to view all administrative work. | Reuse owner-scoped notification routes only as approved personal notifications. Add an administrative task/alert contract only after an explicit role and data-source decision. |
| **9. System Monitoring** | Public privacy-safe `/health/live` and database-checked `/health/ready` routes exist. Docker uses the readiness endpoint. | No authorized service-health dashboard, background-job health, queue, realtime, integration, incident, deployment or maintenance contract. | Health routes do not establish access to infrastructure diagnostics. Operational diagnostics require an explicit approved role and privacy-safe backend projections. | Do not expose unrestricted logs or infrastructure metadata. Integrate only the approved public/authorized health and monitoring data contracts. External monitoring setup remains a separate deployment gate. |
| **10. My Account & Security** | Current-user identity/profile, password, MFA status/enrollment/disable/backup-code, step-up, sessions and logout routes are existing owner-only capabilities. | No additional backend dependency: the existing account-owner controls do not grant cross-user administration. | `JwtAuthGuard`; session ownership; step-up and policy/session checks where existing routes require them. | Reuse shared account components and API client only. Do not add staff impersonation or cross-user credential/session operations. |

## 10. Finite implementation dependencies

### 10.1 Minimum backend dependencies for the approved first-controlled-release candidate

1. **Role discovery is implemented and reused.**
   - `GET /identity/me/reviewer-roles` identifies only the current authenticated account's active roles.
   - Existing guard: `JwtAuthGuard`.
   - `AuthContext` and Admin route presentation fail closed; no role data is persisted in browser storage.

2. **Reviewer Administration contracts and frontend are implemented.**
   - `/admin/reviewers` integrates both existing guarded paginated directories,
     their status/role/action filters, and the existing ordinary grant/revoke,
     administrator-change request and approval mutations.
   - Existing guard: `JwtAuthGuard + ReviewerAdministratorGuard`.
   - Known-user lookup and reviewer activity remain unavailable; do not infer
     either from the Reviewer Administrator routes.

3. **Investigator queue pagination is implemented.**
   - The existing array route remains unchanged.
   - `GET /identity/recovery-review/case-queue` provides bounded cursor pagination.
   - Existing guard: `JwtAuthGuard + RecoveryReviewerGuard` requiring `INVESTIGATOR`.

4. **Reuse without new backend work.**
   - Existing recovery case detail and mutation routes.
   - Existing reviewer-administration mutation routes.
   - Existing `LEGAL_PRIVACY_OFFICER` known-ID account legal-hold apply/release routes, now consumed by `/admin/users`.
   - Existing self-service account/profile/MFA/password/session routes.
   - Existing notifications routes only where account-owner notification behavior is the approved requirement.

### 10.2 Explicitly blocked backend dependencies

The following are not ready for implementation:

- General user directory/search, hold-status read, status/verification/profile data, and account-action permissions/APIs. The known-ID Legal Privacy Officer legal-hold writes are implemented narrowly and do not resolve this dependency.
- Report/moderation model, lifecycle, queue, actions and role mapping.
- General audit-log read API and redaction/visibility matrix.
- Non-Investigator role-specific recovery discovery and Legal Privacy Officer case context.
- Platform-wide community management permissions and APIs.
- Cross-domain dashboard summary APIs.
- Administrative notification/alert and priority/acknowledgement APIs.
- Operational monitoring dashboard APIs beyond existing privacy-safe health routes.

These dependencies require explicit owner authorization and policy decisions.
They must not be approximated with client-side checks, community roles,
reviewer roles or direct database access.

## 11. Ordered implementation sequence

The following sequence is finite and preserves existing components and
authorization boundaries:

1. **Settle the first-release contract decision.** Approve or reject the candidate
   role discovery, reviewer-list, Investigator pagination and minimal
   role-aware dashboard scope. Explicitly defer the blocked sections.
2. **Implement approved role discovery first.** Establish the Admin entry
   fail-closed behavior and navigation gate without changing existing operation
   guards.
3. **Implement only approved reviewer read dependencies.** Add ordinary-grant
   and administrator-change-request listing with the existing
   `ReviewerAdministratorGuard`, stable pagination and data minimization.
4. **Reuse the implemented Investigator queue pagination.** Preserve the existing
   array route and integrate the additive paginated route.
5. **Backend and shared-shell prerequisites are implemented.** The guarded APIs,
   role discovery, shell, and Investigator queue are reused; this frontend task
   adds no backend or database changes.
6. **Implement role-aware pages on available contracts.** Investigator recovery
   and Reviewer Administration are implemented; other approved page work may
   proceed only within its available role and API boundaries.
7. **Verify critical workflows.** Cover role visibility, direct URL denial,
   expired/revoked sessions and roles, no-self-change, two-person approval,
   pagination and audit behavior at the layer under test. Live backend/database
   verification remains distinct from mocked browser evidence.
9. **Defer and record blocked sections.** Do not present User Management,
   Reports/Moderation, general Audit Logs, platform community operations or
   cross-domain monitoring as complete until their explicit dependencies are
   approved and implemented.
10. **Update governance and close against acceptance criteria.** Record
    implementation, verification, external gates and remaining deferrals.

The first implementation task after owner approval is role discovery, not a
general backend audit or a frontend-wide implementation. The first frontend
implementation task remains the shared shell only after role discovery is
available and approved.
