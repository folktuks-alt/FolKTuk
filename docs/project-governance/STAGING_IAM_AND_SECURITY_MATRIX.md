# FolkTuk Staging IAM and Security Matrix

**Status:** ST-05 PARTIALLY PROVISIONED — selected Staging identities and bindings live-verified; Scanner service exists but is unready and has no service-level invoker bindings

The owner approved this least-privilege model in principle on 2026-12-21.
Approval covers the proposed identity separation, permissions, scopes,
provider-managed service-agent approach and documented conditional boundaries.
It does not authorize creating identities, applying IAM bindings, configuring
WIF, enabling APIs, changing billing, creating secrets, provisioning or
deploying resources, or modifying databases. No proposed identity, permission
or binding has been verified in the live Google Cloud environment.

## Evidence rule

This matrix distinguishes implemented operations, conditional platform
requirements and permissions that are not justified. The API GCS adapter
creates V4 signed upload/read URLs, reads metadata and bytes, creates approved
objects, and deletes quarantine/approved objects. Because the API service
account signs the quarantine upload URL, its signer identity also needs
`storage.objects.create` on quarantine. The API Pub/Sub adapter consumes the
pull subscription and ack/nacks messages; dead-letter recovery is not
implemented in the pull listener. A separate Platform Owner-authorized
repository recovery route and operator CLI reuse the normal media processing
path; live subscription configuration, IAM, credential delivery and rehearsal
remain external prerequisites. The ClamAV adapter sends processed bytes over
OIDC-authenticated HTTPS and receives a result; the scanner does not directly
access GCS, Pub/Sub or the database.

Repository evidence:

- [gcs-media-storage.provider.ts](../../apps/api/src/media/adapters/gcs-media-storage.provider.ts)
- [google-pubsub-media-processing-event-source.ts](../../apps/api/src/media/adapters/google-pubsub-media-processing-event-source.ts)
- [clamav-media-scanner.ts](../../apps/api/src/media/adapters/clamav-media-scanner.ts)
- [media.module.ts](../../apps/api/src/media/media.module.ts)
- [staging-publisher.yml](../../.github/workflows/staging-publisher.yml)
- [staging-deployer.yml](../../.github/workflows/staging-deployer.yml)
- [STAGING_INFRASTRUCTURE_RESOURCE_INVENTORY.md](./STAGING_INFRASTRUCTURE_RESOURCE_INVENTORY.md)

## Proposed service-account names

| Identity | Proposed name | Classification | Status |
|---|---|---|---|
| API runtime | `folktuk-staging-api-runtime@project-b34c4fa4-3cc5-4cf6-95b.iam.gserviceaccount.com` | Live API runtime identity | Live account and GCS/PubSub/Secret Manager bindings verified; scanner invoker binding remains pending |
| Scanner runtime | `folktuk-staging-scanner@project-b34c4fa4-3cc5-4cf6-95b.iam.gserviceaccount.com` | Live scanner runtime identity; no GCP resource role | Live account created 2027-01-01; deployer ActAs verified; no GCS/Pub/Sub/database/Secret Manager role |
| Web runtime | `folktuk-staging-web-runtime@project-b34c4fa4-3cc5-4cf6-95b.iam.gserviceaccount.com` | Live no-resource-role web runtime identity | Live account and deployer ActAs verified; no GCP resource role |
| Pub/Sub processor | No separate identity | Not required | Co-located with API, evidenced by `MediaProcessingEventBootstrap` |
| GCS notification publisher | `service-{GCP_PROJECT_NUMBER}@gs-project-accounts.iam.gserviceaccount.com`; project-specific value is `service-471360516161@gs-project-accounts.iam.gserviceaccount.com` | Google-managed service-agent pattern | Identity pattern only; existence unverified |
| Pub/Sub dead-letter forwarder | `service-{GCP_PROJECT_NUMBER}@gcp-sa-pubsub.iam.gserviceaccount.com`; project-specific value is `service-471360516161@gcp-sa-pubsub.iam.gserviceaccount.com` | Google-managed service-agent pattern | Required only when the approved dead-letter policy is configured; existence unverified |
| Artifact Registry publisher | `folktuk-staging-publisher@project-b34c4fa4-3cc5-4cf6-95b.iam.gserviceaccount.com` | Repository-declared identity | Separation and proposed scope approved in principle; existence, WIF and grants not live-verified |
| Cloud Run deployer | `folktuk-staging-deployer@project-b34c4fa4-3cc5-4cf6-95b.iam.gserviceaccount.com` | Repository-declared identity | Separation and proposed scope approved in principle; existence, WIF and grants not live-verified |

The API, scanner and Web names are proposals visible in the deployer workflow.
ST-05 approved the proposed identity separation in principle; it does not
authorize creating the accounts or establish that they exist. No Pub/Sub
processor identity is proposed because
`MediaProcessingEventBootstrap` starts the pull listener inside the API and no
separate worker exists. The Google-managed service-agent names are derived from
the confirmed project number; the approach is approved in principle where
applicable, but agent existence and grants are unverified.

