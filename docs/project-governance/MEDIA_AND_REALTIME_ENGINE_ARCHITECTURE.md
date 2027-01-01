# FolkTuk Media and Real-time Communications Engine Architecture

**Status:** APPROVED ARCHITECTURE DIRECTION — MEDIA PHASE 4 FRONTEND WORKFLOWS IMPLEMENTED AND MOCK-TESTED
**Progress authority:** [Managed Media Engine Module Register](./MANAGED_MEDIA_ENGINE_MODULE_REGISTER.md)
**Staging readiness authority:** [Managed Media Staging Readiness Checklist](./MANAGED_MEDIA_STAGING_READINESS_CHECKLIST.md)
**Decision date:** 2026-12-19
**Hosting authority:** Google Cloud primary; Cloud Run in `europe-west2`; Neon
PostgreSQL remains the managed database provider.

## 1. Purpose

FolkTuk owns two reusable platform engines:

- **FolkTuk Media Engine**: secure upload, validation, quarantine, scanning,
  optimization, metadata minimization, storage, delivery and lifecycle.
- **FolkTuk Real-time Communications Engine**: coordinated signalling and
  transport foundations for chat, media attachments, voice, video and future
  live/room features.

Neither engine creates a second platform architecture or adds a new component
to the fixed Module 1 Components 1-6. These are cross-component platform
capabilities implemented inside the modular monolith and approved GCP runtime
topology.

## 1.1 Provider independence

FolkTuk owns the Managed Media Engine, including its domain model, lifecycle,
authorization rules, validation policy, processing contracts and application-facing
interfaces. Google Cloud is the current infrastructure provider and adapter
implementation, not the owner of the engine.

GCS, Pub/Sub, Cloud Run, Google IAM and Secret Manager integrations remain behind
provider/deployment boundaries. Profile, Posts and Communities depend on
`MediaService` and provider-neutral media interfaces, not Google-specific
SDKs or resource behavior.

Future provider migration requires replacement of GCS, Pub/Sub, scanner and
configuration adapters plus deployment configuration. It does not require a
rewrite of media lifecycle, ownership or authorization business logic.
Provider-independent interfaces demonstrate the boundary, but provider
independence is not fully achieved until replacement adapters and focused
cross-provider tests demonstrate equivalent behavior.

Migration considerations include exact-object and generation mapping, media
metadata and Neon foreign keys, authorization and resource ownership, signed
upload/delivery behavior, event ordering and duplicate handling, quarantine and
retention policy, deletion and replacement cleanup, and operator recovery.

## 1.2 Provider dependency inventory

| Dependency | FolkTuk use | Boundary | First-release/contingency position |
|---|---|---|---|
| GCS | Private quarantine/approved objects, exact-object metadata/generation and V4 signed URLs | `MediaStorageProvider` / GCS adapter | Current first-release provider |
| Pub/Sub | GCS finalize events, ack/nack, retry and dead-letter recovery | `MediaProcessingEventSource` / Pub/Sub adapter | Current first-release provider; PostgreSQL outbox or managed queue is a later tested alternative |
| Cloud Run | Portable API, Web and scanner containers | Deployment and runtime adapter; no core Media Engine dependency | Current first-release runtime |
| Google IAM/WIF | Runtime identities and GitHub deployment authentication | Deployment/identity boundary | Replaceable by provider IAM or platform identity mechanism |
| Secret Manager | Protected runtime secrets and migration/direct database credentials | Deployment/configuration boundary | Replaceable by a secret service or protected platform secret injection |
| Cloud Run signed OIDC | API-to-scanner authenticated HTTP invocation | Scanner HTTP adapter/deployment boundary | Replaceable with service tokens, mTLS or a private network gateway |
| Google-signed URLs | Exact upload/delivery authorization | Storage adapter boundary | Replaceable with storage-provider policy or a FolkTuk delivery endpoint |

### Provider decision matrix and adoption sequence

