# Database configuration

FolkTuk uses Neon for development, testing, and production. Local PostgreSQL and
Docker-hosted PostgreSQL are optional and are not application database targets.

## Environment separation

Use the matching API template as a starting point:

- Development: [`apps/api/.env.development.example`](../apps/api/.env.development.example)
- Testing: [`apps/api/.env.test.example`](../apps/api/.env.test.example)
- Production: [`apps/api/.env.production.example`](../apps/api/.env.production.example)

Templates contain placeholders only. Keep real values in ignored environment
files or the environment's secret manager. Create the corresponding ignored
local file (for example, copy `.env.development.example` to
`apps/api/.env.development`) and replace its placeholders with values from the
matching Neon environment. Do not copy development values into test or
production configuration.

`APP_ENV` selects `development`, `test`, or `production`. The API and Prisma
load only the matching `apps/api/.env.<environment>` file (or the matching
`.env.<environment>` file when run from the API directory). Neither falls back
to a generic `.env` file. In particular, test commands cannot inherit a
development URL from a generic file, and missing test URLs fail closed.

## Runtime and Prisma connections

- `DATABASE_URL` is the runtime connection and must use the environment's Neon
  pooled endpoint.
- `TEST_DATABASE_URL` is used only when `APP_ENV=test` or Jest sets
  `NODE_ENV=test`. It is mandatory in test mode and must point to a different
  Neon endpoint/branch from any configured development or production URL. Tests
  fail closed rather than falling back to `DATABASE_URL`.
- `DIRECT_URL` is the development or production direct endpoint used for
  migrations and other Prisma database operations.
- `TEST_DIRECT_URL` is the direct endpoint for the separate testing branch.
  The Prisma configuration checks that its branch matches
  `TEST_DATABASE_URL`.

For Development, configure `APP_ENV=development`, `DATABASE_URL` and
`DIRECT_URL` in the ignored `apps/api/.env.development`. For Testing, configure
`APP_ENV=test`, `TEST_DATABASE_URL` and `TEST_DIRECT_URL` in
`apps/api/.env.test`. Development uses only `DATABASE_URL` at runtime and
`DIRECT_URL` for Prisma database operations; testing uses only the corresponding
`TEST_` variables.

The Prisma 7 schema intentionally contains no datasource URL and does not use
the removed `directUrl` schema property. [`prisma.config.ts`](../apps/api/prisma.config.ts)
selects the direct URL for `migrate`, `db`, `studio`, and `introspect` commands.
Those commands fail if the environment's direct URL is missing or pooled.
`prisma generate` and schema validation do not connect to a database; if no
connection variable is present, Prisma receives a loopback-only placeholder.

Development migrations use `npm run prisma:migrate --workspace @folktuk/api`
with `APP_ENV=development` and `DIRECT_URL`. Test migrations use the testing
branch's `TEST_DIRECT_URL` and matching `TEST_DATABASE_URL`. Production
migrations are currently blocked by the Prisma configuration. The repository
has no production migration workflow; do not bypass the block. Before enabling
production migrations, add a separate deployment workflow bound to a protected
GitHub environment with required human approval, and expose production direct
credentials only to that approved job. No migration runs as part of tests,
builds, or ordinary CI.

Prisma selects the environment-specific file from `APP_ENV` (or `NODE_ENV`
when `APP_ENV` is unset). Run commands from `apps/api`, or use the workspace
scripts so the API package is the working directory. The test profile must
contain only the separately provisioned test branch's credentials. Never put
development or production credentials in a test profile.

## Automated tests and CI

The API unit suite uses mocks and does not require database credentials.
`PrismaService` selects only `TEST_DATABASE_URL` under test mode, rejects a
missing test URL, and rejects a test endpoint shared with development or
production configuration. The opt-in API e2e suite therefore needs the
separately provisioned testing branch; it cannot silently use development.
No database branch or test account is created automatically.

Run the opt-in email-verification integration tests with
`npm run test:integration --workspace @folktuk/api`. Jest runs in test mode and
the suite requires `TEST_DATABASE_URL`; it fails with an explicit error when
that variable is missing or the dedicated testing database is unreachable.
The tests use only the pooled testing URL, create uniquely named fixtures, and
clean up only those fixtures. They do not send email or run migrations.

Ordinary GitHub Actions workflows receive no database URLs or database
credentials. They run Prisma client generation and validation, mocked API unit
tests, frontend checks, and browser tests. Production credentials are not
required by local development or ordinary CI.

## Email verification delivery

`EMAIL_VERIFICATION_WEBHOOK_URL` is optional and, when configured, must be an
HTTPS URL. Configure `EMAIL_VERIFICATION_WEBHOOK_SECRET` as a secret in the
deployment secret manager; the API sends it in a bearer authorization header.
The webhook receives the recipient email, a generated
`WEB_APP_URL/verify-email#token=...` link, and its expiry timestamp. The raw
token is not returned by registration API responses or sent in the URL request
to the web server; the verification page reads the fragment and POSTs the
token to the API. The provider must deliver the link, avoid logging request
bodies or link tokens, and honor the expiry.
Provider errors are returned as unavailable and the undelivered token is
removed to allow retry. Resend requests use generic responses and a shared
cooldown. No provider retry guarantee is assumed.

`WEB_APP_URL` is the web origin used both for API CORS and verification links.
Production requires an HTTPS origin. Set the web build's `NEXT_PUBLIC_API_URL`
to the deployed API origin; the Dockerfile accepts it as a build argument.
Example files contain placeholders only. Actual provider delivery, authorized
recipient completion, and deployed-origin integration still require setup and
verification; do not put webhook secrets in chat or source control.

## Docker Compose

Compose runs the API and web application but does not provision PostgreSQL.
Supply the intended Neon pooled runtime URL and application secret through the
selected environment file, for example
`docker compose --env-file apps/api/.env.development up --build`. Direct
database URLs are not passed to the runtime API container.
