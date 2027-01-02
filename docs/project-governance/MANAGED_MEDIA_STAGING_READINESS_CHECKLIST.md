# FolkTuk Managed Media Engine — Staging Readiness Checklist

**Status:** STAGING PREPARED — LIVE EXECUTION PENDING
**Decision date:** 2026-12-20
**Canonical authority:** This is the definitive Staging readiness record for the Managed Media Engine.

Repository-side Staging infrastructure preparation is complete. The separate
owner-review register is ready at
[STAGING_EXTERNAL_APPROVAL_REGISTER.md](./STAGING_EXTERNAL_APPROVAL_REGISTER.md),
which records ST-05 as approved in principle subject to live verification and
ST-06 as pending owner review. These statuses preserve live-execution-pending
classification and do not authorize external action.

The approval package also includes:

- [Staging Master Reconciliation Plan](../staging/STAGING_MASTER_RECONCILIATION_PLAN.md)
- [Staging Infrastructure Resource Inventory](./STAGING_INFRASTRUCTURE_RESOURCE_INVENTORY.md)
- [Staging Deployment and Dependency Plan](./STAGING_DEPLOYMENT_DEPENDENCY_PLAN.md)
- [Staging IAM and Security Matrix](./STAGING_IAM_AND_SECURITY_MATRIX.md)
- [Staging Cost and Budget Assessment](./STAGING_COST_AND_BUDGET_ASSESSMENT.md)
- [Managed Media Migration Rehearsal Plan](./MANAGED_MEDIA_MIGRATION_REHEARSAL_PLAN.md)
- [Staging Operational Recovery and Rollback Plan](./STAGING_OPERATIONAL_RECOVERY_PLAN.md)
- [Staging External Approval Register](./STAGING_EXTERNAL_APPROVAL_REGISTER.md)

## 1. Readiness decision

Repository-side Staging preparation is complete. Live execution remains blocked
or pending separate owner authorization and external evidence.

| Category | Current staging preparation status |
|---|---|
| PASS — Repository complete and verified | Media source/configuration, migration inventory, scanner container test, workflow contract, deployment recovery and focused API/database tests |
| PREPARED — Ready for approval or external execution | Publisher/deployer/runtime workflows, immutable image contract, Cloud Run candidate/readiness/rollback sequence, GCS/Pub/Sub/IAM/secret plans, migration rehearsal and operator recovery plans |
| BLOCKED — Requires a technical fix or evidence | No repository-side technical blocker is established by the current evidence; external live evidence remains required |
| APPROVAL REQUIRED — Requires explicit user authorization | ST-02 exact names, ST-06 provisioning, ST-07 origins/DNS, any future media migration not present on `main`, ST-11 deployment and ST-12 monitoring/budget |
| LIVE VERIFICATION REQUIRED — Can only be proven in Staging | WIF/IAM, GCS, Pub/Sub, Cloud Run, DNS/origins, inherited-data isolation, API runtime, monitoring, cost, rollback and operator recovery |

Implemented and locally verified:

- Provider-independent Media Engine module and lifecycle.
- GCS, Pub/Sub and ClamAV adapter source.
- Sharp validation and re-encoding.
- Profile/post/community API and frontend contracts.
- Mocked upload, completion, attachment, removal and delivery journeys.
- Configuration validation and proposed migration artifact.
- Staging deployment traffic snapshot validation, sequential promotion,
  compensating rollback and per-service failure simulations.

External/live verification remains unavailable:

- GCP billing implementation, resource configuration and live verification.
- Private bucket IAM and public-access prevention.
- Pub/Sub topic/subscription/dead-letter behavior and live recovery rehearsal.
- Cloud Run scanner deployment, signature freshness and live recovery rehearsal.
- Signed URL, object generation, delivery and cache behavior.
- Migration execution and target database rehearsal.
- Staging cost, alerting and live recovery evidence.
- Dead-letter subscription naming/IAM and separate operator credential delivery.

Repository recovery implementation status:

- A bounded, Staging-only dead-letter recovery API operation requires
  authenticated Platform Owner access.
- A bounded operator CLI pulls configured dead-letter work and acknowledges only
  explicit approved, rejected or already-completed outcomes.
- Focused API and CLI tests cover matching work, malformed events, missing or
  mismatched sources, duplicate/concurrent claims, retry/permanent failures,
  authorization and unavailable configuration.
- These tests do not prove live Pub/Sub, GCS, IAM or Cloud Run behavior.
- ST-04's dead-letter subscription name/settings and live resource
  prerequisites remain unresolved. Staging therefore remains NOT
  STAGING-READY.

