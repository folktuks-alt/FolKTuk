# FolkTuk Platform Privacy, Security and Administrative Authority Policy

**Status:** APPROVED GOVERNANCE POLICY  
**Approved:** 2026-11-26  
**Applies to:** FolkTuk product design, engineering, administration and operations

## 1. Purpose and scope

This policy establishes the approved privacy and security principles and the
administrative authority boundaries for FolkTuk. It applies to platform
leadership, staff, reviewers, investigators, community administrators and
anyone acting for FolkTuk.

The policy governs decisions; it does not by itself create an application
role, permission, API, data-access path or implementation authorization.
Technical access must be explicitly defined, implemented and enforced by the
appropriate backend authorization controls.

## 2. Privacy and security principles

### 2.1 Privacy by default and data minimization

- Set privacy-protective defaults and collect, use, retain and disclose only
  personal data necessary for a stated, legitimate purpose.
- Limit the scope and retention of data to what that purpose requires.
- Do not treat technical ability to retrieve information as authorization to
  access or use it.

### 2.2 Least-privilege administrative access

- Grant only the minimum access necessary for a person's assigned
  responsibilities.
- Scope access to the relevant function, investigation, case, evidence,
  community or administrative task.
- Administrative status does not confer unrestricted visibility or authority
  over unrelated platform data or operations.

### 2.3 No impersonation or unrestricted private-data access

- Administrators and staff must not impersonate a user or log in as another
  user.
- No administrator may have unrestricted access to private profiles,
  conversations or confidential personal information.
- Private information may be accessed only where a legitimate and authorized
  task requires specific relevant information, and only to the proportionate
  extent described in Section 3.

### 2.4 Moderation and sensitive-data access

- Moderation access is limited to legitimate, authorized investigations and
  the evidence relevant to the assigned matter.
- Access to sensitive personal data requires a legitimate purpose,
  appropriate authorization and audit logging.
- Access must be necessary, proportionate, purpose-bound and limited to the
  data needed for the task. Broad browsing is not permitted.
- Audit records must support accountability for who accessed or acted on
  sensitive data, for what authorized purpose, and with what outcome, while
  avoiding unnecessary replication of sensitive content in logs.

### 2.5 Authentication, sessions and account recovery

- Protect accounts with secure authentication, appropriate MFA, safe session
  issuance and revocation, and secure account-recovery procedures.
- Consequential security actions must retain their established credential,
  MFA, step-up, confirmation and audit safeguards.
- Never expose passwords, tokens, MFA secrets or recovery credentials through
  logs, URLs, persistent browser storage or unrelated responses.

### 2.6 User rights

FolkTuk must support applicable user rights and approved product workflows for
access to personal data, correction, export and deletion. These operations
must preserve identity verification, authorization, privacy, retention and
legal-hold requirements.

### 2.7 Protection and operational security

- Protect sensitive data with approved encryption controls in transit and at
  rest.
- Monitor security-relevant activity and access in a privacy-conscious and
  accountable manner.
- Protect backups against unauthorized access or disclosure and manage them
  consistently with approved retention and recovery requirements.
- Maintain an incident-response capability to assess, contain, investigate
  and remediate security or privacy incidents, preserve necessary evidence,
  and meet applicable notification obligations.

## 3. Proportionate access for legitimate operations

Legitimate legal, safety, security and privacy operations may require
appropriately authorized access to relevant personal data. Such access is
permitted only when it is:

1. tied to a specific legitimate purpose and assigned responsibility;
2. approved by the applicable role, policy and backend authorization;
3. limited to relevant data and proportionate to the task;
4. protected against unrelated use or disclosure; and
5. recorded through the applicable audit controls.

This allowance is not a general exception to privacy, least privilege or the
prohibition on unrestricted browsing. This policy does not create an
impersonation, blanket-access or emergency-access mechanism.

## 4. Administrative authority structure

| Authority | Scope and boundary |
|---|---|
| **PLATFORM_OWNER** | Overall platform governance and administration. The Platform Owner is subject to every privacy and security protection in this policy. |
| **PLATFORM_GENERAL_MANAGER** | Only responsibilities explicitly delegated by the Platform Owner. Delegation must be specific and does not remove the General Manager's obligations under this policy. |
| **REVIEWER_ADMINISTRATOR** | Management of authorized reviewer roles only; not general platform administration or unrestricted user-data access. |
| **INVESTIGATOR** | Assigned investigations, with access limited to the authorized matter and relevant information. |
| **EVIDENCE_REVIEWER** | Evidence review for assigned matters, limited to relevant evidence and authorized case information. |
| **DECISION_MAKER** | Authorized moderation decisions within the approved moderation process and assigned scope. |
| **APPEAL_REVIEWER** | Independent review of assigned appeals, with appropriate separation from the original decision. |
| **LEGAL_PRIVACY_OFFICER** | Assigned legal and privacy responsibilities, limited to the authorized task and relevant information. |
| **Community ADMIN** | Administration of that administrator's own community only; no platform-wide authority. |

Every authority, including the Platform Owner and Platform General Manager,
must comply with the same privacy, security, least-privilege, audit and
accountability requirements.

## 5. Governance-to-implementation boundary

The authority names and scopes above record governance policy. They do not
silently add or modify application roles, backend permissions, APIs, database
fields or operational workflows.

As of this policy's approval, the application reviewer roles remain governed
by their existing backend guards. `PLATFORM_OWNER` and
`PLATFORM_GENERAL_MANAGER` are not thereby established as implemented
application roles. In particular:

- `REVIEWER_ADMINISTRATOR` remains limited to reviewer-role administration.
- The policy's moderation scope for `DECISION_MAKER` does not supply a
  missing moderation model, API or role-to-action authorization contract.
- `Community ADMIN` remains scoped to its own community.

Any technical implementation or expansion of access requires the relevant
approved product decision, explicit authorization design, backend
enforcement, testing and governance updates. Until then, existing backend
authorization remains authoritative.
