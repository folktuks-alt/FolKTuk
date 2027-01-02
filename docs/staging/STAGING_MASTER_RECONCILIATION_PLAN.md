# FolkTuk Staging Master Reconciliation Plan

**Status:** STAGING PREPARED - LIVE EXECUTION PENDING
**Canonical scope:** GCP Staging and Neon Staging
**Working branch:** `reconciliation/represent-current-workspace`
**Working HEAD:** `d866f4cdd7f3f513fe6c9afbb40c7f0428ceef6b`
**Last reconciled:** 2026-12-25

## A. Document governance

### Purpose and scope

This document is the central repository-maintained coordination record for
FolkTuk ST-01 through ST-12. It reconciles GCP staging, Neon staging,
repository implementation, hosted verification and live operational readiness.

It does not authorize infrastructure, spending, IAM, secrets, migrations or
deployment.

### Canonical-document authority

Existing documents remain authoritative for their technical detail:

- [External Approval Register](../project-governance/STAGING_EXTERNAL_APPROVAL_REGISTER.md)
- [Infrastructure Resource Inventory](../project-governance/STAGING_INFRASTRUCTURE_RESOURCE_INVENTORY.md)
- [IAM and Security Matrix](../project-governance/STAGING_IAM_AND_SECURITY_MATRIX.md)
- [Deployment Dependency Plan](../project-governance/STAGING_DEPLOYMENT_DEPENDENCY_PLAN.md)
- [Cost and Budget Assessment](../project-governance/STAGING_COST_AND_BUDGET_ASSESSMENT.md)
- [Operational Recovery Plan](../project-governance/STAGING_OPERATIONAL_RECOVERY_PLAN.md)
- [Managed Media Staging Readiness Checklist](../project-governance/MANAGED_MEDIA_STAGING_READINESS_CHECKLIST.md)
- [Managed Media Migration Rehearsal Plan](../project-governance/MANAGED_MEDIA_MIGRATION_REHEARSAL_PLAN.md)
- [Managed Media Implementation Plan](../project-governance/MANAGED_MEDIA_IMPLEMENTATION_PLAN.md)
- [Managed Media Engine Module Register](../project-governance/MANAGED_MEDIA_ENGINE_MODULE_REGISTER.md)
- [Project Decisions Register](../project-governance/PROJECT_DECISIONS_REGISTER.md)
- [Project Progress and Handover](../project-governance/PROJECT_PROGRESS_AND_HANDOVER.md)
- [Database Configuration](../DATABASE_CONFIGURATION.md)

This master plan summarizes and sequences those records. It does not replace
approval evidence or technical specifications.

### Status definitions

Track these dimensions separately:

1. **Owner approval:** Approved, design-approved, pending approval, rejected or
   not required.
2. **Repository implementation:** Complete, partial, missing or not applicable.
3. **External implementation:** Implemented, partial, not started or not
   applicable.
4. **Verification:** Verified, failed, not performed or pending live evidence.
5. **Outstanding work:** Exact unresolved technical or authorization item.
6. **Dependencies:** Prerequisite stages or evidence.
7. **Required authorization:** No action, explicit approval, or separately
   authorized external execution.

Documentation or a configuration template is not evidence of external
implementation or verification.

### Evidence requirements

- Owner approval requires explicit recorded source and date.
- Repository implementation requires source paths and applicable tests.
- External implementation requires live target evidence, not proposed names.
- Verification requires command output, hosted run evidence or live target
  evidence.
- A GitHub-hosted container test is not live Cloud Run verification.
- A repository unit test is not live GCS, Pub/Sub, Neon or WIF verification.

Existing approvals cannot be silently reopened or downgraded. ST-01 is narrowly
scoped to billing-account association and the USD $20 Staging spending
boundary. Approval of one stage does not authorize subsequent stages.

### Change history