## 2. Exact Staging resource inventory

The GCP project identity and both GCS bucket names are confirmed/approved by
owner records. No live bucket, service account, secret or domain is established
by repository source or by this decision record.

| Resource | Required configuration | Repository status |
|---|---|---|
| GCP project | `project-b34c4fa4-3cc5-4cf6-95b` (number `471360516161`), billing account and `GCP_PROJECT_ID` | Project identity confirmed; ST-01 billing/spending boundary approved but exact billing account and live implementation remain external |
| Region | `europe-west2` | Approved planning direction |
| API Cloud Run service | Container, service identity, HTTPS domain, secrets, database config | Repository deployment workflow prepared; no live deployment |
| Web Cloud Run service | Container, `NEXT_PUBLIC_API_URL`, HTTPS domain | Repository deployment workflow prepared; no live deployment |
| Scanner Cloud Run service | Proposed `folktuk-media-scanner-staging` in `europe-west2`; bounded ClamAV container, OIDC audience, CPU/memory, timeout and signature updates | ST-06 package is pending owner review; service/configuration not provisioned |
| Quarantine GCS bucket | Name `folktuk-staging-media-quarantine`; live `europe-west2`, Standard, uniform access, public prevention and 7-day lifecycle | Live 2026-12-25; runtime signed upload/promotion verification pending |
| Approved GCS bucket | Name `folktuk-staging-media-approved`; live `europe-west2`, Standard, uniform access and public prevention | Live 2026-12-25; runtime promotion/delivery verification pending |
| Pub/Sub topic | `folktuk-staging-media-finalize` for GCS finalize notifications | Live 2026-12-25 with GCS notification and publisher IAM |
| Pub/Sub pull subscription | `folktuk-staging-media-processing`; 60-second ack, 10/600-second backoff, 5 attempts, 7-day retention | Live 2026-12-25; API consumer IAM and delivery verification pending |
| Dead-letter topic/subscription | `folktuk-staging-media-dead-letter`; review subscription `folktuk-staging-media-dead-letter-review`; 7-day retention | Live 2026-12-25 with forwarding IAM; operator and delivery verification pending |
| API service identity | Live `folktuk-staging-api-runtime@project-b34c4fa4-3cc5-4cf6-95b.iam.gserviceaccount.com`; see [STAGING_IAM_AND_SECURITY_MATRIX.md](./STAGING_IAM_AND_SECURITY_MATRIX.md) for exact scopes. The API signs the quarantine V4 upload, so `storage.objects.create` is required on quarantine as well as approved. | Live identity and GCS/PubSub/Secret Manager bindings verified; scanner invoker remains pending |
| Scanner service identity | Live `folktuk-staging-scanner@project-b34c4fa4-3cc5-4cf6-95b.iam.gserviceaccount.com`: no GCS/Pub/Sub/database permission in current HTTP adapter | Live identity created; no resource role; Cloud Run service and live invoker verification remain pending |
| Pub/Sub API consumer | Subscription receive/ack/nack co-located with API; no separate processor identity | Proposed IAM; subscription and live identity unverified |
| Budget/alerts | USD 10/16/20 alerts | Not configured |

## 3. Required environment and secret inventory

Validated in `validateMediaEnvironment` for `APP_ENV=staging`:

- `GCP_PROJECT_ID`
- `GCS_QUARANTINE_BUCKET`
- `GCS_APPROVED_BUCKET`
- `PUBSUB_MEDIA_SUBSCRIPTION`
- `MEDIA_SCANNER_URL`
- `MEDIA_SCANNER_AUDIENCE`

Optional bounded values:

- `GCS_SIGNED_URL_EXPIRY_SECONDS` — default 300, maximum 900.
- `MEDIA_SCANNER_TIMEOUT_MS` — default 15000, maximum 120000.

Existing required runtime values remain:

- `STAGING_DATABASE_URL`
- `JWT_SECRET`
- `MFA_TOTP_ACTIVE_KEY_VERSION`
- `MFA_TOTP_KEYRING_JSON`
- `WEB_APP_URL`
- `NEXT_PUBLIC_API_URL`

No real project IDs, bucket names, endpoints, secret values or service-account
keys are stored in source.

## 4. Deployment sequence

1. Confirm billing-account association and Staging spending authorization for
   the already-confirmed GCP project; obtain exact London-region pricing
   approval.
