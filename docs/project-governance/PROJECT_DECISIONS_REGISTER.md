# FolkTuk — Project Decisions Register

**Status:** AUTHORITATIVE DECISION INDEX
**Version:** 1.0
**Last updated:** 2026-11-27

## Confirmed decisions

| Date | Decision | Source |
|---|---|---|
| 2026-10-27 | Modular-monolith architecture; NestJS/Next.js/TypeScript workspace | [`PROJECT_BASELINE.md`](../PROJECT_BASELINE.md) |
| 2026-10-27 | Neon PostgreSQL for development, testing and production; local/Docker PostgreSQL is not the default database | [`PROJECT_BASELINE.md`](../PROJECT_BASELINE.md), [`DATABASE_CONFIGURATION.md`](../DATABASE_CONFIGURATION.md) |
| 2026-11-22 | Four-environment topology: Production is the default/live environment for real user and operational data; Development supports feature development; Test supports automated testing and verification; Staging supports pre-release validation. The four existing Neon branches remain in one project; a separate Production project is not required or approved. Production is protected through environment-specific configuration, credentials and safeguards. Owner-provided branch identifiers and their verification limits are recorded in [`DATABASE_CONFIGURATION.md`](../DATABASE_CONFIGURATION.md). | Locked user-approved architecture decision |
| 2026-10-27 | 180-day authentication audit-event retention; account suspension is not required | [`OPEN_DECISIONS.md`](../OPEN_DECISIONS.md) |
| Established | Minimum registration age is 15; email verification is required before activation | [`COMPONENT_3_ACCOUNT_VERIFICATION.md`](../COMPONENT_3_ACCOUNT_VERIFICATION.md) |
| Established | Email change requires confirmation at both addresses and revokes sessions | [`COMPONENT_3_ACCOUNT_VERIFICATION.md`](../COMPONENT_3_ACCOUNT_VERIFICATION.md) |
| Established | Components 1–6 retain their fixed sequence and conditional approvals | [`COMPONENT_APPROVAL_REGISTER.md`](./COMPONENT_APPROVAL_REGISTER.md) |
| 2026-11-20 | C6-16 escalation behavior has a deterministic pure-policy test; database upsert/persistence behavior remains separately outstanding | [`COMPONENT_6_ACCOUNT_SECURITY.md`](../COMPONENT_6_ACCOUNT_SECURITY.md) |
| 2026-11-20 | Users can add and edit a flexible text-list of interests under M1-034 | [`MODULE_1_IMPLEMENTATION_AND_RELEASE_READINESS_GAP_REGISTER.md`](./MODULE_1_IMPLEMENTATION_AND_RELEASE_READINESS_GAP_REGISTER.md) |
| 2026-11-20 | Users can change profile visibility using the existing PUBLIC, CONNECTIONS and PRIVATE options under M1-039; PUBLIC remains the default | [`MODULE_1_IMPLEMENTATION_AND_RELEASE_READINESS_GAP_REGISTER.md`](./MODULE_1_IMPLEMENTATION_AND_RELEASE_READINESS_GAP_REGISTER.md) |
| 2026-11-20 | Profile visibility governs profile visibility in search; no separate discoverability setting is approved under M1-040 | [`MODULE_1_IMPLEMENTATION_AND_RELEASE_READINESS_GAP_REGISTER.md`](./MODULE_1_IMPLEMENTATION_AND_RELEASE_READINESS_GAP_REGISTER.md) |
| 2026-11-20 | Existing approved privacy and authorization rules govern relevant interactions under M1-041; no generalized interaction-permission framework or new interaction types are approved | [`MODULE_1_IMPLEMENTATION_AND_RELEASE_READINESS_GAP_REGISTER.md`](./MODULE_1_IMPLEMENTATION_AND_RELEASE_READINESS_GAP_REGISTER.md) |
| 2026-11-20 | Following remains immediate follow/unfollow behavior under M1-042; follow requests, pending approval and rejection workflows are not approved | [`MODULE_1_IMPLEMENTATION_AND_RELEASE_READINESS_GAP_REGISTER.md`](./MODULE_1_IMPLEMENTATION_AND_RELEASE_READINESS_GAP_REGISTER.md) |
| 2026-11-20 | Following a private profile does not grant access; private content remains governed by approved profile visibility and mutual-connection rules under M1-042 and M1-043 | [`MODULE_1_IMPLEMENTATION_AND_RELEASE_READINESS_GAP_REGISTER.md`](./MODULE_1_IMPLEMENTATION_AND_RELEASE_READINESS_GAP_REGISTER.md) |
| 2026-11-20 | M1-043 requires the same profile/privacy and authorization rules across relevant API and frontend operations, including comment creation and retrieval | [`MODULE_1_IMPLEMENTATION_AND_RELEASE_READINESS_GAP_REGISTER.md`](./MODULE_1_IMPLEMENTATION_AND_RELEASE_READINESS_GAP_REGISTER.md) |
| 2026-11-21 | M1-062 first-release scope: a Profile may represent the controlling user's own individual identity or an organization managed by an authorized controlling user. It may not represent another individual person in the first release. Keep represented identity distinct from the controlling User in the data model; an organization is not an individual User account. Representation of another person is deferred pending a separately approved representation and authorization model. This does not change registration, authentication or account ownership decisions. | User-approved M1-062 scope |
| 2026-11-21 | M1-062 implementation reconciliation: `ProfileRepresentationType` uses `INDIVIDUAL` and `ORGANIZATION`; `Profile.userId` remains the controlling User relationship; `organizationName` is the only organization-specific identity field in first release. Registration and migration backfill existing profiles as `INDIVIDUAL`. Organization profile updates remain owner-bound through the existing JWT profile-update route. Migration `20261121173500_add_profile_represented_identity` was applied and persisted 4/4 guarded Test verification. | Implementation and Test evidence complete |
| 2026-11-23 | M1-063/M1-064 reviewer-administrator boundary: add platform-level `REVIEWER_ADMINISTRATOR`, separate from community `ADMIN` and ordinary recovery roles. Administrator privileges are granted or revoked only through a two-person request/approval flow with distinct requester and approver identities, prohibited self-change and last-administrator protection. Ordinary reviewer grant/revoke is available only to active reviewer administrators. Privileged state changes and successful audit records are transactional; failed attempts do not change state and failure-audit persistence errors are surfaced. Pending changes are protected by a Prisma-declared partial unique index; expired requests transition terminally with audit consistency. Initial provisioning and emergency recovery remain protected infrastructure procedures without repository account provisioning. | Implementation source and focused tests; live database and deployment verification remain outstanding |
| 2026-11-25 | The Admin Frontend is a mandatory first-controlled-release deliverable within existing Components 1–6, not a new component. Its approved areas are dashboard, user management, reports/moderation, reviewer administration, recovery/security oversight, audit logs, and admin account/session security. It must use existing approved roles, permissions, APIs, authentication, and audit behavior; no new role, permission, API contract, or backend authorization shortcut may be invented. Confirmed contract gaps remain dependencies and must be resolved before claiming the complete deliverable. | Explicit user-approved scope; see [`ADMIN_FRONTEND_API_DEPENDENCY_PROPOSAL.md`](./ADMIN_FRONTEND_API_DEPENDENCY_PROPOSAL.md) |
| 2026-11-26 | Approve the Platform Privacy, Security and Administrative Authority Policy, including privacy by default, data minimization, least privilege, purpose-bound and audited sensitive-data access, no impersonation or unrestricted private-data browsing, user rights and the stated authority boundaries. The policy records governance authority; it does not itself create application roles, APIs or backend permissions. | Explicit user-approved policy; see [`PLATFORM_PRIVACY_SECURITY_AND_ADMIN_AUTHORITY_POLICY.md`](./PLATFORM_PRIVACY_SECURITY_AND_ADMIN_AUTHORITY_POLICY.md) |
| 2026-11-27 | Generate Folk ID server-side at registration from transient first/last name inputs using lowercase ASCII normalization, mandatory `f@` prefix and deterministic numeric collision suffixes. Keep the existing unique `Profile.username` constraint, allow owner-only edits through Profile Settings no more than once every 30 days, and keep Folk ID separate from Display Name and immutable `User.id`. Do not derive it from date of birth, email or phone; do not persist first/last names separately or regenerate existing Folk IDs. | Explicit user approval in the Folk ID implementation task; see [`IDENTITY_AUTHENTICATION_API.md`](../IDENTITY_AUTHENTICATION_API.md) and [`PROJECT_PROGRESS_AND_HANDOVER.md`](./PROJECT_PROGRESS_AND_HANDOVER.md) |
| 2026-11-27 | Implement `PLATFORM_OWNER` as a dedicated platform-level authorization grant in the existing role/grant model, with a dedicated backend guard and role-aware Admin Frontend overview/context. The role has no implicit recovery, reviewer-administration, legal-hold, moderation, private-profile, private-message or impersonation access. Provisioning remains an external protected operation; no database migration or owner grant has been applied. | Implementation source and focused repository tests; live provisioning and migration are outstanding |
| 2026-11-27 | Existing unverified accounts in either `PENDING_VERIFICATION` or `ACTIVE` status may request the normal activation verification challenge through the existing generic, rate-limited resend flow. Confirmation records email verification without changing an already-active account's status; all existing verified-email authorization guards remain in force. | Explicit user approval; implementation and focused test evidence recorded in [`PROJECT_PROGRESS_AND_HANDOVER.md`](./PROJECT_PROGRESS_AND_HANDOVER.md) |