| Date | Change |
|---|---|
| 2026-12-24 | Created the master GCP/Neon staging reconciliation plan from existing canonical records and source evidence. |
| 2026-12-25 | Added read-only Neon Staging evidence: the approved pooled host is reachable, targets `neondb`, and has 10 completed baseline migrations. |
| 2026-12-25 | Reconciled the master document with the current approval register and added explicit GCP/Neon evidence separation. |
| 2026-12-25 | ST-01 exact account `billingAccounts/015399-7E64D1-E11ABC` and live association/budget action were supplied; live implementation remains blocked by unavailable/elevation-blocked Google Cloud CLI tooling. |
| 2026-12-25 | Live billing was verified under the exact account and the billing budgets API was enabled. The USD $20 budget `26714a62-4581-4059-9dde-6dba11a1dee1` was subsequently created with 50/80/100% current-spend thresholds. |
| 2026-12-25 | ST-03/ST-04 GCS/PubSub resources and API runtime GCS/PubSub IAM were live-verified. ST-07 database secret was created and live-verified; migration direct URL and origins remain pending. |
| 2026-12-25 | ST-07 origin/direct preparation resolved web `https://staging.folktuk.com`, API `https://api-staging.folktuk.com`, private scanner/no public scanner DNS and direct host `ep-autumn-dew-zat0182t.c-2.eu-west-2.aws.neon.tech`; direct read-only connection verified `neondb`, no direct secret/DNS/origin resource changed, and both proposed DNS names have no resolved record. |
| 2026-12-26 | ST-09 disposable PostgreSQL 18 rehearsal passed on merged `main` at GitHub-hosted run `51937793327`. The migration rehearsal, schema verification and synthetic-session/MFA evidence passed; this did not modify Neon. |
| 2026-12-26 | ST-10 GitHub `staging` environment was read-only verified: migration secrets are present, deployment branch policy permits only `main`, and required reviewer protection is configured. Neon Console was signed out; no target backup/snapshot evidence was available, so no migration was dispatched. |
| 2026-12-26 | ST-10 follow-up: Neon Console verified project `divine-sun-22909949`, Staging branch `br-gentle-heart-zaxgxkkr`, direct endpoint and `neondb`; branch parent is production. Neon provides rolling 6-hour PITR, with no snapshot or schedule. Read-only duplicate-email preflight found zero groups. Owner authorized all 23 migrations pending on `main`; workflow run `51947160126` is waiting for the required GitHub reviewer, and no migration step has started. |
| 2026-12-26 | ST-10 run `51947160126` passed the reviewer gate but failed before Prisma connected: the protected pooled URL did not satisfy the required `sslmode=verify-full` guard. Read-only ledger verification still shows 10 applied migrations, zero unfinished and zero rolled-back; no SQL migration was applied. |
| 2026-12-26 | With owner authorization, GitHub Staging secrets `STAGING_DATABASE_URL` and `STAGING_DIRECT_URL` were replaced from verified Staging credentials using `sslmode=verify-full`; both endpoints passed read-only probes. Secret values were not read back. Retry run `51952354584` on `main` is waiting for `SCOTHUBS`; no migration steps have started. |
| 2026-12-26 | ST-10 retry `51952354584` completed successfully on `main` commit `77c77a02644315279eb3b76d64e7f3d01256170c`. All 23 pending migrations applied. Read-only verification confirmed 33/33 applied, no unfinished/rolled-back rows, expected schema columns/index, and no stale session backfill rows. |
| 2026-12-26 | Read-only direct Neon verification passed at `ep-autumn-dew-zat0182t.c-2.eu-west-2.aws.neon.tech` for `neondb`; no direct secret/DNS change occurred. |
| 2026-12-25 | ST-07 database secret was created and live-verified with enabled version 1 and API runtime secretAccessor; migration direct URL and origins remain separate. |
| 2026-12-25 | ST-09 disposable rehearsal execution was requested and explicitly not authorized for publication or workflow dispatch; the live Neon migration remains untouched. |
| 2026-12-25 | ST-03/ST-04 provisioning was approved and completed: both GCS buckets and all three Pub/Sub resources, the GCS finalize notification and Google-managed dead-letter forwarding bindings are live. Runtime/consumer and end-to-end behavior remain unverified. |
| 2026-12-25 | The USD $20 project-scoped monthly budget `26714a62-4581-4059-9dde-6dba11a1dee1` was created with 50/80/100% current-spend thresholds. |

## B. Programme-wide status

ST-10 Neon migrations are complete and verified. Staging is not generally
deployment-ready: Neon branch data sanitization, GCP application deployment,
origins, media-specific migration and operational verification remain separate
gates.

## C. Master stage register

