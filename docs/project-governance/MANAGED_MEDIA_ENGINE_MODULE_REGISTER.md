# FolkTuk Managed Media Engine Module Register

**Status:** Phase 4 frontend workflows implemented and mock-tested; Staging is not ready because live GCP/Pub/Sub/ClamAV, migration, recovery and cost evidence remain unavailable
**Decision date:** 2026-12-19
**Canonical authority:** This register is the central progress and handover record for the Managed Media Engine.

## 1. Purpose

The Managed Media Engine is FolkTuk's reusable platform subsystem for secure
image upload, quarantine, validation, processing, scanning, approval,
authorized delivery, replacement, deletion and lifecycle recovery. It is kept
inside the modular monolith and has no provider-specific business logic in its
domain services.

FolkTuk owns the engine's lifecycle, authorization, validation, processing
contracts and application-facing interfaces. Google Cloud GCS, Pub/Sub,
Cloud Run, IAM and Secret Manager are current infrastructure adapters, not
engine owners. Profile, Posts and Communities consume `MediaService` and
provider-neutral contracts rather than Google-specific APIs.

Provider replacement requires adapter and deployment changes for storage,
events, scanner, delivery and secrets. It must preserve media objects, metadata,
ownership, authorization, event idempotency, retention and recovery behavior.
Interface existence alone does not prove provider independence; replacement
adapters and focused tests are required to demonstrate it.

Google-specific dependencies are infrastructure-only: GCS storage, Pub/Sub
events, Cloud Run deployment, Google IAM/WIF and Secret Manager. Core engine
logic remains provider-neutral. Replacement requires storage/queue/scanner,
secret and runtime adapters plus migration of objects, metadata, authorization,
delivery, event state, retention and recovery evidence.

## 2. Module boundary

The implementation currently lives under `apps/api/src/media/`:

- `MediaModule` owns provider registration and controller/service wiring.
- `MediaService` owns shared media lifecycle and authorization orchestration.
- Provider tokens and interfaces isolate storage, validation, image processing
  and malware scanning.
- Profile, Posts and Communities consume `MediaService`; they do not own upload,
  storage, scanning or delivery implementations.
- Future GCS, Pub/Sub or ClamAV adapters can be injected behind interfaces.
- Future extraction remains possible without changing the approved modular
  monolith or creating a new Component 7.

The module is registered in `apps/api/src/app.module.ts` and exports
`MediaService`. Posts and Communities modules import `MediaModule`.

## 3. Responsibilities and interfaces

### Domain

- Stable `MediaAsset` identifier.
- Categories: profile picture, profile banner, post image and community image.
- Owner and profile/post/community relationships.
- Server-generated object reference.
- Declared/detected MIME type, size, dimensions and SHA-256 digest.
- Processing, scan and lifecycle state.
- Upload, approval, rejection, deletion and replacement timestamps.

### Lifecycle

States:

`INITIATED -> UPLOAD_PENDING -> QUARANTINED -> PROCESSING -> SCANNING -> APPROVED`

Terminal/recovery states:

- `REJECTED`
- `FAILED`
- `DELETION_PENDING`
- `DELETED`

Valid transitions are centralized in `media-lifecycle.ts`. `SCANNING` can
produce only `APPROVED`, `REJECTED`, `FAILED`, deletion pending or deleted.
Duplicate completion cannot claim an upload already claimed by another
processing event.

### Provider interfaces

- `MediaStorageProvider`
- `MediaValidationProvider`
- `MediaImageProcessor`
- `MediaMalwareScanner`

The local Sharp processor is operational. Test storage and test scanner
providers are selected only for `APP_ENV=test`. Non-test environments select
GCS and ClamAV adapters only when all required provider configuration is
present; otherwise storage/scanner providers fail closed with
`ServiceUnavailableException`.

## 4. Relationships

### Profile / Identity

- Profile picture and banner initiation require the profile owner and active
  `profile.settings.access` step-up assertion.
- Profile publishing uses a separate approved-resource operation.
- Legacy profile `avatarUrl` and `bannerUrl` update fields are rejected by the
  update DTO and removed from profile editing controls.
- Legacy stored profile URL values are preserved and are not deleted or
  migrated by repository implementation.

### Posts

- Post-image initiation and attachment require the post author.
- A post asset must retain the exact post resource ID; it cannot be attached to
  another post.
