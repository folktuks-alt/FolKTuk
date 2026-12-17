# Database configuration

FolkTuk uses four existing Neon branches in one Neon project. Production is the
default/live environment and hosts real user and operational data; Development
supports feature development; Test supports automated testing and verification;
Staging supports pre-release validation. A separate Production project is not
required or approved. Local PostgreSQL and Docker-hosted PostgreSQL are optional
and are not application database targets.

| Environment | Purpose | Owner-verified Neon branch ID |
|---|---|---|
| Production | Default/live service; real user and operational data | `br-hidden-wind-za492twl` |
| Development | Feature development | `br-broad-dream-za0czd1o` |
| Test | Automated testing and verification | `br-holy-bird-zahrjdja` |
| Staging | Pre-release validation | `br-gentle-heart-zaxgxkkr` |

All four branches belong to Neon project `divine-sun-22909949`. The project and
branch identifiers above were provided by the project owner and visually
verified in Neon Console; they were not independently verified by this
repository review. This inventory records branch topology, not deployment,
credential, connection-endpoint or migration status. Existing applied-migration
evidence is recorded for Test only; no migration status is inferred for
Development, Production or Staging.

The owner confirmed that the Staging branch `br-gentle-heart-zaxgxkkr` maps to
database `neondb` at direct host
`ep-autumn-dew-zat0182t.c-2.eu-west-2.aws.neon.tech` and pooled host
`ep-autumn-dew-zat0182t-pooler.c-2.eu-west-2.aws.neon.tech`. The application
accepts only these exact Staging hosts and database name. This source update did
not independently verify the mapping with Neon.

Git and Neon migration state are separate records:

- Git records source code, tests, migration files and governance changes.
- Neon migration history independently records migrations actually applied to a
  database.
- A migration committed to Git is not proof that it was applied to any Neon
  environment. Application and migration verification evidence must distinguish
  the reviewed commit from the database target and migration status.
- Keep Production, Development, Test and Staging configuration and credentials
  isolated even though their branches share one Neon project.
- Production migration requires explicit user authorization. Ordinary CI,
  Development, Test and Staging work must not access Production credentials.
- Secrets and credentials must never be committed to Git or written into
  project documentation. Use ignored environment files or an approved secret
  manager.

For read-only Component 6 migration-history and schema evidence, use
[`scripts/postgres18-migration-integrity-evidence.sql`](../scripts/postgres18-migration-integrity-evidence.sql)
in Neon SQL Editor separately for each independently verified environment.
Replace each `'ENVIRONMENT_LABEL'` literal with that environment's label, run
the object-existence preflight first, and run ledger or table-data queries only
when the preflight confirms the object exists. The remaining catalog queries
report absent tables, constraints and schema elements without changing the
database. This evidence pack does not establish migration history for an
environment until it is actually run there and its results are retained.

## Environment separation

Use the matching API template as a starting point:

- Development: [`apps/api/.env.development.example`](../apps/api/.env.development.example)
- Testing: [`apps/api/.env.test.example`](../apps/api/.env.test.example)
- Staging: [`apps/api/.env.staging.example`](../apps/api/.env.staging.example)
- Production: [`apps/api/.env.production.example`](../apps/api/.env.production.example)

Templates contain placeholders only. Keep real values in ignored environment
files or the environment's secret manager. Create the corresponding ignored
local file (for example, copy `.env.development.example` to
`apps/api/.env.development`) and replace its placeholders with values from the
matching Neon environment. Do not copy values between environments.

`APP_ENV` selects `development`, `test`, `staging`, or `production`. Staging
must set `APP_ENV=staging` in the launcher/deployment environment before API or
Prisma configuration selects `.env.staging`; an `APP_ENV` entry inside that
file cannot select the file by itself. The API and Prisma load only the matching
`apps/api/.env.<environment>` file (or the matching `.env.<environment>` file
when run from the API directory). Neither falls back to a generic `.env` file.
Staging accepts `NODE_ENV=production` for the optimized container runtime while
retaining `APP_ENV=staging` for environment identity. Staging-specific
variables without `APP_ENV=staging` fail closed. Missing Test and Staging URLs
never fall back to `DATABASE_URL`.

