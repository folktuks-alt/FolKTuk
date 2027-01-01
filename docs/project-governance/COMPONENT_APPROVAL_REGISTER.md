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

## Component and image-scope mapping

- M1-034 profile-picture and profile-banner uploads map to the shared profile responsibility connected to Component 1. They are a first-release managed-media requirement.
- Post text, community text and existing link-sharing behavior are preserved.
- Post-image uploads are approved for first release and map to the existing Posts module and implementation area.
- Community-image uploads are approved for first release and map to the existing Communities module and implementation area.
- No repository record establishes a separate Component 7. The Component 7 label does not create a new component or override Components 1-6.

The Admin Frontend is an explicitly approved mandatory first-controlled-release deliverable within the existing Components 1–6. It is cross-component, not Component 7, and does not change any component approval status. Implementation must honor existing backend roles and contracts; unresolved capabilities remain dependencies rather than implied permissions or APIs.
