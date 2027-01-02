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
verified in Neon Console. The Staging branch identity, parent and connection
target were independently rechecked on 2026-12-26. This inventory records
branch topology, not deployment or credential status. Test migration evidence
is recorded separately; current Development and Production migration status
is not inferred here. Staging migration and data-isolation evidence is recorded
below.

The owner confirmed that the Staging branch `br-gentle-heart-zaxgxkkr` maps to
database `neondb` at direct host
`ep-autumn-dew-zat0182t.c-2.eu-west-2.aws.neon.tech` and pooled host
`ep-autumn-dew-zat0182t-pooler.c-2.eu-west-2.aws.neon.tech`. The application
accepts only these exact Staging hosts and database name. Neon Console and a
read-only Staging connection independently verified the mapping on
2026-12-26.

### Staging migration and data-isolation evidence (2026-12-26)

- Neon Staging branch `br-gentle-heart-zaxgxkkr` is a child of Production
  branch `br-hidden-wind-za492twl`. The owner's acceptance of that lineage for
  the approved migration did not establish that inherited data was sanitized.
- Protected workflow run `51952354584` applied the 23 migrations pending on
  `main` commit `77c77a02644315279eb3b76d64e7f3d01256170c`. Read-only ledger
  verification found 33/33 migrations applied, with none unfinished or rolled
  back. This does not include the worktree-only managed-media migration.
- An aggregate-only read-only query used the repository-guarded Staging pooled
  endpoint, verified database `neondb` and `transaction_read_only=on`, and
  enabled TLS certificate verification. It found 3 users, 3 profiles, 4
  posts, 3 comments and 1 community. Two user rows have a password hash; no
  date-of-birth, profile phone number, legal name, avatar URL or banner URL
  values are present. The queried session, refresh-token, MFA, verification,
  recovery and personal-data-export record counts were zero.
- No email addresses, names, IDs, post/comment contents, hashes, tokens or
  other row values were read or recorded. Aggregate counts do not establish
  whether the remaining user/profile/content values are synthetic or
  sanitized. Treat Staging data as production-derived until approved
  sanitization evidence or an owner-approved classification is available.
- The query performed no DDL, DML or migration and did not connect to
  Production.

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

### Staging demo cleanup owner classification (owner task label ST-09; 2026-12-27)

- The owner classified all three Staging accounts and their associated content
  as demo data and confirmed that all are in scope for removal. This is an
  owner classification, not independent provenance or sanitization evidence,
  and supersedes the earlier pending-classification condition. No account is
  to be preserved.
- A repository-guarded, read-only transaction verified database `neondb` and
  `transaction_read_only=on` on branch `br-gentle-heart-zaxgxkkr`. It confirmed
  3 users, 3 profiles, 4 posts, 3 comments, 1 community, 1 membership and
  3 dependent post likes. No unexpected external authors/members, legal holds
  or account audit/recovery references were found. The Staging `MediaAsset`
  table is absent; external object storage was not inspected.
- Neon Console showed six hours of PITR history and no snapshot or schedule on
  this child branch. Official Neon documentation supports child-branch restore
  and describes a pre-restore backup branch, but restore replaces the entire
  branch timeline and all databases on it. The owner later authorized a bounded
  disposable-branch rehearsal. One temporary target branch was created; the
  rehearsal stopped before creating its child source, writing a marker, or
  restoring. Recovery adequacy is not demonstrated; no cleanup may proceed
  until recovery is adequately demonstrated.
- No cleanup, database write, restore, snapshot, deployment or application
  traffic change occurred. A project-row click unexpectedly
  opened the `folktuk production` branch overview (`br-hidden-wind-za492twl`),
  exposing branch/project metadata only. No Production database connection,
  query or modification occurred. This breached the no-Production-access
  boundary; navigation was stopped and returned to the project list. Actual
  cleanup still requires separate written authorization for the exact target
  and reviewed dependency closure.
- The application finalizer only deletes accounts after their scheduled
  deletion deadline, checks legal holds and records lifecycle audit evidence.
  The one-off demo cleanup path must explicitly address this lifecycle boundary
  and preserve required audit/retention records; no immediate-deletion path is
  currently authorized.

### Staging demo cleanup recovery-readiness status (2026-12-27)