## Runtime and Prisma connections

- `DATABASE_URL` is the runtime connection and must use the environment's Neon
  pooled endpoint.
- `TEST_DATABASE_URL` is used only when `APP_ENV=test` or Jest sets
  `NODE_ENV=test`. It is mandatory in test mode and must point to a different
  Neon endpoint/branch from any configured development or production URL. Tests
  fail closed rather than falling back to `DATABASE_URL`.
- `STAGING_DATABASE_URL` is required for Staging runtime and must use the
  owner-confirmed Staging pooled hostname and database `neondb`. Staging rejects
  any nonempty generic, Test, or Production database URL and never falls back
  to another environment.
- `DIRECT_URL` is the development or production direct endpoint used for
  migrations and other Prisma database operations.
- `TEST_DIRECT_URL` is the direct endpoint for the separate testing branch.
  The Prisma configuration checks that its branch matches
  `TEST_DATABASE_URL`.
- `STAGING_DIRECT_URL` is required only for the controlled Staging migration
  workflow. It must use the owner-confirmed Staging direct hostname and
  database `neondb`, matching the pooled URL; it is not passed to the Staging
  API runtime. Staging runtime startup fails if this direct URL is present.

For Development, configure `APP_ENV=development`, `DATABASE_URL` and
`DIRECT_URL` in the ignored `apps/api/.env.development`. For Testing, configure
`APP_ENV=test`, `TEST_DATABASE_URL` and `TEST_DIRECT_URL` in
`apps/api/.env.test`. For Staging, configure `APP_ENV=staging` and
`STAGING_DATABASE_URL` for runtime in `apps/api/.env.staging`;
`STAGING_DIRECT_URL` belongs only in the protected migration environment.
`NEXT_PUBLIC_API_URL` belongs in the Staging web build as the deployed API
origin. `WEB_APP_URL` is the API CORS and application-origin value.
Development uses only `DATABASE_URL` at runtime and `DIRECT_URL` for Prisma
database operations; Testing and Staging use only their corresponding
environment-specific variables.

The Prisma 7 schema intentionally contains no datasource URL and does not use
the removed `directUrl` schema property. [`prisma.config.ts`](../apps/api/prisma.config.ts)
selects the direct URL for `migrate`, `db`, `studio`, and `introspect` commands.
Those commands fail if the environment's direct URL is missing or pooled.
`prisma generate` and schema validation do not connect to a database; if no
connection variable is present, Prisma receives a loopback-only placeholder.

Development migration creation uses the API workspace script
`npm run prisma:migrate --workspace @folktuk/api` (`prisma migrate dev`) with
`APP_ENV=development` and `DIRECT_URL`. For an explicitly authorized batch of
already-committed migrations, `npm run prisma:migrate:deploy --workspace
@folktuk/api` (`prisma migrate deploy`) applies every pending migration in
order without creating a migration or resetting the database. It cannot be
used to select only a later migration; authorize the complete pending batch and
verify the target before running it. Stop if schema drift or unexpected state
is reported. Test migration selection remains bound to `TEST_DIRECT_URL` and
matching `TEST_DATABASE_URL`; the existing Test-only branch guard remains
unchanged.

Staging permits only `prisma migrate deploy` through
[`.github/workflows/staging-migrate.yml`](../.github/workflows/staging-migrate.yml).
The workflow is manually dispatched, has a repository-code check limiting the
job to `main`, and references the GitHub `staging` environment. That reference
does not configure or prove environment protection. Before any run, an owner
must configure and verify required reviewers, a `main`-only environment
deployment-branch rule, and isolated `STAGING_DATABASE_URL` and
`STAGING_DIRECT_URL` environment secrets (not repository- or organization-level
secrets). Manual dispatch and workflow environment variables are not approval.
The code restricts Staging Prisma administration to `migrate deploy` in the
expected workflow context, pins both URLs to the owner-confirmed Staging hosts
and database, and rejects other environment database URLs. Do not run Staging
migrations until all GitHub protections and secrets are provisioned and
verified.

