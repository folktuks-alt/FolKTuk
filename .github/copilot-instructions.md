# FolkTuk repository instructions

## Project knowledge authority

Before starting a task, consult the relevant records in `docs/project-governance/`:

- `PROJECT_MASTER_REFERENCE.md` for architecture and project scope
- `MODULE_1_FIRST_RELEASE_REQUIREMENTS_BASELINE_v1.0.md` for exact M1 requirements; if it states the source is missing, do not invent or reconstruct requirements
- `MODULE_1_OWNERSHIP_REGISTER.md` for ownership mappings
- `COMPONENT_APPROVAL_REGISTER.md` for component names and approval statuses
- `PROJECT_DECISIONS_REGISTER.md` for confirmed, superseded and conflicting decisions
- `PROJECT_PROGRESS_AND_HANDOVER.md` for current work and outstanding conditions

Consult existing component completion documents for implementation evidence. Preserve `docs/PROJECT_BASELINE.md`, `docs/OPEN_DECISIONS.md`, and `docs/DATABASE_CONFIGURATION.md` as supporting authorities.

Treat approved requirements and decisions as authoritative. Never invent missing requirements, acceptance criteria, component names, project history or approvals. If a necessary decision is genuinely missing, stop and ask the user.

Preserve the fixed Components 1–6 and their approval statuses. Complete one component at a time. Do not reopen, rename or introduce components without explicit authorization.

For implementation work:

- Review the relevant frontend, backend, database, API and integration surfaces together.
- Test actual behavior before claiming implementation or verification is complete.
- Record evidence, test totals, limitations and outstanding deployment or release conditions.
- Update relevant project-governance records when approved decisions or verified implementation status changes.
- Identify conflicting or outdated documentation explicitly; do not silently select one version.
- Ask the user before proceeding when a necessary authoritative decision or source is genuinely missing.

## Change control

- Treat finalized components as closed. Do not change approved product decisions or implementation behavior unless the user explicitly authorizes that change.
- Preserve the approved modular-monolith architecture and existing product decisions documented in `docs/PROJECT_BASELINE.md`, `docs/OPEN_DECISIONS.md`, and the component completion documents.
- Never discard, overwrite, reset, clean, commit, or push existing work without explicit authorization.
- Preserve all existing modifications and untracked files. Do not revert, delete, or rename unrelated work, and do not alter Git history or remotes.

## Project shape

- npm workspaces contain `apps/web` (Next.js 15 App Router, React 19, TypeScript) and `apps/api` (NestJS 12, TypeScript).
- The API is a modular monolith. `apps/api/src/app.module.ts` imports feature modules for identity, posts, comments, reactions, communities, users, notifications, and search.
- PostgreSQL is accessed through Prisma 7 and `@prisma/adapter-pg`. Neon PostgreSQL is the intended development/test database; Docker Compose does not provision a database.
- The API listens on port 3000; the web application listens on port 3001.
- API documentation and implementation milestones are in `docs/`. `docs/PROJECT_BASELINE.md` distinguishes the approved baseline from unresolved decisions, and `docs/DATABASE_CONFIGURATION.md` is authoritative for environment and credential rules.

## Build, lint, and test commands

Run dependency installation and workspace commands from the repository root:

```bash
npm ci
npm run lint
npm run build
npm run test
npm run test:e2e
```

Use workspace-scoped commands for targeted work:

```bash
npm run lint --workspace @folktuk/api
npm run build --workspace @folktuk/api
npm run start:dev --workspace @folktuk/api
npm run prisma:generate --workspace @folktuk/api
npm run prisma:validate --workspace @folktuk/api
npm run test --workspace @folktuk/api
npm run lint --workspace @folktuk/web
npm run build --workspace @folktuk/web
npm run dev --workspace @folktuk/web
npm run test:e2e --workspace @folktuk/web
```

Run one API unit test by passing a Jest path or test-name pattern after the workspace script:

```bash
npm run test --workspace @folktuk/api -- identity.service.spec.ts
npm run test --workspace @folktuk/api -- --testNamePattern="register"
```

Run one Playwright spec or test name:

```bash
npm run test:e2e --workspace @folktuk/web -- journeys.spec.ts
npm run test:e2e --workspace @folktuk/web -- -g "registers"
```

For Playwright with its configured web server, set `START_WEB_SERVER=true` as CI does:

```bash
START_WEB_SERVER=true npm run test:e2e --workspace @folktuk/web
```

Database-backed verification is guarded and opt-in:

```bash
npm run test:integration --workspace @folktuk/api
npm run test:integration --workspace @folktuk/api -- --check
```

The integration runner requires `apps/api/.env.test` and both `TEST_DATABASE_URL` and `TEST_DIRECT_URL`, plus the existing Test Neon verification configuration. It fails closed on missing configuration and checks the configured database target according to the guard's current implementation. Its guard has not been independently established as preventing direct Jest bypass or as cryptographically proving ownership of an independently trusted Test project identity. API unit tests use mocks and do not require database credentials.

Run Docker Compose with an environment file and an explicit JWT secret:

```bash
docker compose --env-file apps/api/.env.development up --build
```

- Docker Compose starts the API and web application services; it does not provision PostgreSQL.
- Compose must use the approved Neon development configuration. Neon remains the intended PostgreSQL provider for development, testing, and production.
- Never introduce a local or Docker PostgreSQL database as the default database.