## Recommended and conditional IAM bindings

| Identity | Exact proposed role/permission | Exact resource scope | Operation and classification | Evidence / verification |
|---|---|---|---|---|
| API runtime | Proposed custom role `projects/project-b34c4fa4-3cc5-4cf6-95b/roles/folktuk_media_object_lifecycle` with `storage.objects.create`, `storage.objects.get`, `storage.objects.delete` | Separate bucket-level bindings on `folktuk-staging-media-quarantine` and `folktuk-staging-media-approved`; never project-wide | Required. Quarantine signed PUT, metadata/download/delete; approved save, metadata/read-signing, rollback/delete | `GcsMediaStorageProvider` plus V4 signer identity; see operation map below. Custom-role support and live bucket policies remain unverified |
| API runtime | Proposed custom role `projects/project-b34c4fa4-3cc5-4cf6-95b/roles/folktuk_api_url_signer` with only `iam.serviceAccounts.signBlob` | API runtime service-account resource itself | Required for the current Cloud Run ADC V4 signed upload/read URL flow | `getSignedUrl` calls and installed `@google-cloud/storage` signer use IAM Credentials `signBlob`; API enablement and self-binding are unverified |
| API runtime | `roles/pubsub.subscriber` | Exact `folktuk-staging-media-processing` subscription | Required for pull/receive and message ack/nack; no topic or dead-letter access | `GooglePubSubMediaProcessingEventSource` and `MediaProcessingEventBootstrap` |
| API runtime | `roles/run.invoker` | Exact `folktuk-media-scanner-staging` Cloud Run service | Required to call authenticated `/scan` and `/health` | `ClamAvMediaScanner` obtains an audience-bound ID token and makes both HTTPS requests |
| API runtime | `roles/secretmanager.secretAccessor` | Each of `folktuk-staging-database-url`, `folktuk-staging-jwt-secret`, `folktuk-staging-mfa-keyring`, individually | Required by the deployed API's three `--set-secrets` references; no project-wide binding | Live database/JWT/MFA secret names and API accessor verified; exact values not read |
| Web runtime | No additional GCP resource role | Dedicated proposed Web service account only | No GCP resource operation exists in Web runtime source/workflow | The workflow explicitly attaches this identity; no `--set-secrets` or GCP API call is configured |
| Scanner runtime | No GCP resource role | Dedicated proposed scanner service account only | No GCS, Pub/Sub, database or Secret Manager operation | Scanner accepts authenticated HTTP requests; API/deployer invoker grants are separate |
| GCS notification service agent | `roles/pubsub.publisher` | Exact `folktuk-staging-media-finalize` topic | Live: GCS object-finalize notifications are provisioned | Google-managed GCS notification publisher and topic binding live-verified |
| Pub/Sub service agent | `roles/pubsub.publisher` on the dead-letter topic; `roles/pubsub.subscriber` on the processing subscription | Exact `folktuk-staging-media-dead-letter` topic and `folktuk-staging-media-processing` subscription | Conditional: required for Google-managed dead-letter forwarding when the subscription DeadLetterPolicy is configured; not an API consumer grant | Google-managed forwarding identity; resource creation, policy and live service-agent grants are unverified |
| Artifact Registry publisher | `roles/artifactregistry.writer` | Exact `europe-west2-docker.pkg.dev/project-b34c4fa4-3cc5-4cf6-95b/folktuk-staging` repository | Required to push the three image tags and capture digests; no Cloud Run deploy permission | `staging-publisher.yml` uses Docker login and `docker push`; no Cloud Run, runtime, bucket, Pub/Sub or database operation |
| Cloud Run service agent | `roles/artifactregistry.reader`, only if the existing same-project service-agent access is insufficient | Exact `folktuk-staging` Artifact Registry repository | Conditional image-pull access for Cloud Run; never grant this role to the deployer based only on `gcloud run deploy` | Deployment supplies image digests, but the platform pull principal and live Artifact Registry grants are not represented in repository configuration |
| Cloud Run deployer | Proposed custom role `projects/project-b34c4fa4-3cc5-4cf6-95b/roles/folktuk_staging_service_deployer`: `run.services.get`, `run.services.update` | Exact API, Web and scanner Cloud Run services, individually where service-level IAM is supported | Required for service descriptions, `gcloud run deploy` updates and `update-traffic` | `staging-deployer.yml`; live permission evaluation and supported resource binding scope are unverified |
| Cloud Run deployer | `run.services.getIamPolicy` | Project-level custom-role permission in the Staging project; read-only access to Cloud Run service IAM policies in that project | Required to inspect current service policy before adding/removing exact service-level invoker bindings without replacing unrelated members | Added to the existing custom role on 2027-01-02; its project-level binding remains limited to the Staging deployer service account |
| Cloud Run deployer | `run.services.setIamPolicy` | API, Web and scanner Cloud Run service resources only | Required to grant scanner/API/Web readiness invokers and the existing public API/Web invoker behavior; not a runtime permission | Exact service-level policy operations in `staging-deployer.yml` |
| Cloud Run deployer | `roles/run.invoker` | Exact private Scanner, and temporary exact API/Web services when first created | Required for tagged authenticated readiness probes | Workflow calls `gcloud auth print-identity-token` then authenticated `curl`; temporary API/Web grants are removed after successful readiness/traffic verification |
| Cloud Run deployer | `roles/iam.serviceAccountUser` (`iam.serviceAccounts.actAs`) | Exact API, scanner and Web runtime service-account resources | Required because each `gcloud run deploy` explicitly attaches that runtime account | Exact `--service-account` values in `staging-deployer.yml`; no other service accounts |
| Cloud Run deployer | `iam.serviceAccounts.getOpenIdToken` | Deployer service-account resource itself | Conditional pending IAM/API verification: workflow runs `gcloud auth print-identity-token --audiences=...` for scanner readiness; do not substitute broad Token Creator without evidence | Command is present; exact `gcloud` credential flow/self-binding requirement has not been validated against GCP |
| Cloud Run deployer | `run.operations.get` | Cloud Run operation resource scope; exact binding level unverified | Conditional: include only if the deployed `gcloud run deploy` client polls long-running operations under the deployer identity | No explicit operation command appears in the workflow; CLI internal permission use is not repository-verifiable |
| Cloud Run deployer | `run.services.create` | Project/location scope unless a supported resource-name condition can constrain creation | Conditional: only if this deployer is authorized to create missing Cloud Run services. Prefer separately authorized service bootstrap and omit from ST-05 until that boundary is decided | `gcloud run deploy` can create when a service is absent; no live service existence or create authorization is established |
| GitHub WIF publisher/deployer principals | `roles/iam.workloadIdentityUser` | Separate binding on each exact publisher/deployer service-account resource | Required for GitHub OIDC impersonation; not a project role. Restrict each binding to its approved provider principal and repository/environment/ref/workflow claims | Both auth steps specify WIF and separate accounts; claim mapping, conditions and live bindings are unverified |

