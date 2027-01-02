# FolkTuk Staging External Approval Register

**Status:** OWNER DECISIONS RECORDED — ST-10 MAIN MIGRATION BATCH VERIFIED; REMAINING ACTIONS GATED

**Owner-review checkpoint:** Repository-side Staging infrastructure preparation is
complete. Decision statuses below reflect the recorded owner decisions:
ST-01 is approved for billing association and the USD $20 Staging spending
boundary; ST-03 and ST-04 provisioning were approved and implemented within
their recorded scopes; ST-05 is approved in principle with specific API
bindings separately approved; ST-06 remains pending owner review. ST-10 was
approved and executed for the 23 migrations pending on `main` only. This
register does not authorize actions beyond each recorded approval; the
worktree-only managed-media migration remains a separate gate. ST-11
controlled Staging deployment attempts are approved; after the Scanner
startup exceeded the 1 GiB limit, the owner approved a 2 GiB Scanner-only
limit for the reviewed, protected retry. ST-06 as a whole remains incomplete.

## Already approved

| Item | Evidence |
|---|---|
| GCP primary hosting and Cloud Run `europe-west2` | Project decisions/architecture records |
| Confirmed existing Staging GCP project ID `project-b34c4fa4-3cc5-4cf6-95b` and project number `471360516161` | Owner confirmation in Google Cloud Console; recorded 2026-12-20 |
| GCS bucket names `folktuk-staging-media-quarantine` and `folktuk-staging-media-approved` | Owner approval recorded 2026-12-20; names only, no provisioning |
| Neon managed PostgreSQL | Database and project decisions |
| Four approved media categories | Managed media requirements and decisions |
| Managed GCS/Pub/Sub/ClamAV architecture | Managed media plans |
| Provider-independent modular-monolith design | Project architecture |
| USD $20 Staging planning ceiling | Decisions and readiness records |
| Budget alerts at 50%, 80% and 100% | Decisions and readiness records |
| Components 1-6 remain fixed | Component approval register |
| Pub/Sub names `folktuk-staging-media-finalize`, `folktuk-staging-media-processing` and `folktuk-staging-media-dead-letter`, plus bounded Pub/Sub processing architecture | Owner approval recorded 2026-12-20; names and architecture only, no resources or IAM |

## Separate authorization required

| Approval | Exact action |
|---|---|
| GCP project/billing | Project ID and number are confirmed; associate an exact billing account and implement the approved spending boundary |
| Staging resource names | Confirm exact project, bucket, topic, subscription and service-account names |
| GCS provisioning | Create and configure quarantine/approved buckets |
| Pub/Sub provisioning | Create topic, pull subscription and dead-letter resources |
| IAM provisioning | ST-05 model approval is in principle only; separately authorize and apply specifically approved least-privilege bindings after live verification |
| Scanner provisioning | Separately authorize creation/configuration of the scanner Cloud Run service, runtime identity and approved operational settings |
| Secret provisioning | Create database, JWT, TOTP, webhook and media values |
| DNS/domain | Create/confirm `staging.folktuk.com`, `api-staging.folktuk.com`; no public scanner DNS |
| Image publication | Publish API/web/scanner images |
| Cloud Run deployment | Deploy API/web/scanner revisions |
| Monitoring and budget | Create alert policies and cost notifications |
| Disposable migration rehearsal | Provision an isolated disposable database only |
| Managed-media migration execution | Publish the worktree-only migration through its separately authorized change process, then separately approve and apply it to Staging |
| Rollback authorization | Approve migration and object recovery procedures |
| Spending beyond USD $20 | Explicitly approve a ceiling/architecture change |

## ST-01 approval request

### Already confirmed

- GCP project ID: `project-b34c4fa4-3cc5-4cf6-95b`.
- GCP project number: `471360516161`.
- Planning region: `europe-west2`.
- Planning budget ceiling: USD $20 per month across Staging GCS, Pub/Sub,
  Cloud Run, transfer and scanner operations.
- The ceiling is a cost constraint and notification requirement, not an
  authorization to create resources or spend.

### Approval status

ST-01 was approved on 2026-12-24 for billing-account association and the
explicit Staging spending boundary. It remains unimplemented because the exact
billing account and live 50/80/100% notification configuration have not been
supplied or created. The approved scope is the controlled Staging spending
boundary described by the existing USD $20 planning ceiling and separately
approved resource limits.

### Proposed approval authorization

- Associate the confirmed project with the approved billing account.
- Establish the owner-controlled Staging cost boundary and notification
  channels for 50%, 80% and 100% of USD $20.
- Permit subsequent separately authorized planning and cost-validation work
  that uses the approved billing account.

### Explicitly not authorized

- Enabling APIs or selecting required Google Cloud services.
- Creating or modifying GCS buckets, Pub/Sub resources, Cloud Run services,
  Artifact Registry repositories, service accounts, secrets, domains, DNS,
  monitoring resources or budget resources.
- Applying IAM/WIF bindings or service-agent grants.
- Publishing or deploying images.
- Running database migrations or database-writing operations.
- Performing live smoke tests or operator rehearsals.
- Increasing or exceeding the USD $20 planning ceiling.

API enablement is not included in ST-01. It requires the later applicable
resource/IAM approval and a separately authorized implementation action.
Billing approval does not authorize resource creation, deployment or migration.

The central sequence and cross-gate reconciliation are maintained in
[STAGING_MASTER_RECONCILIATION_PLAN.md](../staging/STAGING_MASTER_RECONCILIATION_PLAN.md).

## Numbered owner decisions

