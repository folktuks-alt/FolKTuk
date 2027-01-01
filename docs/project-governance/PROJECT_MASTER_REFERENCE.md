# FolkTuk Project Master Reference

**Status:** AUTHORITATIVE REFERENCE — PROJECT FOUNDATION
**Version:** 1.2
**Last updated:** 2026-11-26

## Purpose

This record consolidates the stable FolkTuk project foundation without replacing component-specific records or the database/environment authority documents.

## Product vision

FolkTuk is an independent global social network built around:

1. Social connection
2. Communities
3. Opportunities

Brand: FolkTuk

- Slogan: “Folks, Gather Here. Let’s Talk!”
- Tagline: “Connect. Converse. Belong.”

## Architecture

- Modular monolith
- NestJS and TypeScript API
- Next.js App Router, React 19, and TypeScript web application
- Prisma 7 with `@prisma/adapter-pg`
- Neon PostgreSQL for Production, Development, Test and Staging in four branches of one project
- Docker Compose for application services; Docker Compose does not provision PostgreSQL
- GCP is the approved primary hosting platform. API and web runtime use Cloud Run in `europe-west2`; Neon remains the managed PostgreSQL provider.
- Managed media and real-time communications are platform engines, not replacements for the modular monolith. First-release managed media includes profile pictures, profile banners, post images and community images; profile image URL entry/editing is prohibited, while existing community URL fields remain preserved unless separately approved otherwise.
- DigitalOcean is a superseded, unselected application-hosting proposal. It is not an active hosting dependency or coexistence requirement.

The API and web application run as separate workspace applications. The API modular monolith contains identity, posts, comments, reactions, communities, users, notifications and search modules.

## Authoritative supporting records

- [`PROJECT_BASELINE.md`](../PROJECT_BASELINE.md) — project foundation and readiness tracker
- [`OPEN_DECISIONS.md`](../OPEN_DECISIONS.md) — approved direction, superseded recommendations and open decisions
- [`DATABASE_CONFIGURATION.md`](../DATABASE_CONFIGURATION.md) — environment and credential authority
- [`COMPONENT_APPROVAL_REGISTER.md`](./COMPONENT_APPROVAL_REGISTER.md) — component status authority
- [`PROJECT_DECISIONS_REGISTER.md`](./PROJECT_DECISIONS_REGISTER.md) — confirmed and superseded decisions
- [`PLATFORM_PRIVACY_SECURITY_AND_ADMIN_AUTHORITY_POLICY.md`](./PLATFORM_PRIVACY_SECURITY_AND_ADMIN_AUTHORITY_POLICY.md) — approved privacy, security and administrative authority policy
- [`MODULE_1_FIRST_RELEASE_REQUIREMENTS_BASELINE_v1.0.md`](./MODULE_1_FIRST_RELEASE_REQUIREMENTS_BASELINE_v1.0.md) — approved exact M1-001–M1-085 baseline and 12 acceptance criteria
- [`MODULE_1_OWNERSHIP_REGISTER.md`](./MODULE_1_OWNERSHIP_REGISTER.md) — proposed implementation traceability

## Component-specific records

Preserve the existing documents under [`docs/`](../):

- [`COMPONENT_2_AUTHENTICATION_COMPLETION.md`](../COMPONENT_2_AUTHENTICATION_COMPLETION.md)
- [`COMPONENT_3_ACCOUNT_VERIFICATION.md`](../COMPONENT_3_ACCOUNT_VERIFICATION.md)
- [`COMPONENT_4_ACCOUNT_RECOVERY.md`](../COMPONENT_4_ACCOUNT_RECOVERY.md)
- [`COMPONENT_5_ACCOUNT_MANAGEMENT.md`](../COMPONENT_5_ACCOUNT_MANAGEMENT.md)
- [`COMPONENT_6_ACCOUNT_SECURITY.md`](../COMPONENT_6_ACCOUNT_SECURITY.md)
- [`COMPONENT_6_IMPLEMENTATION_PLAN.md`](../COMPONENT_6_IMPLEMENTATION_PLAN.md)

## Operating rules

- Components 1–6 retain their established approval boundaries.
- The exact approved Module 1 baseline must be recovered before requirement wording or acceptance criteria are claimed as verified.
- No project governance record overrides source code, an approved decision, or an explicit component completion record.
- Conflicting records must be identified and reconciled; they must not be silently resolved.
- Apply the approved [Platform Privacy, Security and Administrative Authority Policy](./PLATFORM_PRIVACY_SECURITY_AND_ADMIN_AUTHORITY_POLICY.md) to product and operational decisions. Its authority designations do not by themselves create application roles, backend permissions or APIs; existing authorization controls remain authoritative until explicitly changed and implemented.

## Formal implementation workflow

Work follows this sequence:

**Inspect → Plan → Implement → Verify → Neon Migration (if required) → Git Commit → Reconcile → Handover**

- Inspect the relevant source, tests, migration files, governance records and current Git state.
- Plan the scoped change and identify whether a Neon migration is required.
- Implement application, test, migration-file and governance changes separately from database deployment operations.
- Verify the actual change and record the evidence without relying on an undocumented assumption.
- Apply a Neon migration only when required and explicitly authorized for the target environment.
- Commit the reviewed source, test, migration and governance changes to Git.
- Reconcile Git and Neon records: Git proves what was committed; Prisma migration history and Neon database state prove what was applied.
- Handover the result with the commit hash, migration identifier where applicable, target environment and verification evidence.

Git records source code, tests, migration files and governance changes. Neon migration history independently records migrations actually applied to a database. A committed migration file is not proof that the migration was applied to Neon. Production, Development, Test and Staging databases and credentials remain isolated even though the branches share one Neon project. Production migrations require explicit user authorization and a protected deployment process.

Secrets and credentials must never be committed to Git or recorded in project documentation. Use ignored environment files or an approved secret manager, and preserve environment-specific isolation.