FolkTuk owns media lifecycle, authorization, validation, processing policy and
application-facing contracts. GCS, Pub/Sub, Cloud Run and Secret Manager are
currently selected managed infrastructure; their service availability and
pricing are rented from Google. Sharp and the scanner service contract are
FolkTuk-controlled software, although the scanner currently runs in a container
and uses ClamAV signatures.

| Area | Current implementation and coupling | Realistic replacement and required engineering | Operational/security burden and relative cost | Recommended stage |
|---|---|---|---|---|
| Object storage | [`gcs-media-storage.provider.ts`](../../apps/api/src/media/adapters/gcs-media-storage.provider.ts) uses GCS metadata, generations and signed URLs behind [`MediaStorageProvider`](../../apps/api/src/media/provider-contracts.ts). | Add an S3-compatible adapter; migrate object bytes, metadata, owner/purpose mappings, generation-equivalent checks, private upload/delivery, retention and recovery; verify authorization unchanged. | Self-managed storage adds durability, replication, backup, upgrades, IAM, incident response and egress work. Avoiding provider fees is not proof of lower total cost; managed S3 should be compared first. | Keep managed GCS for first release; consider another managed provider before self-hosted storage. |
| Processing events | The API-co-located [`google-pubsub-media-processing-event-source.ts`](../../apps/api/src/media/adapters/google-pubsub-media-processing-event-source.ts) uses pull, ack/nack, retries and dead-letter recovery through [`MediaProcessingEventSource`](../../apps/api/src/media/provider-contracts.ts). | A PostgreSQL transactional outbox needs transactional event writes, leased workers, idempotency, backoff, dead-letter/recovery tooling and migration/replay tests. | Outbox reduces broker dependence but adds worker and database load; self-managed brokers add availability and on-call burden. Compare measured Pub/Sub usage with Neon capacity and worker cost. | Keep managed Pub/Sub initially; evaluate an outbox only with volume/cost or portability evidence. |
| Application hosting | API, Web and scanner containers deploy to Cloud Run through Google-specific workflow flags, identity, secret injection and traffic controls in [`staging-deployer.yml`](../../.github/workflows/staging-deployer.yml). | Portable container hosting is feasible, but requires equivalent ingress, service identity, secrets, scaling, health checks, rollout, rollback, monitoring and capacity design. | Self-managed hosting adds patching, host/container isolation, availability, backup and 24/7 operations. Fixed compute may cost less at sustained utilization but may cost more at low or bursty use after labor and redundancy. | Keep managed Cloud Run through first release; reassess only from observed usage and full operating cost. |
| Secrets | [`staging-deployer.yml`](../../.github/workflows/staging-deployer.yml) references Secret Manager resources; application code receives environment values rather than Google secret APIs. | A managed alternative or Vault/OpenBao needs secret import, access policy, rotation, audit, high availability and deployment integration. | Self-hosting moves encryption-key protection, availability, patching and audit responsibilities to FolkTuk; managed per-secret/access pricing may be cheaper than operating a secret service. | Keep managed secret injection; do not self-manage secrets for first release. |
| Malware scanning | [`clamav-media-scanner.ts`](../../apps/api/src/media/adapters/clamav-media-scanner.ts) sends processed bytes over authenticated HTTP to the repository-owned [`server.js`](../../services/clamav-scanner/server.js). The service uses ClamAV CLI and local signature databases; it has no GCS/Pub/Sub/database integration. | Replace the scanner implementation behind `MediaMalwareScanner` or the HTTP contract; preserve clean/infected/failure semantics, timeout, privacy, freshness and authorization tests. No media-object migration is needed. | Self-managed ClamAV requires signature update, image patching, isolation, memory/CPU sizing and incident monitoring. A hosted scanner trades operations for per-scan/vendor fees and an external data-processing boundary. | Keep the current bounded container for initial validation; consider a managed scanner only after privacy review and measured operational/cost evidence. |
| Image validation and processing | [`media-validation.service.ts`](../../apps/api/src/media/media-validation.service.ts) and [`sharp-media-image.processor.ts`](../../apps/api/src/media/adapters/sharp-media-image.processor.ts) implement FolkTuk-owned MIME/signature checks, dimension limits, decoding, Sharp re-encoding and metadata removal. Sharp/libvips is a native runtime dependency, not a Google media service. | Keep the existing contract and replace Sharp only if equivalent format, dimension, orientation, metadata and malformed-input tests pass. Hosted transformations would require a new private-media boundary and authorization model. | API CPU/memory is the principal current cost. Outsourcing may charge per transformation and adds data transfer/privacy/vendor dependency; self-hosting Sharp is already application-owned and does not require self-hosting infrastructure. | Keep validation and Sharp processing FolkTuk-owned in first release. |