Production migrations remain blocked by the Prisma configuration. The
repository has no Production migration workflow; do not bypass the block.
Before enabling Production migrations, add a separate deployment workflow
bound to a protected GitHub environment with required human approval, and expose
Production direct credentials only to that approved job. No migration runs as
part of tests, builds, or ordinary CI.

Prisma selects the environment-specific file from `APP_ENV` (or `NODE_ENV`
when `APP_ENV` is unset for the existing Development, Test and Production
profiles). Staging must set `APP_ENV` before Prisma starts. Run commands from
`apps/api`, or use the workspace scripts so the API package is the working
directory. The test profile must contain only the separately provisioned test
branch's credentials. Never put other environment credentials in a test
profile.

The guarded integration runner also requires `TEST_NEON_PROJECT_ID`,
`TEST_NEON_BRANCH_ID`, and a Test-scoped `TEST_NEON_API_KEY`. The key is used
only by the parent process to verify that both endpoints belong to the exact
`Test folktuk` branch; it is not passed to the Jest child. A generic inherited
`NEON_API_KEY` is not accepted. The child receives only its allow-listed Test
configuration and an ephemeral TOTP test key ring generated for that run.
Never provide production database, Neon API, JWT, or TOTP keys to unit tests,
browser E2E, or ordinary CI.

## TOTP encryption-key configuration

Production and Staging configuration require `MFA_TOTP_ACTIVE_KEY_VERSION`
and `MFA_TOTP_KEYRING_JSON`. Staging must use independent key material and must
never reuse Production keys. The key ring is a JSON object mapping version labels
to canonical base64url-encoded 32-byte keys; the active version must be
present in that object. Provision independent key material through the
environment's secret manager. The API rejects malformed, duplicate, or
JWT/refresh/recovery-derived key material. Do not store TOTP keys in Prisma,
migrations, source control, or database backups.

For rotation, add a new version while retaining old versions for decryption,
make the new version active, re-encrypt stored TOTP secrets, verify every
record uses the active version, and only then retire the old key. New
ciphertexts use the active version; persisted version metadata selects the
decryption key. Production and Staging fail startup when the key ring is missing or invalid.
Development and Test may start without it, but TOTP encryption/decryption fails
closed. The integration runner generates a fresh, process-only Test key ring;
it is not a substitute for deployment key provisioning.

If the active key or a required retained decryption key is unavailable, keep
MFA encryption/decryption unavailable rather than disabling the factor or
silently changing ciphertext. Restore the exact versioned key through the
approved secret-management recovery process, verify key identity and
decryption tests, and only then resume MFA operations. Lost-key recovery,
re-encryption, key retirement, and owner approval must remain separately
audited operational actions.

`MFA_RATE_LIMIT_MAX_ATTEMPTS` is an optional integer from 1 to 100, defaulting
to 5, that controls the initial rolling ten-minute failure threshold for MFA
and backup-code verification. Further failures progressively extend the
restriction; the two operation families have separate account and IP keys.
Inactive rate-limit entries are removed after seven days by the existing
retention job. The API uses the request socket address by default; forwarded
client-IP headers are not trusted unless a deployment explicitly configures
only its known proxy hops. Do not enable blanket proxy trust.
TOTP uses UTC Unix-time steps; deployment nodes must keep their system clocks
synchronized. The API accepts the current step and one adjacent 30-second step
on either side, and atomically rejects previously accepted counters.

## Automated tests and CI

The API unit suite uses mocks and does not require database credentials.
`PrismaService` selects only `TEST_DATABASE_URL` under test mode, rejects a
missing test URL, and rejects a test endpoint shared with development or
production configuration. The opt-in API e2e suite therefore needs the
separately provisioned testing branch; it cannot silently use development.
No database branch or test account is created automatically.

