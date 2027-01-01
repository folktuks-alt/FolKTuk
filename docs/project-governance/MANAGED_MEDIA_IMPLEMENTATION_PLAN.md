# FolkTuk Managed Media Implementation Plan

**Status:** APPROVED DIRECTION — PHASE 4 FRONTEND WORKFLOWS IMPLEMENTED AND MOCK-TESTED, LIVE PROVIDER VERIFICATION NOT STARTED
**Progress authority:** [Managed Media Engine Module Register](./MANAGED_MEDIA_ENGINE_MODULE_REGISTER.md)
**Staging readiness authority:** [Managed Media Staging Readiness Checklist](./MANAGED_MEDIA_STAGING_READINESS_CHECKLIST.md)
**Decision date:** 2026-12-19
**Environment scope:** Development, Test, Staging, and Production

## 1. Objective

Implement secure, user-managed profile pictures, profile banners, post images
and community images for the first production release. External profile
avatar/banner URL entry/editing is prohibited. Users upload files through
authenticated API workflows; the platform stores and serves only approved
media assets.

Managed-media infrastructure is a first-release requirement. It is not
deferred. It is still not approved for provisioning or external configuration.

## Phase 4 implementation status

Repository implementation now includes an isolated `MediaModule` with domain
categories, lifecycle transitions, provider-independent storage/validation/
processing/scanning interfaces, fail-closed provider adapters, DTO contracts,
JWT authorization integration and Profile/Posts/Communities attachment routes.
The module remains inside the modular monolith.

Provider-boundary rule: GCS, Pub/Sub, Cloud Run, IAM and Secret Manager remain
replaceable infrastructure integrations. Profile, Posts and Communities depend
on provider-neutral Media Engine interfaces. Migrating providers requires
adapter/deployment replacement and migration of objects, metadata,
authorization, delivery, events, retention and recovery evidence, not a rewrite
of the engine core.

Provider migration test strategy:

- replace GCS with an S3-compatible test adapter and run the same storage,
  signed-upload, metadata, promotion, deletion and signed-delivery cases;
- replace Pub/Sub with an in-memory or transactional-outbox event source and
  run duplicate, retry, nack, dead-letter and recovery cases;
- replace ClamAV HTTP scanning with a test or alternative scanner adapter and
  run fresh/stale/unavailable/rejected/approved cases;
- run Profile, Posts and Communities authorization suites unchanged;
- verify object and metadata migration, exact-generation or equivalent
  consistency, retention, replacement/deletion and operator recovery.

Implemented foundations:

- Four media categories: profile picture, profile banner, post image and
  community image.
- Explicit lifecycle states and invalid-transition rejection.
- Provider-independent upload, completion, validation, processing, scanning,
  delivery, replacement and deletion contracts.
- Local MIME/signature/dimension validation for JPEG, PNG and WebP.
- Fail-closed storage, processor and scanner defaults that return service
  unavailable until real adapters are configured.
- Profile step-up enforcement for profile upload and mutation paths.
- Post-owner and community creator/`ADMIN` authorization.
- Profile, Posts and Communities resource attachment/delegation routes.
- Prisma `MediaAsset` model and a source-controlled, unapplied migration
  artifact. No migration or database operation was executed.
- Profile avatar/banner URL fields were removed from profile update DTO and
  profile editing UI controls. Community URL fields remain preserved.
- Local test storage adapter supports quarantine, promotion, delivery and
  deletion.
- Sharp-based local processing decodes, re-encodes and strips metadata.
- Test malware scanner supports fresh/stale signature behavior.
- Processing event contract supports event IDs, bucket/generation validation,
  duplicate claiming, acknowledgment, retry rejection and dead-letter
  recovery.
- Stuck processing and abandoned upload recovery methods are implemented.
- Community creator/`ADMIN` update authorization is implemented and tested.
- Community post creation authorization is implemented for community creator
  or `ADMIN`, `MODERATOR` and `MEMBER`; visitor/non-member attempts are denied.
- GCS adapter implemented with private quarantine/approved bucket operations,
  V4 signed upload/delivery, ownership metadata and deletion.
- Pub/Sub pull-event source implemented with ack/nack and retry contract.
- ClamAV HTTP adapter implemented with OIDC, bounded timeout, strict response
  contract, readiness checks and fresh-signature fail-closed behavior. It sends
  only processed Base64 image bytes, not asset IDs or object keys.
- Browser `uploadMediaFile` helper implemented for the provider-neutral
  upload-session contract.
- Browser `completeMediaUpload` helper and secure owner-bound completion
  endpoint implemented.
- Profile picture/banner upload, publish and removal UI.
- Post image upload/attachment UI after authorized post creation.
- Community image upload/attachment UI.
- Public profile managed-media delivery rendering.

Not yet implemented or live-verified:

- Live GCS finalize notification, Pub/Sub delivery, retry/dead-letter
  configuration and operator recovery.