| ID | Decision | What is being approved | Recommendation and rationale | Authorizes | Explicitly does not authorize | Evidence/dependencies | Status |
|---|---|---|---|---|---|---|---|
| ST-01 | Approve billing association and Staging spending authorization | Project identity `project-b34c4fa4-3cc5-4cf6-95b` is confirmed; billing association and spending authorization remain separate | Authorize only the owner-controlled billing association and the approved Staging spending boundary | Billing association and spend authorization only | Project/resource creation, IAM/WIF changes, secret creation, deployment, migration or cloud operations beyond the approved billing boundary | Project number `471360516161`, approval confirmed 2026-12-24; exact account `billingAccounts/015399-7E64D1-E11ABC` supplied 2026-12-25; live association/budget implementation remains external | **APPROVED — BILLING ASSOCIATION AND SPENDING BOUNDARY ONLY** |
| ST-02 | Approve resource names and `europe-west2` | Region and project are confirmed; exact resource names remain to be approved | Use proposed `folktuk-*` names only after owner name approval | Resource names and region only | Billing activation, resource creation or deployment | Exact approved service, bucket, topic, subscription and identity name list | PENDING |
| ST-03 | Create GCS quarantine/approved buckets | Names and provisioning approved 2026-12-25; runtime IAM and signed-URL verification remain | Use private `europe-west2` Standard buckets with uniform access and public-access prevention | Approved GCS provisioning scope | Runtime signing/IAM, Cloud Run, migration or deployment beyond GCS | Both buckets live-verified 2026-12-25; runtime IAM/signed URL behavior pending | **APPROVED — IMPLEMENTED AND LIVE VERIFIED AS PRIVATE BUCKETS** |
| ST-04 | Create Pub/Sub topic/subscription/dead-letter resources | Names, exact settings and provisioning approved 2026-12-25 | Pull subscription with bounded retry and dead-letter; preserve exact bucket/key/generation filtering | Live provisioning scope approved | API runtime live delivery/recovery, Cloud Run and end-to-end smoke | Live topics/subscriptions/settings, forwarding policy and consumer IAM verified; 11 focused consumer/recovery tests pass; live delivery/recovery remains pending | **APPROVED — IMPLEMENTED AND LIVE SETTINGS VERIFIED** |
| ST-05 | Approve the proposed Staging IAM/security model | Owner approved in principle plus exact API GCS/PubSub runtime bindings on 2026-12-25; remaining deployer/scanner-identity actions authorized 2027-01-01 | Preserve the authoritative proposal in `STAGING_IAM_AND_SECURITY_MATRIX.md` | Scanner runtime account, deployer custom Cloud Run role, OpenID binding and scanner ActAs | Cloud Run services, scanner/API invoker bindings, DNS/deployment/migration beyond IAM | Live scanner account `folktuk-staging-scanner`, deployer custom role with five Cloud Run permissions, deployer OpenID binding and scanner ActAs verified; no broad role or Cloud Run service added | APPROVED IN PRINCIPLE — PARTIAL LIVE VERIFICATION |
| ST-06 | Approve the proposed ClamAV scanner provisioning package | Bounded Cloud Run scanner service, runtime identity, authentication, runtime limits, signature-update behavior, readiness/failure policy and operational controls described below | Use the existing scanner HTTP contract and immutable publisher/deployer workflow; retain scale-to-zero and fail-closed behavior; resolve remaining live-verification and operations decisions before closure | ST-06-B 2 GiB Staging Scanner limit and a controlled protected retry are owner-approved; implementation remains pending PR review | Production, unrelated IAM/WIF/secrets, APIs, GCS/Pub/Sub, database/migration, budget-ceiling changes, or Scanner resource changes beyond the approved 2 GiB memory limit | Hosted container verification run `53306138532` passed. Cloud Run deployment run `53308728546` failed with 1,065 MiB used against 1,024 MiB. Owner approved 2 GiB for the Staging Scanner only; live memory/cost validation and ST-06-C/E/F remain outstanding | **PARTIAL — ST-06-B CHANGE APPROVED; ST-06 PACKAGE REMAINS OPEN** |
| ST-07 | Create protected secrets and origins | Secret Manager entries and HTTPS origins | Environment-specific protected secrets with WIF/attached identity | Secret and DNS-origin configuration only | Billing, infrastructure deployment or database migration | Repository origin/CORS/cookie validation is complete; database/JWT/MFA secret resources remain live-verified. Read-only checks found no domain mappings and neither Staging hostname resolves. Exact Cloud Run DNS/TXT records remain externally generated | **PARTIAL — REPOSITORY ORIGIN WIRING COMPLETE; DNS/TLS/LIVE ORIGIN PENDING** |
| ST-08 | Keep USD $20 Staging ceiling | Planning ceiling approved as a spending constraint | Keep USD $20 for planning; billing association and alert implementation require ST-01/ST-12 and are not implied by this row | Planning-budget ceiling record only | Spending beyond USD $20, billing activation, alert creation or ceiling increase | USD $20 owner planning ceiling approved 2026-12-19; billing-account calculator export and live cost evidence remain external | **APPROVED — PLANNING CEILING ONLY** |
| ST-09 | Authorize disposable migration rehearsal database | Disposable PostgreSQL rehearsal only | PostgreSQL 18 disposable database and workflow evidence | Rehearsal database cost and isolated rehearsal execution only | Staging migration execution or live/shared database access | GitHub-hosted run `51937793327` passed PostgreSQL 18, 33 migrations, schema and MFA rehearsal; no Neon write | **COMPLETE — DISPOSABLE REHEARSAL VERIFIED** |
| ST-10 | Authorize Staging migration execution | Apply all 23 migrations pending on `main` to the verified Neon Staging branch | Owner approved 2026-12-26, accepting the production-parent lineage and PITR-only recovery for this migration | Controlled migration through protected workflow; Neon point-in-time recovery is available for 6 hours, with no snapshot/schedule | Disposable database, provisioning or application deployment | Project `divine-sun-22909949`, branch `br-gentle-heart-zaxgxkkr`, direct endpoint/database and parent production verified read-only; duplicate-email groups 0; both protected GitHub Staging URL secrets updated to `sslmode=verify-full` with owner authorization, values not read back, pooled/direct probes passed; run `51952354584` succeeded; ledger/schema checks confirm 33/33 applied, 0 unfinished, 0 rolled back | **APPROVED — IMPLEMENTED AND VERIFIED FOR THE MAIN MIGRATION BATCH** |
| ST-11 | Approve Cloud Run API/web/scanner deployment | Deploy immutable tested revisions, using the owner-approved 2 GiB Scanner limit for the follow-up attempt | Deploy only through protected workflows after security/migration/prerequisite verification | Controlled API/Web/Scanner deployment and the specifically approved Scanner memory change | Database migration, GCS/Pub/Sub/IAM provisioning, Production, other resource-limit changes or spending beyond the USD $20/month ceiling | PR #20 merged; publisher run `53308007066` published immutable images; deploy run `53308728546` failed Scanner readiness at 1,024 MiB/1,065 MiB used. Current live state is one private, unready Scanner service with no traffic or service IAM bindings; API/Web services remain absent. The 2 GiB workflow correction is pending PR review and protected retry. | **APPROVED — CONTROLLED RETRY; CURRENTLY BLOCKED PENDING REVIEWED 2 GiB WORKFLOW CHANGE** |
| ST-12 | Approve monitoring, budget and cost operations | Budget alerts and privacy-safe logs/metrics | GCP budget alerts plus privacy-safe logs/metrics | Monitoring/budget resource configuration only | Billing, provisioning or migration beyond observability | Budget channel, retention and alert verification | PENDING |

### Consolidated ST-11 external deployment authorization table

| External action | Exact scope/principal | Required result and evidence | Rollback/cost |
|---|---|---|---|
| Publish and verify image digests | Project `project-b34c4fa4-3cc5-4cf6-95b`, repository `europe-west2-docker.pkg.dev/project-b34c4fa4-3cc5-4cf6-95b/folktuk-staging`, publisher `folktuk-staging-publisher@project-b34c4fa4-3cc5-4cf6-95b.iam.gserviceaccount.com`, `artifactregistry.writer` | Immutable `sha256:*` digests for `folktuk-media-scanner`, `folktuk-api` and `folktuk-web`; record exact deployer inputs | Preserve artifacts; normal registry storage/egress costs remain subject to the USD 20 planning ceiling |
| Deploy scanner | Cloud Run `folktuk-media-scanner-staging`, `europe-west2`, runtime `folktuk-staging-scanner@project-b34c4fa4-3cc5-4cf6-95b.iam.gserviceaccount.com`, port 8080, min 0/max 2, 1 vCPU/2 GiB (owner-approved 2027-01-02 after observed OOM), concurrency 2, timeout 30 seconds, `ingress=all`, `--no-allow-unauthenticated` | Authenticated `/health` succeeds with fresh signatures and daemon ready; preserve previous traffic/revision on failure; measure memory and validate costs against the unchanged USD $20/month ceiling | Candidate-only traffic first; scale-to-zero may remain idle; roll back/delete candidate only as approved |
| Deploy API | Cloud Run `folktuk-api-staging`, live API runtime `folktuk-staging-api-runtime@project-b34c4fa4-3cc5-4cf6-95b.iam.gserviceaccount.com`, port 3000, min 0/max 3, concurrency 40, 1 vCPU/1 GiB, timeout 60 seconds | `/health/live` and `/health/ready` pass; exact runtime secret references resolve | Candidate traffic only; restore captured prior revision allocation on failure |
| Deploy Web | Cloud Run `folktuk-web-staging`, live Web runtime `folktuk-staging-web-runtime@project-b34c4fa4-3cc5-4cf6-95b.iam.gserviceaccount.com`, port 3001, min 0/max 3, concurrency 40, 512 MiB, timeout 60 seconds | Root route passes with `NEXT_PUBLIC_API_URL=https://api-staging.folktuk.com` built in | Candidate traffic only; restore captured prior allocation on failure |
| Scanner/API/runtime invoker IAM | Deployer: custom role `folktuk_staging_service_deployer`; API runtime: `roles/run.invoker` on exact scanner service; deployer: `roles/run.invoker` on exact scanner service | Authenticated scanner health/scan succeeds only for approved principals | No broad invoker role or unauthenticated scanner access |
| Deployer custom role scope | Exact project custom role permissions: `run.services.create`, `run.services.get`, `run.services.update`, `run.services.setIamPolicy`, `run.operations.get`; deployer principal only | Allows candidate creation/update/IAM policy and scanner identity-token readiness where no narrower supported binding exists | Resource-level invoker/scanner/ActAs bindings remain separate; no Owner/Editor/Storage Admin |
| Deployer OpenID-token/self-binding | `roles/iam.serviceAccountOpenIdTokenCreator` on `folktuk-staging-deployer@project-b34c4fa4-3cc5-4cf6-95b.iam.gserviceaccount.com` only | Deployer can obtain an audience-bound identity token for scanner readiness | Revoke only if live Cloud Run readiness is redesigned; no project-wide Token Creator |
| Scanner runtime IAM | `folktuk-staging-scanner@project-b34c4fa4-3cc5-4cf6-95b.iam.gserviceaccount.com`, no GCS/Pub/Sub/database/Secret Manager role | Account is attached but no additional resource role | Revoke resource/account only under separately authorized teardown |
| API runtime IAM | Exact API runtime, custom GCS object role on quarantine/approved buckets, `iam.serviceAccounts.signBlob`, Pub/Sub subscriber and secret accessors | Signed upload/delivery, media promotion/delete and Pub/Sub consumption work | Do not add project-wide Storage/Pub/Sub/IAM roles |
| Web runtime IAM | Live Web runtime only; no GCS/Pub/Sub/Secret Manager role | Web executes without GCP resource credentials | No GCP resource role required |
| DNS/API domain mapping | `api-staging.folktuk.com` to `folktuk-api-staging`, exact Cloud Run-generated TXT/CNAME/A records | TLS and HTTPS API origin verified, CORS/cookie origin accepted | Remove/revoke mapping and DNS only under a separately approved rollback |
| DNS/Web domain mapping | `staging.folktuk.com` to `folktuk-web-staging`, exact Cloud Run-generated TXT/CNAME/A records | TLS and HTTPS Web origin verified | Remove/revoke mapping and DNS only under a separately approved rollback |
| End-to-end media smoke | GCS quarantine/approved buckets, Pub/Sub finalize/processing/dead-letter review, exact API runtime, deployed scanner | Signed upload, scan, approval, delivery, duplicate, retry/dead-letter and private-access results pass | Preserve quarantine/dead-letter evidence; stop promotion on any mismatch |
| Traffic promotion | Scanner, API, Web 100-percent promotion in that order | Candidate readiness and exact revision traffic verified; compensating rollback restores captured split allocation | Rollback must restore every attempted service; partial/failed restoration remains blocked for release |