### Custom GCS media role

The exact proposed custom role
`projects/project-b34c4fa4-3cc5-4cf6-95b/roles/folktuk_media_object_lifecycle`
contains:

- `storage.objects.create` - sign a browser PUT to the quarantine object and
  create the processed approved object. The signed upload is authorized as the
  API service-account signer; the browser does not need a GCP identity.
- `storage.objects.get` - verify quarantine metadata, download the quarantine
  object, and read approved-object metadata before issuing a signed read URL.
- `storage.objects.delete` - remove quarantine objects after promotion,
  remove an approved object if quarantine cleanup fails, and perform approved
  or quarantine replacement/deletion cleanup.

No `storage.objects.update`, `storage.objects.list`, `storage.buckets.get`,
`storage.buckets.update`, `storage.buckets.getIamPolicy`,
`storage.buckets.setIamPolicy` or object ACL permission is supported by the
current adapter code. `storage.objects.update` is not required by the inspected
method calls; metadata is supplied by create/write and save operations.

Bind this same custom role separately to the exact quarantine and approved
buckets. The two resource-level bindings prevent cross-bucket access from
becoming project-wide even though the required object permission set is the
same. The previous proposal omitting quarantine `storage.objects.create` was
incorrect for this design: the API service account signs the V4 write URL, so
that signer must be authorized to create the requested quarantine object.

Do not grant `roles/storage.admin`, bucket policy/ACL permissions or a
project-wide storage role. The proposed custom role definition and each bucket
binding remain subject to owner approval and live policy verification.

## API runtime resource operations

| Resource/operation | Required operation | Minimum permission scope | Evidence |
|---|---|---|---|
| Quarantine bucket signed upload | Generate V4 write URL | `storage.objects.create` on the quarantine bucket plus `iam.serviceAccounts.signBlob` on the API runtime service account | `GcsMediaStorageProvider.initiateUpload`; the API runtime identity signs the URL |
| Quarantine object verification | Read object metadata and exact generation | Exact quarantine object read/get metadata | `completeUpload` |
| Quarantine scan input | Download exact quarantine object bytes | Exact quarantine object read | `readObject` |
| Approved promotion | Write canonical object and metadata | `storage.objects.create` on the approved bucket | `promoteApprovedObject` |
| Promotion cleanup rollback | Delete quarantine or rollback approved object | Delete exact quarantine and approved objects only | Promotion deletion and rollback |
| Approved delivery | Read metadata and generate V4 read URL | Approved object metadata/get and `signBlob` | `issueDeliveryUrl` |
| Authorized deletion/replacement | Delete exact quarantine or approved object | Delete exact object in the object-key-selected bucket | `deleteObject` |
| Pub/Sub pull | Receive, ack/nack and stop | Receive subscription and ack/nack only on the processing subscription | `GooglePubSubMediaProcessingEventSource` |
| Scanner call | Obtain an OIDC ID token for exact audience and invoke exact scanner service | `roles/run.invoker` on the scanner service; audience is service/token configuration, not a separate IAM permission | `ClamAvMediaScanner.scan` and `healthCheck` |
| Runtime secrets | Read database/JWT/MFA values injected by the deployer | `roles/secretmanager.secretAccessor` on the three exact secret resources only | `staging-deployer.yml` `--set-secrets` references |