- Live Cloud Run ClamAV deployment and signature lifecycle.
- Production canonical variant generation and CDN/cache behavior.
- CDN/cache integration.
- A real migration deployment and live data backfill/legacy-URL handling.
- Live provider verification for frontend file-upload flows.

## Repository-side scanner and deployment hardening

The scanner service now accepts a decoded image up to the approved 10 MiB limit
after Base64 JSON transport, caps request size and concurrent scans, and uses
request/scan timeouts. Per-scan temporary directories and files are randomly
created with private permissions; the scanner does not derive paths from asset
IDs or object keys. Cleanup runs after scan completion, scanner failure and
client cancellation. Responses contain fixed status/reference values and no
filesystem paths, scanner diagnostics or image content.

Startup fails if a signature update fails, the main signature database is
absent, or the daily signature database is absent/stale. Health checks require
fresh signatures and an available ClamAV daemon. The container config sets a local
socket, restricted socket permissions, bounded ClamAV threads and a non-root
HTTP process. The API adapter accepts only the documented result/status
pairings and requires both fresh signatures and daemon readiness for health.
The runtime retries signature updates every four hours; an update failure makes
readiness fail until a later update succeeds.

Local verification covers the 10 MiB encoded request, malformed/oversized
requests, clean/infected/failure response mapping, stale signatures, daemon
unavailability, concurrency limits and client-cancellation cleanup. These tests
inject controlled scan results; they do not prove actual ClamAV detection or
container behavior.

The deployer captures and validates the Scanner, API and Web pre-release
revision allocations before candidate deployment. All tagged candidates must
pass readiness before traffic is promoted in Scanner, API, then Web order. A
failed promotion triggers compensating restoration of every attempted service;
an `always()` recovery step then retries and verifies all three baseline
allocations. Split percentages are preserved, restoration continues after
individual errors, and a per-service recovery report distinguishes full,
partial and failed recovery. Previous candidate and working revisions are not
deleted. Repository simulations cover promotion-stage and restoration failures;
WIF, IAM, live Cloud Run behavior and real recovery rehearsal have not been
exercised.

GitHub-hosted run `51361404807` completed actual Docker build and clean/EICAR,
malformed, stale-signature, daemon-unavailable, missing-signature and
startup-failure checks. Local Docker is unavailable, but the hosted run is
real-container evidence. Floating Node/apt package inputs and ClamAV signature
provenance still require reproducible-build and operational review before
Staging.

Post/community image scope:

- Post text and link-sharing behavior remain unchanged.
- Post-image uploads are first-release scope in the existing Posts module.
- Community text, existing community functionality and link-sharing behavior
  remain unchanged.
- Community-image uploads are first-release scope in the existing Communities
  module.
- Existing community text, link-sharing and community URL fields remain
  preserved; no approved decision removes or replaces existing community URL
  functionality.
- The repository's “Component 7” reference is not a distinct approved
  component. It does not create or expand a component boundary.

## 2. Approved architecture

- The NestJS API and Next.js web application move to Google Cloud Run.
- The existing DigitalOcean application-runtime direction is superseded for
  API/web deployment. DigitalOcean is not used for the FolkTuk application
  runtime unless a later explicitly approved architecture decision replaces
  Cloud Run.
- Cloud Storage, Pub/Sub, and the isolated malware-scanning worker remain
  Google Cloud services.
- The NestJS API remains a modular monolith. Managed media is implemented as
  a bounded media module, not as a separate application architecture.
- PostgreSQL remains Neon. GCS state and Neon metadata are reconciled by asset
  records and audit events, not by storing external URLs as application data.

## 3. Regional and hosting decision

- Primary regional location: `europe-west2` (London).
- GCS quarantine and approved buckets are regional GCS buckets in
  `europe-west2`.
- Cloud Run API, web, and scanner services are deployed in `europe-west2`.
- Pub/Sub notifications and subscriptions use regional resources compatible
  with `europe-west2` where supported.
- Neon remains on its existing approved environment topology. The media
  implementation must not move or replace Neon branches.
- This decision is compatible with the existing Docker-based application build;
  Docker images are deployable to Cloud Run. Docker Compose remains a local
  application/runtime tool and is not a database provisioning mechanism.

This is a planning decision based on official GCS/Cloud Run location
documentation. Actual regional billing, service availability, and GCP project
entitlements must be verified before provisioning.

## 4. Cost and usage controls

The approved combined Staging monthly spend ceiling is **USD $20** for GCS,
Pub/Sub, Cloud Run, network/data transfer, and scanner operations.

- The ceiling applies to combined planned Staging managed-media usage.
- GCP budgets and alerts are required, at minimum for $10 (50%), $16 (80%)
  and $20 (100%) planned spend.
- Alerts warn; they do not guarantee spending cannot exceed the ceiling.
- No GCP budget, billing account, resource, alert, or Cloud service is
  configured by repository implementation.
- Actual usage and official current pricing must be estimated and confirmed
  before Staging provisioning.
- Production budgets are a separate later decision.
- The scanner uses scale-to-zero/minimum-zero behavior unless a future
  approved reliability decision requires a minimum instance.