| Stage | Scope | Owner approval | Repository implementation and source evidence | GCP external implementation evidence | Neon external implementation evidence | Verification evidence | Outstanding work | Dependencies | Exact next action | Closed |
|---|---|---|---|---|---|---|---|---|---|---:|
| ST-01 | GCP billing association and USD $20 spending boundary | **APPROVED 2026-12-24** for billing association and the spending boundary only; exact account/budget action confirmed 2026-12-25 | [Approval register](../project-governance/STAGING_EXTERNAL_APPROVAL_REGISTER.md) and [cost assessment](../project-governance/STAGING_COST_AND_BUDGET_ASSESSMENT.md) reconciled | **IMPLEMENTED — BILLING AND BUDGET**: project is ACTIVE and billing-enabled; USD $20 project budget exists | **NOT APPLICABLE** | Live project/billing association and budget ID `26714a62-4581-4059-9dde-6dba11a1dee1` with 50/80/100% thresholds verified | Notification delivery and actual usage validation | Billing administrator; ST-12 monitoring follow-up | Verify notification delivery and monitor live usage; do not increase the ceiling | No |
| ST-02 | GCP project, region, resource names and ownership | Project and region confirmed; live names reconciled 2026-12-25 | [Resource inventory](../project-governance/STAGING_INFRASTRUCTURE_RESOURCE_INVENTORY.md) and staging workflows | **PARTIALLY VERIFIED**: Artifact Registry, publisher/deployer/API/Web identities and scanner runtime identity exist; Scanner service exists but its latest revision is unready; API/Web services absent | **NOT APPLICABLE** | Run `53308728546` and read-only service inspection verified revision `folktuk-media-scanner-staging-00002-gub`, image digest, runtime identity, `Ready=False`, no latest-ready revision, no traffic, and no service IAM bindings | Implement owner-approved 2 GiB Scanner limit through reviewed PR and protected retry; live service remains on the failed 1 GiB revision until then | ST-01 does not itself satisfy this gate | Merge the reviewed Scanner memory-limit correction, then retry through the protected deployment workflow | No |
| ST-03 | GCS quarantine and approved buckets | Names approved 2026-12-20; provisioning approved 2026-12-25 | [GCS storage adapter](../../apps/api/src/media/adapters/gcs-media-storage.provider.ts) and [inventory](../project-governance/STAGING_INFRASTRUCTURE_RESOURCE_INVENTORY.md) | **IMPLEMENTED — GCS**: both buckets live in `europe-west2` with Standard storage, uniform access and public-access prevention | **NOT APPLICABLE** | Quarantine lifecycle Delete age 7 verified; signed upload, promotion and public-access behavior not tested | Runtime IAM, signed upload/delivery, lifecycle and promotion verification | ST-05/ST-07/ST-11 | Bind runtime permissions and run live GCS smoke tests | No |
| ST-04 | Pub/Sub finalize, processing and dead-letter resources | Names and exact settings approved 2026-12-25 | [Pub/Sub adapter](../../apps/api/src/media/adapters/google-pubsub-media-processing-event-source.ts), [CLI](../../apps/api/scripts/recover-media-dead-letters.mjs) and [approval register](../project-governance/STAGING_EXTERNAL_APPROVAL_REGISTER.md) | **IMPLEMENTED — PUB/SUB**: finalize/dead-letter topics, processing/review subscriptions and GCS notification live | **NOT APPLICABLE** | Exact retry/retention/dead-letter settings live-verified; end-to-end delivery and API consumer IAM not tested | API runtime subscription permission and live delivery/recovery | ST-05/ST-07/ST-11 | Authorize and verify API runtime consumer permission, then run live Pub/Sub recovery tests | No |
| ST-05 | IAM, runtime identities and WIF | **APPROVED IN PRINCIPLE 2026-12-21**; API GCS/Pub/Sub runtime bindings approved 2026-12-25; remaining deployer/scanner-identity actions authorized 2027-01-01 | [IAM matrix](../project-governance/STAGING_IAM_AND_SECURITY_MATRIX.md) and staging publisher/deployer workflows | **PARTIAL**: WIF/publisher/deployer/API/Web identities live; scanner runtime account live; deployer custom Cloud Run role and scanner ActAs/OpenID bindings live; Scanner service exists with no service-level IAM bindings; API/Web services absent | **NOT APPLICABLE** | WIF, Artifact Registry, API GCS custom roles/signBlob, Pub/Sub subscriber, deployer custom role and scanner identity live-verified; Scanner service IAM policy read-only verified empty | Scanner/API invoker bindings and Cloud Run platform image-pull verification remain outstanding | ST-01/ST-02/ST-03/ST-04/ST-06/ST-07 | Apply/verify only the exact service-level invokers through the approved deployment workflow | No |
| ST-06 | ClamAV scanner and scanner Cloud Run runtime | A/B/D: design/provisional/hosted verification approved or complete; C/E/F pending | [Scanner Dockerfile](../../services/clamav-scanner/Dockerfile), [entrypoint](../../services/clamav-scanner/entrypoint.sh) and [verification workflow](../../.github/workflows/scanner-container-verification.yml) | **PARTIAL — Scanner service remains unready**: logger correction starts ClamAV farther into initialization, but revision `folktuk-media-scanner-staging-00002-gub` exceeded the 1 GiB limit | **NOT APPLICABLE** | Hosted real-container run `53306138532` passed; Cloud Logging for deployment run `53308728546` reports `Memory limit of 1024 MiB exceeded with 1065 MiB used`, followed by a failed startup TCP probe on port 8080 | Implement the owner-approved 2 GiB Staging Scanner limit through reviewed PR and verify live startup without reducing signature coverage. C provenance policy, E operator rehearsal and F monitoring/cost evidence remain | ST-01/ST-02/ST-05/ST-07/ST-11/ST-12 | Verify the 2 GiB correction through protected Staging deployment; retain the $20/month ceiling and measure actual usage/cost | No |
| ST-07 | Secrets, environment configuration, origins and domains | Database and protected migration secret presence verified; DNS/origins pending | [Environment examples](../../apps/api/.env.staging.example), [media environment validation](../../apps/api/src/media/media-config.ts) and [database configuration](../../apps/api/src/prisma/database-config.ts); local Staging key names reconciled | **PARTIAL**: database/JWT/MFA/active-version secrets exist; API runtime secretAccessor verified; domains absent | Pooled/direct Neon hosts verified for `neondb`; protected GitHub `STAGING_DIRECT_URL` presence verified, secret value remains protected; DNS and origin resources absent | Repository environment/tests, GitHub secret-name/protection checks and read-only Neon verification passed | DNS, HTTPS origins, CORS and callbacks | ST-01/ST-02/ST-05/ST-11 | Configure origins/DNS only under their separate approval; do not recreate database secrets | No |
| ST-08 | Budget controls and resource limits | USD $20 ceiling approved 2026-12-19; live controls implemented for ST-01 scope | [Cost assessment](../project-governance/STAGING_COST_AND_BUDGET_ASSESSMENT.md) | **IMPLEMENTED — BUDGET**: USD $20 project budget exists; API enabled | **NOT APPLICABLE** | Budget ID and 50/80/100% thresholds live-verified | Notification channel delivery and live usage/cost validation | ST-12 plus live usage evidence | Verify notification delivery and monitor usage without changing the ceiling | No |
| ST-09 | Neon Staging isolation and disposable rehearsal | **APPROVED AND VERIFIED** for disposable PostgreSQL rehearsal only | [Database configuration](../DATABASE_CONFIGURATION.md), [rehearsal plan](../project-governance/MANAGED_MEDIA_MIGRATION_REHEARSAL_PLAN.md) and [rehearsal workflow](../../.github/workflows/postgres18-migration-rehearsal.yml) | **NOT APPLICABLE**: disposable rehearsal did not use GCP | **PARTIALLY VERIFIED**: Staging branch `br-gentle-heart-zaxgxkkr` is parented to Production branch `br-hidden-wind-za492twl`. Aggregate-only read-only check found 3 users, 3 profiles, 4 posts, 3 comments and 1 community; 2 password hashes; no DOB, profile phone/legal name/avatar/banner values, or queried session/token/MFA/recovery/export records. No row values inspected; provenance/sanitization remains unverified | Disposable rehearsal run `51937793327` passed; exact Staging target and read-only transaction verified; no Production connection or database write | Obtain approved sanitization evidence or owner classification before application traffic; keep unmerged media migration separate | ST-10 migration complete; data-isolation disposition remains open | Resolve data-isolation evidence before deployment | No |
| ST-10 | Prisma migration readiness and Staging migration | **APPROVED 2026-12-26** for all 23 migrations pending on `main`, against the verified Staging branch, with production-parent lineage and PITR-only recovery accepted; owner confirmed the configured collaborator `SCOTHUBS` remains the required reviewer | [Prisma target guard](../../apps/api/src/prisma/database-config.ts), [schema](../../apps/api/prisma/schema.prisma) and [migration workflow](../../.github/workflows/staging-migrate.yml) | **NOT APPLICABLE** | **VERIFIED FOR THE MAIN BATCH AND MANAGED-MEDIA MIGRATION**: project `divine-sun-22909949`, branch `br-gentle-heart-zaxgxkkr`, database `neondb`; 34/34 migrations applied, 0 rolled back; managed-media table, columns, indexes, foreign keys and enums verified | Run `51952354584` applied the original 33-migration ledger. Run `53144822332` applied managed-media migration `20261219000000_add_managed_media_foundation` successfully after protected environment approval. | No outstanding migration work for the approved media migration; GCP deployment and data-isolation prerequisites remain | ST-09 disposable rehearsal; owner authorization; required reviewer approval | ST-10 batch and managed-media migration closed; do not treat this as ST-11 deployment approval | Yes |
| ST-11 | GCP application deployment and integration verification | **Approved for controlled Staging deployment attempts 2027-01-02**, including the owner-approved Scanner increase to 2 GiB; unrelated provisioning/migration scope remains separate | [Publisher](../../.github/workflows/staging-publisher.yml), [deployer](../../.github/workflows/staging-deployer.yml), [runtime dispatch](../../.github/workflows/staging-runtime.yml) and [recovery script](../../scripts/staging-deployment-recovery.mjs) | **IN PROGRESS — BLOCKED at Scanner readiness**: Scanner remains private and unready; API/Web were not deployed | ST-10 migration ledger/schema is verified; API runtime connectivity and application deployment/integration are not verified | PR #20 merged as `1754cdad2796dcaa7ac70f8a6304bec739943182`; publisher run `53308007066` succeeded; deploy run `53308728546` passed input validation and baseline capture but failed Scanner readiness due to a 1,024 MiB memory limit exceeded at 1,065 MiB usage; rollback restoration passed | Implement the approved 2 GiB Scanner limit through reviewed PR, then retry using protected publisher/deployer workflows and verify all services, identities, traffic and integrations; preserve the USD $20/month ceiling | ST-01 through ST-10 as applicable | Merge the reviewed Scanner memory-limit correction, then retry through the protected deployment workflow | No |
| ST-12 | Monitoring, recovery, rollback and operations | Pending | [Operational recovery plan](../project-governance/STAGING_OPERATIONAL_RECOVERY_PLAN.md) and [recovery tests](../../scripts/staging-deployment-recovery.test.mjs) | **NOT STARTED**: no live monitoring or operational recovery rehearsal | **NOT VERIFIED**; no live monitoring, recovery or rollback rehearsal exists | Repository rollback tests passed; live operational rehearsal not performed | Live dashboards, alerts, cost baselines and operator rehearsal | ST-06/ST-11/ST-10/ST-09 | Authorize live monitoring and recovery rehearsal | No |