The API identity should not receive separate quarantine and approved bucket
write permissions broader than the operations listed above. If custom IAM roles
are used, they should be resource-qualified and should not include bucket policy
administration or uniform-bucket-level ACL changes.

### Signed URL signing

V4 upload and delivery signing is performed in
`GcsMediaStorageProvider.initiateUpload` and `issueDeliveryUrl` by the Google
Cloud Storage client using `file.getSignedUrl`.

Signing identity:

- The API runtime service account
  `folktuk-staging-api-runtime@project-b34c4fa4-3cc5-4cf6-95b.iam.gserviceaccount.com`
  is the proposed identity that signs the URLs.
- The exact IAM permission is `iam.serviceAccounts.signBlob`.
- The permission must be granted on the API runtime service-account resource.
- The IAM Credentials API must be enabled for runtime V4 signing.
- The API runtime must have a signing/impersonation binding for its own
  service account or otherwise use the attached identity supported by
  `getSignedUrl`.

Recommended minimum:

- A custom role or narrow binding containing `iam.serviceAccounts.signBlob`
  on the exact API runtime service account.
- Do not bind project-wide `roles/iam.serviceAccountTokenCreator` unless live
  SDK validation establishes that it is technically unavoidable.

Application data permissions and signing permissions are separate:

- Object create/read/delete is granted by GCS custom roles.
- `signBlob` is a signing mechanism permission, not GCS object access.
- The browser receives only the short-lived signed URL and no GCP credential.

## Scanner runtime

The current source call sends only the processed image bytes as Base64 to `/scan`
and accepts the fixed `APPROVED`, `REJECTED` or `FAILED` result contract with
fresh-signature status. Asset IDs and object keys are not sent to or used by the
scanner. The scanner implementation in this repository is therefore not
justified to read quarantine objects or write approved objects. Any separate
scanner GCS read/write is a future architecture change and requires a new owner
decision.

For the current architecture, the scanner runtime should have no GCS IAM,
Pub/Sub IAM or database access. It should require Cloud Run IAM authentication
and exact API/deployer invoker grants. The repository scanner deployer declares
`--ingress=all`; live Cloud Run configuration remains unverified.
`--no-allow-unauthenticated` is IAM authentication, not ingress restriction or
proof of API-only source access.

ST-06-A is APPROVED — DESIGN ONLY: the approved ingress design is explicit
`ingress=all` with mandatory Cloud Run IAM authentication and narrowly scoped
invoker access only for the designated API runtime identity and authorized
deployer/readiness identity. Unauthenticated invocation is prohibited. This is
authenticated access control, not API-only network isolation, and API-only
network isolation is not part of the approved design.

This approval does not authorize workflow/resource changes, IAM bindings,
service-account/WIF changes, provisioning, deployment or activation. If
API-only network reachability is later required, it needs a separate
owner-approved VPC/load-balancer/topology change; `internal` or
`internal-and-cloud-load-balancing` plus external deployer reachability require
separate network/IAM design and live verification.

## Pub/Sub identity and GCS notifications

For the currently implemented API-pull architecture:

- The API Cloud Run runtime consumes `folktuk-staging-media-processing`.
- The API identity requires subscription receive and ack/nack.
- The API does not need to publish to the dead-letter topic because Pub/Sub
  subscription policy and the dead-letter topic handle configured redelivery.
- The application does not need a GCS notification publisher identity.
- GCS object notifications require the Google-managed GCS/Pub/Sub notification
  integration or service agent to publish to
  `folktuk-staging-media-finalize`. This exact mechanism and identity must be
  verified after GCP resource creation.

### Google-managed GCS notification publisher

The proposed Google-managed GCS service-agent pattern is:

- `service-471360516161@gs-project-accounts.iam.gserviceaccount.com`

This is the project-specific derived pattern, not a repository-declared or
live-verified service account. Its minimum proposed permission is
`roles/pubsub.publisher` on the exact
`folktuk-staging-media-finalize` topic. It does not receive Pub/Sub subscription
consume/ack permission.

### Dead-letter forwarding and consumer permissions

The API identity is the consumer. It receives only
`roles/pubsub.subscriber` on `folktuk-staging-media-processing` for receive,
ack/nack and no topic administration.