- Retry limits, dead-letter processing, message retention, lifecycle deletion,
  and storage classes are bounded to avoid unplanned spend.
- The Staging ceiling cannot be increased without explicit owner approval.

Official regional/pricing assessment:

- GCS confirms `EUROPE-WEST2` is an available regional bucket location.
- Cloud Run confirms `europe-west2` is available, subject to its Tier 2
  regional pricing.
- Pub/Sub supports billed publish/delivery/storage usage; the first 10 GiB
  of standard Message Delivery Basic throughput is free per billing account
  before the published TiB price.
- GCS, Cloud Run and network charges vary by exact SKU and usage. The project
  must obtain a location and billing-account-specific estimate before
  provisioning. The repository cannot establish an exact $20 fit without
  expected upload count, storage class, data volume, scan duration, message
  volume and delivery volume.
- Implement usage safeguards now: scale-to-zero, bounded retries, short-lived
  signed URLs, lifecycle deletion, dead-letter limits, quotas and budget
  alerts. Do not rely on alerts alone to prevent expenditure.

## 5. Storage model

Create two private GCS buckets:

1. `quarantine` bucket
   - Uniform bucket-level IAM access.
   - No public or anonymous access.
   - Proposed Standard storage class in `europe-west2`.
   - Short-lived staging objects only.
   - Object lifecycle deletes unresolved or expired quarantined uploads.
2. `approved` bucket
   - Uniform bucket-level IAM access.
   - No public or anonymous access.
   - Proposed Standard storage class in `europe-west2`.
   - Contains only validation/scanning-clean promoted objects.
   - Object lifecycle removes objects whose metadata lifecycle state is deleted
     and whose grace period has expired.

Object keys are server-generated and never derived from user-provided filenames.
Examples:

- `profile/{userId}/{assetId}/avatar`
- `profile/{userId}/{assetId}/banner`
- `post/{postId}/{assetId}/attachment`
- `community/{communityId}/{assetId}/image`

No object is publicly readable. Public profile pictures and banners are
delivered by short-lived server-generated signed URLs or an approved private
delivery layer. The API rechecks profile visibility and access at delivery
time.

## 6. Media metadata model

Add a Prisma media model during a separately authorized migration. The
initial intended shape is:

- `id`: server-generated identifier.
- `ownerUserId`: user that owns the upload.
- `purpose`: `PROFILE_AVATAR`, `PROFILE_BANNER`, `POST_IMAGE`,
  `COMMUNITY_AVATAR`, `COMMUNITY_BANNER`, plus future approved purposes.
- `resourceId`: profile, post or community identifier if applicable.
- `bucket`: logical bucket purpose, not a client-provided URL.
- `objectKey`: server-generated quarantine or approved key.
- `originalFilename`: optional metadata, not an executable path.
- `declaredMimeType`: claimed by the upload protocol.
- `detectedMimeType`: validated by signature inspection.
- `sizeBytes`.
- `width` and `height`.
- `sha256`.
- `state`: `INITIATED`, `UPLOAD_PENDING`, `QUARANTINED`, `PROCESSING`,
  `SCANNING`, `APPROVED`, `REJECTED`, `FAILED`, `DELETION_PENDING`,
  `DELETED`.
- `scanStatus`, `scanProvider`, `scanReference`, and scan completion time.
- `uploadExpiresAt`, `approvedAt`, `rejectedAt`, `deletedAt`.
- `lastErrorCode`: privacy-safe operational code, not an internal detail.
- audit relation and timestamps.

The profile retains only a media asset identifier, never an arbitrary external
URL. Existing URL fields must be treated as legacy data:

- no import of legacy external URLs,
- no continued user editing of external URLs,
- clear legacy values or migrate them to `null` only under a separately
  authorized migration plan,
- do not silently preserve third-party-hosted URLs as managed media.

## 7. Upload authorization flow

1. Authenticated owner requests upload initiation from the NestJS API.
2. The API validates current session, policy acceptance, owner identity,
   resource purpose, file size/type declaration, and the Profile Settings
   step-up assertion for avatar/banner changes.
3. The API creates the media metadata record and server-generated object key.
4. The API returns a short-lived V4 signed upload URL or signed POST policy
   constrained by object key, content type, size and expiry.
5. The browser uploads only to the quarantine bucket.
6. Browser code receives no GCS service account key or bucket credential.
7. Upload cancellation or expiry transitions the asset to deletion pending
   and records the state transition.

No browser or API caller may provide an arbitrary destination object key,
bucket name, public ACL, external URL, or approved-bucket name.

## 8. Validation and malware scanning

Accepted profile formats are JPEG, PNG, and WebP.

- Maximum file size: 10 MiB.
- Maximum decoded width/height: 8192 pixels each.
- Maximum pixel count: 67,108,864 (8192 x 8192) derived from the existing
  approved dimension limit.
- Verify file signatures and decoded MIME independently of the browser/request
  declaration.