- **Target:** Neon project `divine-sun-22909949`, Staging branch
  `br-gentle-heart-zaxgxkkr`, database `neondb`. The branch-specific Console
  page showed six-hour PITR and no snapshot or schedule; snapshots are
  unavailable for this child branch. A read-only catalog check confirmed
  `neondb` and `postgres` are connectable databases; no `postgres` contents
  were queried.
- **Temporary copy and rehearsal update (2026-12-28):** Target
  `st09-recovery-target-20261227`, `br-rough-mode-za3giia7`, parent
  `br-gentle-heart-zaxgxkkr`, now has no expiry after the authorized Console
  change. Child source `st09-recovery-source-20261227`,
  `br-sweet-water-zazsgvy0`, was created under it, with expiry Dec 29, 2026,
  9:10:40 AM GMT+1. The Console created one compute endpoint on the child,
  contrary to the initial no-compute requirement. The owner subsequently
  approved proceeding with this endpoint, without changing plan or other
  endpoints. A synthetic marker table and one marker row were written only on
  target `neondb`; read-only checks confirmed one target marker and no marker
  table in the source branch. The target Backup & Restore UI's source selector
  is disabled at `folktuk production`, so no restore was attempted. Both
  branches remain retained.
- **Recovery finding:** Neon documentation explains the disabled child control:
  children cannot be created from an expiring branch. Neon documents creating
  children from any existing branch and its Restore API supports a different
  branch as `source_branch_id`; these capabilities are documented but not
  rehearsed on this project. The detailed options, cost/impact assessment and
  exact approval gate are maintained in
  [STAGING_OPERATIONAL_RECOVERY_PLAN.md](./project-governance/STAGING_OPERATIONAL_RECOVERY_PLAN.md).
- **Recovery scope and external state:** A Neon restore replaces the entire
  branch timeline, all databases/schemas and interrupts connections; it is not
  limited to `neondb`. Neon recovery does not restore GCS objects. The
  governance record reports the quarantine and approved buckets live, but no
  current object inventory was performed, and the Staging database has no
  `MediaAsset` table for reconciliation.
- **Lifecycle and status:** Preserve the existing account-finalization grace,
  legal-hold checks and required lifecycle/audit retention; no immediate-delete
  shortcut is approved. Recovery remains unproven, and demo cleanup remains
  pending its own execution authorization. The earlier ST-10 PITR-only approval
  applied to the migration, not this cleanup. No Production database was
  connected to or queried. The cross-branch Restore API requires an authorized
  credential in the execution environment; none was available in this session.
  Do not use the UI's Production-sourced restore control.

### Neon recovery API diagnostic update (2026-12-29)

- Operator-provided result from a read-only branches GET: HTTP 400 at
  approximately 11:56 CET; content type, parsed error fields, and branch list
  were unavailable. The returned identifier `a71846667d2e0b70-AMS` resembles a
  Cloudflare Ray ID, but the diagnostic did not report the originating header,
  so it is not verified as a Cloudflare identifier or Neon request ID. The
  precise rejection cause is unknown.
- The current execution environment had no process-scoped `NEON_API_KEY` and
  no installed `neonctl`; no live API call occurred during this follow-up.
  Current branch existence and expiry are unverified. The historically
  recorded source expiry time has passed, but this does not establish whether
  Neon still retains the source.
- A separate read-only one-GET investigation script is prepared at
  `%TEMP%\folktuk-neon-api-readonly-investigation.ps1`. Recovery remains
  incomplete and demo cleanup remains pending. No database, Production
  contents, or `postgres` database was accessed in this follow-up.

### Read-only Neon Console check (2026-12-29)

- Console metadata showed 5 branches in project `divine-sun-22909949`.
  Staging `br-gentle-heart-zaxgxkkr` is listed, expires `Never`, and has parent
  `folktuk production`. Recovery target `br-rough-mode-za3giia7` is listed,
  expires `Never`, and has parent Staging. The target overview displayed one
  database and one compute endpoint.
- Recovery source `br-sweet-water-zazsgvy0` was absent from the current
  displayed branch list. Its current existence and the reason it is absent
  remain unverified; its historical expiry time has passed. The target's
  Backup & Restore view showed a six-hour history window sourced from
  `folktuk production`; no restore action was taken.
- This was branch metadata inspection only. No Production branch was opened,
  no database content was accessed, and no resources were changed. Recovery
  remains paused; do not recreate the source or proceed with restore/cleanup
  without resolving the API issue and explicit authorization for the revised
  operation.