Adoption sequence: first operate and measure the approved managed Staging
configuration within the existing USD $20/month planning ceiling; then compare
actual usage, recovery effort, privacy boundaries and total operating cost before
proposing a managed-provider change. Consider self-managed infrastructure only
with explicit owner approval, tested migration/recovery plans and named
operations capacity. No self-hosting option is presumed cheaper.

Provider replacement must prove:

- identical lifecycle and authorization behavior;
- exact object/generation/metadata preservation;
- private upload and delivery security;
- duplicate-event and retry safety;
- retention, deletion and replacement recovery;
- cost and availability behavior;
- no Google-specific type or SDK in `MediaService`, Profile, Posts or Communities.

## 1.3 Alternative provider options

- **Object storage:** GCS is the first-release choice. A maintained S3-compatible
  implementation such as MinIO or another managed S3-compatible provider is a
  credible migration target when object migration, private delivery, lifecycle
  and backup/recovery can be tested. It requires a new storage adapter and exact
  object/generation semantics.
- **Processing:** Sharp remains application-owned and provider-neutral. It should
  stay the core decoder/re-encoder/metadata minimizer. Image resize/derivative
  providers are optional infrastructure, not engine core.
- **Scanning:** The implemented scanner container packages ClamAV and exposes
  `/health` and `/scan` on port 8080. The API sends processed bytes to the
  scanner; the scanner does not require GCS/Pub/Sub/database identity permissions.
  It can run on another container platform, subject to signature updates,
  isolation, resource limits and monitoring.
- **Events:** Pub/Sub is suitable for first release. A PostgreSQL transactional
  outbox plus worker is a plausible provider-neutral or self-hosted migration
  for moderate volume; a self-managed broker adds reliability/operations work
  and should remain future contingency.
- **Secrets:** Cloud Run/Secret Manager is the current deployment mechanism.
  A portable secret service or platform-secret integration is later migration
  work; secrets must never enter source, images, logs or ordinary config files.
- **Runtime:** Cloud Run is first-release infrastructure. Dockerized API, Web
  and scanner workloads are portable to another container runtime with ingress,
  identity, secrets, health, scaling and rollback equivalents.

## 1.1 Phase 4 implementation status

- `MediaModule` is isolated inside the modular monolith.
- Provider interfaces separate domain logic from GCS, Pub/Sub and scanner
  implementations.
- Local test storage and Sharp processing adapters are implemented. GCS and
  ClamAV adapters are selected only when required configuration is present;
  missing configuration fails closed.
- GCS, Pub/Sub and ClamAV adapters are implemented behind provider interfaces
  and mock-tested. Live bucket/topic/subscription/scanner verification remains
  blocked by infrastructure authorization.
- Processing events support duplicate claiming, acknowledgment, retry
  rejection and recovery.
- Community creator/ADMIN update authorization is implemented and tested.
- Profile picture/banner, post image and community image browser workflows are
  implemented and mock-tested.
- Profile, Posts and Communities route attachment operations through
  `MediaService`.
- Prisma media metadata is represented in source and has an unapplied migration
  artifact.

## 2. Shared platform principles

- Existing identity, JWT/session, policy acceptance and role guards remain
  authoritative.