The Pub/Sub dead-letter forwarding identity is separate and Google-managed.
When the processing subscription is configured with a dead-letter topic, its
required resource grants are `roles/pubsub.publisher` on the approved
`folktuk-staging-media-dead-letter` topic and `roles/pubsub.subscriber` on the
source `folktuk-staging-media-processing` subscription. These are conditional
on enabling the dead-letter policy and are not API runtime permissions.

The exact project-specific Pub/Sub service-agent identity follows the pattern
`service-471360516161@gcp-sa-pubsub.iam.gserviceaccount.com`. Existence and
the live grants remain unverified until the subscription and dead-letter topic
are configured.

The API runtime must not be granted dead-letter forwarding permissions merely
because it is the processing consumer. Dead-letter forwarding is a Pub/Sub
subscription configuration, not an application identity role.

If processing is later split into a separate Cloud Run worker, a separate
Pub/Sub processing identity is required. It would replace, not be added to, the
API subscription consumption permission and would remain limited to receive,
ack/nack and separately assigned dead-letter publish/read.

## GitHub Actions identities

### Artifact Registry publisher

Repository evidence: `staging-publisher.yml` builds API, Web and scanner images and pushes
them to `europe-west2-docker.pkg.dev/project-b34c4fa4-3cc5-4cf6-95b/folktuk-staging`.

Minimum WIF-backed identity:

- `roles/artifactregistry.writer` on only the `folktuk-staging` repository,
  for the demonstrated image pushes.
- No Cloud Run deployment permission.
- No GCS/Pub/Sub/database/Secret Manager permission.
- No service-account key.
- Image pulls are a Cloud Run platform operation, not a publisher/deployer
  Docker operation. Verify the Cloud Run service-agent access; do not grant
  Artifact Registry Reader to the deployer without evidence.

The workflow also checks `NEXT_PUBLIC_API_URL`, but that secret does not grant
GCP access and belongs to the publisher workflow as a build input, not the runtime
identity.

### Cloud Run deployer

The repository now has a deployer workflow implementation. No live deployer
permission or deployment is established; workflow implementation is not proof
of live IAM.

The repository-side deployment workflow supports this proposed minimum:

- `run.services.get` and `run.services.update` on only the API, Web and scanner
  services, subject to confirmation that service-level binding is supported.
- `run.services.getIamPolicy` in the Staging project to read service IAM policy
  before making narrow service-level invoker changes. This does not grant
  policy mutation or invocation by itself.
- `run.services.setIamPolicy` for exact Scanner/API/Web service policy changes
  in the deployment workflow.
- `roles/run.invoker` on the private scanner service for the deployer readiness
  probe and API runtime, plus temporary deployer access to first-time private
  API/Web readiness endpoints.
- `iam.serviceAccounts.actAs` only for the exact API runtime, scanner runtime and Web runtime
  identities attached to those services.
- No Artifact Registry read role on the deployer: the workflow passes image
  digests and performs no registry pull. Cloud Run image-pull access is a
  separate platform service-agent concern.
- No migration, IAM administration, project Owner/Editor or runtime secrets.

Exact existing-workflow finding:

- `staging-deployer.yml` authenticates through WIF and contains deployment
  operations for the scanner, API and Web services.
- Each service is deployed as a no-primary-traffic candidate, probed through a
  tagged URL, then assigned primary traffic after readiness succeeds.
- Candidate health requests use the deployer's WIF-authenticated `gcloud`
  identity token for the scanner and unauthenticated readiness endpoints for
  the API/Web services. The workflow records configured traffic on failure.
- The workflow uses service descriptions and traffic updates; it no longer
  invokes `gcloud run revisions list`. It has not been executed.
- `google-github-actions/auth` creates a credential file and exports it,
  `setup-gcloud` consumes that supported credential path, and subsequent
  `gcloud` commands operate under the deployer identity.
- These are repository workflow operations only: no Cloud Run permission is
  live-validated or exercised against GCP.

Proposed future custom role for service deployment/update:

- `run.services.get`
- `run.services.update`

The workflow contains `gcloud run deploy`, tagged candidate service
descriptions, `gcloud run services update-traffic`, service URL reads, and an
authenticated scanner readiness probe. It does not invoke `gcloud run
revisions list` or a registry pull. `run.services.setIamPolicy` is a separate
permission for API/Web public invoker policy changes. `run.services.create`
is conditional on whether deployment is allowed to create absent services;
`run.operations.get` is conditional on the actual `gcloud` polling behavior.
Neither is included as a confirmed mandatory grant. Exact CLI permission use
and resource-binding support require independent verification.

Bind service get/update permissions to the exact API, web and scanner Cloud Run
service resources where supported. Bind `iam.serviceAccounts.actAs` to the API,
scanner and Web runtime service-account resources because those identities are
explicitly attached by the deployment workflow.