Run the API unit tests, including the mocked email-change flow, with
`npm run test --workspace @folktuk/api`. This suite does not connect to a
database. Run the opt-in email-verification integration tests with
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
For registration, the webhook receives `purpose: "activation"`, the recipient
email, a generated `WEB_APP_URL/verify-email#token=...` link, and its expiry.
Email-change messages use `purpose: "email-change-confirmation"`,
`confirmationFor: "current" | "proposed"`, and a
`#flow=email-change&token=...` link. Completion notices use
`purpose: "email-change-completed"` and `changedTo`. The mail provider must
support these event types and appropriate user-facing templates before
deployment. The raw token is not returned by API responses or sent in the URL
request to the web server; the verification page reads a fragment token,
removes it from browser history, and POSTs it to the API. Legacy query-string
tokens are not accepted and are scrubbed by the page. The provider must avoid
logging request bodies or link tokens and honor the expiry.
Provider errors are returned as unavailable and the undelivered token is
removed to allow retry. Resend requests use generic responses and a shared
cooldown. Verification confirmation has per-token and aggregate request-source
limits; resend and confirmation limits use separate operation keys. Correlation
keys and verification audit source identifiers use purpose-separated HMACs.
No provider retry guarantee is assumed.

Email changes require a confirmation challenge delivered separately to both
the current and proposed addresses. A change request expires after 24 hours;
replacing or cancelling it invalidates its outstanding challenges. The current
email remains active until both one-time challenges are consumed in one
transaction. Completion updates the email and revokes all sessions in that
transaction; the user must sign in again. Completion notices are attempted for
both addresses, and delivery status is returned without rolling back a
completed address change.

For the local Development Resend integration, see
[`DEVELOPMENT_EMAIL_DELIVERY.md`](./DEVELOPMENT_EMAIL_DELIVERY.md). It uses the
existing webhook URL/secret variables plus a Development sender identity; it
does not configure Test, Staging or Production.

## Optional phone-verification delivery

`PHONE_VERIFICATION_WEBHOOK_URL` and `PHONE_VERIFICATION_WEBHOOK_SECRET`
configure the optional phone-verification webhook adapter. The Development,
Testing, and Production environment examples include both placeholders. Configure
them together in the matching ignored environment file or deployment secret
manager; do not commit a webhook URL or bearer secret.

The API returns provider unavailable when optional phone verification is not
configured or delivery is rejected. The generic webhook payload includes the
phone number, `purpose: "phone-verification"`, a generated six-digit code, and
expiry. Live provider selection, delivery, credential provisioning and provider
recovery remain deployment conditions; no provider is selected by the
repository.

## Component 3 migration and deployment

The prepared migration is
[`20261108121500_add_email_change_verification`](../apps/api/prisma/migrations/20261108121500_add_email_change_verification/migration.sql).
It is not applied. It adds purpose-bound fields to the existing
`EmailVerificationToken` table, email-change request state, sanitized
verification audit events, and a case-insensitive unique email index.
Before applying it in a separately authorized deployment, check for existing
case-insensitive duplicate email rows with a reviewed read-only query; such
rows must be resolved before the unique index can be created. Do not apply this
migration during development verification.

The verification audit table follows the existing approved 180-day audit
retention and scheduled cleanup. Neither pending proposed addresses nor raw
challenge tokens are returned by the verification status endpoint.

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

Use the standalone
[`docker-compose.staging.yml`](../docker-compose.staging.yml) for the Staging
API service:
`docker compose --env-file apps/api/.env.staging -f docker-compose.staging.yml up --build`.
It passes only `STAGING_DATABASE_URL` for database access, not
`DATABASE_URL`, Test/Production URLs or `STAGING_DIRECT_URL`. The general
`docker-compose.yml` remains for non-Staging use; if Staging is started with
nonempty generic, Test or Production database URLs, application configuration
fails closed.