- Owner and resource authorization is checked server-side for every upload,
  delivery, chat attachment, call or stream operation.
- Personal data is purpose-limited and minimised.
- Sensitive media metadata is restricted and audited.
- Objects and metadata are encrypted in transit and at rest using approved
  provider controls.
- Private media is never stored as an anonymous/public bucket object.
- Signed delivery URLs are short-lived, resource-bound and reauthorized.
- No browser receives GCS keys, scanner credentials or unrestricted service
  credentials.
- Replacements and deletions remove or revoke old assets and unnecessary copies.
- Fail closed on validation, scanner, callback, authorization or metadata
  inconsistency.
- No capability implies public reporting, broadcasting or moderation authority
  until separate contracts are approved.

## 3. FolkTuk Media Engine

### 3.1 First-release scope

First release requires:

- profile picture upload,
- profile banner upload,
- post-image upload,
- community-image upload,
- exact owner-only upload authorization,
- quarantine and malware scanning,
- JPEG/PNG/WebP validation,
- maximum 10 MiB file size,
- maximum 8192 pixels per dimension,
- safe image re-encoding and metadata minimisation,
- private approved storage,
- private short-lived delivery,
- replacement and deletion,
- audit and operational recovery.

External URL entry/editing for profile avatar/banner fields is prohibited.
Existing community text, link-sharing and community URL fields remain
preserved; they are not removed by this media scope decision.

Post image uploads belong to the existing Posts module. Community image uploads
belong to the existing Communities module and are limited to community resource
authorization. Neither category creates Component 7 or changes Components 1-6.

### 3.1.1 Confirmed source status

The repository now has an isolated `MediaModule`, provider interfaces,
`MediaAsset` source metadata, local test storage, Sharp processing, GCS,
Pub/Sub and ClamAV adapters. Frontend profile/post/community upload workflows
are implemented and mock-tested. Live GCS, Pub/Sub and ClamAV verification,
production CDN/cache and real browser upload provider execution remain incomplete. Profile URL editing is
removed from the API DTO and frontend controls. Existing community URL fields
remain preserved. Community post creation is implemented for creator/ADMIN/MODERATOR/MEMBER
membership and is covered by focused tests.

### 3.2 Upload flow

1. Authenticated owner requests upload initiation.
2. NestJS validates session, policy acceptance, owner, purpose, file declaration
   and Profile Settings step-up proof.
3. The API creates a media metadata record and server-generated object key.
4. GCS provides a constrained short-lived signed upload policy.
5. Browser uploads only to the private quarantine bucket.
6. GCS finalize event reaches Pub/Sub.
7. The API-owned validation and Sharp processing pipeline canonicalizes the
   image, then the ClamAV Cloud Run scanner checks the processed bytes for
   malware.
8. Clean canonical output moves to the approved private bucket.
9. A replay-limited authenticated callback updates Neon metadata.
10. Only the API promotes the asset to an approved profile resource.

No public ACL or browser-supplied destination key is accepted.

### 3.3 Storage and object lifecycle

- GCS quarantine and approved buckets in `europe-west2`.
- Uniform bucket-level access; no public bucket or object ACL.
- Server-generated keys, separate from original filenames.
- Lifecycle rules delete expired quarantine objects and deleted approved objects
  after the approved grace period.
- Neon stores media identifier, owner, purpose, resource, state, dimensions,
  digest, validation, scanner and lifecycle timestamps.
- Legacy URL fields are treated only as data to migrate/clear under authorized
  migration. They are not imported as managed assets or trusted externally.

### 3.4 Image processing

- Verify magic bytes and decoded image format, not only the supplied MIME.
- Reject SVG, GIF, HEIC, PDF, executable, archive, encrypted or malformed
  content.
- Re-encode JPEG/PNG/WebP into canonical output.
- Strip EXIF and unnecessary metadata.
- Generate bounded variants:
  - avatar square variants,
  - banner variants,
  - small/medium/original approved variants only where required.
- Do not store duplicate variants without a measured delivery need.
- Use CDN caching only for approved public assets and privacy-safe cache keys.