- Reject GIF, SVG, HEIC, PDF, executable, script, and archive content.
- Reject encrypted, malformed, truncated, or decompression-abnormal images.
- Re-encode approved output to a canonical safe representation after validation.
- Strip or sanitize metadata that is not required for display.
- Reject EXIF/location or embedded payload content that is not approved.

The scanner is a dedicated Cloud Run service using the approved ClamAV
implementation:

- pin the scanner and OS/runtime image versions,
- pin or managed-version the ClamAV signature database with controlled update
  operations,
- verify signatures before use,
- fail closed on stale, unavailable or incomplete signature state,
- record scanner version and signature freshness,
- bound processing time and memory,
- never return raw scanner internals to browser/API clients.

ST-06-A is APPROVED — DESIGN ONLY: explicit `--ingress=all` with mandatory
Cloud Run IAM authentication and narrowly scoped invoker access for the
designated API runtime and authorized deployer/readiness identities.
Unauthenticated invocation remains prohibited. This design is not API-only
network isolation. Workflow/resource/IAM/deployment changes remain separately
unauthorized. Scanner signature lifecycle and other live-verification gates
remain outstanding; image/package/signature provenance and Freshclam mirror
egress require a pinned or controlled update decision and container evidence.
GitHub-hosted run `51361404807` completed actual Docker build and clean/EICAR,
malformed, stale-signature, daemon-unavailable, missing-signature and
startup-failure checks. Live Cloud Run, ingress/IAM, resource/cost and
operational verification remain pending.

Repository signature-state evidence: the scanner computes a SHA-256 content
digest across accepted installed main/daily database files and returns it only
for fresh signature state with scan/health responses. The digest correlates a
result with repository-observed signature file content; it does not establish
vendor provenance, authenticity, upstream version or live Freshclam success.

If a future approved provider replaces ClamAV, it must preserve the same
signature/version, fail-closed, audit, retry and acceptance controls.

## 9. Quarantine processing and promotion

GCS object-finalize notification publishes an event to Pub/Sub.

- The API owns the Pub/Sub pull subscription and processes finalize events.
- The API validates the event and asset/object relationship, reads the
  quarantine object, validates and processes the image, then sends only the
  processed image bytes to the authenticated ClamAV HTTP scanner.
- The scanner does not consume Pub/Sub events, read GCS objects, promote media,
  or update Neon metadata.
- The API interprets the scanner's fixed result, records the processing state,
  and promotes canonical processed bytes to the approved bucket only after an
  approved scan result. The API remains responsible for quarantine cleanup.
- Failed or inconclusive processing does not promote the object. The API
  rejects the event for redelivery where appropriate; exact retry, backoff and
  dead-letter settings remain subject to infrastructure configuration.

The API and scanner do not assign public object ACLs. Scanner results do not
directly alter profile, post or community state.

## 10. Safe delivery and access control

- The API is the final authorization point for approved asset delivery.
- Profile avatar/banner delivery rechecks:
  - active session when required,
  - account status and profile visibility,
  - owner identity,
  - mutual connection for `CONNECTIONS` profiles,
  - asset state and current resource ownership.
- Private or owner-only delivery uses short-lived signed URLs.
- Public profile delivery can use short-lived signed URLs or an approved private
  delivery endpoint; no bucket is made public.
- Signed URLs are generated for the exact object and short expiry.
- Cache headers prevent stale or unauthorized private asset delivery.
- Deleted/replaced assets are revoked through metadata and URL expiry; CDN/cache
  behavior must also be tested if a CDN is later introduced.

## 11. Replacement, deletion and lifecycle

- Profile avatar/banner replacement creates a new asset and atomically updates
  the owner profile after step-up authorization.
- The previous asset becomes `DELETION_PENDING` and is scheduled for
  quarantine/approved-bucket cleanup.
- Account deactivation/deletion blocks new media and revoke delivery.
- Permanent account deletion removes approved/profile references and schedules
  object deletion according to the approved lifecycle policy.
- Quarantined unresolved uploads expire after seven days.
- Clean approved objects follow deletion and backup constraints already
  established for account records.
- Restricted audit records retain only asset ID, owner, purpose, state, scanner
  result, timestamps, and redacted operational reason.

## 12. Operational recovery

- Upload initiation and API event processing are designed to be retry-safe and
  idempotent.
- Repeated GCS/Pub/Sub notifications must not promote twice or change a clean
  asset's approved state.
- The API nacks processing failures for Pub/Sub redelivery. Retry limits,
  backoff and dead-letter policy are subscription configuration, not scanner
  behavior, and remain unverified until provisioned.
- Failed or inconclusive media remains inaccessible. Dead-letter recovery and
  operator reprocessing now have repository-side bounded implementation:
  a Staging-only, Platform Owner-authorized API operation and an operator CLI.
  The API verifies stored asset/object/bucket/generation identity and reuses
  normal processing with a conditional state claim. The CLI acknowledges only
  explicit approved, rejected or already-completed outcomes and leaves
  malformed, retryable or unconfirmed work unacknowledged.
  External subscription, IAM and live recovery prerequisites remain
  unverified.