## Dimension reconciliation matrix

| Gate | Design | Owner approval | Repository implementation | External implementation | Verification | Remaining action |
|---|---|---|---|---|---|---|
| ST-01 | Approved | Approved 2026-12-24 for billing association and USD $20 boundary | Complete: billing scope and cost records reconciled | Partial: project billing association live and billing budgets API enabled; USD $20 budget exists | Live project/billing and budget verified | Notification delivery and actual usage validation remain |
| ST-02 | Proposed names and region; approved project/region/name evidence is partially established | Pending for exact remaining service, topic, subscription and identity names | Complete: inventory and workflows record names | Partial: Artifact Registry, WIF and API/Web/runtime identities live; GCS/Pub/Sub/Cloud Run absent | Live identities/registry/WIF verified; resources remain unverified | Approve exact remaining names and bindings before provisioning |
| ST-03 | Approved names and provisioning scope | Approved 2026-12-20 names; provisioning approved 2026-12-25 | Complete: bucket contracts and lifecycle plans exist | Partial: both buckets live with private/uniform/region/lifecycle configuration | Bucket existence/security/lifecycle live-verified; runtime signed upload/delivery pending | Bind runtime IAM and verify signed upload/promotion/delivery |
| ST-04 | Approved names/settings and provisioning scope | Approved architecture 2026-12-20; exact settings and provisioning approved 2026-12-25 | Complete: Pub/Sub adapter and operator recovery source/tests exist | Partial: topics/subscriptions/notification/dead-letter forwarding live | Settings and forwarding IAM live-verified; API consumer/delivery/recovery pending | Authorize/verify API runtime subscription IAM and live end-to-end delivery |
| ST-05 | Approved in principle plus API GCS/PubSub bindings | Approved 2026-12-21 and API GCS/PubSub scope 2026-12-25 | Complete: IAM matrix and WIF workflow contracts exist | Partial: WIF/publisher/deployer/API GCS/PubSub live; scanner/secret/Cloud Run IAM pending | Live WIF, Artifact Registry, API GCS signer/object roles and PubSub subscriber verified | Remaining scanner/secret/Cloud Run/service-agent bindings require authorization |
| ST-06 | Subdecisions A/B/D approved or complete; C/E/F pending | Approved design only/provisional only; overall package pending | Complete/partial: scanner source and container harness are implemented; C/E/F remain documented | Not started: no live scanner service or identity is evidenced | Container verification passed in GitHub-hosted run 51361404807; live Cloud Run verification not performed | Resolve C/E/F approvals and separately authorize/prove provisioning and operation |
| ST-07 | Database secret complete; origins pending | Partial | Complete: environment templates and Secret Manager references are documented | Partial: database/JWT/MFA/active-version secrets and API secretAccessor live; origins absent | Secret names/policies live-verified; values not read | Approve migration direct URL and origins separately |
| ST-08 | Approved planning ceiling | Approved 2026-12-19; implementation is separate | Complete: planning/cost controls are documented | Partial: USD $20 project budget exists | Live budget ID and thresholds verified | Verify notification delivery and actual usage |
| ST-09 | Proposed and implemented as a rehearsal workflow | Disposable PostgreSQL rehearsal approved and complete; data-isolation disposition remains unresolved | Complete: isolated PostgreSQL 18 rehearsal workflow and utility are source-controlled | Neon Staging branch identity/lineage verified; production-parented data sanitization unverified | Run `51937793327` passed the disposable rehearsal. Aggregate-only read-only Staging query found 3 users, 3 profiles, 4 posts, 3 comments and 1 community; no row values were inspected, so sanitization is not established | Obtain approved sanitization evidence or owner classification before application traffic |
| ST-10 | Proposed migration and rollback package | Main migration batch and managed-media migration approved and executed | Complete: 34-migration inventory and managed-media migration source exist on `main` | 34 migrations on Staging applied and verified | Run `51952354584` applied the original 33-migration batch; run `53144822332` applied `20261219000000_add_managed_media_foundation` | Migration gate complete; no further migration action for this package |
| ST-11 | Prepared deployment architecture | Pending external deployment authorization | Complete: publisher/deployer/runtime workflows and rollback helper exist | Not started: no Cloud Run deployment or image digest is live-verified | Workflow source and local recovery tests passed; live deployment smoke tests not performed | Provision Cloud Run services, configure invoker/IAM/DNS/TLS, verify smoke tests and promote candidates |
| ST-12 | Proposed monitoring/alert and recovery package | Pending | Complete: repository metrics/logging/recovery plans and traffic rollback exist | Not started: no live alert policies or dashboards are evidenced | Not performed against live services | Approve and implement live monitoring/budgets, then rehearse recovery |

## Decision 3 — GCS bucket preparation

### Existing proposals and approval boundary

| Proposal | Documented name | Current classification |
|---|---|---|
| Quarantine bucket | `folktuk-staging-media-quarantine` | Live private `europe-west2` Standard bucket; uniform access, public prevention and 7-day lifecycle verified |
| Approved-media bucket | `folktuk-staging-media-approved` | Live private `europe-west2` Standard bucket; uniform access and public prevention verified |

The proposed names are documented in
[STAGING_INFRASTRUCTURE_RESOURCE_INVENTORY.md](./STAGING_INFRASTRUCTURE_RESOURCE_INVENTORY.md)
and
[MANAGED_MEDIA_IMPLEMENTATION_PLAN.md](./MANAGED_MEDIA_IMPLEMENTATION_PLAN.md).
Neither name is evidence that a GCS bucket exists.

### Proposed configuration

- Region/location: regional buckets in `europe-west2` (London).
- Storage class: Standard storage.
- Uniform bucket-level access: required.
- Public access prevention: required.
- Bucket and object ACLs: no public or anonymous access.
- Browser-supplied ACLs: rejected.
- Object keys: server-generated and distinct between quarantine and approved buckets.
- Upload: API-issued short-lived signed PUT restricted to quarantine, exact object,
  declared/detected MIME type, maximum 10 MiB and maximum 8192 pixels per dimension.
- Processing: quarantine objects are validated, re-encoded, malware-scanned and
  promoted only after exact generation, ownership metadata and content-type checks.
- Delivery: only approved objects receive short-lived private signed read URLs;
  API authorization is rechecked and cache headers remain `private, no-store`.
- Replacement/deletion: old object access and profile/post/community references
  require cleanup and lifecycle review.

### Lifecycle and recovery proposal

- Quarantine objects: unresolved or expired uploads may be deleted after the
  approved grace period, documented as approximately seven days.
- Approved objects: deletion-grace lifecycle removes objects only after the
  corresponding media lifecycle and reference cleanup are complete.
- Lifecycle rules must preserve evidence needed for incident investigation and
  must not delete objects blindly during migration or rollback.
- Promotion rollback must be preserved if quarantine cleanup fails.
- Signed URL and object-generation mismatch must fail closed.

### Risks and budget implications

- Storage and operation charges, signed URL traffic and retries consume the
  combined USD $20 Staging planning ceiling.
- Public-access or lifecycle misconfiguration can expose media or increase
  data-retention cost.
