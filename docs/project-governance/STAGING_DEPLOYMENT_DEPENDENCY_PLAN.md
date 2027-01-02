# FolkTuk Staging Deployment and Dependency Plan

**Status:** REPOSITORY IMPLEMENTATION COMPLETE — CONTROLLED STAGING RETRY APPROVED; SCANNER MEMORY CHANGE PENDING REVIEW

## Preconditions

Before deployment, separate authorization must confirm:

- Confirmed GCP project identity; explicit billing-account association and
  Staging spending authorization.
- Staging Neon pooled/direct target and protected direct migration identity.
- `europe-west2` resource availability.
- Web/API/scanner domains and DNS.
- Secret values and WIF identities.
- Budget alerts and cost ownership.
- Migration rehearsal result and target-state approval.
- Schema compatibility of the previous and candidate API revisions with the
  Staging database throughout the traffic rollback window.

## Implemented repository workflow

The canonical deployment workflow is
[`.github/workflows/staging-deployer.yml`](../../.github/workflows/staging-deployer.yml).
It is restricted by `github.ref == refs/heads/main` and the protected `staging`
environment.

The workflow authenticates the repository-declared deployer identity through
WIF, then deploys in this order:

1. Scanner Cloud Run service with the immutable scanner digest published by the
   repository publisher workflow.
2. API Cloud Run service with the immutable API image digest.
3. Web Cloud Run service with the immutable Web image digest.

The publisher workflow
[`.github/workflows/staging-publisher.yml`](../../.github/workflows/staging-publisher.yml)
builds and publishes the API, Web and scanner images and supplies their
immutable digests.
The runtime workflow
[`.github/workflows/staging-runtime.yml`](../../.github/workflows/staging-runtime.yml)
provides a `deploy-staging` mode that calls publisher then deployer.

The workflow does not create service accounts, IAM bindings, WIF resources,
secrets, buckets, Pub/Sub resources or databases. It does not run migrations.

The repository now includes a maintained ClamAV scanner container at
`services/clamav-scanner/` with `/health` and `/scan` on port 8080. The
publisher builds and pushes the immutable scanner image digest. Before
candidate deployment, the deployer captures and validates each existing
service's pre-release traffic allocation and records absent services
explicitly. An existing service is treated as a no-traffic baseline only when
its latest created revision is explicitly unready and Cloud Run reports no
primary traffic; other missing or malformed traffic states fail closed. Cloud
Run does not accept `--no-traffic` when creating a service, so the first
revision receives Cloud Run's initial traffic allocation. The workflow creates
first-time services privately, grants only the exact authenticated
readiness/runtime invokers, and probes tagged candidates.
First-time API and Web services remain private until scanner, API and Web
readiness and candidate traffic verification pass; only then does the workflow
enable their already-approved public access and remove temporary deployer
invocation. Existing services continue to receive tagged `--no-traffic`
candidates. Traffic promotion remains Scanner, then API, then Web.

The previous revision and any split allocation remain available for
compensating rollback. A service absent from the baseline cannot have a prior
allocation restored or be deleted by recovery; recovery keeps a newly created
API/Web service private and removes any public or temporary deployer invoker
binding. It reports incomplete recovery if a new service remains.
An existing unready service with no prior allocation is never assigned a
fabricated rollback target: recovery verifies that primary traffic remains
empty and reports incomplete recovery if promotion changed that state.

The promotion helper records each attempted promotion before invoking
`gcloud`, verifies the observed allocation after each change, and on failure
restores every attempted service in reverse order. A subsequent `always()`
workflow recovery step retries and verifies restoration for all three services,
including when the promotion helper or a later verification step failed.
Restoration attempts are independent; the workflow reports per-service
outcomes and fails with an explicit partial/failed recovery warning unless
every previous allocation is confirmed. The deployment job is serialized to
prevent overlapping releases from invalidating the captured baseline. No
previous revision is deleted.

## Deployment order

1. Confirm repository main branch, immutable image commit and source provenance.
2. Confirm approved Staging database target and protected migration environment.
3. Confirm billing association and Staging spend authorization for the
   already-confirmed project, then place the project in the intended
   `europe-west2` region policy.