Classify `run.services.create` as conditional: `gcloud run deploy` can create
a missing service, but the repository does not establish whether service
creation is part of the approved deployment operation or whether all three
services will already exist. If creation is authorized, project/location scope
may be unavoidable. `run.operations.get` is also conditional until the
deployed `gcloud` version's long-running-operation polling behavior is
verified. Do not include either in the mandatory proposal without that
verification.

The workflow does not justify `artifactregistry.repositories.downloadArtifacts`
for the deployer. The Cloud Run platform pulls the image; any required
Artifact Registry permission belongs to the platform service agent, scoped to
the exact repository, and its existing same-project access must be verified
before adding a grant.

## Web runtime identity

Cloud Run services execute under a runtime service identity. The repository defines the live dedicated Web runtime identity
`folktuk-staging-web-runtime@project-b34c4fa4-3cc5-4cf6-95b.iam.gserviceaccount.com`
and the deployer workflow attaches it to the Web Cloud Run service. It has no
GCP resource role. The deployer therefore needs `iam.serviceAccounts.actAs` on
this exact Web runtime identity, because the service is deployed with an explicit
service account.

`iam.serviceAccounts.actAs` remains limited to the exact API, scanner and Web
runtime service-account resources explicitly passed via `--service-account`.
It does not apply to the Web runtime's resource permissions: Web still
executes under its dedicated proposed service identity, but that identity has
no GCP resource-role requirement in the current repository.

## Workload Identity Federation

Repository declarations:

- Pool: `github-staging`
- Provider: `folktuk-staging-runtime`
- Project number: `471360516161`
- Publisher/deployer service accounts in project
  `project-b34c4fa4-3cc5-4cf6-95b`
- The workflow requests identify their repository and Staging environment; this
repository configuration does not prove that the live WIF provider rejects
other repositories, environments, refs or workflows.

Minimum trust restrictions:

- `repository_owner=folktuks-alt`
- `repository=folktuks-alt/FolKTuk`
- GitHub `environment=staging`
- Staging deployment workflow/ref constraints
- Separate trust branches or subject assertions for publisher and deployer
- Token lifetime should remain short-lived; publisher currently declares 600
  seconds for diagnostics and 3600 seconds for image push, deployer 600 seconds

No live pool/provider, audience mapping, service-account impersonation binding,
or allowlist has been verified. The proposed WIF trust model is approved in
principle only; no WIF pool/provider or trust policy has been configured or
verified live.

## Exact WIF conditions included in the approved-in-principle model

- Pool: `github-staging`
- Provider: `folktuk-staging-runtime`
- Project number: `471360516161`
- Repository: `folktuks-alt/FolKTuk`
- GitHub environment: `staging`
- Branch/ref: `refs/heads/main`
- Publisher workflow: `.github/workflows/staging-publisher.yml`
- Deployer workflow: `.github/workflows/staging-deployer.yml`
- Publisher subject scope: repository plus Staging environment and publisher
  workflow/ref
- Deployer subject scope: repository plus Staging environment and deployer
  workflow/ref
- Token audience: Google WIF provider resource; exact provider audience mapping
  remains a live configuration verification item

The provider should not accept all workflows, all refs or all environments for
the publisher/deployer service accounts. The exact GitHub OIDC attribute names,
`job_workflow_ref`, branch/ref and audience behavior require validation against
the live provider before ST-05 IAM bindings are granted.

Repository-configured evidence:

- GitHub workflow `staging-publisher.yml` authenticates with WIF for identity
  diagnostics and image publication, using `contents: read` and `id-token: write`.
- GitHub workflow `staging-deployer.yml` authenticates with WIF for API, Web and
  scanner Cloud Run deployment and uses `contents: read` plus `id-token: write`.
- The deployer workflow also supports a diagnostic-only `workflow_call` mode
  selected by `diagnostic_only: true`; it authenticates the deployer identity
  and reports allowlisted OIDC claims without image inputs or deployment.
  The `staging-runtime.yml` identity-diagnostics caller grants `contents: read`
  and `id-token: write`, passes `diagnostic_only: true`, and does not pass
  deployment image inputs.
- Both workflows reference WIF pool
  `projects/471360516161/locations/global/workloadIdentityPools/github-staging`
  and provider `folktuk-staging-runtime`.
- Both workflows declare the GitHub `staging` environment.
- The runtime dispatch workflow only enables its runtime job on
  `refs/heads/main` and the image-publish/identity-diagnostics caller modes.

Live-verified evidence as of 2026-12-25:

- WIF pool `github-staging` and provider `folktuk-staging-runtime` are ACTIVE.
- The provider condition pins repository ID `1438206642`, owner ID
  `348750518`, `refs/heads/main`, `staging`, `workflow_dispatch`, and the
  publisher/deployer job workflow refs.
