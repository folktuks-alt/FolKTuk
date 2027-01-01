# FOLKTUK

# Module 1 — Identity and Authentication

## First-Release Requirements Baseline
**Version:** 1.0
**Date:** 20 November 2026
**Status:** APPROVED BASELINE

---

## 1. Purpose of Module 1
Module 1 is responsible for establishing and protecting the identity of every FolkTuk account throughout its lifecycle.

It must enable people to create accounts, prove ownership of their email addresses, authenticate securely, manage their profiles, control relevant privacy settings, recover access and manage account status.

It must also provide the identity and authorization foundations required by other FolkTuk modules.

The master plan establishes account creation, identity, profile management, privacy and account lifecycle as part of this scope.

## 2. First-release functional requirements
The requirements are organized into 15 areas. These are requirement categories, not a replacement for the established component sequence.

### A. Account creation and identity

ID | Requirement | First-release expectation

M1-001 | Registration | Eligible individuals can create FolkTuk accounts.

M1-002 | Registration information | Collect all required registration information, including date of birth and email.

M1-003 | Age eligibility | Enforce the approved minimum registration age and applicable regional restrictions.

M1-004 | Terms acceptance | Record acceptance of applicable terms and policies.

M1-005 | Unique identity | Each account receives a unique, permanent internal account identifier.

M1-006 | Folk ID | Each account receives a unique Folk ID using the mandatory f@ prefix.

M1-007 | Display Name | Display Name remains separate from Folk ID.

M1-008 | Identity uniqueness | Prevent duplicate or conflicting identities according to approved rules.

### B. Email verification

ID | Requirement | First-release expectation

M1-009 | Verification initiation | Send an email verification message after registration.

M1-010 | Verification security | Verification credentials must be securely generated, stored and validated.

M1-011 | Verification expiry | Expired verification credentials cannot activate an account.

M1-012 | Single-use verification | A verification credential cannot be successfully consumed more than once.

M1-013 | Account activation | An account cannot become active before required email verification succeeds.

M1-014 | Resending verification | Users can request another verification message under appropriate limits.

### C. Authentication and credentials

ID | Requirement | First-release expectation

M1-015 | Sign-in | Users can sign in using Folk ID or email and password.

M1-016 | Password protection | Passwords are stored using an appropriate secure password-hashing mechanism.

M1-017 | Sign-out | Users can securely terminate their authenticated session.

M1-018 | Failed authentication | Failed sign-in attempts are handled without exposing sensitive account information.

M1-019 | Abuse prevention | Apply suitable rate limits and protections against automated authentication abuse.

M1-020 | Credential changes | Authenticated users can securely change their passwords.

M1-021 | Password recovery | Users can recover account access through a verified and protected process.

### D. Session and device management

ID | Requirement | First-release expectation

M1-022 | Session creation | Successful authentication creates a securely managed session.

M1-023 | Session validation | Protected operations require valid authentication.

M1-024 | Session expiry | Sessions expire according to approved security policies.

M1-025 | Session termination | Users can terminate their sessions securely.

M1-026 | Session invalidation | Relevant credential or account-security changes invalidate sessions where required.

M1-027 | Device awareness | The system supports the session/device security information needed for first-release protection.

### E. Account security

ID | Requirement | First-release expectation

M1-028 | Security notifications | Notify users about relevant account-security events.

M1-029 | Security event records | Record relevant authentication and account-security events.

M1-030 | Multi-factor authentication | Support the approved first-release account-security policy.

M1-031 | Account protection | Protect authentication and recovery operations against abuse.

M1-032 | Sensitive changes | Apply appropriate verification and safeguards to consequential account changes.

The previously established direction is that two-factor authentication is managed through Profile/Account Security, while phone numbers are optional rather than registration credentials.

### F. Profile management

ID | Requirement | First-release expectation

M1-033 | Profile creation | Create the personal profile associated with an account.

M1-034 | Profile information | Support approved fields such as Display Name, biography, interests and profile image.

For M1-034, profile-picture and banner uploads are required for the first
production release. External URL entry/editing is prohibited for these profile
assets. Use only authenticated, owner-bound managed upload and approved-delivery
flows with quarantine, validation, malware scanning, metadata and deletion
controls. Basic text, links and direct external links outside profile image
assets are not substitutes for profile image upload support.