4. Create private quarantine and approved GCS buckets.
5. Configure uniform bucket-level access and public-access prevention.
6. Configure lifecycle rules and object metadata.
7. Create Pub/Sub topic, pull subscription and dead-letter topic.
8. Create the API runtime identity (also used by the co-located Pub/Sub
   consumer), scanner runtime identity and dedicated Web runtime identity; the
   Web identity has no additional GCP resource permissions.
9. After separate explicit authorization, apply only the mandatory IAM
   bindings approved from the evidence-based proposal in
   `STAGING_IAM_AND_SECURITY_MATRIX.md`; do not apply conditional or
   unverified grants by default.
10. Create only the three runtime Secret Manager resources referenced by the
    deployer workflow after separate secret authorization; keep migration
    `STAGING_DIRECT_URL` in the protected GitHub Environment and do not expose
    values in source or build arguments.
11. Build and publish immutable API/Web/scanner images through the existing
    publisher workflow.
12. Deploy Scanner with the exact scanner runtime identity. For first creation,
    omit unsupported `--no-traffic`, keep the service private, and grant
    `roles/run.invoker` only to the deployer health probe and API runtime.
    Verify authenticated health and signature/daemon readiness.
13. Deploy API with its runtime identity. For first creation, keep the service
    private, temporarily grant deployer invocation for authenticated readiness,
    and verify readiness plus the built Web API-origin configuration.
14. Deploy Web with its runtime identity. For first creation, keep the service
    private, temporarily grant deployer invocation, and verify its authenticated
    response.
15. Promote Scanner, API, then Web only after all readiness checks pass;
    verify each allocation. Then enable the already-approved public API/Web
    invoker bindings for first-time services and remove temporary deployer
    invokers. On failure, restore existing service allocations and keep
    first-time API/Web services private.
16. Apply the proposed media migration only after disposable rehearsal and
    separate target authorization.
17. Run live smoke tests for health, upload initiation, quarantine, scan,
    promotion, delivery, replacement, deletion and private access.
18. Configure monitoring, cost alerts and rollback routes.
19. Freeze the tested revision set and record digests.

## Workflow isolation

- `staging-runtime.yml` validates and passes runtime media variables through
  secret checks, Compose validation and image build.
- Optional `GCS_SIGNED_URL_EXPIRY_SECONDS` and `MEDIA_SCANNER_TIMEOUT_MS`
  values default in Compose when absent.
- `staging-migrate.yml` is database-only and passes only
  `STAGING_DATABASE_URL`/`STAGING_DIRECT_URL`; it must not receive GCS,
  Pub/Sub or scanner runtime variables.
- `staging-publisher.yml` receives only `NEXT_PUBLIC_API_URL` for web image
  build and the publisher WIF identity for Artifact Registry publication.
- `staging-deployer.yml` deploys only the three Staging Cloud Run services.
  It receives immutable image/scanner references and uses Secret Manager
  resource references; it does not retrieve or print secret values.
- Its reusable `workflow_call` supports `diagnostic_only: true` for the
  `staging-runtime.yml` identity-diagnostics mode. That mode authenticates the
  deployer identity and reports allowlisted OIDC claims without image inputs or
  deployment; actual deployment still requires the three immutable image inputs.
- Operator-triggered media dead-letter recovery is repository-implemented:
  the Staging-only API route requires Platform Owner authorization and the
  bounded operator CLI requires separate credentials and an explicit dead-letter
  subscription name. It is not part of the normal deployer workflow and is not
  provisioned or live-verified. A separate dead-letter subscription name,
  subscription IAM and bearer-credential delivery remain external prerequisites.
- Scanner, API and Web candidate readiness probes occur before the corresponding
  primary traffic shift. All three candidates must pass readiness before the
  first traffic promotion. If a promotion fails, the workflow attempts and
  verifies compensating restoration of every attempted service's captured
  prior allocation, preserves the original error, and explicitly reports
  partial recovery if any restoration cannot be confirmed.

## Resource dependencies

- The scanner must exist before an upload processing path is enabled.
- Pub/Sub and the pull subscription must exist before finalize events are
  enabled.