- Publisher/deployer service accounts exist and each has
  `roles/iam.workloadIdentityUser` bound to the matching
  `attribute.workflow_role` principal set.
- Live API runtime:
  `folktuk-staging-api-runtime@project-b34c4fa4-3cc5-4cf6-95b.iam.gserviceaccount.com`.
- Live Web runtime:
  `folktuk-staging-web-runtime@project-b34c4fa4-3cc5-4cf6-95b.iam.gserviceaccount.com`.
- Live Secret Manager names are `folktuk-staging-jwt-secret`,
  `folktuk-staging-mfa-active-version`, and `folktuk-staging-mfa-keyring`.
  The API runtime has `secretAccessor` on all three.
- Artifact Registry repository `folktuk-staging` exists in `europe-west2`.
  It grants publisher `artifactregistry.writer` and deployer
  `artifactregistry.reader`.
- Live GCS buckets, Pub/Sub topics/subscriptions and Google-managed GCS/PubSub
  service-agent bindings were verified in this pass. No Cloud Run service or
  scanner runtime identity was live-verified.
- Live ST-05 reconciliation on 2027-01-01 created scanner runtime identity
  `folktuk-staging-scanner@project-b34c4fa4-3cc5-4cf6-95b.iam.gserviceaccount.com`.
  The account exists and is enabled, has no GCS/Pub/Sub/database/Secret Manager
  resource role, and is ActAs-bound to the deployer. No Cloud Run service was
  created.
- The deployer now has project custom role
  `projects/project-b34c4fa4-3cc5-4cf6-95b/roles/folktuk_staging_service_deployer`
  containing only `run.services.create`, `run.services.get`,
  `run.services.getIamPolicy`, `run.services.update`,
  `run.services.setIamPolicy`, and `run.operations.get`.
  It also has `roles/iam.serviceAccountOpenIdTokenCreator` on the deployer
  service-account resource itself. Existing WIF, publisher/deployer, API GCS,
  Pub/Sub, Secret Manager and ActAs bindings were preserved.
- Approved deployment run `53303877803` created
  `folktuk-media-scanner-staging` with the dedicated scanner runtime identity,
  but the first revision failed its Cloud Run startup health check. A
  read-only service inspection confirmed `Ready=False`, no latest-ready
  revision, and no primary traffic allocation. Its service IAM policy had no
  bindings, so the service remains private; API and Web were not created and
  the workflow did not reach its invoker-binding or promotion steps.
- Deployment run `53308728546` retried through the protected workflow using
  the corrected Scanner image but failed startup because Cloud Run reported
  1,065 MiB used against the approved 1,024 MiB limit. Revision
  `folktuk-media-scanner-staging-00002-gub` remains unready with no traffic.
  The failed deploy step ended before service-level invoker bindings; a
  read-only policy check confirms the Scanner service still has no IAM
  bindings. API and Web deployment steps were skipped and neither service
  exists. No IAM change was made.
- The owner has approved a 2 GiB memory limit for the Staging Scanner only,
  retaining the existing CPU, scale, concurrency, timeout, authentication and
  signature-coverage settings. The repository change and protected retry are
  pending; the live service remains at the failed 1 GiB revision. No IAM
  change or additional permission is authorized or required for this limit.

Google Cloud provider settings now live-verified for WIF identity and trust:

- Pool/provider state and attribute mappings/conditions are evidenced above.
- Publisher/deployer service-account impersonation bindings are live.
- Token audience and live diagnostic execution remain deployment/credential
  verification items.
- The exact live provider's WIF policy should remain pinned to the repository,
  environment, main ref and publisher/deployer job workflow refs.

## Secret Manager

The deployer workflow references three Secret Manager IDs. Live verification
distinguishes existing secrets from the missing database secret:

- `folktuk-staging-jwt-secret`
- `folktuk-staging-mfa-keyring`
- `folktuk-staging-mfa-active-version`
- `folktuk-staging-database-url` — live secret with enabled version 1

| Exact workflow Secret Manager ID | Application setting | Runtime consumer | Classification |
|---|---|---|---|
| `folktuk-staging-database-url` | `STAGING_DATABASE_URL` | API runtime | Live secret exists with enabled version 1; exact value not read |
| `folktuk-staging-jwt-secret` | `JWT_SECRET` | API runtime | Live secret exists with enabled version; exact value not read |
| `folktuk-staging-mfa-keyring` | `MFA_TOTP_KEYRING_JSON` | API runtime | Live secret exists with enabled version; exact value not read |
| `folktuk-staging-mfa-active-version` | `MFA_TOTP_ACTIVE_KEY_VERSION` | API/runtime config | Live secret exists; current workflow uses a protected environment variable rather than a Secret Manager reference |

Environment-variable names that are not Secret Manager secret IDs:

- `STAGING_DIRECT_URL` is supplied to the migration workflow through its
  protected GitHub Environment, not Secret Manager. The migration workflow
  does not authenticate to GCP or access the runtime Secret Manager IDs.
