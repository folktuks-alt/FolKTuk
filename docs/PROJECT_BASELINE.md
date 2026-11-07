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
- **Database:** Neon PostgreSQL for development, testing, and production. Development uses the existing Neon `neondb`; testing uses a separate branch in the non-production Neon project; production will use a separate Neon project and credentials.
- **Database connections:** Neon pooled connections for application runtime; Neon direct connections for Prisma migrations and administrative schema operations.
- **Local database:** Local PostgreSQL and Docker PostgreSQL are optional, not required for normal development.
- **File and media storage:** S3-compatible object storage; provider not selected.
- **Containerization:** Docker.
- **Hosting direction:** DigitalOcean, subject to technical and commercial validation.

The database environment decision is documented in [Database Configuration](DATABASE_CONFIGURATION.md). File storage, hosting, background processing, deployment details, and package versions still require further technical evaluation. Other unresolved work is tracked in [Open Decisions](OPEN_DECISIONS.md).

## Implementation readiness tracker

| Component | Status | Notes |
|---|---|---|
| Component 2 – Authentication | **CONDITIONALLY APPROVED FOR DEVELOPMENT – FINAL VERIFICATION PENDING** | Web journeys, local unit checks, and Testing database integration (14/14) pass. Component 3 remains blocked pending staging-dependent email/deployed-origin checks and inclusion of the schema plus all local migrations in the normal Git change. Owner decisions: 180-day audit retention confirmed; account suspension not required. See [Component 2 Authentication Completion](COMPONENT_2_AUTHENTICATION_COMPLETION.md). |
