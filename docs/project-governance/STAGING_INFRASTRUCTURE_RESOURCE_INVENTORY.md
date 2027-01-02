# FolkTuk Staging Infrastructure Resource Inventory

**Status:** APPROVAL PACKAGE — NO RESOURCES PROVISIONED
**Region:** `europe-west2` (planning authority)
**Budget ceiling:** USD $20/month combined Staging media infrastructure

**Confirmed project identifiers:** GCP project ID
`project-b34c4fa4-3cc5-4cf6-95b`; GCP project number `471360516161`.
These identifiers were confirmed by the owner in Google Cloud Console on
2026-12-20. They do not verify billing authorization, promotional-credit
expiry or balance, resource existence, or live provider readiness.

No GCP project, bucket, topic, subscription, service account, secret, domain,
deployment or billing state is asserted to exist. Names below are proposed
conventions or existing repository workflow references, not provisioned values.

## Application resources

| Resource | Proposed name/convention | Purpose | Dependencies | Security | Verification | Rollback |
|---|---|---|---|---|---|---|
| API Cloud Run service | `folktuk-api-staging` | NestJS API, upload sessions, completion, authorization and delivery | Neon Staging, GCS, Pub/Sub, Secret Manager, scanner identity | Non-root runtime, HTTPS ingress, least-privilege service identity, active-health readiness | Build, health/liveness, readiness, migration target, live smoke tests | Retain previous revision; route traffic back after compatibility check |
| Web Cloud Run service | `folktuk-web-staging` | Next.js 15 application and browser uploads | API HTTPS origin, build-time `NEXT_PUBLIC_API_URL` | Public web ingress; no GCP credentials or GCS secrets in browser/build runtime | Build, route, CORS, cookie, upload and public-delivery journeys | Retain previous revision; route traffic back |
| Scanner Cloud Run service | Live `folktuk-media-scanner-staging`; latest revision `folktuk-media-scanner-staging-00002-gub` is unready and has no traffic | Bounded ClamAV scanning, signature health and fail-closed result | ST-06-A approved — DESIGN ONLY: explicit `ingress=all`, mandatory Cloud Run IAM authentication and narrowly scoped API/deployer invoker access; no unauthenticated invocation or API-only network-isolation claim; no GCS/Pub/Sub/database access in current adapter | Dedicated scanner identity `folktuk-staging-scanner@project-b34c4fa4-3cc5-4cf6-95b.iam.gserviceaccount.com`; service is `Ready=False`, no latest-ready revision or service IAM bindings. Live revision uses 1 GiB and failed at 1,065 MiB. Owner approved a 2 GiB Staging limit for the reviewed protected retry; retain `europe-west2`, port 8080, min 0/max 2, concurrency 2, 1 vCPU and 30-second request timeout | Hosted verification run `53306138532` passed the actual container checks. Deployment run `53308728546` failed Cloud Run startup from memory exhaustion; API/Web do not exist. ST-06-C, ST-06-E and ST-06-F remain pending; 2 GiB live memory/cost, cold-start, timeout, OIDC, ingress/IAM and promotion evidence remains required | Retain previous image/signature revision; fail closed |

Existing workflow references show a publisher service account named
`folktuk-staging-publisher@project-b34c4fa4-3cc5-4cf6-95b.iam.gserviceaccount.com`
and a deployer service account named
`folktuk-staging-deployer@project-b34c4fa4-3cc5-4cf6-95b.iam.gserviceaccount.com`.
These identities were live-verified by 2026-12-25 account listing. Their WIF
impersonation bindings and the Artifact Registry publisher/deployer policies
are live evidence; broader project deployment permissions remain separate.

Live-verified runtime identities:

- API: `folktuk-staging-api-runtime@project-b34c4fa4-3cc5-4cf6-95b.iam.gserviceaccount.com`
- Web: `folktuk-staging-web-runtime@project-b34c4fa4-3cc5-4cf6-95b.iam.gserviceaccount.com`

The earlier proposed `folktuk-api-staging-runtime` and
`folktuk-web-staging-runtime` names are not the live identities and are
superseded for deployment-source reconciliation. The scanner runtime identity
was not live-verified and remains proposed.

ST-05 proposed runtime names:

- Live API runtime: `folktuk-staging-api-runtime@project-b34c4fa4-3cc5-4cf6-95b.iam.gserviceaccount.com`
- Live Web runtime: `folktuk-staging-web-runtime@project-b34c4fa4-3cc5-4cf6-95b.iam.gserviceaccount.com`
- Scanner runtime: `folktuk-staging-scanner@project-b34c4fa4-3cc5-4cf6-95b.iam.gserviceaccount.com`
- Pub/Sub processor: no separate identity; processing remains co-located with the API.
- GCS notification agent pattern: `service-471360516161@gs-project-accounts.iam.gserviceaccount.com`

These runtime and GCS-agent names are proposals or derived Google-managed
patterns, not evidence of live-verified identities.

The exact resource-level role proposal, custom GCS permissions, signed-URL
signing, deployer operations, secret-resource IDs and WIF trust conditions are
authoritative in
[STAGING_IAM_AND_SECURITY_MATRIX.md](./STAGING_IAM_AND_SECURITY_MATRIX.md).

## GCS resources