### 3.5 Safe delivery

- API rechecks session/account/resource/visibility authorization.
- Public profile variants use short-lived signed delivery or an approved private
  CDN edge flow with public cache only after privacy verification.
- `CONNECTIONS` and private profile media use short-lived signed URLs or
  authenticated delivery endpoints.
- Signed URLs expire quickly and bind to one object.
- Replacement/deletion revokes old delivery and revalidates cache behavior.

### 3.6 Metadata and retention

- Store only asset purpose, owner, dimensions, digest, processing state,
  scanner result, timestamps and lifecycle state.
- Do not store browser GPS, EXIF, original image timestamps or unrelated EXIF
  fields.
- Purge original quarantine copies after promotion or rejection.
- Keep rejected assets inaccessible and delete according to the security
  retention schedule.
- Audit upload, scan, promotion, replacement and deletion operations.

### 3.6.1 Technical authorization contract

- Profile media requires profile ownership plus the existing session-bound
  profile-settings step-up assertion.
- Post media requires the existing post author/owner check. Community post
  delivery also rechecks post visibility and private-community membership.
- Community media requires community creator or `ADMIN` authorization in the
  specific community. Platform and reviewer roles do not implicitly grant
  community-admin rights.
- The API is the final authorization point for upload, promotion and delivery.
  Storage policies and signed URLs are not substitutes for resource ownership.
- No moderate/remove action may be inferred from a missing report or moderation
  implementation. Those capabilities require separately approved contracts.

### 3.7 Later media capabilities

Post/community image support is approved for first release. It reuses the
Media Engine while retaining separate Posts/Communities API, ownership,
moderation, UI and privacy responsibilities.

Other future media capabilities remain deferred:

- document attachments,
- video/audio attachments,
- thumbnail/video transcoding,
- live asset ingestion.

## 4. FolkTuk Real-time Communications Engine

### 4.1 Scope boundary

The first release uses existing WebSocket session/notification delivery only
within approved security boundaries. Future chat, attachments, voice, video,
streaming and conference rooms are not first-release commitments.

### 4.2 Future coordinated capabilities

- Individual chat.
- Group chat.
- Media attachments through the Media Engine.
- Voice calls.
- Video calls.
- Live streaming.
- Conference-call rooms.
- Presence and typing indications.
- Push/offline notifications.
- Threaded moderation and audit records.

### 4.3 Transport architecture

- REST for durable resources and authorization.
- Existing Socket.IO for notification and packet-presence foundations.
- WebSocket/session revalidation remains session-bound.
- WebRTC for future peer-to-peer voice/video and low-latency media.
- Selective Forwarding Unit or managed media routing for multi-party calls.
- Managed streaming ingest/origin/CDN for live video.
- Separate signalling and media planes; media does not travel over
  authorization APIs.
- TURN/STUN infrastructure with credentials issued only after server
  authorization.
- Ingress and room tokens are purpose-bound and time-limited.

Candidate technologies should be assessed for GCP compatibility and cost:

- Existing Socket.IO/NestJS foundation for current notification events.
- WebRTC for 1:1 and mesh candidates only, with a managed SFU for scale.
- LiveKit or Jitsi/other open/self-managed SFU candidates for future
  conference/voice/video architecture.
- GCP Media CDN/Load Balancing or a comparable approved managed edge candidate
  for streaming delivery.
- Cloud Tasks/Jobs or Pub/Sub for asynchronous media and event processing.

No provider is approved or provisioned by this document.

### 4.4 Signalling and authorization

- Calls/rooms use short-lived server-issued room and participant credentials.
- Individual/group membership is revalidated on join and activity.
- Private conversations require participant membership.
- Calls cannot bypass profile visibility or account/session policy rules.
- Room and media credentials expire and are scoped to one user/session/room.
- Reconnection and replay handling preserve authorization boundaries.
- Sensitive call metadata is minimized and retained only by purpose.