The approved baseline now includes post-image and community-image uploads for
first release through the existing Posts and Communities areas. It does not
create a separate Component 7. Existing post text, community text, link-sharing
and community URL fields are preserved. Post/community image uploads use the
shared Media Engine, with separate Posts/Communities ownership, moderation,
privacy, API and UI responsibilities.

M1-035 | Profile updates | Allow users to update permitted profile information.

M1-036 | Profile ownership | Only authorized users can modify their own profile.

M1-037 | Contact information | Keep private contact information protected by default.

M1-038 | Optional phone number | Allow a phone number to be added optionally and verified if provided.

### G. Privacy and visibility

ID | Requirement | First-release expectation

M1-039 | Profile visibility | Users can control approved profile-visibility settings.

M1-040 | Discoverability | Users can manage approved search-discoverability settings.

M1-041 | Interaction privacy | Users can control relevant interaction permissions.

M1-042 | Follow privacy | Apply approved follow-request and audience rules.

M1-043 | Privacy consistency | Privacy settings must be enforced consistently across relevant API and frontend operations.

M1-044 | Private information | Unauthorized users cannot access protected contact or account information.

### H. Account status and lifecycle

ID | Requirement | First-release expectation

M1-045 | Account status | Maintain clearly defined account statuses.

M1-046 | Deactivation | Users can deactivate their accounts under approved rules.

M1-047 | Reactivation | Support the approved account-reactivation process.

M1-048 | Deletion request | Users can request permanent account deletion.

M1-049 | Grace period | Users can cancel deletion during the 30-day grace period.

M1-050 | Permanent deletion | Process eligible active-data deletion after the grace period.

M1-051 | Retention controls | Apply approved backup, moderation-record and legal-hold retention rules.

### I. Account recovery and support

ID | Requirement | First-release expectation

M1-052 | Recovery initiation | Users can initiate account recovery.

M1-053 | Recovery verification | Recovery requests require appropriate identity verification.

M1-054 | Recovery protection | Recovery credentials must be protected against reuse, expiry and unauthorized access.

M1-055 | Recovery notifications | Notify users of relevant recovery and credential changes.

### J. Data rights

ID | Requirement | First-release expectation

M1-056 | Data export request | Users can request an eligible export of their personal data.

M1-057 | Export authorization | Verify identity and session before processing or releasing an export.

M1-058 | Export protection | Protect export access, status, expiry and unauthorized downloads.

M1-059 | Lawful exclusions | Apply approved legal and privacy exclusions.

### K. Identity and authorization foundations

ID | Requirement | First-release expectation

M1-060 | Account identity | Distinguish the authenticated account from other identity concepts.

M1-061 | Resource ownership | Correctly establish who owns a profile, post or other resource.

M1-062 | Represented identity | Distinguish a person or organization represented by a profile from the account controlling it.

M1-063 | Administrative authorization | Restrict administrative actions to appropriately authorized personnel.

M1-064 | Privileged action accountability | Record consequential privileged operations appropriately.

### L. Integration and API consistency

ID | Requirement | First-release expectation

M1-065 | API integration | Identity operations are consistently exposed through the approved API.

M1-066 | Frontend integration | Frontend authentication and account-management experiences work with the API.

M1-067 | Database consistency | Account and identity relationships maintain their integrity.

M1-068 | Module integration | Other first-release modules consume identity and authorization capabilities consistently.

M1-069 | Error handling | Errors do not expose passwords, tokens, private information or internal implementation details.

### M. Audit, privacy and security

ID | Requirement | First-release expectation

M1-070 | Audit records | Record relevant sensitive and consequential operations.

M1-071 | Access restrictions | Restrict access to security records and sensitive account information.

M1-072 | Data minimization | Collect and retain only information necessary for approved purposes.

M1-073 | Secret protection | Protect credentials, tokens, keys and environment secrets.

M1-074 | Input validation | Validate untrusted input at appropriate system boundaries.

M1-075 | Security testing | Test authentication, authorization, privacy and account-lifecycle protections.

### N. Reliability and operational readiness

ID | Requirement | First-release expectation

M1-076 | Failure handling | Handle email, database and authentication-service failures safely.

M1-077 | Transaction integrity | Prevent inconsistent account states during consequential operations.