- Automated uploads, retry amplification and transfer volume can exceed the
  planning estimate.
- A bucket approval does not authorize Pub/Sub, IAM identities, secrets,
  Cloud Run, migration or spending.

### Exact owner approval required

ST-03 name approval authorizes neither bucket creation nor configuration.
Region, storage class, public-access prevention, uniform bucket-level access,
lifecycle, IAM and provisioning require separate owner approval.

## Decision 4 — Pub/Sub resource preparation

### Existing proposals

| Resource | Proposed name | Purpose | Current classification |
|---|---|---|---|
| Media-finalization topic | `folktuk-staging-media-finalize` | Receive GCS quarantine object-finalize events | Live 2026-12-25 |
| Processing pull subscription | `folktuk-staging-media-processing` | Consume finalized quarantine events for processing | Live 2026-12-25 with exact approved settings |
| Dead-letter topic | `folktuk-staging-media-dead-letter` | Receive terminal repeated-failure events | Live 2026-12-25 |
| Dead-letter review subscription | `folktuk-staging-media-dead-letter-review` | Operators review or reprocess dead-letter events | Live 2026-12-25 |

The first three names come from
[STAGING_INFRASTRUCTURE_RESOURCE_INVENTORY.md](./STAGING_INFRASTRUCTURE_RESOURCE_INVENTORY.md).
Live Pub/Sub resources are established. End-to-end delivery, API consumer behavior and recovery remain unverified.

### Proposed processing behavior

- GCS publishes quarantine object-finalize events to the media-finalization topic.
- The exact processing subscription receives only validated quarantine events.
- The service validates project, bucket, object key, asset identifier, generation
  and `OBJECT_FINALIZE` event type before processing.
- The subscription uses a pull consumer; ADC/OIDC controls remain to be approved.
- Successful processing acknowledgement occurs only after the processing outcome
  is persisted.
- Retryable failures use `nack`; permanent validation/security failures are
  acknowledged or sent to the dead-letter path only after bounded retries.
- Duplicate event identity is protected against repeated promotion or state
  regression.
- Reprocessing requires exact bucket, key, generation and asset-ID matching.
- Dead-letter review and reprocessing must remain idempotent and operator-controlled.

### IAM boundary

| Identity | Proposed permissions | Explicitly excluded |
|---|---|---|
| GCS publisher | Publish finalize events to the approved topic only | Subscription consume, GCS IAM policy, bucket public access |
| Pub/Sub API consumer | Consume `folktuk-staging-media-processing`, ack/nack only; no dead-letter forwarding role | GCS bucket policy, Pub/Sub topic administration, dead-letter forwarding, project IAM, database owner access |
| API runtime | No Pub/Sub administration; consume only if processing is co-located and separately approved | Topic/subscription administration, project Owner/Editor |
| Scanner runtime | No Pub/Sub administration; receives authenticated processing work only | Message consume/ack if not assigned, database access, broad GCS IAM |

Publisher and consumer role names and service-account identities remain
unapproved. The existing WIF/publisher/deployer identities do not grant Pub/Sub
permission merely by existing in repository workflows.

### Approved configuration and remaining external actions

- Regional Pub/Sub configuration and exact London-compatible settings.
- Exact settings approved 2026-12-25: 60-second ack deadline, 10-second
  minimum backoff, 600-second maximum backoff and 5 maximum delivery attempts.
- Processing subscription and dead-letter retention: 7 days.
- Review subscription: `folktuk-staging-media-dead-letter-review`.

Remaining external configuration:

- Dead-letter topic/subscription binding.
- Subscription filter.
- Exact publisher, consumer and dead-letter identities and roles.
- Monitoring for backlog, unacknowledged messages and dead-letter growth.
-
These approved values apply to configuration planning only. Resource creation,
IAM bindings and live verification require separate authorization.

### Approved ST-04 settings record

| Setting | Recommended Staging value | Status |
|---|---|---|
| Ack deadline | 60 seconds | Approved and live-verified 2026-12-25 |
| Minimum retry backoff | 10 seconds | Approved and live-verified 2026-12-25 |
| Maximum retry backoff | 600 seconds | Approved and live-verified 2026-12-25 |
| Maximum delivery attempts | 5 | Approved and live-verified 2026-12-25 |
| Processing subscription message retention | 7 days | Approved and live-verified 2026-12-25 |
| Dead-letter topic retention | 7 days | Topic live; exact dead-letter retention evidence remains controlled by subscription/recovery configuration |
| Dead-letter review subscription name | `folktuk-staging-media-dead-letter-review` | Approved and live-verified 2026-12-25 |
| Subscription filter | Quarantine bucket/finalize event scope matching the approved architecture | Proposed; exact resource filter syntax requires live configuration evidence |

These values preserve bounded retries and operator review. They must not be
created or assumed until ST-04/ST-05/IAM provisioning approval is granted.

### Cost implications

- Pub/Sub throughput, message retention, backlog storage, retries and dead-letter
  retention can consume the USD $20 Staging planning ceiling.
- Duplicate or stuck events can amplify throughput and logging cost.
- Pub/Sub events must remain bounded and privacy-safe; raw metadata and scanner
  internals must not enter logs or browser responses.
- Budget alerts remain notifications, not spending caps.

### Exact owner approval required

Approve the three existing proposed Pub/Sub names and the stated topic,
subscription and dead-letter architecture, or provide exact replacements.
Decision 4 approval would authorize only Pub/Sub resource and bounded retry
configuration. It would not authorize IAM bindings, GCS provisioning, Cloud Run,
scanner deployment, secrets, billing, migration or database operations.

Approval of architecture or a planning ceiling does not authorize any action
listed in this register.

## Decision 5 — IAM and service identity model

On 2026-12-21 the owner approved the proposed ST-05 IAM/security model in
principle, subject to live Google Cloud verification. This records the model
decision only. No service account, role binding, WIF pool/provider, bucket IAM
policy or Pub/Sub IAM policy has been created or approved for implementation.

### Identity matrix

The definitive identity-by-identity and resource-by-resource matrix is in
[STAGING_IAM_AND_SECURITY_MATRIX.md](./STAGING_IAM_AND_SECURITY_MATRIX.md).
It is the sole detailed IAM proposal and distinguishes repository-evidenced
operations from conditional grants and live configuration that cannot be
verified offline. Repository-declared service-account names are proposals,
not evidence that those identities exist.

### Permission details

- The API runtime's signed quarantine PUT requires `storage.objects.create` on
  the quarantine bucket because the API service account signs the V4 URL.
  Bind the proposed object lifecycle role separately at both approved buckets;
  do not grant bucket-policy administration or project-wide Storage roles.
- The API runtime's `signBlob`, Pub/Sub subscription, scanner invocation and
  exact three Secret Manager references are documented in the authoritative
  matrix. No migration direct URL is a Secret Manager runtime secret.
- Scanner and Web runtime identities require no GCS, Pub/Sub, database or
  Secret Manager role under current repository operations. The Web service
  nevertheless executes under its explicitly attached service identity.
- The API runtime is the current Pub/Sub consumer; no separate processor
  identity is justified. Google-managed GCS notification and Pub/Sub
  dead-letter service-agent grants are conditional on the corresponding
  notification/dead-letter configuration and must not be assigned to API.
- Publisher and deployer remain separate. The publisher requires repository-
  scoped Artifact Registry write for image pushes and has no deployment role.
  The deployer is not granted Artifact Registry Reader based on current
  workflow evidence; Cloud Run platform image-pull access is a separate
  service-agent concern.
- Deployer ActAs is limited to the exact API, scanner and Web runtime service
  accounts passed to `gcloud run deploy`; no broad service-account
  impersonation or IAM administration is proposed.
- No Google service-account key file is approved. WIF is the deployment
  authentication direction; live provider claim mapping, conditions, audience
  and impersonation bindings remain unverified.

### Scanner and service-to-service authentication

- API and scanner OIDC/authentication settings remain unapproved.
- Scanner access should use private or authenticated service-to-service ingress
  with exact audience validation.
- Scanner tokens must not grant GCS, Pub/Sub or database permissions beyond the
  scanner runtime identity.
- API-to-scanner authorization must remain separate from scanner runtime GCS
  permissions.

### Unresolved or excessive areas

- API and scanner runtime names are proposed; no separate Pub/Sub processor name is required.
- Exact Web runtime identity approval and live existence.
- Whether processing runs in the API or a separate worker; co-location cannot
  silently grant both identities combined permissions.
