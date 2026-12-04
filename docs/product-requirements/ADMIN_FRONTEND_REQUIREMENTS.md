# FOLKTUK — ADMIN FRONTEND
## Complete Product Requirements and Feature Specification

**Project:** FolkTuk  
**Product:** Administrative Frontend  
**Delivery Target:** First Controlled Release  
**Architecture:** Existing FolkTuk Modular Monolith  
**Status:** AUTHORITATIVE ADMIN FRONTEND REQUIREMENTS BASELINE — PENDING FORMAL APPROVAL  
**Scope:** Frontend, required backend integration, authorization, security and testing  
**Component Boundary:** Existing Components 1–6. Do not create a new project component without explicit approval.

---

## Table of Contents

1. [Project Objective](#1-project-objective)
2. [Design and User Experience Requirements](#2-design-and-user-experience-requirements)
3. [Administrative Application Structure](#3-administrative-application-structure)
4. [Section One — Admin Dashboard](#4-section-one--admin-dashboard)
5. [Section Two — User Management](#5-section-two--user-management)
6. [Section Three — Reviewer & Staff Management](#6-section-three--reviewer--staff-management)
7. [Section Four — Recovery & Account Security](#7-section-four--recovery--account-security)
8. [Section Five — Reports & Moderation](#8-section-five--reports--moderation)
9. [Section Six — Community Management](#9-section-six--community-management)
10. [Section Seven — Audit Logs & Administrative Activity](#10-section-seven--audit-logs--administrative-activity)
11. [Section Eight — Notifications & Alerts](#11-section-eight--notifications--alerts)
12. [Section Nine — System Monitoring](#12-section-nine--system-monitoring)
13. [Section Ten — My Account & Security](#13-section-ten--my-account--security)
14. [Shared Administrative Features](#14-shared-administrative-features)
15. [Security and Authorization Requirements](#15-security-and-authorization-requirements)
16. [Backend API and Data Requirements](#16-backend-api-and-data-requirements)
17. [Technical Implementation Requirements](#17-technical-implementation-requirements)
18. [Testing and Acceptance Requirements](#18-testing-and-acceptance-requirements)
19. [Implementation and Delivery Sequence](#19-implementation-and-delivery-sequence)
20. [First Copilot Task — Requirements Mapping](#20-first-copilot-task--requirements-mapping)
21. [Definition of Completion](#21-definition-of-completion)

# 1. PROJECT OBJECTIVE

Design and implement a complete, professional, secure and responsive Admin Frontend for FolkTuk.

The Admin Frontend will provide authorized administrative personnel with a centralized interface to manage platform operations, users, reviewer assignments, account recovery, moderation, communities, administrative activities, notifications and system oversight.

The interface must be functional, not merely a dashboard mockup or collection of static pages.

All features must connect to properly authorized backend services and persistent data.

The absence of an existing API must not be treated as a reason to silently remove a required feature. Identify the missing backend capability and implement it within the existing architecture after the necessary authorization and contract decisions are approved.

Do not invent permissions, roles, workflows, or security exceptions.

# 2. DESIGN AND USER EXPERIENCE REQUIREMENTS

Create a consistent administrative interface with:

- Professional, clean and modern design.
- Consistent FolkTuk branding.
- Responsive desktop, tablet and mobile layouts.
- Collapsible sidebar navigation.
- Clear page titles, breadcrumbs and contextual actions.
- Search, filters, sorting and pagination.
- Reusable data tables and detail panels.
- Confirmation dialogs for sensitive operations.
- Clear loading, empty, success and error states.
- Accessible forms, controls and navigation.
- Consistent notification and alert presentation.
- Appropriate data masking and privacy protection.

The interface should prioritize operational clarity and ease of use rather than decorative complexity.

# 3. ADMINISTRATIVE APPLICATION STRUCTURE

Use the following main navigation structure.

1. Dashboard
2. User Management
3. Reviewer & Staff Management
4. Recovery & Account Security
5. Reports & Moderation
6. Community Management
7. Audit Logs & Activity
8. Notifications & Alerts
9. System Monitoring
10. My Account & Security

Each section must have its own clearly defined pages, features, permissions and backend dependencies.

---

# 4. SECTION ONE — ADMIN DASHBOARD

## Objective
Provide an operational overview of FolkTuk and identify activities requiring administrative attention.

## Features

### 4.1 Platform overview
- Total registered users.
- Active users.
- Suspended and restricted accounts.
- New registrations.
- Verified and unverified accounts.
- Community statistics.
- Content and engagement statistics where supported.

### 4.2 Operational overview
- Pending recovery cases.
- Pending reviewer-administration requests.
- Unresolved user reports.
- Pending moderation decisions.
- Outstanding appeals.
- Pending community-management actions.

### 4.3 Administrative activity
- Recent administrative actions.
- Recent account restrictions.
- Recent reviewer-role changes.
- Recent moderation decisions.
- Important security events.

### 4.4 Alerts and attention items
- Unresolved high-priority cases.
- Pending approvals.
- Expiring administrative requests.
- Important security alerts.
- Failed or incomplete administrative operations.

### 4.5 Quick actions
Provide shortcuts to frequently used authorized administrative operations.

## Requirements
- Dashboard figures must come from authorized backend summary contracts.
- Do not calculate global totals from incomplete or capped lists.
- Display only information the authenticated administrator is permitted to access.
- Support appropriate refresh and time-range filtering.

---

# 5. SECTION TWO — USER MANAGEMENT

## Objective
Provide authorized personnel with the tools to inspect and manage FolkTuk user accounts.

## Features

### 5.1 User directory
- Search users.
- Search by FID, Display Name and approved identifying fields.
- Filter by account status.
- Filter by email-verification status.
- Filter by registration date.
- Sort and paginate results.

### 5.2 User profile overview
Display approved administrative information, including:
- FID.
- Display Name.
- Account creation date.
- Account status.
- Email-verification status.
- Profile completion status.
- Relevant account-security status.
- Relevant community membership information.

Do not expose private legal-name information or other sensitive fields without an explicitly approved operational need and authorization.

### 5.3 Account management
Provide authorized workflows for:
- Account activation where supported.
- Account suspension.
- Account restriction.
- Account restoration.
- Account status review.
- Recording administrative reasons.
- Viewing previous account-management actions.

### 5.4 Account verification
- View email-verification status.
- Review verification-related account state.
- Identify accounts requiring authorized verification intervention.
- Maintain an auditable record of permitted administrative actions.

### 5.5 Account security overview
- Review relevant account-security events.
- Review account restrictions and legal holds.
- Identify relevant recovery cases.
- View authorized session/security information without exposing credentials or authentication secrets.

### 5.6 User management safeguards
- Require confirmation for sensitive operations.
- Require an appropriate reason for consequential account actions.
- Enforce role-specific permissions on the backend.
- Record actor, target, action, reason, time and outcome.
- Prevent unauthorized self-targeting where policy requires it.

---

# 6. SECTION THREE — REVIEWER & STAFF MANAGEMENT

## Objective
Manage the assignment and oversight of authorized FolkTuk reviewer personnel.

## Features

### 6.1 Reviewer directory
- List reviewers.
- Search by approved identifying fields.
- Filter by reviewer role.
- Filter active and revoked assignments.
- View reviewer assignment dates.
- View granting and revoking administrators.

### 6.2 Reviewer role management
Support the existing reviewer roles:

- INVESTIGATOR
- DECISION_MAKER
- EVIDENCE_REVIEWER
- APPEAL_REVIEWER
- LEGAL_PRIVACY_OFFICER
- REVIEWER_ADMINISTRATOR

### 6.3 Grant and revoke assignments
- Grant approved ordinary reviewer roles.
- Revoke existing assignments.
- Record the reason.
- Display assignment status.
- Display relevant assignment history.

### 6.4 Reviewer Administrator management
- Submit administrator grant requests.
- Submit administrator revocation requests.
- View pending requests.
- View approved, rejected, expired and cancelled requests.
- Approve eligible requests through the existing two-person process.

### 6.5 Reviewer oversight
- View relevant reviewer activity.
- Identify pending assignments and outstanding tasks.
- Review relevant administrative audit records.

### 6.6 Security requirements
Preserve existing:
- Two-person approval.
- No-self-change restrictions.
- Request expiry.
- Last-administrator protection.
- Server-side ReviewerAdministratorGuard.
- Audit and transaction requirements.

A Reviewer Administrator must not automatically gain recovery-case permissions.

Community ADMIN must not be treated as a platform administration role.

---

# 7. SECTION FOUR — RECOVERY & ACCOUNT SECURITY

## Objective
Provide a complete operational interface for authorized identity-recovery and account-security workflows.

## Features

### 7.1 Recovery dashboard
- Recovery case overview.
- Pending cases.
- Assigned cases.
- Cases requiring evidence review.
- Cases awaiting decisions.
- Cases awaiting appeal decisions.
- Cases with legal holds.

### 7.2 Recovery case queue
- View authorized cases.
- Search and filter cases.
- Filter by status and priority where supported.
- View assignment status.
- Paginate results.
- Identify cases requiring action.

### 7.3 Recovery case details
Display role-authorized information:
- Case reference.
- Case status.
- Relevant account identifier.
- Case history.
- Submitted evidence.
- Evidence review results.
- Assignment information.
- Decision history.
- Appeal information.
- Relevant authentication and verification history.
- Legal-hold information where authorized.

### 7.4 Investigation and assignment
- Assign cases.
- Review case details.
- Record investigation findings.
- Restrict accounts where specifically authorized.
- Review submitted evidence.

### 7.5 Evidence review
- View authorized evidence.
- Record evidence review outcomes.
- Record review reasons.
- Track evidence-review history.

### 7.6 Recovery decisions
- Submit authorized recovery decisions.
- Record decision reasons.
- Display decision status.
- Maintain decision history.

### 7.7 Appeals
- View authorized appeals.
- Review appeal evidence.
- Record appeal decisions.
- Track appeal outcomes.

### 7.8 Legal and privacy controls
- Apply and release authorized account legal holds.
- Apply and release authorized case legal holds.
- Record reasons and audit outcomes.
- Restrict access to legally protected information.

### 7.9 Role separation
Preserve existing role boundaries:
- Investigator.
- Evidence Reviewer.
- Decision Maker.
- Appeal Reviewer.
- Legal Privacy Officer.

Do not grant a role additional queue, case-read or action permissions merely because another role has them.

---

# 8. SECTION FIVE — REPORTS & MODERATION

## Objective
Provide the tools required to review user reports and enforce approved FolkTuk content and conduct policies.

## Features

### 8.1 Report management
- View submitted reports.
- Search and filter reports.
- View report category.
- View report status.
- View submission date.
- View reporter information where authorized.
- View reported content or account through privacy-controlled projections.

### 8.2 Report assignment
- Assign reports to authorized moderators.
- Reassign outstanding reports.
- Track assignment status.
- Identify overdue reports.

### 8.3 Content moderation
Support moderation workflows for applicable FolkTuk content:
- Posts.
- Comments.
- Profiles.
- Community content.
- Other supported user-generated content.

### 8.4 Moderation actions
Provide policy-approved actions such as:
- Dismiss report.
- Issue warning.
- Remove or restrict content.
- Escalate a report.
- Restrict an account where authorized.
- Record a moderation decision.

### 8.5 Appeals
- View moderation appeals.
- Review appeal submissions.
- Record appeal decisions.
- Preserve the original decision and appeal history.

### 8.6 Moderation safeguards
- Require reasons for consequential decisions.
- Prevent unauthorized content or account actions.
- Maintain audit history.
- Apply approved retention and privacy rules.
- Prevent conflicts of interest where policy requires.

No moderation authority is implied for community ADMIN or REVIEWER_ADMINISTRATOR.

---

# 9. SECTION SIX — COMMUNITY MANAGEMENT

## Objective
Provide authorized operational oversight of FolkTuk communities.

## Features

### 9.1 Community directory
- Search communities.
- View community names and identifiers.
- View community creation dates.
- View community status.
- View membership statistics where authorized.

### 9.2 Community details
- View approved community information.
- Review community policies.
- View authorized membership information.
- View community activity summaries.

### 9.3 Community administration
- Review community administrator assignments.
- View community management history.
- Review reported community activity.
- Manage community status where an approved platform policy and permission allow it.

### 9.4 Community membership issues
- Review reported membership disputes.
- Review authorized community-level restrictions.
- Track escalated issues.

### 9.5 Community safeguards
Keep community-level ADMIN permissions separate from platform-wide administration.

All cross-community administrative actions must have explicit authorization and audit requirements.

---

# 10. SECTION SEVEN — AUDIT LOGS & ADMINISTRATIVE ACTIVITY

## Objective
Provide an accountable and searchable record of sensitive administrative activity.

## Features

### 10.1 Audit log directory
- View authorized audit events.
- Search audit records.
- Filter by actor.
- Filter by target user or resource.
- Filter by action.
- Filter by event category.
- Filter by outcome.
- Filter by date range.

### 10.2 Audit record details
Display permitted fields:
- Event reference.
- Actor.
- Action.
- Target.
- Event category.
- Timestamp.
- Outcome.
- Reason where recorded.
- Relevant correlation reference.

### 10.3 Administrative activity history
- User-account administrative actions.
- Reviewer-role changes.
- Recovery decisions.
- Moderation decisions.
- Community administrative actions.
- Security-sensitive operations.

### 10.4 Security requirements
- Restrict audit visibility by approved role.
- Apply field-level redaction.
- Do not expose passwords, tokens, MFA secrets or other credentials.
- Use paginated server-side queries.
- Prevent alteration or deletion through the frontend.
- Respect approved retention policies.

---

# 11. SECTION EIGHT — NOTIFICATIONS & ALERTS

## Objective
Provide administrators with timely information about tasks, approvals and important platform events.

## Features

### 11.1 Administrative notifications
- Pending reviewer approvals.
- New recovery assignments.
- Evidence-review requests.
- Pending recovery decisions.
- Appeals requiring attention.
- New reports.
- Moderation escalations.
- Important account-security events.

### 11.2 Notification management
- View notifications.
- Filter by category.
- Mark as read.
- Open the related authorized record.
- View notification history where permitted.

### 11.3 Alert management
- Priority levels.
- Escalation indicators.
- Outstanding task indicators.
- Relevant timestamps.
- Appropriate alert acknowledgement.

---

# 12. SECTION NINE — SYSTEM MONITORING

## Objective
Provide authorized operational visibility into the health and performance of FolkTuk services.

## Features

### 12.1 Service health
- API availability.
- Database connectivity status.
- Background job health.
- Notification delivery health.
- Realtime service status.

### 12.2 Operational monitoring
- Recent service errors.
- Failed background jobs.
- Queue processing issues.
- Integration failures.
- Important operational warnings.

### 12.3 System events
- Service incidents.
- Deployment/version information where approved.
- Maintenance notices.
- Operational event history.

### 12.4 Security boundaries
- Do not expose infrastructure secrets.
- Do not expose database credentials.
- Do not expose unrestricted server logs.
- Restrict operational diagnostics to authorized personnel.
- Use approved monitoring services and backend projections.

---

# 13. SECTION TEN — MY ACCOUNT & SECURITY

## Objective
Allow administrators to manage their own accounts using the existing FolkTuk account-security architecture.

## Features

### 13.1 Personal account
- View own account information.
- View own FID and Display Name.
- Manage permitted personal profile settings.

### 13.2 Password security
- Change password.
- Complete required verification.
- Receive clear success and error feedback.

### 13.3 Multi-factor authentication
- View MFA status.
- Enroll in MFA.
- Verify enrollment.
- Disable MFA through the approved secure process.
- Regenerate backup codes where authorized.

### 13.4 Session management
- View active sessions.
- Revoke individual sessions.
- Revoke other sessions where supported.
- View session details permitted to the account owner.

### 13.5 Security requirements
- Reuse existing identity and account-security APIs.
- Preserve step-up verification.
- Use secure HttpOnly cookies where required.
- Keep access tokens out of persistent browser storage.
- Never allow an administrator to access another user's credentials through personal account controls.

---

# 14. SHARED ADMINISTRATIVE FEATURES

The following capabilities must be consistently available where relevant across the application:

## 14.1 Global search
Search only records the current administrator is authorized to discover.

## 14.2 Filtering and pagination
- Server-side pagination.
- Validated filters.
- Stable sorting.
- Clear result counts only where reliable.
- Search and filter persistence where appropriate.

## 14.3 Administrative action framework
- Consistent action dialogs.
- Confirmation for consequential actions.
- Mandatory reason fields where policy requires.
- Clear result reporting.
- Prevention of accidental duplicate submissions.

## 14.4 Activity history
Display relevant action history in user, recovery, reviewer, moderation and community detail views, subject to authorization.

## 14.5 Notifications
Provide consistent in-app notifications and alerts.

## 14.6 Error handling
- Clear user-facing messages.
- No sensitive backend details.
- Appropriate retry behavior.
- Consistent handling of expired sessions and denied permissions.

---

# 15. SECURITY AND AUTHORIZATION REQUIREMENTS

Security is mandatory across every section.

1. Existing backend guards remain the ultimate authorization authority.
2. Frontend navigation and action visibility must reflect the authenticated user's active approved roles.
3. No client-side role check may replace server-side authorization.
4. Do not create a PLATFORM_ADMINISTRATOR role without explicit approval.
5. Do not treat community ADMIN as platform administrator.
6. Do not infer permissions from a role name.
7. Protect against cross-user and cross-resource access.
8. Validate every administrative request on the server.
9. Require step-up verification for sensitive operations where the existing security policy requires it.
10. Maintain appropriate audit events for sensitive actions.
11. Protect private user information and sensitive authentication data.
12. Use secure session handling and token storage.
13. Apply rate limits to sensitive endpoints.
14. Prevent unauthorized direct URL access.
15. Ensure revoked roles and sessions lose their applicable access.
16. Preserve separation of duties and conflict-of-interest controls.

---

# 16. BACKEND API AND DATA REQUIREMENTS

Inspect the existing backend before designing new contracts.

For every feature, classify its backend dependency as:

- Existing and reusable.
- Existing but requiring extension.
- Missing and requiring implementation.
- Blocked pending an explicit authorization or policy decision.

Where a required API is missing:

1. Define its exact purpose.
2. Define authorized roles and permitted operations.
3. Define request and response contracts.
4. Define data-minimization and privacy requirements.
5. Define validation and denial behavior.
6. Define audit requirements.
7. Define unit, integration and frontend acceptance tests.
8. Implement within the existing modular monolith and established component boundaries after approval.

Do not duplicate existing APIs or create unnecessary services.

Do not assume that a schema change is unnecessary. Inspect existing persistence requirements and obtain separate approval before any schema or migration change if one is required.

---

# 17. TECHNICAL IMPLEMENTATION REQUIREMENTS

Use the established FolkTuk architecture:

- Next.js.
- React.
- TypeScript.
- Existing frontend design and component conventions.
- Existing NestJS backend.
- PostgreSQL.
- Prisma ORM.
- Existing authentication and authorization architecture.
- Existing API conventions.

Requirements:

- Reusable UI components.
- Modular page organization.
- Strong TypeScript types.
- Centralized API integration.
- Consistent error handling.
- No duplicated business logic in the frontend.
- No hardcoded production data.
- No fake operational statistics.
- No static placeholder workflows presented as completed features.
- No secrets or credentials in frontend code.

---

# 18. TESTING AND ACCEPTANCE REQUIREMENTS

Every section must have defined and verified acceptance criteria.

## Frontend tests
- Page rendering.
- Navigation.
- Role-specific visibility.
- Form validation.
- Search and filtering.
- Pagination.
- Loading and empty states.
- Error handling.
- Responsive behavior.
- Accessibility.

## Backend tests
- Authentication.
- Authorization.
- Role boundaries.
- Request validation.
- Data minimization.
- Cross-user access denial.
- Sensitive-operation safeguards.
- Audit persistence.

## Integration and end-to-end tests
- Complete critical administrative workflows.
- Correct backend/frontend integration.
- Unauthorized operation denial.
- Session expiry and revocation.
- Role revocation and navigation updates.
- Data persistence and consistency.
- Cleanup of test-created records.

Any database-backed Test execution requires explicit authorization for its exact target and test scope. Do not access Development, Staging or Production as part of ordinary implementation verification.

---

# 19. IMPLEMENTATION AND DELIVERY SEQUENCE

Execute in this order:

1. Inspect the existing Admin-related frontend and backend implementation.
2. Establish the complete Admin Frontend requirements baseline.
3. Map all features to existing APIs, roles and data models.
4. Identify missing backend contracts and unresolved authorization decisions.
5. Resolve and approve required contracts and permission policies.
6. Implement approved backend dependencies.
7. Verify backend contracts with approved tests.
8. Build the shared Admin Frontend shell and navigation.
9. Implement each approved administrative section.
10. Integrate each section with its backend contracts.
11. Complete security and authorization verification.
12. Complete frontend, integration and end-to-end testing.
13. Update project governance, handover and release-readiness records.
14. Produce a complete implementation and verification report.
15. Close the Admin Frontend deliverable against its acceptance criteria.

Do not create endless review cycles. Each task must have a finite scope, measurable acceptance criteria and a completion report.

---

# 20. FIRST COPILOT TASK — REQUIREMENTS MAPPING

Before implementation, perform one focused repository inspection.

Produce a requirements mapping table containing:

| Section | Feature | Existing frontend | Existing API | Existing role/authorization | Missing work | Acceptance criteria |
|---|---|---|---|---|---|---|

Cover all ten sections and their listed features.

Identify:
- Existing reusable components.
- Existing pages and routes.
- Existing backend endpoints.
- Existing authorization guards and roles.
- Existing database models.
- Missing APIs and data structures.
- Unresolved policy or permission decisions.
- Dependencies and implementation order.

Do not redesign or duplicate functionality that already exists.

Do not omit a required feature simply because its backend contract is missing.

**First task boundary:** Requirements mapping and implementation planning only. No code edits, role changes, API implementation, database operations, migrations, test execution or deployment during this first task.

Present the complete mapping and a finite implementation plan for approval.

After approval, execute the implementation sequence without repeatedly reopening settled requirements.

---

# 21. DEFINITION OF COMPLETION

The Admin Frontend is complete only when:

- All approved first-release sections and features are implemented.
- Every functional page is connected to its intended backend service.
- Every operation is protected by server-side authorization.
- Role-specific workflows work correctly.
- Sensitive operations have the required verification and audit behavior.
- Responsive and accessible behavior is verified.
- Critical administrative workflows pass their approved tests.
- No unresolved critical security defect remains.
- Documentation and handover records are updated.
- Remaining deferred features and external release gates are clearly recorded.

The objective is a functional, secure, integrated FolkTuk Admin Frontend ready for the first controlled release—not a prototype or a collection of incomplete administrative pages.