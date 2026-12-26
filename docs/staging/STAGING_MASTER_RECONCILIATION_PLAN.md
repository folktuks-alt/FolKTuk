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
| 2026-12-26 | Read-only direct Neon verification passed at `ep-autumn-dew-zat0182t.c-2.eu-west-2.aws.neon.tech` for `neondb`; no direct secret/DNS change occurred. |
| 2026-12-25 | ST-07 database secret was created and live-verified with enabled version 1 and API runtime secretAccessor; migration direct URL and origins remain separate. |
| 2026-12-25 | ST-09 disposable rehearsal execution was requested and explicitly not authorized for publication or workflow dispatch; the live Neon migration remains untouched. |
| 2026-12-25 | ST-03/ST-04 provisioning was approved and completed: both GCS buckets and all three Pub/Sub resources, the GCS finalize notification and Google-managed dead-letter forwarding bindings are live. Runtime/consumer and end-to-end behavior remain unverified. |
| 2026-12-25 | The USD $20 project-scoped monthly budget `26714a62-4581-4059-9dde-6dba11a1dee1` was created with 50/80/100% current-spend thresholds. |

## B. Programme-wide status

Repository-side preparation is complete. Live GCP and Neon execution remains
pending separate approval and evidence.

## C. Master stage register

| Stage | Scope | Owner approval | Repository implementation and source evidence | GCP external implementation evidence | Neon external implementation evidence | Verification evidence | Outstanding work | Dependencies | Exact next action | Closed |
|---|---|---|---|---|---|---|---|---|---|---:|
| ST-01 | GCP billing association and USD $20 spending boundary | **APPROVED 2026-12-24** for billing association and the spending boundary only; exact account/budget action confirmed 2026-12-25 | [Approval register](../project-governance/STAGING_EXTERNAL_APPROVAL_REGISTER.md) and [cost assessment](../project-governance/STAGING_COST_AND_BUDGET_ASSESSMENT.md) reconciled | **IMPLEMENTED — BILLING AND BUDGET**: project is ACTIVE and billing-enabled; USD $20 project budget exists | **NOT APPLICABLE** | Live project/billing association and budget ID `26714a62-4581-4059-9dde-6dba11a1dee1` with 50/80/100% thresholds verified | Notification delivery and actual usage validation | Billing administrator; ST-12 monitoring follow-up | Verify notification delivery and monitor live usage; do not increase the ceiling | No |
| ST-02 | GCP project, region, resource names and ownership | Project and region confirmed; live names reconciled 2026-12-25 | [Resource inventory](../project-governance/STAGING_INFRASTRUCTURE_RESOURCE_INVENTORY.md) and staging workflows | **PARTIALLY VERIFIED**: Artifact Registry and publisher/deployer/API/Web runtime identities exist; scanner, GCS, Pub/Sub and Cloud Run resources are absent | **NOT APPLICABLE** | Live resource-name verification passed for existing identities; remaining names unverified | Owner confirmation of exact remaining names and repository/live mismatch resolution | ST-01 does not itself satisfy this gate | Continue with live inventory and reconcile only approved resource names | No |
| ST-03 | GCS quarantine and approved buckets | Names approved 2026-12-20; provisioning approved 2026-12-25 | [GCS storage adapter](../../apps/api/src/media/adapters/gcs-media-storage.provider.ts) and [inventory](../project-governance/STAGING_INFRASTRUCTURE_RESOURCE_INVENTORY.md) | **IMPLEMENTED — GCS**: both buckets live in `europe-west2` with Standard storage, uniform access and public-access prevention | **NOT APPLICABLE** | Quarantine lifecycle Delete age 7 verified; signed upload, promotion and public-access behavior not tested | Runtime IAM, signed upload/delivery, lifecycle and promotion verification | ST-05/ST-07/ST-11 | Bind runtime permissions and run live GCS smoke tests | No |
| ST-04 | Pub/Sub finalize, processing and dead-letter resources | Names and exact settings approved 2026-12-25 | [Pub/Sub adapter](../../apps/api/src/media/adapters/google-pubsub-media-processing-event-source.ts), [CLI](../../apps/api/scripts/recover-media-dead-letters.mjs) and [approval register](../project-governance/STAGING_EXTERNAL_APPROVAL_REGISTER.md) | **IMPLEMENTED — PUB/SUB**: finalize/dead-letter topics, processing/review subscriptions and GCS notification live | **NOT APPLICABLE** | Exact retry/retention/dead-letter settings live-verified; end-to-end delivery and API consumer IAM not tested | API runtime subscription permission and live delivery/recovery | ST-05/ST-07/ST-11 | Authorize and verify API runtime consumer permission, then run live Pub/Sub recovery tests | No |
| ST-05 | IAM, runtime identities and WIF | **APPROVED IN PRINCIPLE 2026-12-21**; API GCS/PubSub runtime bindings approved 2026-12-25 | [IAM matrix](../project-governance/STAGING_IAM_AND_SECURITY_MATRIX.md) and staging publisher/deployer workflows | **PARTIAL**: WIF/publisher/deployer live; API/Web identities live; API GCS signer/object roles and processing subscriber live | **NOT APPLICABLE** | WIF, Artifact Registry, API GCS custom roles/signBlob and Pub/Sub subscriber live-verified; scanner/runtime/Cloud Run/database secret IAM remain | Scanner/runtime GCS/PubSub/Cloud Run/secret IAM and live service-agent verification | ST-01/ST-02/ST-03/ST-04/ST-06/ST-07 | Verify/authorize remaining exact runtime and service-agent bindings | No |
| ST-06 | ClamAV scanner and scanner Cloud Run runtime | A/B/D: design/provisional/hosted verification approved or complete; C/E/F pending | [Scanner Dockerfile](../../services/clamav-scanner/Dockerfile), [entrypoint](../../services/clamav-scanner/entrypoint.sh) and [verification workflow](../../.github/workflows/scanner-container-verification.yml) | **NOT STARTED**: no live Cloud Run service evidenced | **NOT APPLICABLE** | GitHub-hosted run `51361404807` passed container verification; live Cloud Run not verified | C provenance policy, E operator rehearsal and F monitoring/cost evidence | ST-01/ST-02/ST-05/ST-07/ST-11/ST-12 | Resolve C/E/F and separately authorize/prove provisioning | No |
| ST-07 | Secrets, environment configuration, origins and domains | Database secret complete; direct host verified; DNS/origins pending | [Environment examples](../../apps/api/.env.staging.example), [media environment validation](../../apps/api/src/media/media-config.ts) and [database configuration](../../apps/api/src/prisma/database-config.ts); local Staging key names reconciled | **PARTIAL**: database/JWT/MFA/active-version secrets exist; API runtime secretAccessor verified; domains absent | Pooled/direct Neon hosts verified read-only for `neondb`; migration direct secret, DNS and origin resources remain unverified | Repository environment/tests, secret/policy and direct read-only verification passed | Migration direct URL secret, DNS, HTTPS origins, CORS and callbacks | ST-01/ST-02/ST-05/ST-11 | Approve migration direct secret/DNS/origin resources separately; do not recreate database secret | No |
| ST-08 | Budget controls and resource limits | USD $20 ceiling approved 2026-12-19; live controls implemented for ST-01 scope | [Cost assessment](../project-governance/STAGING_COST_AND_BUDGET_ASSESSMENT.md) | **IMPLEMENTED — BUDGET**: USD $20 project budget exists; API enabled | **NOT APPLICABLE** | Budget ID and 50/80/100% thresholds live-verified | Notification channel delivery and live usage/cost validation | ST-12 plus live usage evidence | Verify notification delivery and monitor usage without changing the ceiling | No |
| ST-09 | Neon Staging isolation and disposable rehearsal | Pending disposal rehearsal and Git publication authorization | [Database configuration](../DATABASE_CONFIGURATION.md), [rehearsal plan](../project-governance/MANAGED_MEDIA_MIGRATION_REHEARSAL_PLAN.md) and [rehearsal workflow](../../.github/workflows/postgres18-migration-rehearsal.yml) | **NOT APPLICABLE** | **PARTIALLY VERIFIED**: read-only connection verified at the approved pooled host to `neondb`; staging branch identity and disposable database remain unverified | Read-only live connection passed; migration ledger showed 10 applied migrations; real disposable rehearsal not performed | Explicitly denied: commit/push or reconciliation-branch workflow dispatch for the isolated rehearsal | ST-10 requires ST-09; no live database should be used | Obtain separate Git publication authorization, then run the existing workflow from `main` | No |
| ST-10 | Prisma migration readiness and Staging migration | Pending migration execution | [Prisma config](../../apps/api/prisma.config.ts), [schema](../../apps/api/prisma/schema.prisma) and [migration workflow](../../.github/workflows/staging-migrate.yml) | **NOT APPLICABLE** | **PARTIALLY VERIFIED**: live `_prisma_migrations` ledger has 10 completed rows; source has 34 migrations and managed-media migration is unapplied | Read-only Prisma/schema/unit tests passed; live ledger proves baseline migrations through `20261103093000_add_feed_indexes` are applied | ST-09 pass, target backup, target branch/connection and owner approval | ST-09/ST-10 approval and target evidence | Separate target migration approval and controlled execution | No |
| ST-11 | GCP application deployment and integration verification | Pending | [Publisher](../../.github/workflows/staging-publisher.yml), [deployer](../../.github/workflows/staging-deployer.yml), [runtime dispatch](../../.github/workflows/staging-runtime.yml) and [recovery script](../../scripts/staging-deployment-recovery.mjs) | **NOT STARTED** | Deployment is separate from ST-10 and no live Neon evidence exists | Workflow-source/recovery tests passed; live deployment not performed | All resource/IAM/secret/domain/migration prerequisites | ST-01 through ST-10 as applicable | Publish/deploy only after explicit ST-11 approval | No |
| ST-12 | Monitoring, recovery, rollback and operations | Pending | [Operational recovery plan](../project-governance/STAGING_OPERATIONAL_RECOVERY_PLAN.md) and [recovery tests](../../scripts/staging-deployment-recovery.test.mjs) | **NOT STARTED**: no live monitoring or rehearsal | **NOT VERIFIED**; no Neon live rehearsal exists | Repository rollback tests passed; live rehearsal not performed | Live dashboards, alerts, cost baselines and operator rehearsal | ST-06/ST-11/ST-10/ST-09 | Authorize live monitoring and recovery rehearsal | No |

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
| API runtime identity | `folktuk-api-staging-runtime@project-b34c4fa4-3cc5-4cf6-95b.iam.gserviceaccount.com`; proposed | NOT VERIFIED |
| Scanner runtime identity | `folktuk-media-scanner-staging-runtime@project-b34c4fa4-3cc5-4cf6-95b.iam.gserviceaccount.com`; proposed | NOT VERIFIED |
| Web runtime identity | `folktuk-web-staging-runtime@project-b34c4fa4-3cc5-4cf6-95b.iam.gserviceaccount.com`; proposed | NOT VERIFIED |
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