- Existing text posts and link-sharing behavior remain unchanged.
- Community post creation accepts `communityId` and requires the authenticated
  user to be the community creator or an approved `ADMIN`, `MODERATOR` or
  `MEMBER`. No membership is accepted for an `Eligible Visitor`.
- Community post creation is implemented in `PostsService.create`; media
  attachment remains separately guarded by the existing post/resource binding.

### Communities

- Community-image initiation and mutation require the community creator or a
  membership role of `ADMIN` for that community.
- A community asset must retain the exact community resource ID; it cannot be
  attached to another community.
- Platform reviewer roles and platform-owner grants do not confer community
  media authority.
- Existing community text, links and legacy community URL fields remain
  unchanged.

## 5. First-release categories

1. Profile pictures.
2. Profile banners.
3. Post images.
4. Community images.

There is no Component 7 and Components 1–6 remain unchanged.

## 6. Security and privacy

- JWT and active-session policy enforcement remains authoritative.
- Profile changes use session-bound step-up assertions.
- Upload object keys and resource purposes are server-derived.
- Signature/MIME, file size and dimensions are validated.
- JPEG, PNG and WebP are the baseline formats.
- Maximum file size is 10 MiB.
- Maximum dimensions are 8192 pixels per dimension.
- Maximum pixel count remains 8192 squared.
- Rejected, failed and unapproved assets remain unavailable for publication or
  delivery.
- Storage and scanner failures fail closed.
- Duplicate completion events are idempotent and use conditional state claiming.
- Delivery rechecks profile visibility, post visibility/community membership,
  owner identity and approved asset state.
- Audit and operational metadata must remain minimal and privacy-safe.

## 7. Persistence and migration

The source Prisma schema contains:

- `MediaAsset`
- `MediaCategory`
- `MediaState`
- `MediaScanStatus`
- Profile avatar/banner media references
- User/profile/post/community ownership relationships

The source-controlled migration is:

`apps/api/prisma/migrations/20261219000000_add_managed_media_foundation/migration.sql`

It remains a proposed/unapplied migration artifact. It is tracked by the
migration inventory and rehearsal manifest. No migration was executed and no
database or live data was changed. Historical migrations remain unchanged.
Legacy profile/community URL columns and values are not deleted or cleared.

## 8. Implementation status

### Completed

- Isolated NestJS module and application registration.
- Provider-independent contracts and dependency injection.
- Domain categories and centralized lifecycle transitions.
- JWT/session integration.
- Profile step-up enforcement.
- Post ownership and community creator/ADMIN checks.
- Resource attachment checks pinning assets to their exact post/community.
- Fail-closed provider defaults.
- Local JPEG/PNG/WebP signature/dimension/size validation.
- Approved-state publication and delivery guards.
- Atomic conditional duplicate-completion claim.
- Replacement ownership/category/state validation.
- Replacement resource binding validates that the previous asset belongs to the
  same profile/post/community resource.
- Prisma source model and unapplied migration artifact.
- Profile update DTO and frontend URL-control removal.
- Focused authorization and lifecycle tests.
- Local test storage adapter with quarantine/promotion/delivery/delete behavior.
- Production-oriented GCS storage adapter with private quarantine/approved
  buckets, V4 signed upload/delivery URLs, exact-object ownership metadata,
  approved promotion and idempotent delete.
- Google Pub/Sub pull-event source with authenticated ADC, event identity,
  ack/nack and duplicate handling.
- Staging-only, Platform Owner-authorized bounded dead-letter recovery API and
  an operator CLI. Repository tests cover matching work, malformed events,
  source/generation mismatch, duplicate/concurrent claims, retry/permanent
  failures, authorization and unavailable external capability. Live Pub/Sub,
  GCS, IAM and Cloud Run behavior remains unverified.
- ST-06-A is APPROVED — DESIGN ONLY: explicit `ingress=all`, mandatory Cloud Run
  IAM authentication and narrow API/deployer invoker scope. This is not
  API-only network isolation and does not authorize workflow/IAM/resource/
  deployment changes.
- Scanner fresh/health responses include an implementation-state SHA-256
  signature-file digest. It correlates scan results with observed database
  files but is not provenance or live-verified upstream authenticity.