- Quarantine and approved buckets must exist before upload signing.
- API identity must exist before signed upload/delivery tests.
- Database migration must exist before runtime MediaAsset operations.
- Web build must receive the final API origin; changing it after build requires
  rebuilding the web image.
- Budget alert setup should precede image publication or cost-bearing service
  deployment.

## Cloud Run configuration

API:

- Region `europe-west2`.
- Database direct URL absent; runtime pooled Staging URL only.
- Health readiness endpoint `/health/ready`.
- Liveness `/health/live`.
- Secrets and media variables injected through runtime secret/config controls.
- Maximum instances and concurrency must be bounded to protect Neon and the
  $20 planning ceiling.
- No local or Docker PostgreSQL fallback.

Web:

- Region `europe-west2`.
- `NEXT_PUBLIC_API_URL` built into the image.
- Runs under the dedicated Web runtime service identity declared in the
  deployer workflow; the identity is a proposal, not live-verified.
- The Web service still executes under that attached service identity, but the
  current architecture requires no additional GCP resource permissions or
  service-account keys for the Web runtime.
- Public HTTPS ingress with CORS and cookie rules matching `WEB_APP_URL`.

Scanner:

- Region `europe-west2`.
- Proposed service `folktuk-media-scanner-staging`, runtime identity
  `folktuk-staging-scanner@project-b34c4fa4-3cc5-4cf6-95b.iam.gserviceaccount.com`.
- The owner approved changing only Scanner memory to 2 GiB for the Staging
  retry. Retain min 0/max 2 instances, concurrency 2, 1 vCPU, 30-second
  request timeout and port 8080. PR review and a protected retry remain
  pending; the live service still has the failed 1 GiB revision. Cloud
  Logging observed 1,065 MiB during startup, so 2 GiB adequacy, CPU
  sufficiency and cold-start/peak-load behavior remain unverified. Keep the
  USD $20/month ceiling unchanged.
- Deployed with `--no-allow-unauthenticated`, a tagged no-traffic candidate and
  authenticated readiness probe. The repository workflow declares
  `--ingress=all`; live Cloud Run configuration remains unverified.
- ST-06-A is APPROVED — DESIGN ONLY: the approved design is explicit
  `--ingress=all` with `--no-allow-unauthenticated` and narrowly scoped
  invoker access only for the designated API runtime identity and authorized
  deployer/readiness identity. This provides IAM-authenticated access, but it
  does not provide API-only network isolation. API-only isolation is not part
  of this approval. Workflow changes, IAM bindings, provisioning and deployment
  remain separately unauthorized.
- The API invokes `/scan` and `/health` using an ID token for the configured
  scanner URL audience. API and deployer need `roles/run.invoker` on the exact
  scanner service; the deployer needs `iam.serviceAccounts.actAs` on the exact
  scanner runtime service account. The scanner runtime has no GCP resource role
  under current repository operations; see ST-05 IAM matrix and ST-06 package.
- The service requires outbound signature updates through Freshclam; signature
  freshness is checked by readiness. Network behavior, signature provenance,
  reproducible image inputs and live Cloud Run daemon/ClamAV behavior remain
  unverified. GitHub-hosted run `51361404807` completed the actual container
  build and clean/EICAR/malformed/stale-signature/daemon-unavailable/
  missing-signature/fail-closed checks. No scanner Secret Manager reference is
  configured.

## Rollback

Retain previous API/web/scanner revisions and known-good image digests.
The workflow captures each service's positive-percentage revision allocation
before deploying candidates and restores the exact revision/percentage pairs
with `gcloud run services update-traffic --to-revisions` if promotion or
post-promotion verification fails. It verifies observed traffic after each
restore, continues after individual errors, and records the intended allocation,
action and outcome for Scanner, API and Web. A failed workflow-level recovery
requires operator review using that report; do not infer full restoration from
a successful command alone. Traffic recovery does not roll back a database
migration or verify API/schema compatibility; release approval must satisfy the
existing database-compatibility and migration-rehearsal preconditions.
Database migration rollback is separate and requires backup/schema drift
approval. Do not drop media tables or legacy URL columns as a rollback shortcut.
Disable new upload initiation first if GCS/Pub/Sub/scanner failure occurs,
while leaving existing public text/profile/community operations intact.
