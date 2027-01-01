# FolkTuk Project Baseline

This document records the authoritative project requirements supplied for establishing the FolkTuk baseline. It distinguishes the initial architecture direction from proposals that still need validation; it does not claim that a local copy of the full Master Project Plan was read.

## Brand

- **Name:** FolkTuk
- **Slogan:** “Folks, Gather Here. Let’s Talk!”
- **Tagline:** “Connect. Converse. Belong.”

## Product direction

FolkTuk is an independent global social network built around three equally important pillars:

1. Social Connection
2. Communities
3. Opportunities

## Architecture and technology

### Initial architecture direction

- **Architecture:** Modular monolith.
- **API direction:** The API is to be versioned and documented. Its detailed contract remains to be specified.

### Selected implementation direction

- **Frontend:** Next.js, React, and TypeScript.
- **Backend:** NestJS and TypeScript.
- **Database:** Neon PostgreSQL uses four existing branches in one Neon project. Production is the default/live environment and hosts real user and operational data; Development supports feature development; Test supports automated testing and verification; Staging supports pre-release validation. A separate Production project is not required or approved. Production remains protected by environment-specific configuration, credentials and safeguards.
- **Database connections:** Neon pooled connections for application runtime; Neon direct connections for Prisma migrations and administrative schema operations.
- **Local database:** Local PostgreSQL and Docker PostgreSQL are optional, not required for normal development.
- **Managed file and media storage:** Managed media is required for first production release. Profile pictures, profile banners, post images and community images must use authenticated uploads, private GCS quarantine and approved buckets, signature/MIME/dimension validation, ClamAV Cloud Run scanning, Pub/Sub coordination, Neon media metadata and private short-lived delivery. External image URL entry/editing is prohibited for profile pictures and banners. Existing community URL fields remain preserved; GCP resources and Staging spend are not approved until a separate provisioning authorization.
- **Containerization:** Docker.
- **Hosting direction:** Move the NestJS API and Next.js web runtime to Google Cloud Run. The existing DigitalOcean application-runtime direction is superseded and is not an active coexistence requirement. The ClamAV scanner also runs on Cloud Run. Neon remains the database provider. GCP billing and live resource deployment require separate validation/authorization.

The database environment decision is documented in [Database Configuration](DATABASE_CONFIGURATION.md). Managed profile pictures/banners and the owner-approved post/community image uploads are required for first production release and are not deferred. External profile image URL entry/editing is prohibited, while existing community URL fields remain preserved. The NestJS API and Next.js web runtime move to Google Cloud Run, superseding the prior DigitalOcean application-runtime direction. GCS quarantine/approved buckets and Pub/Sub topics/subscriptions are live in Staging as of 2026-12-25; ClamAV Cloud Run remains unprovisioned. Regional availability, actual pricing, the approved USD $20 combined Staging ceiling, Cloud Run deployment details and package versions require remaining verification. Other unresolved work is tracked in [Open Decisions](OPEN_DECISIONS.md).

## Implementation readiness tracker

| Component | Status | Notes |
|---|---|---|
| Component 2 – Authentication | **CONDITIONALLY APPROVED — DEVELOPMENT AND TESTING COMPLETE; DEPLOYMENT VERIFICATION REMAINS** | Authentication/session, audit-retention, password-change, and frontend refresh behaviors have development and Testing evidence. Staging email delivery and deployed-origin/cookie behavior remain deployment-dependent. Owner decisions: 180-day audit retention confirmed; account suspension not required. See [Component 2 Authentication Completion](COMPONENT_2_AUTHENTICATION_COMPLETION.md). |
| Component 3 – Account verification | **IMPLEMENTATION COMPLETE — FORMAL REVIEW PENDING** | Email activation remains required. Dual-address email change, session revocation, privacy-safe email status, sanitized audit, and fragment-based links are implemented. The migration is prepared but unapplied. No approval is implied; see [Component 3 Account Verification](COMPONENT_3_ACCOUNT_VERIFICATION.md). |
| Component 6 – Account security | **CONDITIONAL APPROVAL — IMPLEMENTATION AND UNIT VERIFICATION COMPLETED** | Full API unit suite: 34 suites/254 tests passed; latest focused MFA policy suite: 10 tests passed; API TypeScript check and build passed. Post-remediation guarded database integration evidence remains outstanding where applicable. Production key/configuration, trusted-proxy, TLS/origin, provider, monitoring, clock, and rollout controls remain deployment conditions. This is not formal closure or production readiness; see [Component 6 Account Security](COMPONENT_6_ACCOUNT_SECURITY.md). |