| Resource | Proposed name/convention | Purpose | Security | Lifecycle | Verification |
|---|---|---|---|---|---|
| Quarantine bucket | `folktuk-staging-media-quarantine` | Short-lived private uploads before validation/scanning | Live: Uniform bucket-level access, public access prevention enforced, `europe-west2`, Standard | Live 7-day delete lifecycle | Runtime signed-upload, metadata, generation, cleanup and public-access behavior pending |
| Approved bucket | `folktuk-staging-media-approved` | Canonical approved images only | Live: Uniform bucket-level access, public access prevention enforced, `europe-west2`, Standard | Lifecycle pending owner/runtime policy | Runtime promotion, signed read, deletion and cache behavior pending |

Both bucket names are owner-approved and live-provisioned.
Their regional/location, standard storage, IAM, public-access and lifecycle
configuration remains separately unapproved.
Both buckets would remain regional in `europe-west2`, use standard storage for the
initial Staging design, disable public access, and reject browser-supplied
ACLs. Quarantine and approved object keys must remain distinct.

## Pub/Sub resources

| Resource | Proposed name/convention | Purpose | Security | Recovery |
|---|---|---|---|---|
| Media topic | `folktuk-staging-media-finalize` | GCS object-finalize events | Project/bucket/key/generation validation | Retry-safe publish; no approval by topic alone |
| Pull subscription | `folktuk-staging-media-processing` | Consume finalized quarantine objects | Exact subscription filter, least-privilege consume, OIDC/ADC | Ack only after processing outcome; nack retryable failures |
| Dead-letter topic | `folktuk-staging-media-dead-letter` | Terminal repeated-failure events | Least-privilege publish/read, bounded retention | Operator review and idempotent reprocess only |
| Proposed dead-letter review subscription | `folktuk-staging-media-dead-letter-review` | Pull terminal events for the bounded Platform Owner operator workflow | Subscription receive/ack/nack limited to operator credentials; not yet approved or provisioned | The CLI and API require exact subscription configuration and protected credentials |

Approved ST-04 settings: 60-second ack deadline, 10-second minimum backoff,
600-second maximum backoff, 5 maximum delivery attempts, 7-day processing and
dead-letter retention, and review subscription
`folktuk-staging-media-dead-letter-review`. The repository defines no external
Pub/Sub resource and the browser must not receive Pub/Sub credentials.

## Identity and permission matrix

| Identity | Required permissions | Explicitly excluded |
|---|---|---|
| API runtime | Quarantine and approved `storage.objects.create/get/delete` through separate bucket-scoped bindings; sign read/upload URLs with narrowly scoped `signBlob`; consume `folktuk-staging-media-processing`; invoke the exact scanner; read only the three referenced runtime secrets; Neon TLS connection. See [STAGING_IAM_AND_SECURITY_MATRIX.md](./STAGING_IAM_AND_SECURITY_MATRIX.md) for exact roles and qualifications. | Bucket ACL/IAM administration, Pub/Sub topic administration, project Editor/Owner, broad Storage Admin |
| Scanner | No GCS/Pub/Sub/database permission in the current HTTP scanner adapter; exact scanner invocation is authenticated by OIDC | API database access, GCS object access, Pub/Sub administration, public ACL, broad Storage Admin |
| Pub/Sub API consumer | Subscription receive/ack/nack on `folktuk-staging-media-processing` in the co-located API; no dead-letter forwarding role | GCS public-policy changes, Pub/Sub topic administration, dead-letter forwarding, project IAM, database owner access |
| Web runtime | Live `folktuk-staging-web-runtime@project-b34c4fa4-3cc5-4cf6-95b.iam.gserviceaccount.com`; no GCP resource roles | GCS, Pub/Sub, Secret Manager or scanner credentials |
| Publisher identity | `roles/artifactregistry.writer` on the exact `folktuk-staging` repository for API, Web and scanner image pushes; see [STAGING_IAM_AND_SECURITY_MATRIX.md](./STAGING_IAM_AND_SECURITY_MATRIX.md) | Cloud Run deployment, database, GCS or Pub/Sub administration |
| Deployer identity | Controlled Cloud Run deployment; no Artifact Registry read is supported by current workflow evidence. Cloud Run platform image-pull access is separate; see [STAGING_IAM_AND_SECURITY_MATRIX.md](./STAGING_IAM_AND_SECURITY_MATRIX.md) | Direct migration, broad IAM, project Owner/Editor |

The deployment workflow explicitly attaches the proposed dedicated Web runtime
service identity. The Web service requires no GCP resource roles or service
account keys under the current architecture; browser code receives only the
API origin and API-issued short-lived upload/delivery authorization.

## Decision 5 service identities

API and Web runtime names were live-verified on 2026-12-25. The scanner runtime
name remains proposed and unverified. No separate Pub/Sub processor is
justified. Publisher and deployer identities are live and bound through WIF.
The Web runtime has no GCP resource role evidenced by project IAM. The deployer
has live ActAs on the API and Web runtime identities. WIF pool `github-staging`
and provider `folktuk-staging-runtime` are live and ACTIVE.

## Monitoring and cost resources

Required, unprovisioned:

- GCP budget alert notification channels at 50%, 80% and 100%.
- Cloud Run request/latency/error metrics.
- GCS bucket access, operation and lifecycle logs.
- Pub/Sub backlog, unacknowledged message and dead-letter metrics.
- Scanner availability, signature freshness, timeout and rejection metrics.
- Privacy-safe application audit events.
- Log exclusions for secret values, signed URLs and raw scanner internals.

No logging or alert budget is known; it must remain inside the combined USD
$20 planning ceiling.