M1-078 | Observability | Provide sufficient monitoring and diagnostics without exposing sensitive data.

M1-079 | Recovery from failure | Support safe retries and recovery from interrupted operations.

M1-080 | Environment isolation | Prevent development and test operations from affecting production data.

### O. Documentation and release readiness

ID | Requirement | First-release expectation

M1-081 | API documentation | Document supported identity and authentication endpoints.

M1-082 | Configuration documentation | Document required configuration and environment variables.

M1-083 | Test evidence | Maintain evidence of relevant unit, integration and end-to-end tests.

M1-084 | Operational procedures | Document relevant account-security and lifecycle procedures.

M1-085 | Outstanding conditions | Record unresolved limitations, dependencies and release conditions.

---

## 3. Account lifecycle and data-retention requirements
The following targets are established in the master plan and must remain part of our release assessment.

Event | Established policy target

Deletion cancellation | 30-day grace period

Eligible active-data removal | Within 7 calendar days after permanent deletion begins

Backup retention | Maximum 30 days, subject to legal and technical constraints

Moderation records | Target 180 days after case closure

Legal holds | Restricted to authorized legal/privacy personnel, with scope, review and audit controls

These are policy requirements. Their implementation and operational feasibility still need to be verified.

## 4. Requirements already covered by established decisions
The following decisions must be preserved rather than redesigned:

- Folk ID uses f@ and is separate from Display Name.
- Email is mandatory and must be verified before activation.
- Phone is not collected as a registration requirement.
- Login supports Folk ID or email with password.
- Date of birth is required and private.
- Private contact information is hidden by default.
- Two-factor authentication belongs in Account Security.
- Deactivation and permanent deletion are separate processes.

These are previously established project decisions, not newly proposed alternatives.

## 5. What is outside Module 1's first-release responsibility?
Module 1 provides the identity foundation; it should not absorb every feature that uses identity.

Other module/area | Relationship to Module 1

Social connections | Consumes account identity and privacy permissions.

Feed and posts | Consumes authenticated identity, ownership and authorization.

Communities | Consumes identity and role/permission foundations.

Opportunities | Consumes identity and relevant profile information.

Notifications | Consumes account communication preferences and security-notification capabilities.

Moderation | Consumes identity, account status and authorized administrative controls.

This separation keeps the modular monolith maintainable and prevents duplicate identity systems.

## 6. Module 1 acceptance criteria
Module 1 cannot be considered first-release ready merely because its individual components have been implemented.

The complete module must demonstrate:

1. Eligible users can register and establish a unique identity.
2. Email verification and account activation work securely.
3. Users can authenticate and manage credentials.
4. Sessions are protected and correctly invalidated.
5. Account recovery works without creating an authentication bypass.
6. Profiles and privacy controls enforce the approved rules.
7. Account status, deactivation and deletion behave correctly.
8. Data export and retention safeguards work as specified.
9. Authorization and ownership are enforced across dependent modules.
10. Security events and consequential operations are appropriately recorded.
11. Frontend, API and database behavior are consistent.
12. Relevant tests pass, and outstanding release conditions are documented.

## 7. How we will track these requirements
Every requirement will eventually receive an evidence-based status.

Status | Meaning

Implemented and verified | Functionality exists and evidence confirms expected behaviour.

Implemented, not fully verified | Code exists, but sufficient testing or evidence is missing.

Partially implemented | Some required behaviour exists, but gaps remain.

Not implemented | Required functionality is absent.

Blocked | Dependent on an external decision, service or approval.

Deferred | Explicitly excluded from the first release.

We will not automatically mark a requirement complete because a related component was approved.

## 8. Proposed next steps

1. Approve the Module 1 first-release requirements baseline.
2. Confirm the requirements and resolve any missing or incorrect scope.
3. Map the requirements against Components 1–6.
4. Preserve their conditional approvals while identifying which requirements they address.
5. Establish the remaining component sequence.
6. Use actual project records rather than inventing component names.
7. Assess remaining implementation and verification work.
8. Then proceed component by component.
9. Complete the Module 1 release-readiness assessment.

## Approval checkpoint
**Module 1 — First-Release Requirements v1.0**

Status: APPROVED BASELINE

This baseline establishes the working requirements reference. Approval does not mean that all requirements have been implemented or that Module 1 is production-ready.