2. Confirm the target project, region, domains, DNS and service identities.
3. Create private quarantine and approved buckets with uniform bucket-level
   access, no public access, lifecycle rules and object metadata policy.
4. Create Pub/Sub topic, pull subscription, dead-letter topic and retry policy.
5. Create least-privilege API and scanner identities; assign the API identity
   the co-located Pub/Sub subscription receive/ack/nack scope.
6. Build and deploy the scanner Cloud Run service with pinned ClamAV and
   signature update procedure.
7. Verify scanner health, OIDC audience and stale-signature fail closed behavior.
8. Deploy API and web Cloud Run services with environment-specific secrets.
9. Run a disposable database migration rehearsal.
10. Publish the worktree-only media migration to `main` through its separately
    authorized change process, then obtain a separate controlled Staging
    migration approval before applying it.
11. Run live GCS upload/promotion/delivery, Pub/Sub duplicate/retry, scanner,
    authorization, replacement/deletion and recovery tests.
12. Configure monitoring, budget alerts and runbooks.
13. Rehearse rollback and recovery before release.

## 5. Rollback and recovery

- Application rollback: retain the previous Cloud Run revision and route traffic
  back only after checking database compatibility.
- Database rollback: migration rollback requires a separately approved,
  reviewed procedure; do not drop the media tables or URL columns blindly.
- Object rollback: quarantine and approved bucket lifecycle rules must not
  delete evidence needed for incident investigation.
- Scanner rollback: retain the previous pinned scanner image/signature bundle.
- Pub/Sub rollback: preserve topic/subscription and dead-letter configuration;
  reprocess only idempotently and after ownership/generation verification.
- Recovery: stuck processing records must be moved to failed state, retained
  objects quarantined, and operator recovery recorded without exposing scanner
  internals.

## 6. Migration readiness

The proposed migration is:

`apps/api/prisma/migrations/20261219000000_add_managed_media_foundation/migration.sql`

Repository evidence:

- Prisma schema validates.
- Prisma client generation succeeds.
- Migration inventory tracks 34 migrations.
- Migration rehearsal manifest includes the media migration.
- Local migration inventory and rehearsal utility tests pass.
- Neon Console verified Staging branch `br-gentle-heart-zaxgxkkr` and
  `neondb`; the branch parent is `folktuk production`. Sanitization of any
  inherited production data has not been verified.
- Aggregate-only read-only verification on 2026-12-26 confirmed the pinned
  Staging database and `transaction_read_only=on`. Counts: 3 users, 3 profiles,
  4 posts, 3 comments and 1 community. Two user rows have password hashes;
  queried session, refresh-token, MFA, verification, recovery and export
  records are zero. No email, name, identifier, content or token values were
  read. These counts cannot establish that remaining data is sanitized.
- Workflow `51952354584` applied the 23 migrations pending on `main`.
  Read-only verification found 33/33 migrations applied, no unfinished or
  rolled-back rows, expected schema columns/indexes, and no stale session
  backfill rows.
- The worktree-only managed-media migration is not on `main` and remains
  unapplied; it was not part of this ST-10 run.

Remaining:

- ST-09 disposable PostgreSQL 18 rehearsal is complete. GitHub-hosted run
  `51937793327` passed 29 canonical migrations, 4 proposed migrations,
  schema verification, synthetic data/relationship and MFA checks. It did not
  modify Neon.
- Verify `MediaAsset`, media enums, indexes, foreign keys and profile media
  references against the schema.
- Verify `CommunityMemberRole.MODERATOR` behavior.
- Resolve the production-parent data-sanitization question before application
  traffic; Neon project/branch identity and the 33-migration ledger are
  verified.
- Publish the managed-media migration and obtain separate target-environment
  migration authorization before applying it.

## 7. Security acceptance

Not accepted until live evidence proves:

- No public/anonymous bucket access.
- Exact-object signed upload and delivery URLs expire and cannot authorize
  another object.
- Object metadata and generation checks prevent stale or cross-owner upload.
- Scanner unavailable/stale/inconclusive results never approve media.
- Duplicate finalize events cannot promote twice.
- Private profile/post/community delivery rechecks resource authorization.
- Replacement/deletion revoke old object access and cleanup.
- Secrets and service-account keys never reach browser, logs or source.
- Monitoring exposes only privacy-safe operational metadata.

## 7.1 Current local validation evidence

- Current focused workflow/configuration validation:
  - workflow contract test: 3/3 passed;
  - media configuration/database/migration tests: 47/47 passed;
  - deployment recovery tests: 8/8 passed.