### ST-04 repository/live-policy reconciliation (2027-01-02)

- Focused Pub/Sub consumer and dead-letter recovery tests pass:
  11 tests across the Google Pub/Sub adapter and media recovery service.
- Live processing subscription policy confirms:
  60-second ack deadline, five delivery attempts, seven-day message retention,
  finalize topic `folktuk-staging-media-finalize`, and dead-letter topic
  `folktuk-staging-media-dead-letter`.
- The API runtime and Pub/Sub service agent are both verified as subscription
  consumers/subscriber where applicable; the dead-letter review subscription
  exists at the approved 60-second/7-day configuration.
- Remaining ST-04 live evidence is an end-to-end GCS finalize event,
  ACK/NACK/retry behavior, duplicate delivery, dead-letter reprocessing and
  privacy-safe operational logging.

### ST-06 repository-only closure (2027-01-02)

- Hosted ClamAV container verification remains established evidence from run
  `51361404807`.
- Repository scanner code now includes bounded request handling, fail-closed
  signature and daemon checks, fixed response contracts and private temporary
  files. API `/health/ready` now includes scanner health when the media scanner
  is configured, while database readiness remains independently verified.
- The Staging deployer workflow attaches the live scanner runtime identity
  `folktuk-staging-scanner@project-b34c4fa4-3cc5-4cf6-95b.iam.gserviceaccount.com`,
  uses `ingress=all`, `--no-allow-unauthenticated`, scale-to-zero limits,
  port 8080 and an authenticated `/health` readiness probe.
- Repository tests now verify scanner identity alignment and deployer runtime
  flags. Focused health/scanner/workflow tests pass.
- Remaining ST-06 work is external: live Cloud Run service provisioning,
  authenticated scanner/API invoker bindings, Freshclam egress/signature
  provenance, live health/scan evidence and live cost/recovery measurements.
  No Cloud Run service or external resource was changed.

## ST-11 remediation reconciliation (2027-01-01)

Repository-level ST-11 blockers have been assessed and corrected where
authorized. External resource, publication and migration actions remain
separate decisions.

### Managed-media migration

- Migration `20261219000000_add_managed_media_foundation` was published through
  PR #16 and merged to `main` at `275b7e8d2ae04e0e690c805237dccf2ae6242f4d`.
- Protected workflow run `53144822332` completed successfully on
  2027-01-01. Read-only Staging verification confirmed 34/34 migrations
  applied, 0 rolled back, and the `MediaAsset` table, media/profile columns,
  indexes, foreign keys and enums present.
- Prisma schema validation, API lint/build and web build pass.
- Migration inventory and managed-media rehearsal assertions now explicitly
  verify the media table, columns, indexes and foreign keys.
- PR #16 published and merged the complete implementation. Protected workflow
  run `53144822332` applied managed-media migration
  `20261219000000_add_managed_media_foundation` successfully. Live migration
  verification found 34/34 migrations applied and 0 rolled back.

### ST-05 IAM

Live evidence verifies WIF, publisher/deployer identity bindings, API and Web
runtime identities, API GCS and Pub/Sub bindings, custom GCS roles, signer
role, secrets, Artifact Registry and deployer ActAs on API/Web runtimes.

Missing for deployment:

- Scanner runtime service account.
- API invoker binding on the private scanner service.
- Deployer invoker binding on the scanner readiness service.
- Deployer Cloud Run get/update permissions and scanner/API/Web service policy
  permissions required by the workflow.