- The API exposes no raw scanner error or infrastructure detail.
- Staging/Production runbooks cover:
  - stale scanner signatures,
  - stale quarantine objects,
  - stuck `SCANNING` assets,
  - Pub/Sub backlog,
  - Cloud Run failure,
  - GCS outage,
  - API event-processing or acknowledgment failure,
  - metadata/object inconsistency,
  - unauthorized or public bucket configuration,
  - credential and key rotation.

## 13. Post and community dependency assessment

Post and community image support shares the approved media primitives:

- private quarantine and approved buckets,
- upload authorization,
- server-generated object keys,
- signature/type/dimension validation,
- malware scanning,
- metadata state machine,
- signed/authorized delivery,
- lifecycle deletion,
- audit and retry controls.

Post/community image scope is explicitly approved:

- Posts require title/content preservation and owner-authorized managed
  post-image attachments.
- Communities require owner-authorized managed community image uploads,
  including community avatar/banner equivalents where represented.
- Existing community URL fields remain preserved unless a later explicit
  decision authorizes a change.
- Post/community image APIs preserve existing ownership, privacy, moderation
  and UI responsibilities.

Repository authority establishes Components 1-6 only and does not establish
Component 7. “Component 7” does not create or authorize a seventh component.

The profile, post and community implementations reuse the shared media
foundation but retain separate module/API ownership and privacy responsibilities.
No provider or storage architecture changes are required for that separation.

## 13.2 Repository implementation evidence and gaps

The implementation currently provides these reusable foundations:

- `JwtAuthGuard` and `OptionalJwtAuthGuard` enforce authenticated and optional
  routes.
- `StepUpService` plus the `profile.settings.access` assertion protect profile
  mutations.
- `PostAccessService` applies profile visibility and private-community
  visibility rules for published and private posts.
- `CommunityMemberRole` has `ADMIN` and `MEMBER`; community creation adds the
  creator as `ADMIN`.
- The existing Posts/Communities/Users services provide owner and resource
  identifiers that the media contracts must preserve.
- Prisma models currently include `Profile.avatarUrl`, `Profile.bannerUrl`,
  `Community.avatarUrl`, `Community.bannerUrl`, `Post.authorId`,
  `Post.communityId`, and `CommunityMember.role`.

The following gaps are confirmed by source inspection, not by governance
documentation alone:

- GCS, Pub/Sub and ClamAV adapters are implemented and mock-tested, but live
  provider integration is not.
- The local Sharp processor is implemented, but production variant policy,
  CDN cache behavior and GCS promotion are not.
- Profile, post and community frontend upload workflows are implemented and
  mock-tested; live provider verification remains unavailable.
- Community post creation and post-image attachment UI are implemented for
  creator/`ADMIN`/`MODERATOR`/`MEMBER` membership and mock-tested.
- Community update authorization is implemented for the specific community
  creator or `ADMIN`.
- No report, moderation removal or community-moderator media action contract
  exists. Existing platform reviewer roles must not be inferred to grant post
  or community media authority.

## 13.3 Shared technical contracts

### Media lifecycle states

The implementation shall use a finite, audited state model:

`INITIATED -> UPLOAD_PENDING -> QUARANTINED -> PROCESSING -> SCANNING -> APPROVED`

Terminal/recovery states are `REJECTED`, `FAILED`, `DELETION_PENDING`, and
`DELETED`. Every transition is centralized and reject incompatible state
changes. Publication to a profile, post or community is separate from object
approval and occurs only after ownership, resource and asset state checks.

### Upload initiation

1. A caller sends purpose, target resource and the browser-provided declared
   MIME type/size.
2. JWT/session policy checks execute. Profile changes also require the active
   session-bound `profile.settings.access` step-up assertion.
3. The API verifies the caller owns the profile or post, or is the community
   creator/approved community `ADMIN` for community assets.
4. The API creates the media record and server-generated object key.
5. The API returns a short-lived exact-object signed upload policy and asset ID.
   It never returns an unrestricted GCS credential or approved-bucket name.
6. Browser upload is limited to quarantine. Cancellation, expiry and repeated
   initiation are idempotent.

### Authorization matrix

| Media purpose | Upload authority | Delivery authority |
|---|---|---|
| Profile avatar | Account owner only, with profile step-up | Profile visibility and account status; owner, public, or mutually connected viewer as applicable |
| Profile banner | Account owner only, with profile step-up | Same profile visibility rules as the profile avatar |
| Post image | Existing post author/owner; for a community post, require the existing owner rule plus an approved community membership/role contract | Post visibility plus profile visibility and public/private community membership |
| Community image | Community creator or community `ADMIN`; a later moderation/role decision must define any additional authorized role | Public community membership rules or authenticated community membership for private communities |

Community `ADMIN` must be checked against the specific community, never as a
platform-wide role. Existing platform reviewer and platform-owner roles remain
limited to their separately approved authorities and must not be granted
implicit community or media permission.

### File validation