- Whether a separate GCS notification publisher identity is required.
- Exact custom versus predefined role choices and resource-level IAM bindings.
- WIF pool/provider existence and trust policy.
- API/Scanner OIDC audience and Cloud Run invoker bindings.
- Secret Manager role scope and the exact secrets granted to each identity.
- Whether publisher/deployer identities should remain repository-declared names
  or be replaced under a later naming decision.

No broad `roles/owner`, `roles/editor`, `roles/storage.admin`,
`roles/pubsub.admin`, `roles/iam.serviceAccountAdmin` or equivalent convenience
role is recommended.

### Owner approval boundary and unresolved items

ST-05 approval is approval of the proposed IAM/security model in principle
only, subject to live verification. It does not authorize creating identities,
applying or changing IAM bindings, configuring WIF, enabling APIs, provisioning
resources or secrets, incurring spending, deploying, or changing
databases/migrations. Each external action requires a separate explicit
authorization after its exact target and change are reviewed.

The owner review should note these specific unverified items without treating
them as permission to grant broadly:

- Confirm whether Cloud Run services will be pre-created; `run.services.create`
  is conditional and may require project/location scope.
- Verify whether the deployed `gcloud` client requires `run.operations.get`
  and whether service-level bindings can cover update and traffic operations.
- Verify runtime V4 URL signing with the API service identity, including
  `iam.serviceAccounts.signBlob`, IAM Credentials API enablement and the
  proposed same-service-account binding.
- Inspect live WIF provider attributes, conditions, audience and separate
  publisher/deployer impersonation bindings.
- Verify exact Secret Manager resources and the Cloud Run service-agent image
  pull grant; repository references do not establish live resources/bindings.
- Configure and verify Google-managed GCS notification/dead-letter service
  agents only if those approved infrastructure features are provisioned.

## Decision 6 — ClamAV scanner Cloud Run provisioning package

### Consolidated owner decision register

The following decisions are design/approval questions, not execution
authorization. Approved design decisions remain subject to their recorded
live-verification gates; pending decisions require an owner decision and later
evidence where applicable.

| ID | Owner decision requested | Recommendation | Approval status | Authorizes if approved | Does not authorize |
|---|---|---|---|---|---|
| ST-06-A | Scanner network ingress and caller boundary | Explicit `--ingress=all` with IAM authentication and narrowly scoped API/deployer invokers; reject API-only network-isolation claims | **APPROVED — DESIGN ONLY** | The approved ingress and authentication design | GCP resource creation/modification, ingress/IAM binding changes, service-account/WIF changes, billing/spending, secrets, deployment/scanner activation, database operations/migrations or API-only network isolation |
| ST-06-B | Scanner runtime limits | 1 vCPU, owner-approved 2 GiB Staging memory, maximum 2 instances, concurrency 2, 30-second Cloud Run request timeout, minimum 0 and scale-to-zero enabled | **2 GiB Staging limit APPROVED 2027-01-02; PROVISIONAL UNTIL LIVE VALIDATION** | Implement the exact Scanner memory change through reviewed PR and the protected Staging retry; retain all other limits and full signature coverage | Production, unrelated GCP resources, billing-ceiling increase, IAM/service-account/WIF changes, secrets, database operations/migrations or claims of live/production readiness |
| ST-06-C | Signature lifecycle and provenance | Controlled Freshclam mirror/update lifecycle with startup and runtime freshness checks, fail closed, and an owner-approved package/base/signature provenance decision | PENDING | Signature lifecycle design only | Provisioning, secret/network changes, deployment or mirror changes |
| ST-06-D | Real image/runtime verification gate | Require reproducible build plus clean, EICAR, malformed, timeout/unavailable, stale-signature and no-promotion evidence | **COMPLETE — GITHUB-HOSTED CONTAINER VERIFICATION** | GitHub-hosted run `51361404807` completed real container verification for the PR #10 correction; live Cloud Run verification remains separate | Cloud Run, live provider, migration or release acceptance |
| ST-06-E | Operator dead-letter recovery | Retain repository implementation and separate ST-04 subscription/IAM/operator-credential/live-rehearsal prerequisites | PENDING | Repository recovery design/test status only | Pub/Sub/IAM/credential changes or live reprocessing |
| ST-06-F | Monitoring, rollback and cost | Provision monitoring/alerts and document traffic rollback only after live resource/pricing evidence; retain USD $20/month ceiling | PENDING | Repository operational design only | Billing, alerts, spend, deployment or rollback authorization |

### ST-06-C through ST-06-F repository completion baseline

These statuses distinguish repository work from live evidence:

| Area | Repository status | Remaining live/owner gate |
|---|---|---|
| ST-06-C Signature lifecycle/provenance | **PARTIALLY COMPLETE**: startup Freshclam and bounded startup timeout, main/daily 24-hour freshness, runtime update timeout/interval and fail-closed health checks exist; Docker/package/signature provenance and live update authenticity remain unverified. | Owner-controlled source/mirror/package/base/signature provenance policy plus live update, authenticity and evidence-linking verification. |
The repository now computes a SHA-256 digest over the installed accepted
main/daily database files and exposes it with `/health` and `/scan` only as
`signatureDatabaseDigest`. This is an implementation-state digest, not proof of
signature provenance, authenticity, upstream version or live verification.
Fresh, daemon-ready scans require a 64-character digest; stale/unavailable
responses use no digest. The API validates the contract and retains the digest
in the privacy-safe scan/log correlation returned to the media pipeline.
| ST-06-D Real scanner/container verification | **COMPLETE — GITHUB-HOSTED CONTAINER VERIFICATION**: run `51361404807` built and executed the actual scanner container, passed clean/EICAR/malformed/stale/daemon-unavailable/missing-signature/fail-closed checks and uploaded evidence. Live Cloud Run configuration and operation remain unverified. | Live Cloud Run, ingress/IAM, resource/cost and operational verification; no Docker/Desktop claim is needed. |
| ST-06-E Dead-letter recovery | **REPOSITORY COMPLETE / LIVE VERIFICATION REQUIRED**: bounded Platform Owner-only route and CLI, stored identity/generation validation, conditional claim, normal processing reuse and focused tests exist. | Approved subscription name/configuration, subscription IAM, protected operator credential delivery and live rehearsal/evidence. |
| ST-06-F Monitoring/cost/rollback | **PARTIALLY COMPLETE**: traffic rollback and cost/readiness proposals exist; repository alert policies, live baselines and budget resource evidence are absent. | Owner-approved thresholds/budget channel, live resource/pricing/usage evidence and rollback/recovery rehearsal. |

Consolidated remaining owner decisions:

- **ST-06-C:** approve or direct the controlled signature source/mirror,
  base/package pinning/provenance policy and 24-hour/evidence requirements.
- **ST-06-D:** no remaining owner decision for the completed GitHub-hosted
  container verification; live Cloud Run ingress/IAM/resource/cost and
  operational evidence remain separately pending.
- **ST-06-E:** approve or confirm subscription/IAM/operator credential/rehearsal
  prerequisites under ST-04/ST-05 boundaries.
- **ST-06-F:** approve provisional monitoring/rollback and cost assumptions
  requiring live baselines, without changing the USD $20/month planning ceiling
  or authorizing billing/spend.

No ST-06-C through ST-06-F owner design decision is automatically approved by
repository implementation or local tests.

#### Consolidated ST-06-C through ST-06-F owner decisions

**ST-06-C1 — Trusted signature source and mirror policy**

- **Question:** Which upstream/controlled mirror and provenance policy may the
  scanner use for Freshclam?
- **Recommended default:** retain the repository's configured
  `database.clamav.net` mirror only if the owner accepts its provenance,
  authenticity, TLS/DNS/egress and outage policy; otherwise require an
  owner-approved controlled mirror with separately documented provenance.
- **Alternatives:** controlled mirror/proxy or pinned signature snapshots,
  subject to Freshclam/ClamAV operational compatibility.
- **Implications:** mirror or network changes affect availability, supply-chain
  provenance, update integrity and egress/cost.
- **Approval authorizes:** scanner design/source policy only.
- **Approval does not authorize:** DNS/network/egress changes, secrets,
  provisioning, deployment or billing.

**ST-06-C2 — Image/package/signature pinning policy**

- **Question:** What base-image/package/signature reproducibility evidence is
  required before release?
- **Recommended default:** record immutable base-image/package identifiers,
  controlled ClamAV package versions and signature-state/digest evidence; do
  not claim reproducibility until evidence is captured. Owner approval must not
  invent a digest or package version.