## Environment and database conventions

- Neon is the intended PostgreSQL provider for development, testing, and production.
- Keep development, test, and production strictly isolated. Development, test, and ordinary CI must never access production credentials or databases.
- Never run migrations or database-writing tests without explicit authorization and confirmation of the target environment.
- Production migrations require protected deployment controls and human approval.
- Copy the matching examples to ignored `apps/api/.env.development`, `apps/api/.env.test`, or `apps/api/.env.production` files. API and Prisma load only the environment-specific file; generic `.env` fallback is not supported.
- `APP_ENV=development` uses `DATABASE_URL` plus `DIRECT_URL`. `APP_ENV=test` uses `TEST_DATABASE_URL` plus `TEST_DIRECT_URL`. Runtime uses a pooled Neon URL; migrations use a direct Neon URL.
- Never use development or production database credentials in browser tests, unit tests, ordinary CI, or the Test profile. The guarded integration runner only passes its allow-listed Test variables and an ephemeral TOTP key ring to Jest.
- `PrismaService` adds strict SSL to the runtime PostgreSQL pool. Prisma 7 schema configuration is in `apps/api/prisma.config.ts`; migrations go through the direct URL and production migrations are currently blocked.
- Do not run migrations as part of tests or ordinary builds. Before applying migrations in an authorized environment, follow `docs/DATABASE_CONFIGURATION.md`, especially duplicate-row checks and production approval requirements.
- `NEXT_PUBLIC_API_URL` is the web application's API origin and is included in the web Docker build. `WEB_APP_URL` is the API CORS origin and the base used for verification links.
- Never commit real environment values or TOTP/keyring material. The test and development keyring examples in source or docs are placeholders only.

## API architecture and conventions

- Feature code lives under `apps/api/src/<feature>` and normally follows `*.module.ts`, `*.controller.ts`, `*.service.ts`, `dto/*.dto.ts`, plus colocated `*.spec.ts`.
- Controllers use Nest DTO classes and route guards. The global validation pipe enables whitelist, forbids unknown properties, and transforms DTO values.
- The canonical auth guard is `JwtAuthGuard`; `OptionalJwtAuthGuard` is used for endpoints that may be viewed anonymously. Both also enforce active session and current policy-acceptance rules.
- The identity module owns registration, sessions, refresh, MFA, account recovery/lifecycle, verification, and policy acceptance. Changes to authentication or lifecycle behavior should account for session revocation, policy acceptance, audit events, and step-up assertions as implemented by that module.
- `PrismaService` is the shared database access layer. Add data operations to feature services rather than controllers.
- Scheduled retention and lifecycle work uses `@nestjs/schedule` cron providers in the identity module. Preserve 180-day audit behavior unless migration-specific requirements say otherwise.
- Socket.IO live events are implemented by `PostsGateway`; authenticated sockets validate JWT, active session, account status, and policy acceptance on connection and on packet activity. Notification delivery is session-scoped.
- Keep verification tokens in fragment-based links (`#token=...` or `#flow=email-change&token=...`), not in API query parameters or API responses. Preserve privacy-safe status responses and purpose-bound/correlation-limited verification behavior.

## Web architecture and conventions

- Pages belong under `apps/web/app` using Next.js App Router. Interactive client features live in `apps/web/components`; route-level API types and shared HTTP helpers live in `apps/web/lib`.
- `AuthProvider` in `components/auth-context.tsx` owns the current user, access token state, policy acceptance state, login/MFA, registration, logout, and refresh-failure behavior.
- `lib/api.ts` is the shared HTTP client. It stores the access token in memory, includes bearer authorization where available, sends credentials, and attempts one refresh on 401 responses. Add API calls through this helper instead of creating independent fetch/session logic.
- The refresh token is cookie-backed by the API; browser code must not store or expose it as application state.
- Next pages and components use Tailwind utility classes and React 19 patterns. Add reusable request types to `apps/web/lib/types.ts` when they correspond to shared API contracts.
- Playwright specs in `apps/web/e2e` commonly mock API routes. Extend or adjust route mocks when changing endpoint responses or authentication behavior.

## Test conventions

- Unit specs are colocated with API source and match `*.spec.ts`.
- API integration specs match `*.integration-spec.ts` and use the guarded Jest integration configuration, not the ordinary unit configuration.
- The API has an opt-in Supertest suite in `apps/api/test/app.e2e-spec.ts`; it is skipped unless `RUN_API_E2E=true` and test database setup is satisfied.
- Browser tests live in `apps/web/e2e` and use Playwright. CI installs Chromium, builds the web app, starts the Next server through `START_WEB_SERVER=true`, and runs the specs serially.
- The CI workflow is `.github/workflows/ci.yml`: lint/typecheck/build, mocked API tests plus Prisma generation/validation, Playwright E2E, and Docker build checks.

## GitHub and synchronization safeguards

- Preserve the existing GitHub repository, its `origin` remote, and established branch structure.
- Never create, remove, replace, or change Git remotes, repositories, or branches without explicit authorization.
- Before synchronization, inspect the current branch, upstream tracking status, working-tree changes, and commits ahead of or behind the remote.
- Never push unreviewed changes.
- Never force-push or rewrite Git history without explicit authorization.