- Current full API unit rerun: 72 suites passed, 584 tests passed,
  1 test skipped.
- Current Playwright rerun: 98 tests passed; 1 live-profile-privacy test is
  guarded and could not run because `LIVE_E2E_FIXTURES` was not supplied.
  This is a live-fixture prerequisite, not a successful live verification.
- Prior repository-state full API suite evidence: 68 suites passed, 561 tests
  passed, 1 skipped. It is historical evidence and was not rerun in this
  reconciliation.
- Prior media/provider focused suites and browser journeys are retained as
  historical evidence; they are not a current live-environment result.
- API lint/build passed.
- Web lint/build passed.
- Prisma schema validation and client generation passed.
- Migration inventory/rehearsal utility tests passed.
- `git diff --check` passed.
- Web build now includes a direct `app/not-found.tsx` route; the previous
  Next build `_not-found` invariant is corrected.
- Docker Compose configuration validation was unavailable because Docker is
  not installed in the current environment.
- Staging Compose and workflow YAML files were parsed with the local
  `js-yaml` parser; this validates syntax, not Docker Compose semantics or live
  GCP resource configuration.
- Workflow YAML parsing: 4/4 relevant workflow files parsed.
- API lint/typecheck and API build passed in the current repository state.
- `git diff --check` passed.
- Canonical local-link check passed for 12 staging/managed-media documents.

## 8. Cost readiness

Approved ceiling: USD $20/month for combined Staging GCS, Pub/Sub, Cloud Run,
transfer/CDN and scanner operations.

Current evidence:

- Official GCS storage and operation pricing is available.
- Official Pub/Sub throughput pricing is available.
- Official Cloud Run pricing is available but London-specific billing-account
  SKU and Tier 2 effective rates remain unvalidated.
- Scanner CPU/memory/runtime, network transfer and logging are unvalidated.
- Local Docker/container execution is unavailable in the current workstation
  because Docker CLI/daemon is not installed. GitHub-hosted run `51361404807`
  completed the actual container build and clean/EICAR, malformed,
  stale-signature, daemon-unavailable, missing-signature and startup-failure
  checks; this is container-test evidence, not live Cloud Run evidence.
- ST-06-B runtime values (1 vCPU, 1 GiB, max 2, concurrency 2, 30-second
  timeout and scale-to-zero) are APPROVED — PROVISIONAL DESIGN ONLY, SUBJECT
  TO LIVE VALIDATION and are not live resource measurements or deployment
  authorization. Startup signature update, daemon readiness, cold-start,
  peak CPU/memory and maximum-instance behavior remain unverified.
- ST-06-C signature lifecycle/provenance is repository-partial: bounded startup
  timeout/freshness/fail-closed checks exist, but live provenance and update
  authenticity remain unverified.
- Scanner `/health` and `/scan` now include a SHA-256 content digest for the
  installed accepted signature database files when fresh. This digest supports
  scan-state correlation, but is not signature provenance or live verification;
  upstream version/authenticity and reproducible package/base provenance remain
  unresolved.
- ST-06-D real container verification completed through GitHub-hosted run
  `51361404807`: actual Docker build, clean/EICAR, malformed, stale-signature,
  daemon-unavailable and missing-signature checks passed. Live Cloud Run,
  ingress/IAM, resource/cost and operational verification remain pending.
- ST-06-E recovery is repository-complete and locally tested; live subscription,
  IAM, credentials and rehearsal remain blockers.
- ST-06-F monitoring/cost/rollback is repository-partial; live baselines,
  alert policies, pricing and rehearsal remain blockers.
- ST-06-A is APPROVED — DESIGN ONLY: the scanner design uses explicit
  `ingress=all` with mandatory IAM authentication and narrowly scoped invoker
  access for the designated API runtime and authorized deployer/readiness
  identities. Unauthenticated invocation remains prohibited. This is not
  API-only network isolation; that topology is not approved. The repository
  workflow declares `--ingress=all`; live resource/IAM/deployment verification
  and authorization remain separate.
- Scanner signature base/package provenance and live Freshclam mirror egress
  remain unverified.

Planning scenarios:

| Scenario | Assumption | Planning estimate |
|---|---|---|
| Low | 100 uploads/month, 2 MiB average, 0.2 GB stored, 1 GB delivery | Under USD $1 |
| Expected | 1,000 uploads/month, 2 MiB average, 2 GB stored, 10 GB delivery | Approximately USD $1-3 |
| High | 10,000 uploads/month, 5 MiB average, 50 GB stored, 100 GB delivery | Approximately USD $13-20 before unvalidated London network/Tier 2 rates |