- **Alternatives:** managed controlled snapshots or separately approved mirror
  policy.
- **Implications:** stronger provenance may require build and maintenance work;
  floating apt/base inputs remain a release blocker.
- **Approval authorizes:** provenance/pinning policy/design.
- **Approval does not authorize:** image/build provisioning or deployment.

**ST-06-C3 — Signature evidence and freshness**

- **Question:** Are the repository 24-hour main/daily checks and SHA-256
  file-state digest sufficient for the release gate, with live provenance
  evidence required separately?
- **Recommended default:** retain 24-hour fail-closed checks and digest
  correlation; treat digest as implementation-state evidence, not upstream
  authenticity or provenance.
- **Alternatives:** stricter freshness window or signed/attested signature
  metadata, if repository and ClamAV tooling support it.
- **Implications:** scanner health and scan acceptance depend on the current
  installed database state and daemon.
- **Approval authorizes:** signature policy/design.
- **Approval does not authorize:** live mirror, network, image or deployment
  changes.

**ST-06-D — Real verification environment**

**Status:** COMPLETE — GITHUB-HOSTED CONTAINER VERIFICATION.

GitHub-hosted run `51361404807` built and executed the actual scanner container.
The artifact and job evidence passed clean-file approval, EICAR rejection,
malformed-input rejection, stale-signature, daemon-unavailable and
missing-signature fail-closed checks, plus startup Freshclam failure handling.
This evidence does not establish live Cloud Run ingress/IAM, resource/cost,
operational or migration verification.

**ST-06-E — Dead-letter and operator recovery prerequisites**

- **Question:** Approve which exact ST-04 subscription/retry/dead-letter settings
  and protected operator credential-delivery approach are used for rehearsal?
- **Recommended default:** retain the repository Platform Owner route/CLI,
  bounded batches and separate operator credential delivery; use the approved
  ST-04 architecture and exact live IAM verification.
- **Alternatives:** approved managed operator runbook/secret delivery or
  separate credential mechanism; no broad API runtime role expansion.
- **Implications:** subscription settings, service-agent IAM and credential
  handling affect acknowledgement, replay, backlog and auditability.
- **Approval authorizes:** the recovery configuration/runbook design only.
- **Approval does not authorize:** Pub/Sub/IAM/secret resource changes or live
  reprocessing.

**ST-06-F — Monitoring, rollback and cost**

- **Question:** Approve provisional alert thresholds, escalation and rollback
  criteria for scanner health/signatures, latency/errors, backlog/dead-letter,
  resources/cold starts and cost?
- **Recommended default:** use privacy-safe, live-baseline-driven thresholds;
  fail closed on scanner/signature health and rollback traffic revisions on
  failed readiness/health gates. Keep USD $20/month as planning only.
- **Alternatives:** tighter/wider thresholds after live baseline evidence.
- **Implications:** alert cost, notification operations and false-positive/false-
  negative risk; live usage and London billing SKUs remain unverified.
- **Approval authorizes:** operational/monitoring design.
- **Approval does not authorize:** alert/budget resource creation, billing,
  spending or deployment.

Approval boundaries remain separate:

- **Scanner design:** may approve the bounded architecture/design below.
- **Provisioning:** requires a separate explicit resource-provisioning decision.
- **IAM/WIF:** requires separate live IAM/WIF/service-account authorization.
- **Billing/spending:** requires separate billing/spending authorization.
- **Deployment:** requires separate deployment authorization.
- **Database migration:** requires separate migration authorization.
- **Live operational verification:** requires separate authorized Staging
  execution and evidence acceptance.

### Status classification

1. **Repository implementation:** complete for the bounded HTTP scanner,
   adapter, deployment workflow declarations and repository recovery path,
   subject to source defects and future maintenance.
2. **Repository verification:** focused local/static tests and GitHub-hosted
   real-container verification are complete; live Cloud Run/provider and live
   recovery verification remain pending.
3. **Owner design decisions:** ST-06-A APPROVED — DESIGN ONLY;
   ST-06-B APPROVED — PROVISIONAL DESIGN ONLY, SUBJECT TO LIVE VALIDATION;
   ST-06-D COMPLETE — GITHUB-HOSTED CONTAINER VERIFICATION;
   ST-06-C, ST-06-E and ST-06-F PENDING.
4. **Provisioning:** NOT AUTHORIZED.
5. **Live infrastructure verification:** PENDING.
6. **Staging:** NOT STAGING-READY.

**Status:** ST-06 remains PENDING overall. ST-06-A is APPROVED — DESIGN ONLY.
ST-06-B is APPROVED — PROVISIONAL DESIGN ONLY, SUBJECT TO LIVE VALIDATION.
This package describes repository-supported proposals; it is not approval to
provision or deploy. The scanner service name, runtime identity and settings
below are current workflow declarations, not evidence that a Cloud Run service
or identity exists.

ST-06-A approves the design of explicit `ingress=all` for the Staging scanner,
mandatory Cloud Run IAM authentication, and narrowly scoped invoker access only
for the designated API runtime identity and authorized deployer/readiness
identity. Unauthenticated invocation is prohibited. This is authenticated
access control, not API-only network isolation; API-only network isolation is
not part of this approved design. ST-06-A is design approval only and does not
authorize GCP resource creation/modification, IAM bindings, service-account or
WIF changes, billing/spending, secret changes, deployment/scanner activation,
or database operations/migrations.

### Purpose and bounded responsibility

The scanner is a dedicated HTTP malware-scanning service used by the API media
pipeline. It accepts only the processed image bytes, scans a private temporary
file with ClamAV, and returns a fixed `APPROVED`, `REJECTED` or `FAILED` result
with a fixed reference and signature-freshness indicator. It does not own media
authorization, object storage, lifecycle, database or Pub/Sub processing. The
API remains responsible for authorization, object reads/writes, event handling
and promotion. The scanner must not receive object keys, asset IDs, GCS
credentials or database access.

### Proposed service and runtime configuration

| Setting | Repository proposal | Evidence and status |
|---|---|---|
| Cloud Run service | `folktuk-media-scanner-staging` | Exists in `europe-west2`; latest revision `folktuk-media-scanner-staging-00002-gub` is `Ready=False` with no traffic |
| Project and region | `project-b34c4fa4-3cc5-4cf6-95b`; `europe-west2` | Staging project/region verified; the Scanner service exists, while API/Web services remain absent |
| Runtime identity | `folktuk-staging-scanner@project-b34c4fa4-3cc5-4cf6-95b.iam.gserviceaccount.com` | Attached to Scanner; read-only policy check confirms no service IAM bindings and no GCS/Pub/Sub/database/Secret Manager role |
| Image | Publisher-produced immutable scanner image digest | Protected publisher run `53308007066` published Scanner digest `sha256:870d41ff3ceca4aeb784a604723f3ced75afa86d799e4b3621a3734838afa486`; protected deploy run `53308728546` failed this revision at startup |
| Port and resources | Port 8080; 1 vCPU; 2 GiB memory for the approved follow-up; min 0/max 2 instances; concurrency 2; Cloud Run request timeout 30 seconds | Workflow correction is pending PR review. The live failed revision still uses 1 GiB; Cloud Logging observed 1,065 MiB usage. 2 GiB adequacy and cost remain unverified |
| Traffic | Candidate tagged `staging-candidate`, deployed `--no-traffic`; require authenticated readiness before release promotion | Deployer workflow and offline deployment recovery tests; no Cloud Run traffic change occurred |
| Cloud Run authentication | `--no-allow-unauthenticated` | Workflow requests IAM-authenticated access. API runtime and deployer are proposed invokers; live IAM policy behavior is unverified |

The scanner deployer now declares `--ingress=all`; live resource configuration
remains unverified and no external change occurred. `--no-allow-unauthenticated`
is mandatory and
does not restrict network ingress to the API. The approved IAM-authenticated
callers are the designated API runtime identity and the authorized
deployer/readiness identity. IAM authentication is not proof of API-only
network reachability. API-only source restriction requires separate
owner-approved VPC/load-balancer/network topology and is not part of ST-06-A.
Confirm live accepted callers and all dependencies before execution. Also
confirm whether the ephemeral signature-database lifecycle is acceptable.
The image uses `node:22-bookworm-slim` and installs Debian ClamAV packages at
build time without an explicit package version pin; the publisher's resulting
digest is immutable, but reproducible base/package and signature provenance
remain operational verification items.

### HTTP contract and authentication

