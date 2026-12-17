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
- **Managed file and media storage:** Google Cloud Storage is the approved preferred provider for the initial managed-upload pipeline. The Staging design uses separate private quarantine and approved-storage buckets in `europe-west2`, Neon metadata, Pub/Sub coordination, and an isolated Cloud Run scanner. Uploads remain disabled until the complete pipeline is implemented and verified.
- **Containerization:** Docker.
- **Hosting direction:** DigitalOcean, subject to technical and commercial validation.

The database environment decision is documented in [Database Configuration](DATABASE_CONFIGURATION.md). The managed-upload direction is approved but not implemented or provisioned. The Cloud Run application-runtime proposal must be reconciled with the existing DigitalOcean hosting direction before provisioning. Regional availability, current pricing, the Staging budget, deployment details, and package versions require verification. Other unresolved work is tracked in [Open Decisions](OPEN_DECISIONS.md).

## Implementation readiness tracker

| Component | Status | Notes |
|---|---|---|
| Component 2 – Authentication | **CONDITIONALLY APPROVED — DEVELOPMENT AND TESTING COMPLETE; DEPLOYMENT VERIFICATION REMAINS** | Authentication/session, audit-retention, password-change, and frontend refresh behaviors have development and Testing evidence. Staging email delivery and deployed-origin/cookie behavior remain deployment-dependent. Owner decisions: 180-day audit retention confirmed; account suspension not required. See [Component 2 Authentication Completion](COMPONENT_2_AUTHENTICATION_COMPLETION.md). |
| Component 3 – Account verification | **IMPLEMENTATION COMPLETE — FORMAL REVIEW PENDING** | Email activation remains required. Dual-address email change, session revocation, privacy-safe email status, sanitized audit, and fragment-based links are implemented. The migration is prepared but unapplied. No approval is implied; see [Component 3 Account Verification](COMPONENT_3_ACCOUNT_VERIFICATION.md). |
| Component 6 – Account security | **CONDITIONAL APPROVAL — IMPLEMENTATION AND UNIT VERIFICATION COMPLETED** | Full API unit suite: 34 suites/254 tests passed; latest focused MFA policy suite: 10 tests passed; API TypeScript check and build passed. Post-remediation guarded database integration evidence remains outstanding where applicable. Production key/configuration, trusted-proxy, TLS/origin, provider, monitoring, clock, and rollout controls remain deployment conditions. This is not formal closure or production readiness; see [Component 6 Account Security](COMPONENT_6_ACCOUNT_SECURITY.md). |