- GitHub-hosted run `51361404807` completed actual Docker build and clean/
  EICAR, malformed, stale-signature, daemon-unavailable, missing-signature and
  startup-failure checks. Scanner signature provenance/update policy, live
  Cloud Run resource/rollback and operational evidence remain release gates.
- ClamAV HTTP scanner adapter with OIDC identity-token authentication,
  bounded timeout, strict response contract, fresh-signature fail-closed
  behavior and daemon-aware health check. Only processed bytes are sent.
- Sharp-based safe image decoding, canonical re-encoding and metadata stripping.
- Provider-independent test malware scanner with fresh/stale signature state.
- Pub/Sub-style processing event contract with event ID, bucket, generation,
  acknowledgment and retry rejection.
- Atomic duplicate-event claiming and stuck/abandoned recovery operations.
- Private delivery cache-control header.
- Community creator/`ADMIN` community update route and service integration.
- Focused community update authorization tests.
- Community post creation authorization for creator/ADMIN/MODERATOR/MEMBER.
- Profile picture/banner upload, completion, publish and removal UI.
- Post image upload, completion and attachment UI after authorized post creation.
- Community image upload, completion and attachment UI.
- Public profile managed-media delivery rendering.
- Browser upload validation, pending/error/retry and duplicate-submit protection.

### Partial

- Storage: GCS adapter implemented and mock-tested; live bucket/IAM and
  signed URL behavior remain unverified.
- Processing: local Sharp adapter exists; GCS promotion and production variant
  policy are not implemented.
- Scanning: ClamAV HTTP adapter and bounded scanner-service HTTP contract have
  local tests for maximum-size Base64 input, malformed/oversized requests,
  clean/infected/failure results, stale signatures, daemon unavailability,
  concurrency and cancellation cleanup. GitHub-hosted run `51361404807`
  completed the actual container build and clean/EICAR/malformed/
  stale-signature/daemon-unavailable/missing-signature/fail-closed checks.
  Live Cloud Run, Pub/Sub, signature update runtime and operational recovery
  remain unverified.
- Delivery: GCS signed delivery adapter implemented and mock-tested; live
  authorization, URL expiry and cache behavior remain unverified.
- Community post creation: implemented using existing community membership
  records and the owner-approved creator/ADMIN/MODERATOR/MEMBER rule.
- Community update authorization: resolved within the existing community
  creator/`ADMIN` role policy. The route and service now enforce the same
  specific-community role boundary.
- Moderation/removal: no report or moderation API is established for media
  deletion.

### Not started

- GCS quarantine/approved buckets.
- Pub/Sub notifications, subscriptions, retries and dead-letter handling.
- Cloud Run scanner deployment and signature lifecycle.
- CDN/cache integration.
- Live image variants and canonical re-encoding.
- Migration application and legacy data handling.
- Live provider verification and browser journeys against real GCP.
- Recovery runbooks and live operational rehearsal.

## 9. Test and acceptance evidence

Focused Phase 3 test evidence:

- 98 Media/Profile/Community/Post/migration tests passed.
- Full API unit suite: 68 suites passed, 561 tests passed, 1 skipped.
- 8 frontend managed-media Playwright journeys passed.
- Web app build now includes the direct `app/not-found.tsx` route.
- API lint passed.
- Web lint passed.
- API build passed.
- Web production build passed.
- Prisma schema validation passed.
- `git diff --check` passed.

Required future acceptance evidence includes:

- Cross-user, cross-post and cross-community denial tests.
- Community creator/ADMIN update authorization tests.
- Community post creation owner/admin/moderator/member, visitor/non-member,
  private-community and nonexistent-community tests.
- Live GCS bucket/IAM, signed upload, exact object, promotion and delete
  verification.
- Live Pub/Sub acknowledge/retry/dead-letter verification.
- Live ClamAV OIDC, signature freshness, health and recovery verification.
- Staging media environment configuration verification.
- Scanner callback forgery/replay tests.
- Duplicate finalize and promotion tests.
- Stale-signature and fail-closed scanner tests.
- Bucket IAM and public-access verification.
- Signed URL expiry and exact-object tests.
- Replacement/deletion/cache revocation tests.
- Guarded integration and browser upload journeys.
- Staging cost, quota and recovery rehearsals.

## 10. Required approvals and blockers

Separate owner/protected authorization is required for:

- GCP project/billing and Cloud Run/Cloud Storage/Pub/Sub enablement.
- Bucket, topic, subscription, IAM and domain configuration.
- Staging secrets and scanner configuration.
- London-region actual pricing and USD $20 ceiling validation.
- Prisma migration execution and target environment.
- Production deployment and monitoring.

No product scope expansion or new Component 7 is approved by this register.

### Cost and provider considerations

- Combined Staging planning ceiling remains USD $20/month for GCS, Pub/Sub,
  Cloud Run, transfer/CDN and scanner operations.
- GCP budget alerts at 50%, 80% and 100% are notifications, not hard caps.
- Actual London-region GCS, Pub/Sub, Cloud Run, network and scanner prices
  remain unvalidated. Upload count, storage class, scan duration, message
  volume and delivery volume must be estimated before provisioning.
- ClamAV is the current candidate scanner because it supports controlled
  signatures and a bounded Cloud Run worker. Signature freshness, update
  cadence, stale-signature fail closed behavior and scanner availability must
  be operationally validated.
- Alternative object storage or self-hosted scanning can replace adapters
  behind the provider interfaces, but require separate architecture, security,
  retention, recovery and cost decisions.

### Dependency vulnerability status

- Current `npm audit`: 27 findings — 2 low, 21 moderate, 4 high, 0 critical.
- Compatible fixes applied: Next 15.5.31, engine.io-client 6.6.9, ws 8.23.4,
  @nestjs/cli 12.0.15, socket.io-adapter 2.5.9 and cross-spawn 7.1.2.
- Remaining high findings require a Prisma 7 to 6.12 downgrade or a Next 16
  migration. Neither is applied because it would be a breaking change.
- The remaining high Prisma/effect finding affects the Prisma development
  toolchain and not the Media Engine runtime path.
- The remaining Next/postcss finding affects Next's build/runtime dependency
  graph; the approved Next 15 line remains in use and requires a separately
  authorized Next 16 migration.

### Staging cost planning

The following are planning assumptions, not billing-account quotes:

- Standard storage: approximately USD $0.020 per GB-month.
- GCS Class A operations: approximately USD $0.005 per 1,000.
- GCS Class B operations: approximately USD $0.0004 per 1,000.
- Pub/Sub: first 10 GiB throughput free, then approximately USD $40/TiB.
- Cloud Run: request-based free tier is approximately 180,000 vCPU-seconds,
  360,000 GiB-seconds and 2 million requests per month.
- London-region Cloud Run is a Tier 2 planning location; exact billing-account
  SKU rates remain unvalidated.
- Network transfer and scanner runtime are the largest unvalidated cost
  variables.

Planning scenarios:

| Scenario | Assumption | Planning estimate |
|---|---|---|
| Low | 100 uploads/month, 2 MiB average, 0.2 GB stored, 1 GB delivery, 100 processing seconds | Under USD $1 |
| Expected | 1,000 uploads/month, 2 MiB average, 2 GB stored, 10 GB delivery, 1,000 processing events | Approximately USD $1-3 |
| High | 10,000 uploads/month, 5 MiB average, 50 GB stored, 100 GB delivery, 10,000 processing events | Approximately USD $13-20 before unvalidated London network/Tier 2 rates |

The USD $20 ceiling can plausibly support expected usage, but a high delivery
or network scenario can exceed it. Budget alerts at 50%, 80% and 100% are
notifications, not a hard cap. The exact London-region SKU estimate must be
validated before provisioning.

### Staging deployment design

- Cloud Run API and web services in `europe-west2`.
- A bounded Cloud Run ClamAV scanner service with scale-to-zero, a 15-second
  default timeout, memory/CPU limits and controlled signature updates.
- Regional private GCS quarantine and approved buckets with uniform
  bucket-level access and lifecycle rules.
- Pub/Sub pull subscription for GCS finalize events, bounded retry and
  dead-letter policy, with ADC-authenticated service identity.
- Separate runtime identities for API and scanner. Pub/Sub processing is
  co-located with the API, so no separate Pub/Sub processor identity is justified.
- API service account receives bucket-specific object read/delete on quarantine
  and object create/read/delete on approved, plus signBlob for V4 signing.
- The scanner runtime has no GCS, Pub/Sub or database permission in the
  current HTTP scanner adapter. GCS quarantine read, approved write and
  promotion are API-runtime operations.