### 4.5 Attachments

Chat/media attachments use the FolkTuk Media Engine. The attachment is
authorized only for the owner and relevant conversation participants.
It is quarantined and unavailable until approved.
Public/private delivery and deletion follow conversation lifecycle.

### 4.6 Storage and retention

- Messages and signaling metadata use Neon unless a later approved streaming
  or high-volume store decision is made.
- Call/session history retains minimal identifiers and audit outcomes.
- Voice/video recordings are disabled unless separately approved.
- Live stream recordings require explicit scope, consent, retention and deletion
  rules.
- Chat media follows conversation and account lifecycle retention, with legal
  hold and moderation only through separately approved authority.

### 4.7 Observability and recovery

- Track connection, call setup, packet loss, relay, room and media-stage health
  without payload content.
- Record privacy-safe audit events for room creation, joins, failures,
  moderation and deletion.
- Reconnect, retry and token refresh must be idempotent.
- TURN/SFU/live-stream outages degrade gracefully and expose no credentials or
  internal topology.
- Cost, bandwidth and provider usage are monitored against approved budgets.

## 5. Shared security requirements

- OIDC/service identity for GCP services where applicable.
- Least-privilege IAM; separate runtime identities for API, scanner, delivery
  and callback.
- Uniform GCS bucket access; no public bucket or anonymous media ACL.
- Encrypted transport and provider encryption at rest.
- Signed URLs/policies are short-lived and exact-object scoped.
- Callback replay and event generation checks.
- No media secrets or service keys in browser, logs or source.
- Malware fail closed on stale signatures or scanner availability failure.
- Strict content type, extension, signature, dimension and size enforcement.
- Audit and retention record only purpose-bound data.
- Delete/revoke old assets and failed quarantined objects.

## 6. Implementation dependencies

1. Approved media metadata Prisma migration.
2. GCS quarantine and approved bucket provisioning.
3. GCP service identities and IAM.
4. Pub/Sub topic/subscription and dead-letter resources.
5. Cloud Run scanner with pinned ClamAV signatures.
6. Media callback endpoint and replay protection.
7. Signed upload/delivery implementation.
8. Profile UI file-picker and pending/scan/replacement states.
9. Legacy URL migration/clearance approval.
10. Staging budget and 50/80/100% alerts.
11. Real-time signalling and WebRTC design only after chat scope is approved.

## 7. Security and performance acceptance criteria

Media:

- unsafe, oversized, malformed or undeclared files are rejected,
- public/private delivery authorization is verified,
- clean promotion occurs once,
- replacement/deletion revokes old assets,
- scanner failure leaves files inaccessible,
- no metadata leak or secret leak occurs.

Real-time:

- Socket.IO/WebRTC room credentials are session-bound,
- unauthorized join/delivery fails,
- reconnect and expiry are replay-safe,
- call/chat media uses separate authorization,
- future SFU/live services expose no unrestricted room/admin capability.

## 8. Cost acceptance criteria

- Combined Staging managed-media spend remains at or below USD $20/month.
- GCS storage, operations and transfer are bounded by lifecycle and expiry.
- Pub/Sub backlog and retries are bounded.
- Cloud Run scales to zero or to the smallest approved reliability minimum.
- ClamAV signature and scanner update operations are controlled and audited.
- Production budgets, quotas and alerting require separate approval.

## 9. Release sequencing

1. Complete profile picture/banner managed upload implementation.
2. Add media migration, API, GCS, Pub/Sub, scanner and private delivery.
3. Migrate/clear legacy profile image URLs through an approved migration.
4. Verify profile media end-to-end and set Staging budgets/alerts.
5. Complete profile, post and community image delivery through the shared Media Engine.
6. Implement real-time chat foundation only after owner approval.
7. Add attachment support by reusing Media Engine.
8. Add voice/video signalling and an approved SFU/relay candidate.
9. Add live streaming and conference rooms only as later approved releases.

No GCP resource, database migration, deployment or provider action is
authorized by this architecture.
