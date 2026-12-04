# FolkTuk — Component Approval Register

**Status:** ESTABLISHED PROJECT RECORD
**Version:** 1.0
**Last updated:** 2026-11-20

| Component | Name | Established status | Outstanding conditions |
|---|---|---|---|
| 1 | Registration | CONDITIONAL APPROVAL | Development/testing evidence and deployment conditions documented in existing records |
| 2 | Authentication | CONDITIONAL APPROVAL | Deployment verification, provider, origin/cookie and monitoring conditions remain |
| 3 | Account Verification | CONDITIONAL APPROVAL | Migration application, live email delivery and production deployment remain |
| 4 | Account Recovery | CONDITIONAL APPROVAL | Post-remediation integration, provider delivery, migration and operational reviewer conditions remain |
| 5 | Account Management | CONDITIONAL APPROVAL — CLOSED | Implementation is closed; remaining deployment and operational conditions must not reopen it |
| 6 | Account Security | CONDITIONAL APPROVAL | Database post-remediation verification and deployment controls remain |

The repository component document should be reconciled separately. It must not be used to reopen Component 5 or change its established status.

## Governance rule

Components 1–6 are fixed. No Component 7 or other additional component is established by this register. Completing a cross-component gap does not alter established component boundaries.

The Admin Frontend is an explicitly approved mandatory first-controlled-release deliverable within the existing Components 1–6. It is cross-component, not Component 7, and does not change any component approval status. Implementation must honor existing backend roles and contracts; unresolved capabilities remain dependencies rather than implied permissions or APIs.