The ceiling is plausible for expected usage, not proven for high usage.
Alerts at 50%, 80% and 100% are notifications, not hard caps.

## 8.1 Dependency readiness

- Current `npm audit`: 27 findings — 2 low, 21 moderate, 4 high, 0 critical.
- Compatible fixes applied for Next 15.5.31, engine.io-client 6.6.9, ws
  8.23.4, @nestjs/cli 12.0.15, socket.io-adapter 2.5.9 and cross-spawn 7.1.2.
- Remaining high Prisma/effect findings require a breaking Prisma 7 to 6.12
  downgrade and are not applied.
- Remaining Next/postcss findings require a breaking Next 16 migration and are
  not applied.

## 9. Remaining approvals

Repository implementation status: The Staging publisher, deployer and runtime
dispatch workflows are implemented and structurally scoped. A maintained
ClamAV scanner container is included with `/health` and `/scan` on port 8080.
Scanner request handling, its API response contract and candidate-before-traffic
workflow ordering have focused local tests. GitHub-hosted run `51361404807`
verified the actual scanner container; the Staging publisher/deployer/runtime
workflows were not executed against GCP and no live resource was verified.

Scanner hardening evidence:

- The scanner service accepts the full approved 10 MiB decoded image after
  Base64 encoding and rejects malformed/oversized requests.
- Startup fails on signature-update failure or missing/stale signature
  databases; runtime update failures keep health unready until a later
  successful update.
- Local contract tests cover clean, infected, failure, stale-signature,
  unavailable-daemon, bounded-concurrency and client-cancellation behavior.
- Temporary paths are random/private and cleanup is verified for success,
  scanner failure and client cancellation.
- API response mapping requires the scanner's fixed status/reference contract;
  health requires fresh signatures and a ready daemon.
- Deployer workflow probes tagged scanner/API/Web candidates before changing
  primary traffic. It captures previous allocations and attempts compensating
  restoration after promotion failures; live Cloud Run behavior and recovery
  remain unverified.
- Focused local result: all 12 API media suites / 82 tests passed, including
  8 scanner service tests and static workflow ordering checks. API
  type-check/build, scanner JavaScript and entrypoint shell syntax passed;
  publisher/deployer/runtime workflow YAML parsed.
- Local contract tests inject clean/infected outcomes and do not prove real
  ClamAV detection. GitHub-hosted run `51361404807` completed actual Docker
  build and clean/EICAR, malformed, stale-signature, daemon-unavailable,
  missing-signature and startup-failure checks. Live Cloud Run behavior,
  resource use and operational rehearsal remain unverified.
- WIF authentication, IAM permissions, Secret Manager references, scanner
  ingress/egress and Cloud Run traffic/recovery behavior have not been executed
  against Google Cloud. GitHub-hosted run `51361404807` completed the actual
  Docker image build and clean/EICAR/malformed/stale-signature/
  daemon-unavailable/missing-signature behavior. Live Cloud Run resource,
  ingress/IAM and operational behavior remain unverified.

The ST-06 ClamAV scanner service, IAM boundary, runtime limits, authentication,
signature lifecycle, failure/recovery behavior, cost considerations and
pre-provisioning owner decisions are documented in the
[ST-06 package](./STAGING_EXTERNAL_APPROVAL_REGISTER.md#decision-6--clamav-scanner-cloud-run-provisioning-package).
ST-06 remains pending; no scanner resource or identity has been provisioned.

- Confirmed project identity `project-b34c4fa4-3cc5-4cf6-95b`; explicit
  billing-account association and Staging spending authorization.
- Exact bucket, topic, subscription and service-account names.
- IAM and domain/DNS authorization.
- Staging secrets and scanner configuration.
- London-region actual pricing and usage assumptions.
- Separate managed-media migration authorization after its publication to `main`.
- Production budget and deployment authorization.
- ST-05 IAM and WIF approval; exact custom GCS permissions, signing, deployer
  roles, Secret Manager resource IDs and live WIF trust remain in
  [STAGING_IAM_AND_SECURITY_MATRIX.md](./STAGING_IAM_AND_SECURITY_MATRIX.md).

This checklist does not extend or replace the recorded approval scopes. The
ST-10 `main` migration batch was separately authorized and applied; remaining
managed-media migration, deployment and operational actions require their own
applicable approvals.