The plan applies the approved baseline values of JPEG/PNG/WebP, 10 MiB, and
8192 pixels per dimension to the first-release categories. The maximum pixel
count remains 67,108,864. These values may remain category-wide unless an
explicit owner decision approves separate limits. The implementation must verify
both declared and detected MIME, magic bytes, dimensions and decoded frame
counts. It must reject SVG, GIF, HEIC, PDF, executable, archive, encrypted,
malformed, decompression-abnormal and polyglot content. It must re-encode to a
canonical safe representation and remove EXIF/GPS and unnecessary metadata.

The following product or operational values are not yet approved and must not
be silently invented:

- Maximum number of images attached to one post.
- Whether community image uploads cover avatar, banner or both, and whether
  both are mandatory in the first release.
- Any category-specific size/dimension limit different from the approved
  baseline.
- CDN introduction and CDN cache key behavior.
- Approved deletion grace period and account-data media retention period.
- Media audit retention and exact dead-letter retention.
- Minimum Cloud Run scanner instance or scanner availability target.

### Post and community API contract

Recommended application routes shall remain provider-neutral and purpose-bound:

- `POST /media/upload-sessions`
- `POST /media/{assetId}/cancel`
- `GET /media/{assetId}/delivery`
- `POST /media/{assetId}/replace`
- `POST /media/{assetId}/delete`

The upload-session DTO includes purpose and resource ID, while the API derives
owner identity from JWT/session state. The service must atomically validate
resource ownership and purpose. Existing text DTOs remain unchanged unless
their resource contracts are separately extended. For post images, image asset
IDs must be attached to the existing post resource through a separately
authorized migration and not by client-supplied object URLs. Community creation,
membership and existing URL fields remain unchanged unless separately approved.

The frontend shall use file-picker controls and API-signed upload transport,
show idle/pending/scanning/approved/rejected states, and remove profile
avatar/banner URL inputs. Existing community URL fields are not part of this
removal and must remain preserved until an explicit authorized change.

## 13.1 Requirements and component mapping

| Approved requirement | Exact mapping | First-release status | Owner / evidence |
|---|---|---|---|
| Profile picture upload | M1-034 plus M1-035/M1-036/M1-043 and Component 1 profile ownership | Mandatory | Component 1 profile owner/shared profile responsibility; legacy URL fields exist and must be replaced |
| Profile banner upload | M1-034 plus M1-035/M1-036/M1-043 | Mandatory | Component 1 profile owner/shared profile responsibility; legacy banner URL field must be replaced |
| Post images | Owner-approved first-release scope mapped to the existing Posts module | Mandatory | Existing text-post implementation is in Posts module; add image attachments under separate post API/DTO/privacy decisions while reusing the Media Engine |
| Community images | Owner-approved first-release scope mapped to the existing Communities module | Mandatory | Existing community functionality and URL fields remain preserved; add managed community image uploads under the existing Communities module |
| Basic text and links | Existing Posts/Community implementation shows text posts and link-sharing UI; the fixed Component 1-6 register does not require a Component 7 label | Preserve existing implementation; no new component mapping is inferred | Posts/comments/community modules within existing repository scope |

The repository authority establishes Components 1-6 only. A reference to
“Component 7” does not create or authorize a seventh component. Post and
community image scope is explicitly approved and mapped to the existing
Posts and Communities modules. No separate component label is needed.

## 14. Repository implementation phases

Phase A — contracts and configuration
- establish `MediaModule`/provider-neutral contracts inside the modular
  monolith,
- add purpose, state and authorization DTOs,
- fail closed on missing environment configuration,
- add environment variables and fail-closed validation,
- remove external profile/avatar/banner URL inputs,
- add media DTOs and asset purpose types,
- add provider-neutral storage/scanner interfaces.

Phase B — database and metadata
- add migration only after separate migration authorization,
- add asset state, owner, purpose, key, validation, scan and lifecycle fields,
- clear legacy external URL values only through the authorized migration,
- add indexes and deletion constraints.

Phase C — API upload and delivery
- add upload initiation and cancellation routes,
- add signed upload policy generation,
- add API-owned Pub/Sub event handling and media state transitions,
- add approved asset delivery URL generation,
- add profile ownership and step-up enforcement.

Phase D — Cloud Run scanner
- add bounded scanner container/service,
- pin dependencies and ClamAV signatures,
- accept only processed image bytes through authenticated HTTP/OIDC,
- keep GCS, Pub/Sub, metadata and promotion operations in the API,
- fail closed on scanner errors and stale signatures.

Phase E — frontend
- replace external URL fields with file picker/upload controls,
- show validation, pending, scan, approved and rejected states,
- preview before upload,
- block unsafe files client-side and enforce server checks,
- remove provisioning or secret values from browser code.

Phase F — verification
- unit tests,
- API/controller tests,
- database integration tests where separately authorized,
- scanner unit/integration tests,
- Playwright upload/pending/rejection/replacement/deletion tests,
- lifecycle/recovery and security tests,
- cost and quota guards.

## 14.1 Dependency-ordered implementation table

