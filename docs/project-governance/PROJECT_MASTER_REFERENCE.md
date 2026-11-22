# FolkTuk Project Master Reference

**Status:** AUTHORITATIVE REFERENCE — PROJECT FOUNDATION
**Version:** 1.0
**Last updated:** 2026-11-20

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
- Neon PostgreSQL for development, testing and production
- Docker Compose for application services; Docker Compose does not provision PostgreSQL

The API and web application run as separate workspace applications. The API modular monolith contains identity, posts, comments, reactions, communities, users, notifications and search modules.

## Authoritative supporting records

- [`PROJECT_BASELINE.md`](../PROJECT_BASELINE.md) — project foundation and readiness tracker
- [`OPEN_DECISIONS.md`](../OPEN_DECISIONS.md) — approved direction, superseded recommendations and open decisions
- [`DATABASE_CONFIGURATION.md`](../DATABASE_CONFIGURATION.md) — environment and credential authority
- [`COMPONENT_APPROVAL_REGISTER.md`](./COMPONENT_APPROVAL_REGISTER.md) — component status authority
- [`PROJECT_DECISIONS_REGISTER.md`](./PROJECT_DECISIONS_REGISTER.md) — confirmed and superseded decisions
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