- The API adapter posts the Base64-encoded processed bytes to `/scan` and
  performs authenticated `GET /health`. It uses a Google-auth-library ID token
  for the configured scanner audience and a 15-second default HTTP timeout
  (`MEDIA_SCANNER_TIMEOUT_MS`).
- The proposed audience is the scanner's Cloud Run service URL, as set by the
  deployer. Cloud Run IAM authentication, not an application-level scanner
  token parser, is the repository's access boundary.
- The deployer probes the tagged candidate `/health` endpoint using an ID token
  and does not assign primary traffic until scanner, API and Web candidate
  readiness probes all pass.
- The API runtime requires `roles/run.invoker` on the exact scanner service.
  The deployer also requires `roles/run.invoker` on that service for candidate
  readiness, and `roles/iam.serviceAccountUser` (`iam.serviceAccounts.actAs`)
  on the exact scanner runtime service-account resource to attach it. These
  scopes are covered by the ST-05 model approval in principle, not live grants.
- The scanner runtime itself has no proposed GCP resource role. No GCS,
  Pub/Sub, database or Secret Manager permission is evidenced by scanner code.
  Whether `--no-allow-unauthenticated` requires an additional deployer
  `run.services.setIamPolicy` permission has not been verified; do not add it
  without evidence.

### Image, signature and health lifecycle

The publisher workflow builds the service from `services/clamav-scanner/`,
pushes it to the approved Artifact Registry repository and emits the pushed
image digest. The deployer consumes that immutable digest; it does not build
or publish images.

At container startup, the entrypoint runs `freshclam`, fails startup if the
update fails or main/daily signatures are absent or stale, starts `clamd`, and
waits for a daemon ping before starting the HTTP server. The implemented startup
and runtime freshness checks require main and daily signature files within
24 hours; runtime update failure marks signature update health unhealthy.
The service rechecks signature freshness and daemon responsiveness on
`/health`; it attempts signature updates every four hours. Freshclam uses the
configured upstream `database.clamav.net`. Successful live mirror updates,
signature provenance, package/base-image pinning and Cloud Run instance/ephemeral
filesystem behavior remain unverified.

Signature/source and operational decision:

- **Source/provenance:** ClamAV/Freshclam upstream mirror is repository source;
  an owner-approved controlled mirror/provenance and reproducibility policy
  does not yet exist.
- **Startup:** update must succeed and main/daily fresh data must exist within
  24 hours; daemon ping must succeed before HTTP startup.
- **Runtime:** update timeout is 120 seconds and attempts run every four hours;
  failed updates make signature health fail closed until successful update and
  freshness checks.
- **Network:** scanner instances require outbound DNS/TCP connectivity to the
  selected Freshclam mirror and controlled egress policy.
- **Monitoring:** alert on startup/update failure, stale/missing signatures,
  daemon not ready, update age and repeated 503/failed scans.
- **Pinning:** floating `node:22-bookworm-slim`, apt package inputs and upstream
  signatures are not reproducibly pinned. A package/base/signature provenance
  decision and SBOM/digest evidence are required.

### Decision A — network ingress

**Owner decision:** APPROVED — DESIGN ONLY.

**Option 1 — approved design:** explicit
`--ingress=all` with `--no-allow-unauthenticated`, exact API runtime and
deployer invoker grants and OIDC audiences.

- Trade-off: lowest-change; deployer and API can reach private Cloud Run
  IAM-authenticated endpoints over public network ingress.
- Security: IAM narrows callers, but it is not network isolation. Residual
  exposure requires monitoring and compensating Cloud Run/IAM controls.
- Cost: no separately established additional topology cost; live Cloud Run,
  logging and identity costs remain in the combined ceiling evidence.

**Option 2:** API-only network isolation through approved VPC/Serverless
VPC Access/private Load Balancer or comparable topology.

- Trade-off: higher infrastructure and operational complexity.
- Deployer readiness: external GitHub/deployer reachability must be designed,
  likely by a separate authorized network path, private ingress control or
  post-deployment probe with live DNS/IAM verification.
- Cost: unknown VPC/load-balancer, NAT/egress, logging and cross-network costs;
  no provisioned topology or cost estimate exists.

Option 2 is not part of the approved design. It would require a separate owner
decision and architecture/cost approval if API-only source/network reachability
becomes an explicit requirement.

### Decision B — runtime configuration

**Status:** APPROVED — PROVISIONAL DESIGN ONLY, SUBJECT TO LIVE VALIDATION.

The owner-approved provisional Staging configuration is:

| Setting | Proposed value | Repository evidence | Technical assessment |
|---|---:|---|---|
| CPU | 1 vCPU | Workflow declares `--cpu=1` | The Node/ClamAV/Freshclam process boundary may be feasible for low Staging throughput, but CPU is shared by signature update, daemon and HTTP/process work. One CPU may contend under two concurrent scans or cold-start signature updates. Live CPU utilization and scan latency are required; this is not live evidence. |
| Memory | 2 GiB for the approved Staging retry | Owner-approved 2027-01-02 after Cloud Run reported 1,065 MiB used against the prior 1 GiB limit; workflow correction pending PR review | A Node HTTP process, `clamd`, Freshclam and signature databases share memory. The OOM proves the prior 1 GiB setting is insufficient for observed startup; it does not prove 2 GiB is sufficient for peak signatures/concurrency. Measure live memory and validate costs before declaring adequacy. |
| Maximum instances | 2 | Workflow declares `--max=2` | Bounds concurrent API instances and cost; with concurrency 2, it permits at most repository-declared four in-flight scan requests before Cloud Run queuing/overload behavior. Live instance scaling and queueing are unverified. |
| Request concurrency | 2 | Workflow declares `--concurrency=2`; scanner/server and `clamd.conf` both bound work to two | Repository software and daemon limits are aligned. However, two 10 MiB/concurrent/CPU-intensive scans may contend. Node request handling, temporary files and ClamAV daemon memory are not measured. |
| Request timeout | 30 seconds | Workflow declares `--timeout=30` | Separates individual HTTP request time from startup/update work. The 12-second internal scan timeout may fit within 30 seconds, but request/read/transport/temporary-file overhead and scheduling can consume the remainder. |
| Minimum instances | 0 | Workflow declares `--min=0` | Enables scale-to-zero and avoids always-on cost, but cold starts require Freshclam/startup signature availability and daemon readiness and can delay or fail readiness. |
| Scale-to-zero | Enabled | Represented by `--min=0` | Preferred for low-use Staging only if cold-start latency and signature initialization are operationally acceptable. Scale-to-zero may make availability/spike behavior dependent on signature download and daemon startup. |

The 2 GiB limit is approved for the Staging Scanner follow-up only; it is not
yet implemented or live-validated and does not imply production readiness.
The USD $20/month ceiling is unchanged. No other GCP resource change,
billing/spending increase, IAM/service-account/WIF change, secret change,
database/migration work or Production action is authorized.

Outstanding validation conditions remain:

1. real Docker/container startup and Freshclam signature verification;
2. clean-file and EICAR detection evidence;
3. CPU/memory measurements under representative concurrent scans;
4. cold-start, timeout and overload testing;
5. cost validation against the USD $20/month planning ceiling.

**Startup versus request timeout:**

- Startup `freshclam` has no explicit startup timeout in `entrypoint.sh`;
  runtime signature update has a repository 120-second timeout.
- Entrypoint checks signature freshness, starts `clamd`, and waits up to an
  approximately 30-second daemon-ping loop before starting Node. This startup
  work is not the individual request timeout.
- Cloud Run's 30-second request timeout should not be interpreted as a startup
  signature-update budget. Cloud Run/container startup/readiness behavior,
  startup probe configuration and `freshclam` duration remain unverified.
- The API HTTP timeout defaults to 15 seconds, leaving less margin than the
  scanner Cloud Run 30-second request timeout. The 12-second internal scan
  timeout is an implementation bound, not proof of p95/p99 complete request
  latency.

**Failure risks:**

- Insufficient CPU can make 12-second scans miss their bound or queue, increase
  cold-start/signature-update and daemon startup time, and reduce throughput.
- Insufficient memory can cause container OOM, daemon/scanner restart, startup
  failure or lost signature state. Cloud Run observed 1,065 MiB against the
  prior 1 GiB limit; the approved 2 GiB setting must still be validated with
  peak RSS and signature-database measurements.
- Excessively long request timeout can retain stuck requests/instances and
  amplify cost/retry behavior; too-short timeout can reject otherwise valid
  scans and send media processing to failed/retry states.
- Concurrency above two could exceed the repository's active-scan and daemon
  thread assumptions; keeping two is defensible as the initial bounded
  proposal, but not validated under 10 MiB/representative concurrent load.