- Explicit Cloud Run service creation authorization, if absent services are
  to be created by the deployer.
- Cloud Run platform image-pull access verification, if not already satisfied.

These are external IAM/resource actions. No new IAM grant was attempted.

### ST-06 scanner

GitHub-hosted run `51361404807` remains valid hosted-container evidence.
The repository scanner Dockerfile, entrypoint, health and fail-closed behavior
passed repository/hosted verification. No live Cloud Run scanner service,
runtime identity or OIDC invoker verification exists. Provisioning and live
verification require separate authorization.

### ST-07 origins and CORS

Repository origin wiring now includes:

- `WEB_APP_URL=https://staging.folktuk.com`
- `NEXT_PUBLIC_API_URL=https://api-staging.folktuk.com`
- `STAGING_COOKIE_SITE=folktuk.com`

The deployer and runtime workflows now validate the approved origins and cookie
site. API CORS and refresh-origin validation use `WEB_APP_URL`; Web builds use
`NEXT_PUBLIC_API_URL`.

External DNS, Cloud Run custom-domain mappings, TLS certificates, live CORS,
cookie and DNS verification remain missing.

### ST-04 Pub/Sub and ST-09 data isolation

Pub/Sub payload parsing and duplicate delivery handling are corrected in the
API adapter and tested. Live processing subscription IAM already exists.
End-to-end live delivery/recovery still requires a separately authorized
Staging smoke test.

The live Staging demo cleanup is closed. Post-cleanup read-only evidence found:

- zero users, profiles, posts, comments, communities, memberships and likes;
- zero sessions, refresh tokens, MFA factors/codes/challenges;
- zero verification, recovery, export or personal security records;
- zero `MediaAsset` rows and no `MediaAsset` table;
- only two lifecycle audit events retained for the completed cleanup.

This closes the known demo-data isolation issue. It does not prove unrelated
Staging historical data provenance; no unrelated data was examined or changed.

### ST-11 repository and deployment status

Repository-only ST-11 preparation is complete. The deployment workflow,
immutable image inputs, candidate readiness, traffic snapshot and compensating
rollback implementation are source-verified. Focused recovery tests pass.

An owner-approved controlled Staging deployment was attempted. ST-11 remains
incomplete because Scanner failed readiness and multiple integration/release
gates remain:

- `folktuk-media-scanner-staging` exists but is unready and has no primary
  traffic allocation; API and Web services remain absent.
- `staging.folktuk.com` and `api-staging.folktuk.com` do not resolve.
- No Cloud Run domain mappings or TLS certificates exist.
- Scanner/API invoker bindings and live platform image-pull verification are
  still pending; the failed Scanner service IAM policy is empty and the service
  remains private.
- Live GCS/Pub/Sub finalize delivery and Pub/Sub recovery smoke evidence remain
  pending.
- Live data isolation is limited to the completed demo-cleanout verification;
  unrelated production-parented Staging data provenance was not established.
- The active-version label configuration is confirmed: Secret Manager secret
  `folktuk-staging-mfa-active-version`, version `1`, has payload `v1`; the GitHub
  `Staging` environment variable `MFA_TOTP_ACTIVE_KEY_VERSION` is `v1`; and the
  `main` deployer workflow passes that variable to the API as
  `MFA_TOTP_ACTIVE_KEY_VERSION`. The API treats it as the active keyring label.
- **Keyring consistency check: PASS.** The existing
  `validateMfaTotpKeyConfiguration()` validator was run through the API's
  repository Jest/`ts-jest` setup. A temporary check captured Secret Manager
  version `1` of `folktuk-staging-mfa-keyring` and
  `folktuk-staging-jwt-secret` directly in memory, suppressed child-process
  output, and passed them with active label `v1`. The validator passed:
  active label `v1` exists in the keyring, keyring entries are valid 256-bit
  values, entries are unique, and key material is independent of JWT-derived
  keys. No key material or keyring contents were printed, logged, persisted,
  or included in artifacts.
- The temporary validation spec was removed and all in-memory secret references
  were cleared. No secret, GitHub variable, IAM, DNS, infrastructure,
  deployment or migration state was changed.
- Approved ST-11 deployment run `53294654031` passed protected input validation
  but stopped at pre-release traffic capture because
  `folktuk-media-scanner-staging` did not yet exist. No Cloud Run candidate was
  deployed. Repository recovery logic was then corrected to represent absent
  first-deployment services as an explicit baseline, preserving existing
  fail-closed behavior for unrelated missing or unreadable services. Rollback
  skips services that had no baseline allocation and reports incomplete
  recovery if such a service was already promoted; it never claims full
  rollback in that case. Focused recovery tests pass 10/10 and the Staging
  workflow contract passes 3/3.
- Approved deployment run `53298311338` reached scanner creation and failed at
  `gcloud run deploy` because Cloud Run rejects `--no-traffic` for a new
  service. No services were created; API and Web steps were skipped. PR #19
  corrected first creation by keeping new services private during
  authenticated readiness checks, configuring exact service-level invokers,
  and delaying public API/Web access until candidate verification. It merged
  as `bc94e9e0010aab1bc0ec08a03510ebb91714b28f`.
- Approved deployment run `53303877803` on merged `main` passed protected
  input validation and absent-baseline capture, then created the private
  Scanner service and failed while starting its first revision. Cloud Run
  reported `HealthCheckContainerError`; revision logs show ClamAV could not
  lock `/dev/null` as its log file, exited before creating
  `/run/clamav/clamd.ctl`, and never listened on port 8080. API/Web deployment
  and promotion were skipped. Read-only inspection confirmed the service has
  no latest-ready revision or primary traffic allocation and its service IAM
  policy has no bindings. The recovery step reported incomplete rollback
  because a service remained after an absent baseline. No API/Web service was
  created, and no public access or service IAM binding was added by this run.