## Pending product/legal decisions
| Requirement | Pending decision | Current implementation boundary |
|---|---|---|
| M1-003 legal verification | Applicable laws, sanctions, or service restrictions that may require an operational or geographic restriction under global availability. | Global first release is approved. Preserve minimum age 15. Do not collect country/region at registration or assume any country exclusion without verified legal evidence. |

### M1-003 geographic scope decision

**Date:** 2026-11-22

FolkTuk's first-release geographic scope is **Global**. Accounts must remain available worldwide to the maximum extent supported by applicable law, sanctions/service restrictions, and operational capability. Global availability does not itself require a geographic restriction mechanism, a country/region registration field, or an invented country exclusion list.

Minimum registration age remains **15**. No change to the age threshold or registration fields is approved.

## Profile and privacy decisions

| No. | Requirement mapping | Approved decision | Implementation boundary |
|---|---|---|---|
| 1 | M1-034 | Users can add and edit interests as a flexible list of text values. | Define appropriate interests validation and persistence details during implementation; do not introduce unnecessary structure or complexity. |
| 2 | M1-039 | Retain `PUBLIC`, `CONNECTIONS`, and `PRIVATE`; users can change profile visibility. | Reuse the existing ProfileVisibility enum and profile update responsibility. |
| 3 | M1-039 | `PUBLIC` remains the default profile visibility. | Preserve the existing Prisma default unless implementation verification identifies a required approved correction. |
| 4 | M1-040 | Profile visibility also governs profile visibility in search. | Do not add a separate discoverability setting. |
| 5 | M1-041 | Existing approved privacy and authorization rules govern relevant interactions. | Do not add a generalized interaction-permission framework or invent new interaction types. |
| 6 | M1-042 | Retain immediate follow/unfollow behavior. | Do not add follow requests, pending approvals or rejection workflows. |
| 7 | M1-042, M1-043 | Following a private profile does not automatically grant access to private content. | Preserve PUBLIC, PRIVATE and mutual-CONNECTIONS access rules; following alone is not access authorization. |
| 8 | M1-043 | Apply the same rules across relevant frontend and API operations, including comment creation and retrieval. | Verification must cover API/frontend consistency and must not assume a new privacy model. |

## Superseded or reconciled decisions

- The prior registration implementation that asked users to choose a Folk ID is superseded by the 2026-11-27 approved server-generated name-based Folk ID decision. No earlier decision-register entry approving user choice at registration was identified.
- Native/local PostgreSQL recommendations are superseded by the approved Neon architecture; historical environment assessment remains archival context.
- The Component 5 repository statement that formal approval assessment is pending is superseded for project-status purposes by **CONDITIONAL APPROVAL — CLOSED**.

## Baseline authority

- The approved Module 1 M1-001–M1-085 baseline and 12 acceptance criteria are recorded in [`MODULE_1_FIRST_RELEASE_REQUIREMENTS_BASELINE_v1.0.md`](./MODULE_1_FIRST_RELEASE_REQUIREMENTS_BASELINE_v1.0.md).
- [`MODULE_1_OWNERSHIP_REGISTER.md`](./MODULE_1_OWNERSHIP_REGISTER.md) v1.2 is authoritative for requirement ownership mappings.
- The privacy/terms pages remain drafts pending effective approval. Implemented account/lifecycle statements have been reconciled with the existing privacy draft without changing approved scope.