### Staging demo-data cleanup readiness (2027-01-01)

- Repository evidence confirms the historical Staging scope as 3 users,
  3 profiles, 4 posts, 3 comments, 1 community and 1 community membership.
  A prior guarded read-only query found 3 post likes and no unexpected external
  authors/members, active legal holds or account audit/recovery references.
  Those counts are baseline evidence only and require a live target-set
  preflight before cleanup.
- The owner has classified all three Staging accounts and associated
  community/content as demo data. Cleanup must use exact live IDs and count
  checks, not names or email heuristics.
- The actual Prisma relationships are sufficient to define a safe transaction:
  user cascades profile/content/security data; post cascades comments,
  likes/reactions and post media; community cascades memberships/community
  media and detaches posts. Account/legal-hold and audit relationships must
  be preflighted and preserved under 180-day lifecycle policy.
- The existing account finalizer is a 30-day, single-account lifecycle
  worker. It is not a bulk cleanup procedure and does not delete GCS objects.
  A dedicated operator procedure, environment guard and unexpected-record
  abort are required implementation changes.
- Media cleanup remains separate. The live Staging media migration is not
  recorded as applied and the database no longer records the old
  `MediaAsset` state in the historical evidence. GCS was not inventoried.
  A future cleanup must inventory exact objects, match metadata/generations,
  and reconcile database and object state without assuming Neon restore covers
  GCS.
- Recovery target `br-rough-mode-za3giia7` is not an independent backup and
  does not protect GCS. The previous source `br-sweet-water-zazsgvy0` is absent
  from the known Console evidence and remains unverified. Demo cleanup is
  NOT READY until recovery/backup, exact live scope, audit/hold, database
  transaction, and GCS authorization gates are satisfied.

### Staging demo-cleanup tooling (2027-01-01)

The repository includes `scripts/staging-demo-cleanup.mjs` and
`scripts/staging-demo-cleanup.test.mjs`. It is dry-run by default and rejects
unknown environments, non-Staging database variables and unsupported
allowlist fields. Database execution requires explicit authorization and exact
Staging project, branch, pooled endpoint and `neondb` identity.

The database stage checks exact record IDs and counts, legal holds, external
references and unexpected records, then uses one transaction with lifecycle
audit evidence and before/after verification. GCS planning is separate and
cannot delete objects; live GCS deletion remains separately authorized.
MediaAsset rows block database cleanup until separate GCS evidence exists.

### Live Staging demo cleanup completion (2027-01-01)

The live cleanup completed transactionally at operation ID
`staging-demo-cleanup-1798804074077`. The pre-cleanup live scope was 3 users,
3 profiles, 4 posts, 3 comments, 1 community, 1 membership and 3 post likes.
Post-verification returned zero users, profiles, posts, comments, communities,
memberships or likes. No active legal holds or MediaAsset rows were present.

The exact deleted user IDs were:
`cmvwrybns0000ukwc66bcf7jp`,
`cmvxg73z30000ncwcb4fypmo7`, and
`cmvy41kju00007wwc8h1nt1b8`.
Associated exact profile, post, comment, community, membership and like IDs
were removed in the same transaction. Started/completed lifecycle audit events
were recorded.

Two timeout attempts were verified rolled back unchanged before the successful
explicit PostgreSQL transaction. Exact GCS demo-prefix listings found zero
objects in both Staging buckets; no GCS deletion was performed. Production was
not accessed or modified.

### Managed-media migration live application (2027-01-01)

- PR #16 merged into `main` at merge commit
  `275b7e8d2ae04e0e690c805237dccf2ae6242f4d`.
- Protected GitHub workflow run `53144822332` was approved and completed
  successfully on `main`.
- Read-only Staging verification for project `divine-sun-22909949`, branch
  `br-gentle-heart-zaxgxkkr`, database `neondb`, confirmed migration
  `20261219000000_add_managed_media_foundation` finished at
  `2027-01-01T13:49:51.202Z`, with no rolled-back state and one applied step.
- The migration ledger contains 34 total migrations, 34 applied and 0 rolled
  back. `MediaAsset` exists with the approved media columns, 11 live indexes,
  6 media/profile foreign keys and all managed-media enums.
- No migration, database or schema change was applied during this read-only
  verification; verification was performed after the approved workflow run.