- PR #20 merged as `1754cdad2796dcaa7ac70f8a6304bec739943182` after required
  review and successful CI, including hosted real-container verification
  `53306138532`. It adds `LogFileUnlock yes` to the ClamAV configuration and
  safely captures the existing unready/no-primary-traffic service as a
  distinct baseline.
- Protected publisher run `53308007066` on merged `main` successfully built
  and published immutable API, Web and Scanner images:
  - API: `sha256:b01240caed336d7d069c75c21de41c9d83ad67a12a07e52717ed593e6e4701fc`
  - Web: `sha256:42c68cf62f0aac0291f781b47244b62f77ed7d4e75948dcae8569812c1ef6a3e`
  - Scanner: `sha256:870d41ff3ceca4aeb784a604723f3ced75afa86d799e4b3621a3734838afa486`
- Protected deployment run `53308728546` passed input validation and traffic
  baseline capture, then failed at **Deploy scanner Cloud Run service**.
  Cloud Run revision `folktuk-media-scanner-staging-00002-gub` reported
  `HealthCheckContainerError`; Cloud Logging reports
  `Memory limit of 1024 MiB exceeded with 1065 MiB used`, followed by a
  failed startup TCP probe on port 8080. API/Web deployment, traffic
  promotion and public-access steps were skipped; baseline restoration passed.
- Read-only verification confirms the Scanner service uses the published
  Scanner digest and dedicated runtime identity, remains `Ready=False` with
  no latest-ready revision or traffic, and has no service IAM bindings. It is
  the only Staging Cloud Run service; API and Web remain absent. No
  configuration or IAM change was made to address the memory failure.
- The `staging-runtime.yml` dispatch `53307529221` ended in
  `startup_failure` before creating jobs; no deployment action ran. The
  existing protected publisher and deployer workflows were then invoked
  directly.
- The next decision is whether to investigate safe Scanner memory reduction
  within the approved 1 GiB limit or approve a revised Cloud Run memory limit.
  Do not retry deployment until that decision is recorded. An interim
  dispatch `53303579616` was canceled before protected input validation or
  deployment steps.
- Owner decision recorded 2027-01-02: approve a 2 GiB memory limit for the
  Staging Scanner only, retaining 1 vCPU, max 2 instances, concurrency 2,
  30-second timeout, min 0/scale-to-zero and full signature coverage. The
  change is pending implementation and review; the live service remains on
  the failed 1 GiB revision. The USD $20/month ceiling is unchanged, and
  actual memory/cost sufficiency is not yet validated.
- The authorized read-only permission `run.services.getIamPolicy` was added
  to the existing `folktuk_staging_service_deployer` custom role. That
  project-level custom-role binding remains limited to the Staging deployer
  service account; no invocation or policy-mutation permission was added by
  this role update.

### Consolidated external ST-11 authorization package

External deployment approval must cover the following exact sequence:

1. Verify or publish immutable `sha256:*` digests for
   `folktuk-media-scanner`, `folktuk-api` and `folktuk-web` in
   `europe-west2-docker.pkg.dev/project-b34c4fa4-3cc5-4cf6-95b/folktuk-staging`.
2. Deploy Scanner `folktuk-media-scanner-staging` under
   `folktuk-staging-scanner@project-b34c4fa4-3cc5-4cf6-95b.iam.gserviceaccount.com`,
   min 0/max 2, 1 vCPU/2 GiB (owner-approved 2027-01-02), concurrency 2,
   timeout 30 seconds and port 8080. Verify memory and cost; preserve the
   USD $20/month ceiling.
3. Deploy API `folktuk-api-staging` under
   `folktuk-staging-api-runtime@project-b34c4fa4-3cc5-4cf6-95b.iam.gserviceaccount.com`
   and exact `folktuk-staging-database-url`, `folktuk-staging-jwt-secret`,
   `folktuk-staging-mfa-keyring` Secret Manager references.
4. Deploy Web `folktuk-web-staging` under
   `folktuk-staging-web-runtime@project-b34c4fa4-3cc5-4cf6-95b.iam.gserviceaccount.com`
   with `NEXT_PUBLIC_API_URL=https://api-staging.folktuk.com`.
5. Apply scanner/API invoker permissions and exact runtime/platform IAM.
   The deployer custom role
   `projects/project-b34c4fa4-3cc5-4cf6-95b/roles/folktuk_staging_service_deployer`
   contains only Cloud Run create/get/getIamPolicy/update/setIamPolicy and
   operation-get permissions. The additional project-level policy-read
   permission is read-only; the custom role remains bound only to the Staging
   deployer.
   `roles/iam.serviceAccountOpenIdTokenCreator` is self-bound on the deployer
   service-account resource only.
6. Create Cloud Run domain mappings and add the exact Cloud Run-generated
   TXT/A/CNAME records for `staging.folktuk.com` and
   `api-staging.folktuk.com`; verify TLS before public traffic.
7. Verify scanner health/scan, API readiness, Web route, CORS/cookie behavior,
   GCS signed operations and Pub/Sub finalize/retry/dead-letter delivery.
8. Promote Scanner, API and Web in that order only after all candidate
   readiness checks pass. Preserve the pre-release traffic snapshot and restore
   every attempted service if promotion fails.

No image digest, domain record, runtime secret value or database credential is
printed or changed by this package. The package is not approval to execute.

## D. GCP staging baseline

### Confirmed project

| Item | Evidence | Status |
|---|---|---|
| Project ID | `project-b34c4fa4-3cc5-4cf6-95b` | Confirmed by owner 2026-12-20 |
| Project number | `471360516161` | Confirmed by owner 2026-12-20 |
| Region | `europe-west2` | Approved planning region |
| Billing account | `billingAccounts/015399-7E64D1-E11ABC` supplied for approved ST-01 action | Live association and budget implementation not verified |
| Resource existence | Not verified live | No GCP resource is asserted to exist |

### Resource inventory