| Stage | Likely repository areas | Infrastructure dependency | Schema/migration dependency | Security/privacy controls | Tests and acceptance evidence | Failure/recovery and cost |
|---|---|---|---|---|---|---|
| 1. Application media contracts and authorization | `apps/api/src/media/*`, `apps/api/src/identity/dto/update-profile.dto.ts`, profile controllers/services, `apps/api/src/app.module.ts`, `apps/web/app/profile/page.tsx`, `apps/web/components/edit-profile-modal.tsx`, `apps/web/lib/api.ts` | No resource provisioning; placeholder fail-closed configuration only | Media asset model and purpose enum are source-defined; migration remains unapplied | JWT/session/policy/step-up, owner binding, purpose-bound upload, no client object key/bucket/ACL, no external URL fields | DTO/controller/unit tests, profile-owner denial, unknown-field rejection, step-up replay tests, Web lint and Playwright URL removal | Configuration/metadata failure leaves upload unavailable; no speculative external write |
| 2. GCP environment prerequisites | `apps/api/src/prisma/database-config.ts`, `apps/api/src/identity/jwt-config.ts`, environment examples, `docker-compose.staging.yml`, workflow files | GCP project/billing, IAM, regional service enablement, exact bucket names and service accounts; separate approval | None in application source; migration remains separate | Separate API/scanner/Web runtime identities, least privilege, secret manager/ignored environment files, no credentials in source | Configuration validation, environment-isolation tests, staging workflow guard tests, secret-presence negative tests | Missing/invalid config fails closed; no fallback to Development/Test/Production credentials |
| 3. Private storage and quarantine | `apps/api/src/media/*`, GCS SDK integration, `apps/api/src/main.ts` and module wiring | Quarantine and approved private GCS buckets in `europe-west2`, uniform bucket-level IAM | Media asset metadata and lifecycle fields | Server-generated keys, signed upload policy exact-key/type/size/expiry, uniform private buckets, no public ACL | GCS emulator/unit mocks, IAM/bucket policy verification in authorized Staging, signed-policy expiry tests | Cleanup of expired quarantine; no public fallback |
| 4. Upload validation and image processing | Media DTO/service, scanner/client package, profile UI file-picker component | Signed upload service, image decoding/re-encoding library/service, scanner container | Media dimensions/digest/declared/detected MIME fields | Magic-byte/detected MIME verification, 10 MiB, 8192 dimensions, JPEG/PNG/WebP, reject other formats, EXIF and embedded metadata removal | Unit cases for size/type/signature/dimension/polyglot, malformed image, metadata strip and re-encode | Invalid assets stay quarantine-only; reprocessing failure is rejected/failed |
| 5. Malware scanning and async processing | API-owned Pub/Sub pull consumer and media pipeline; Cloud Run scanner HTTP service | GCS finalize notification, Pub/Sub subscription, Cloud Run scanner, ClamAV signatures | Asset state, scanner provider/status/version/reference | API validates event/object relationships; audience-bound OIDC to scanner; fail closed on stale scanner/signature; no public ACL | Scanner and API unit tests, duplicate event test, stale-signature test, scanner response-contract test, Pub/Sub retry/dead-letter tests | Quarantine/failed assets remain inaccessible; exact retry/dead-letter behavior and recovery require configured infrastructure verification |
| 6. Protected delivery | Media delivery endpoint/service, profile projections and UI rendering | GCS approved private bucket, signed URL generation, optional CDN later | Reference from profile to approved media asset | Session/account/visibility/owner/mutual-connection recheck, exact-object short-lived URL, cache privacy | Unit/guard/browser tests for public/private/owner/replacement/deletion and signed URL expiry | Revocation, URL expiry and stale-cache recovery |
| 7. Replacement, deletion and retention | Profile update service, account lifecycle service, media cleanup worker, audit retention | GCS lifecycle rules and scheduler/Cron provider | Asset replacement/deletion state, orphan records, retention grace and foreign-key behavior | Step-up for replacement, account deletion block, server-only cleanup, restricted audit data | Unit/integration/Playwright replacement/deletion, orphan cleanup, 7-day quarantine expiry and account lifecycle tests | Idempotent cleanup, orphan/retry queue and no access to deleted assets |
| 8. Profile frontend integration | `apps/web/app/profile/page.tsx`, edit-profile modal/component, shared file upload UI and types | Signed upload policy response and browser upload transport | Media asset references replace legacy URL fields by authorized migration | File picker, preview, pending/scan/rejected states, no secret or external URL editing | Web lint/build and Playwright upload/replacement/deletion/error tests | Retry/cancel/expiry UI; no plaintext secret or external URL persisted |
| 9. Post and community media surfaces | Existing Posts/Communities surfaces with approved first-release post/community images | Shared Media Engine primitives | Separate post/community asset purposes and owner/resource ownership | Separate owner/community authorization and privacy/moderation decisions | API/controller/browser tests for post and community upload/delivery/replacement/deletion | No implicit expansion beyond approved post/community scope |
| 10. Focused verification and release evidence | API, web, migration, scanner and runbooks | Staging GCP resources, pinned Test data, secrets and monitoring only after authorization | Migration and target applied-status evidence only after separate database authorization | Full security, privacy, replay, failure and cost controls | Unit, all-spec TypeScript, lint/build, guarded integration, scanner, Playwright, live E2E, cost and recovery rehearsals | Block release on any unaudited public bucket, scanner gap, data leak or missing cleanup |