- Max two instances limits burst capacity and can queue or fail overload.

**Minimum evidence before approval:**

1. Authorized container build/start with base/package/signature provenance.
2. Successful startup, Freshclam availability/freshness and daemon ready evidence.
3. Clean and EICAR real-`clamd` scan evidence.
4. Malformed, oversized, unavailable and stale-signature behavior.
5. Scan duration p50/p95/p99 and API end-to-end latency measurements.
6. Peak CPU/memory and cold-start measurements for startup and representative
   concurrent 10 MiB requests.
7. Maximum-instance, overload and retry behavior.
8. Live Cloud Run startup/readiness/ingress/timeout evidence.

**Cost implications:**

- Scale-to-zero avoids continuous runtime charges but cold starts and signature
  initialization consume CPU/memory billable duration and may use egress.
- Low usage is plausible in the repository's under-USD-$1-style planning scenario,
  but it is not measured or guaranteed. It assumes low monthly billable scan
  seconds and small data/egress/log volume.
- A moderate scenario should be expressed as a bounded workload rather than
  a guaranteed estimate, for example 1,000 2 MiB uploads/month with measured
  actual scan seconds and cold starts. Repository planning is USD $1-3, but
  London SKU, logging and egress can move it.
- A bounded high scenario is 10,000 5 MiB uploads/month, 50 GiB stored
  planning volume and 100 GiB delivery in the existing assessment. The
  repository planning estimate is USD $13-20 before London network/Tier 2,
  logging and retry/egress uncertainty and should not be treated as a
  ceiling confirmation.
- Cold-start/update duration, CPU/memory allocation, actual request count,
  retries/duplicate deliveries, logs, Artifact Registry and Freshclam/network
  egress can dominate or invalidate estimates.

### Decision D — real scanner verification

Docker/container execution was unavailable in the latest repository review.
Required later evidence is:

- reproducible image build and immutable digest;
- clean fixture scan;
- controlled EICAR scan and rejected media result;
- malformed/oversized handling;
- timeout and unavailable/daemon-failure handling;
- stale/missing-signature rejection;
- startup/cold-start/update and shutdown behavior;
- API/processing evidence that unscanned or infected media cannot be promoted.

The [`scanner verification procedure`](../../services/clamav-scanner/README.md)
is prepared, not completed evidence.

### Timeouts, failure, retry and recovery

- ClamAV scan process timeout: 12 seconds.
- API-to-scanner request timeout: 15 seconds by default.
- Cloud Run request timeout: 30 seconds in the deployer workflow.
- Signature update timeout: 120 seconds; scheduled update interval: four hours.
- Scanner concurrency is bounded to two requests per instance and Cloud Run
  concurrency is set to two; the workflow caps instances at two.
- Scanner unavailable, stale-signature, malformed, oversized, timeout,
  cancellation, daemon-failure or inconsistent-response outcomes fail closed.
  The API rejects non-approved/inconclusive results, records media processing
  as failed and does not promote the object to the approved bucket.
- The Pub/Sub event source nacks a rejected handler for redelivery, but exact
  attempt limits, backoff and dead-letter policy values remain pending
  infrastructure configuration under ST-04. Repository-side operator recovery
  is now implemented as a bounded, Staging-only, Platform Owner-authorized API
  operation and a bounded CLI. It validates the event against stored asset,
  object, bucket and generation data and reuses normal processing. Its tests
  do not prove live Pub/Sub or GCS behavior. External dead-letter subscription
  configuration, subscription IAM, operator credential delivery and live
  recovery rehearsal remain unresolved.
- Candidate health failure leaves existing primary traffic unchanged. A
  later multi-service promotion failure uses the existing compensating traffic
  recovery workflow; it does not by itself repair failed media records.

### Secrets, configuration, security and operations

The scanner workflow supplies no Secret Manager references or secret values.
The container uses `PORT=8080` and `SCANNER_TEMP_DIR=/tmp/folktuk-scanner`;
Freshclam's mirror is configuration, not a credential. The scanner writes
temporary files in private randomly created directories and removes them after
success, failure or cancellation. The HTTP process runs as the `clamav` user;
the daemon socket is local with restricted socket permissions, and ClamAV
threads are bounded. These are repository configuration claims, not live
container verification.

Operational controls for owner review:

- Keep minimum instances at zero unless reliability and cost evidence justifies
  a separately approved change; cold starts include signature download and
  daemon readiness.
- Monitor readiness, signature freshness, scan latency/timeouts, rejection and
  error counts, instance scaling and egress without logging image bytes,
  filesystem paths or ClamAV diagnostics.
- Review signature update failures and approved image/signature version
  provenance; retain a known-good scanner image/revision for rollback.
- The existing combined Staging planning ceiling remains USD $20/month.
  Scanner CPU/memory runtime, signature-download egress, logs, cold starts and
  workload volume are not separately cost-verified. Existing budget alerts
  are notifications, not a spending cap; validate the combined forecast
  before authorizing spend.

### Repository evidence and live-verification gaps

Repository evidence includes:

- [`server.js`](../../services/clamav-scanner/server.js),
  [`entrypoint.sh`](../../services/clamav-scanner/entrypoint.sh),
  [`Dockerfile`](../../services/clamav-scanner/Dockerfile),
  [`clamd.conf`](../../services/clamav-scanner/clamd.conf) and
  [`freshclam.conf`](../../services/clamav-scanner/freshclam.conf).
- [`clamav-media-scanner.ts`](../../apps/api/src/media/adapters/clamav-media-scanner.ts),
  [`media.module.ts`](../../apps/api/src/media/media.module.ts) and
  [`staging-deployer.yml`](../../.github/workflows/staging-deployer.yml).
- [`staging-publisher.yml`](../../.github/workflows/staging-publisher.yml),
  [`clamav-scanner-service.spec.ts`](../../apps/api/src/media/clamav-scanner-service.spec.ts)
  and [`clamav-media-scanner.spec.ts`](../../apps/api/src/media/adapters/clamav-media-scanner.spec.ts).

Local tests exercise the HTTP contract, size/resource limits, fixed clean/
infected/failure outcomes, signature/daemon readiness, cancellation and adapter
response validation. They inject scan results; they are not actual ClamAV
detection tests. Docker image build, real clean/infected samples,
signature update and freshness in a running container, Cloud Run OIDC/IAM,
ingress/egress, startup/cold-start, resource use, logging, live recovery and
actual cost remain unverified. Confirm the deployer's required permissions for
the scanner's `--no-allow-unauthenticated` flag before deployment; this package
does not add an unverified permission to the ST-05 proposal.

### Exact owner decisions before provisioning

1. Confirm the proposed scanner service and runtime identity names before
   provisioning; use the already confirmed project
   `project-b34c4fa4-3cc5-4cf6-95b` and planning region `europe-west2` without
   reopening those decisions. No scanner identity or service is known to exist.
2. Approve the proposed CPU, memory, min/max instances, concurrency, request
   timeout, scan timeout and scale-to-zero behavior, subject to cost
   verification within the combined USD $20/month planning ceiling.
3. ST-06-A is approved: implement/verify the approved explicit `ingress=all`
   and mandatory IAM-authenticated Cloud Run design only under separate
   provisioning/IAM/deployment authorization. The workflow currently sets
   `--no-allow-unauthenticated` and repository workflow declaration
   `--ingress=all`. ST-06-A does not authorize applying IAM bindings, and it does
   not establish API-only network isolation.
4. Approve Freshclam's outbound signature-update dependency and the operational
   approach for signature freshness, provenance, update failures and container
   restarts; confirm any network egress controls.
5. Review the immutable image-digest path, base/package pinning and actual
   ClamAV clean/infected verification evidence before release.
6. Confirm readiness/monitoring, scan-failure handling, Pub/Sub retry/dead-letter
   dependency, operator recovery and rollback expectations.
7. Verify live identities, API/deployer invoker bindings, scanner-runtime
   `actAs`, Cloud Run policy behavior and any additional deployer permission
   required by the private-service flag.
8. Separately authorize any service-account creation, IAM/WIF changes, API
   enablement, resource provisioning, billing/spend and actual deployment.

ST-06 is prepared for owner review only and remains PENDING. Approval of this
package must not be interpreted as authorization for any action in item 8,
creating or modifying secrets, changing GCS/Pub/Sub resources, or modifying a
database/migration. ST-11 deployment approval and all other applicable
readiness gates remain separate. Staging remains NOT STAGING-READY.