| Resource | Name/status | External state |
|---|---|---|
| API Cloud Run | `folktuk-api-staging`; proposed/workflow-defined | NOT VERIFIED |
| Web Cloud Run | `folktuk-web-staging`; proposed/workflow-defined | NOT VERIFIED |
| Scanner Cloud Run | `folktuk-media-scanner-staging`; ST-06-A/B approved design; no live service evidence | NOT VERIFIED |
| Artifact Registry | Repository `folktuk-staging` in `europe-west2-docker.pkg.dev/project-b34c4fa4-3cc5-4cf6-95b`; workflow-defined | NOT VERIFIED |
| Quarantine GCS | `folktuk-staging-media-quarantine`; approved name only | NOT VERIFIED |
| Approved GCS | `folktuk-staging-media-approved`; approved name only | NOT VERIFIED |
| Finalize Pub/Sub topic | `folktuk-staging-media-finalize`; approved name/architecture only | NOT VERIFIED |
| Processing Pub/Sub subscription | `folktuk-staging-media-processing`; approved name/architecture only | NOT VERIFIED |
| Dead-letter Pub/Sub topic | `folktuk-staging-media-dead-letter`; approved name/architecture only | NOT VERIFIED |
| Proposed review subscription | `folktuk-staging-media-dead-letter-review`; proposal only | NOT VERIFIED |
| API runtime identity | `folktuk-staging-api-runtime@project-b34c4fa4-3cc5-4cf6-95b.iam.gserviceaccount.com`; live | LIVE ACCOUNT; GCS/PubSub/Secret Manager bindings verified |
| Scanner runtime identity | `folktuk-staging-scanner@project-b34c4fa4-3cc5-4cf6-95b.iam.gserviceaccount.com`; live | LIVE ACCOUNT; no resource role; Cloud Run service absent |
| Web runtime identity | `folktuk-staging-web-runtime@project-b34c4fa4-3cc5-4cf6-95b.iam.gserviceaccount.com`; live | LIVE ACCOUNT; no resource role; Cloud Run service absent |
| Publisher identity | `folktuk-staging-publisher@project-b34c4fa4-3cc5-4cf6-95b.iam.gserviceaccount.com`; repository-declared | NOT VERIFIED |
| Deployer identity | `folktuk-staging-deployer@project-b34c4fa4-3cc5-4cf6-95b.iam.gserviceaccount.com`; repository-declared | NOT VERIFIED |
| WIF pool/provider | `github-staging` / `folktuk-staging-runtime`; repository-declared | NOT VERIFIED |
| Secret Manager | Live: `folktuk-staging-database-url`, `folktuk-staging-jwt-secret`, `folktuk-staging-mfa-active-version`, `folktuk-staging-mfa-keyring` | PARTIALLY VERIFIED |
| Budget controls | USD $20 ceiling; approved 50/80/100% notifications | NOT IMPLEMENTED |

### Resolved origin and DNS configuration

The following origin/DNS values are repository configuration decisions for ST-07;
they are not live DNS or Cloud Run evidence:

| Surface | Resolved HTTPS origin/DNS name | External state |
|---|---|---|
| Web | `https://staging.folktuk.com` / `staging.folktuk.com` | NOT IMPLEMENTED |
| API | `https://api-staging.folktuk.com` / `api-staging.folktuk.com` | NOT IMPLEMENTED |
| Scanner | No public DNS name planned; keep scanner private | NOT APPLICABLE |

### ST-07 repository-only reconciliation (2027-01-02)

Repository origin wiring is now fail-close verified:

- `WEB_APP_URL=https://staging.folktuk.com`
- `NEXT_PUBLIC_API_URL=https://api-staging.folktuk.com`
- `STAGING_COOKIE_SITE=folktuk.com`

API startup environment validation rejects mismatched or missing Staging
Web/API/cookie values. The deployer and runtime workflows pass and validate
the same values. API CORS uses `WEB_APP_URL` and refresh-origin checks require
the configured Web origin. Refresh cookies are HttpOnly, Secure and
SameSite=None for Staging, with the `__Host-` cookie name.

Read-only external checks found no Cloud Run domain mappings and neither
`staging.folktuk.com` nor `api-staging.folktuk.com` resolved. The base
`folktuk.com` domain uses registrar Namecheap DNS servers. No DNS zone,
domain mapping or TLS certificate was created.

Exact future procedure, after separate authorization:

1. Create the API custom-domain mapping for
   `api-staging.folktuk.com` to `folktuk-api-staging`.
2. Create the Web custom-domain mapping for
   `staging.folktuk.com` to `folktuk-web-staging`.
3. Capture the exact verification TXT and DNS resource records returned by
   Cloud Run domain mappings; do not guess or use arbitrary A/CNAME values.
4. Add only those verified records at the `folktuk.com` DNS authority.
5. Wait for Cloud Run TLS and DNS verification, then verify HTTPS status,
   certificate, CORS preflight, refresh cookie and Web-to-API credentialed
   requests.

## E. Neon staging baseline

### Evidence state

Neon Console read-only inspection verified project `FolkTuk`
(`divine-sun-22909949`) in AWS Europe West 2 (London), and the `Folktuk
staging` branch (`br-gentle-heart-zaxgxkkr`). The branch was created from
`folktuk production` (`br-hidden-wind-za492twl`); logical branch separation is
verified, but sanitization of any inherited production data is not.

The repository configuration establishes:

| Item | Repository fact | External verification |
|---|---|---|
| Neon project | `FolkTuk`, ID `divine-sun-22909949`, AWS Europe West 2 (London) | VERIFIED in Neon Console |
| Staging branch | `Folktuk staging`, ID `br-gentle-heart-zaxgxkkr`; parent `folktuk production`, ID `br-hidden-wind-za492twl` | VERIFIED in Neon Console; inherited-data sanitization is not verified |
| Staging pooled host | `ep-autumn-dew-zat0182t-pooler.c-2.eu-west-2.aws.neon.tech` | Read-only connection and repository guard match |
| Staging direct host | `ep-autumn-dew-zat0182t.c-2.eu-west-2.aws.neon.tech` | Verified in branch connection details; repository guard matches |
| Staging database name | `neondb` | Verified in Neon Console and read-only database connection |
| Runtime variable | `STAGING_DATABASE_URL` | Protected GitHub environment secret updated with `sslmode=verify-full`; read-only connection passed; value not read back |
| Migration variable | `STAGING_DIRECT_URL` | Protected GitHub environment secret updated with `sslmode=verify-full` for the verified direct host; read-only connection passed; value not read back |
| Recovery | Neon Backup & Restore reports rolling 6-hour point-in-time restore; no snapshot or schedule; snapshots unavailable for this child branch | VERIFIED in Neon Console; PITR-only recovery explicitly accepted for this migration |
| Migration inventory | `main` merge commit `275b7e8d2ae04e0e690c805237dccf2ae6242f4d` contains 34 migration directories. Read-only live ledger verification confirms 34 applied, 0 unfinished, 0 rolled back. Run `53144822332` applied managed-media migration `20261219000000_add_managed_media_foundation`. | GitHub `main` tree, workflow logs and read-only live ledger/schema checks verified |
| Environment isolation | Staging is a distinct Neon branch, but its parent is the production branch; aggregate-only checks show populated user/profile/content tables and cannot establish sanitization | Branch identity and read-only transaction verified; no row values inspected; data provenance remains unverified |

Prisma 7 configuration, schema validation and migration inventory are
source-verified. The PostgreSQL 18 disposable rehearsal passed in run
`51937793327`. Run `51952354584` applied all 23 pending migrations in the
original `main` batch. Run `53144822332` then applied the published
managed-media migration successfully after protected environment approval.
Read-only ledger and schema verification confirm 34/34 applied and 0 rolled back.

Outstanding Neon work:

1. Resolve whether the production-parented Staging branch contains approved,
   sanitized data before application traffic.
2. Complete remaining GCP deployment, origin, media and operations gates
   under their separate approvals.
3. Managed-media migration is complete; remaining work is GCP deployment,
   origin, IAM, scanner and media-provider verification.
4. Verify API runtime connectivity and end-to-end Staging behavior.

No secret value or connection string is recorded in this document.

## F. Cross-environment dependency map

```mermaid
flowchart LR
  GH[GitHub Actions main branch] --> WIF[WIF repository trust]
  WIF --> PUB[Artifact Registry publisher]
  WIF --> DEP[Cloud Run deployer]
  PUB --> AR[Artifact Registry]
  AR --> SC[Scanner Cloud Run]
  AR --> API[API Cloud Run]
  AR --> WEB[Web Cloud Run]
  SEC[Secret Manager] --> API
  IAM[Runtime identities and IAM] --> SC
  IAM --> API
  IAM --> WEB
  API --> NEON[Neon Staging]
  API --> GCS[Quarantine and approved GCS]
  GCS --> PS[Finalize Pub/Sub]
  PS --> SUB[Processing subscription]
  SUB --> API
  API --> SC
  MIG[Protected Prisma migration workflow] --> NEON
  MON[Monitoring and budgets] --> OPS[Operational recovery]
  DEP --> SC
  DEP --> API
  DEP --> WEB
```

Rules:

- WIF is not established by workflow source alone.
- Artifact publication is not deployment.
- Cloud Run deployment is not migration approval.
- Migration is not database connectivity evidence.
- GCS/Pub/Sub existence is not live scanner or API integration evidence.
- Monitoring is not operational readiness until it is live and rehearsed.

## G. Stage closure and progression rules

A stage closes only when:

- Its approval scope is evidenced.
- Required implementation exists.
- Applicable verification has passed.
- Outstanding blockers are resolved or explicitly accepted.
- Dependent records agree with this master register.

Design approval does not imply provisioning or live verification.

Recommended execution order:

1. ST-01 exact billing account implementation and evidence.
2. ST-02 name confirmation.
3. ST-03 GCS provisioning and verification.
4. ST-04 Pub/Sub provisioning and verification.
5. ST-05 IAM/WIF implementation and verification.
6. ST-06 scanner provisioning and live Cloud Run verification.
7. ST-07 secrets, origins and domains.
8. ST-08 cost controls and usage baselines.
9. ST-09 disposable PostgreSQL rehearsal (complete); resolve Staging data
   isolation before application traffic.
10. ST-10 `main` migration batch (complete); managed-media migration remains
    separate and unapplied.
11. ST-11 application deployment and integration.
12. ST-12 monitoring, recovery and rollback.

Later stages must not inherit closure from earlier documentation alone.

## Reconciliation of existing records

- [STAGING_EXTERNAL_APPROVAL_REGISTER.md](../project-governance/STAGING_EXTERNAL_APPROVAL_REGISTER.md)
  remains authoritative for owner decisions and approval boundaries.
- [STAGING_INFRASTRUCTURE_RESOURCE_INVENTORY.md](../project-governance/STAGING_INFRASTRUCTURE_RESOURCE_INVENTORY.md)
  remains authoritative for proposed resources and dependency boundaries.
- [STAGING_IAM_AND_SECURITY_MATRIX.md](../project-governance/STAGING_IAM_AND_SECURITY_MATRIX.md)
  remains authoritative for exact proposed permissions and WIF trust.
- [STAGING_DEPLOYMENT_DEPENDENCY_PLAN.md](../project-governance/STAGING_DEPLOYMENT_DEPENDENCY_PLAN.md)
  remains authoritative for deployment order and rollback.
- [MANAGED_MEDIA_STAGING_READINESS_CHECKLIST.md](../project-governance/MANAGED_MEDIA_STAGING_READINESS_CHECKLIST.md)
  is reconciled to repository-prepared/live-execution-pending status.
- [DATABASE_CONFIGURATION.md](../DATABASE_CONFIGURATION.md) remains authoritative
  for Neon and environment isolation.

No approval in this plan supersedes or expands the existing owner evidence.