## 14.2 Required test and acceptance matrix

| Surface | Required tests | Acceptance evidence |
|---|---|---|
| API authorization | Cross-user profile/post denial, community cross-community denial, community `MEMBER` versus `ADMIN` denial, step-up replay/expiry | Unit/controller tests plus guarded integration where the migration is applied |
| Upload initiation | Signed-policy exact key/type/size/expiry, cancellation/expiry, duplicate initiation | Unit and integration tests, no unrestricted credential in response |
| File validation | Signature/MIME mismatch, size, dimensions, malformed and polyglot content, metadata removal | Byte-fixture unit tests and processing integration tests |
| Scanner | Stale signatures, unavailable scanner, duplicate finalize events, malformed scanner responses, retries and dead letter | Scanner/API unit tests and authorized Staging event drills |
| Delivery | Public/private profile rules, post/community visibility, exact signed URL, replacement/deletion revocation | API/privacy unit tests and Playwright delivery journeys |
| Lifecycle | Replacement, orphan cleanup, quarantine expiry, account lifecycle and cleanup | Integration tests and idempotent cleanup verification |
| Frontend | Profile and community URL preservation/removal rules, post/community file flows, pending/rejected states | Web lint/build and focused Playwright specs |
| Infrastructure | Uniform private buckets, GCS publisher/API subscriber IAM, scanner Cloud Run IAM/OIDC, no public ACL, Cloud Run secrets | Staging policy/IAM verification only after provisioning approval |
| Cost/recovery | Quota and retry bounds, lifecycle cleanup, 50/80/100% alerts, stuck queue/runbook drills | Approved billing estimate and rehearsal evidence; alerts are not a hard cap |

## 15. Configuration dependencies

Add environment-specific placeholders only:

- `GCP_PROJECT_ID`
- `GCS_QUARANTINE_BUCKET`
- `GCS_APPROVED_BUCKET`
- `GCS_SIGNED_URL_EXPIRY_SECONDS`
- `PUBSUB_MEDIA_SUBSCRIPTION`
- `MEDIA_SCANNER_URL`
- `MEDIA_SCANNER_AUDIENCE`
- `MEDIA_SCANNER_TIMEOUT_MS`

The approved image size/dimension/MIME limits are source constants, not
environment overrides. Retention and upload expiry values remain separately
approved operational policy values; they are not silently added as runtime
configuration.

Secrets are stored in environment-specific secret managers or ignored
environment files. No real project IDs, service-account keys, bucket names,
endpoints, private keys or credentials are committed.

## 16. Security test acceptance

The implementation is not accepted until tests prove:

- unauthenticated upload initiation is denied,
- only the resource owner can initiate profile avatar/banner uploads,
- external profile avatar/banner URL fields are rejected and cannot be written,
- HTTP/relative/javascript/data/file URL values are rejected,
- file size, declared MIME, detected MIME, dimensions and signatures are enforced,
- SVG/GIF/PDF/archive/executable/polyglot files are rejected,
- quarantine is inaccessible publicly,
- approved bucket is inaccessible publicly,
- signed URLs expire and cannot authorize unrelated objects,
- API-to-scanner OIDC audience and strict response validation fail closed;
  live Cloud Run IAM/OIDC behavior remains unverified,
- scan failure/retry/dead-letter states leave assets inaccessible,
- approved promotion occurs once and only for clean canonical output,
- replacement/deletion revokes old assets,
- private profile delivery rechecks owner/mutual visibility,
- public profile delivery is privacy-safe,
- audit records contain no secret, URL, signature key or internal scanner detail,
- lifecycle cleanup enforces quarantine/approved deletion bounds,
- $20 Staging ceiling controls are documented and verified before live spend.

## 17. Release acceptance criteria

Managed media is ready for first release only when:

1. Profile picture and banner upload UI and API are complete.
2. External URL entry/editing is removed.
3. Upload authorization is owner-bound and step-up protected.
4. GCS, Pub/Sub and Cloud Run Staging resources are separately approved,
   provisioned and verified.
5. ClamAV signatures and signature update operations are verified.
6. Quarantine, scanning, promotion and delivery are end-to-end tested.
7. Replacement and deletion are tested.
8. Privacy and replay tests pass.
9. Actual Staging spend remains within the approved $20 monthly ceiling.
10. Budget alerts are configured at 50%, 80% and 100%.
11. Migration and target data-clearing behavior are approved and separately
    authorized.
12. Production secrets, IAM, monitoring and recovery rehearsals pass.
13. Post and community images are implemented within the first-release scope
    under the existing Posts/Communities module responsibilities.

No external provisioning or cost is authorized by this plan.