## E. Neon staging baseline

### Evidence state

No Neon organization, project, branch ID or live connection status is
established beyond the repository-recorded Staging hosts.

The repository configuration establishes:

| Item | Repository fact | External verification |
|---|---|---|
| Staging pooled host | `ep-autumn-dew-zat0182t-pooler.c-2.eu-west-2.aws.neon.tech` | NOT VERIFIED |
| Staging direct host | `ep-autumn-dew-zat0182t.c-2.eu-west-2.aws.neon.tech` | NOT VERIFIED |
| Staging branch ID | `br-gentle-heart-zaxgxkkr` | NOT VERIFIED externally |
| Staging database name | `neondb` | Repository guard fact; live verification pending |
| Runtime variable | `STAGING_DATABASE_URL` | Template/guard complete; secret and target not live-verified |
| Migration variable | `STAGING_DIRECT_URL` | Migration guard complete; direct host expected `ep-autumn-dew-zat0182t.c-2.eu-west-2.aws.neon.tech`, database `neondb`; secret/target not live-verified |
| Environment isolation | Development/Test/Staging/Production guards exist | Repository-verified |

Prisma 7 configuration, schema validation and migration inventory are
source-verified. The 34-migration sequence is source-inventory complete.
The disposable PostgreSQL 18 rehearsal workflow and utility exist, but no real
rehearsal or Neon migration application has occurred.

Outstanding Neon work:

1. Confirm the exact Neon project/organization and Staging branch.
2. Confirm isolated branch credentials and direct/pool endpoints.
3. Authorize a disposable database rehearsal.
4. Complete migration rehearsal evidence.
5. Approve target backup, migration batch and rollback plan.
6. Execute and verify the Staging migration separately.
7. Verify API runtime connectivity and migration application status.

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
9. ST-09 disposable Neon/PostgreSQL rehearsal.
10. ST-10 target migration.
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