- `MFA_TOTP_ACTIVE_KEY_VERSION`, `WEB_APP_URL`, `NEXT_PUBLIC_API_URL`,
  `GCS_QUARANTINE_BUCKET`, `GCS_APPROVED_BUCKET`,
  `PUBSUB_MEDIA_SUBSCRIPTION`, `MEDIA_SCANNER_URL`,
  `MEDIA_SCANNER_AUDIENCE`, `GCS_SIGNED_URL_EXPIRY_SECONDS` and
  `MEDIA_SCANNER_TIMEOUT_MS` are configuration/build values, not additional
  Secret Manager resource references in the deployer workflow.

Existing live secret values were not read. Do not infer additional Secret
Manager IDs or values from application environment-variable names.

Proposed access boundaries:

- API runtime: `roles/secretmanager.secretAccessor` on only the three secret
  resources listed above; no migration direct URL.
- Migration workflow: protected GitHub Environment secrets only; no GCP
  runtime service-account permission and no GCS, Pub/Sub or scanner secrets.
- Scanner runtime: no database, JWT/MFA or Pub/Sub secret access; only secrets
  for any separately approved signature-update mechanism, if actually required.
- Publisher: no media/database/JWT/MFA/scanner runtime secrets; only protected
  build input `NEXT_PUBLIC_API_URL`.
- Deployer: no secret values and no Secret Manager access; it declares the
  API's exact runtime secret references for Cloud Run.
- Web runtime: no GCP Secret Manager access.

## Excessive or duplicate permissions to avoid

- No API identity bucket-policy or IAM administration.
- No scanner GCS, Pub/Sub or database permissions under the current source.
- No separate Pub/Sub processing permission on the API if processing is split
  and a dedicated processor identity is used.
- No publisher/deployer Pub/Sub, GCS, database or migration permission.
- No publisher secret access merely for runtime configuration.
- No WIF identities with project-wide roles.
- No service-account key files.
- No `roles/owner`, `roles/editor`, `roles/storage.admin`,
  `roles/pubsub.admin`, `roles/iam.serviceAccountAdmin` or equivalent.

## Decision 5 identity status

ST-05 was approved in principle on 2026-12-21, subject to live verification.
Exact proposed runtime names are recorded above. The publisher and deployer
names below are repository-declared and unverified in GCP:

- `folktuk-staging-publisher@project-b34c4fa4-3cc5-4cf6-95b.iam.gserviceaccount.com`
- `folktuk-staging-deployer@project-b34c4fa4-3cc5-4cf6-95b.iam.gserviceaccount.com`

The WIF pool `github-staging` and provider `folktuk-staging-runtime` are also
repository-declared. Repository evidence does not establish that any pool,
provider, role binding or service account exists. No external action is
authorized by ST-05 approval in principle.

## Bucket policy

- Uniform bucket-level access.
- Public access prevention enforced.
- No browser-supplied ACL or public link.
- Server-generated object keys.
- Separate quarantine and approved buckets.
- Lifecycle rules delete expired unresolved quarantined objects and approved
  deletion-grace objects.
- KMS/customer-managed encryption is not approved as a default; provider
  encryption at rest and HTTPS remain the baseline pending a cost/ownership
  decision.

## Signed URL controls

- Maximum 900 seconds; 300-second default.
- Exact object and operation.
- Upload restricted to quarantine only.
- Upload policy restricted to declared type and maximum 10 MiB.
- Read URLs restricted to approved objects.
- API rechecks account, owner, profile/post/community authorization and asset
  state before URL issuance.
- Cache-Control `private, no-store` for private/restricted delivery.
- Public profile delivery may use short-lived signed URLs but never public
  bucket objects.

## Scanner controls

- OIDC audience validation.
- HTTPS-only scanner endpoint.
- 15-second default timeout, 120-second maximum.
- Pin scanner image and OS/runtime dependencies.
- Pin or controlled-update signature database.
- Verify signature freshness before approval.
- Inconclusive, stale, unavailable or timed-out scan fails closed.
- Scanner must not create public URLs or modify profile/community state.

## Pub/Sub controls

- Exact topic/subscription names supplied by protected configuration.
- Exact bucket, object key, generation and event type validation.
- Duplicate event identity protection.
- Ack only after successful processing outcome.
- Nack only retryable failures.
- Permanent validation/security failures acknowledged or sent to dead-letter
  after bounded retry.
- No raw event metadata or scanner internals in browser responses.

## Secret handling

- Secrets remain in protected environment/Secret Manager.
- No secret values in source, chat, browser code, logs or URLs.
- JWT/TOTP/media service secrets use environment-specific isolation.
- Scanner OIDC credentials use workload identity or attached runtime identity,
  not exported JSON keys.
- Rotation requires a rehearsed dual-validity or controlled revocation plan.