- The API co-located Pub/Sub consumer receives subscription receive/ack/nack
  only; Google-managed dead-letter forwarding permissions belong to Pub/Sub's
  service agent, not the API.
- OIDC audience validation for scanner callbacks and exact bucket/object
  generation checks.
- Structured privacy-safe logging, scanner freshness metrics, backlog,
  stuck-processing and storage mismatch alerts.
- Object lifecycle cleanup, 7-day quarantine expiry and approved deletion
  grace remain separately approved values.
- CDN is not enabled; protected signed delivery is the initial design.

## 11. Canonical references

- [Managed Media Implementation Plan](./MANAGED_MEDIA_IMPLEMENTATION_PLAN.md)
- [Media and Real-time Engine Architecture](./MEDIA_AND_REALTIME_ENGINE_ARCHITECTURE.md)
- [Project Handover](./PROJECT_PROGRESS_AND_HANDOVER.md)
- [Project Decisions Register](./PROJECT_DECISIONS_REGISTER.md)
- [Module 1 Release Readiness Gap Register](./MODULE_1_IMPLEMENTATION_AND_RELEASE_READINESS_GAP_REGISTER.md)
- [Managed Media Staging Readiness Checklist](./MANAGED_MEDIA_STAGING_READINESS_CHECKLIST.md)
- [Staging Infrastructure Resource Inventory](./STAGING_INFRASTRUCTURE_RESOURCE_INVENTORY.md)
- [Staging Deployment and Dependency Plan](./STAGING_DEPLOYMENT_DEPENDENCY_PLAN.md)
- [Staging IAM and Security Matrix](./STAGING_IAM_AND_SECURITY_MATRIX.md)
- [Staging Cost and Budget Assessment](./STAGING_COST_AND_BUDGET_ASSESSMENT.md)
- [Managed Media Migration Rehearsal Plan](./MANAGED_MEDIA_MIGRATION_REHEARSAL_PLAN.md)
- [Staging Operational Recovery and Rollback Plan](./STAGING_OPERATIONAL_RECOVERY_PLAN.md)
- [Staging External Approval Register](./STAGING_EXTERNAL_APPROVAL_REGISTER.md)

## 12. Change history

| Date | Progress |
|---|---|
| 2026-12-19 | Phase 1 foundation implemented: module, domain, lifecycle, provider contracts, fail-closed defaults, authorization and resource attachment routes. |
| 2026-12-19 | Prisma source model and proposed migration artifact added; no migration applied. |
| 2026-12-19 | Verification added cross-post/community attachment rejection and atomic duplicate-completion protection. |
| 2026-12-19 | Verification corrected resource-binding check ordering so cross-post/cross-community attachment attempts fail as forbidden before unrelated resource lookup. |
| 2026-12-19 | Phase 2 added local storage/Sharp/test-scanner adapters, processing event/recovery contracts, private delivery cache control and community update authorization. |
| 2026-12-19 | Owner-approved community post creation implemented: creator or ADMIN/MODERATOR/MEMBER membership is required; visitor/non-member and nonexistent-community attempts are denied. |
| 2026-12-19 | Replacement verification now rejects same-owner assets from a different post/community/profile resource. |
| 2026-12-19 | Phase 3 added GCS, Pub/Sub and ClamAV provider adapters, configuration validation, browser upload helper and mock-based provider tests. Live provider verification remains blocked. |
| 2026-12-20 | Frontend media workflows implemented for profile picture/banner, post image and community image, including completion, attachment, removal, public managed-media delivery, invalid-file handling and retry. Mocked Playwright journeys passed. |
| 2026-12-20 | Staging readiness audit corrected Sharp truncated-image validation, GCS exact-object/generation/metadata/content-type checks, promotion rollback, delivery fail closed behavior, profile reference cleanup and Pub/Sub unavailable-message handling. |
| 2026-12-20 | Hardened the repository ClamAV HTTP boundary for the full 10 MiB input, private random temporary paths, strict/fail-closed responses, daemon/signature readiness, concurrency/timeouts and cleanup. Deployer workflow now probes tagged candidates before primary traffic and reports partial traffic on failure; Docker/runtime and live GCP verification remain outstanding. |
| 2026-12-20 | Added the seven-document Staging infrastructure approval package. Repository-side validation is complete; GCP/billing, live provider, migration execution and deployment remain separately authorized. |
