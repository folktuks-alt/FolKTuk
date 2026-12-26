# FolkTuk Staging Operational Recovery and Rollback Plan

**Status:** APPROVAL PLAN — NOT LIVE-VERIFIED

## Service health

- API liveness: `/health/live`
- API readiness: `/health/ready`
- Readiness must include database connectivity and fail closed for DB outage.
- Scanner: dedicated `/health` OIDC-authenticated endpoint.
- Web: root/route smoke test and API origin/CORS verification.

## Scanner outage

1. Stop accepting new media upload initiation or leave assets in quarantine.
2. Preserve quarantine objects and do not promote any asset.
3. Move stuck `SCANNING` assets to `FAILED` after the bounded threshold.
4. Retain signature and scanner image references.
5. Startup and runtime Freshclam failures fail closed: startup must remain
   unavailable; runtime update failure makes readiness/signature state unhealthy
   until a later successful update and freshness check.
6. Retry only after daemon readiness and signature freshness return.
7. Reprocess exact asset/object/generation pairs idempotently.
8. Record stale-signature/update/scan timeout/latency incidents without image
   bytes or scanner diagnostics.

Provisional ST-06-F rollback criteria: retain the previous verified revision;
stop media promotion if readiness, signatures or daemon checks are unavailable.
Roll back scanner/API traffic only through the existing separately authorized
traffic procedure and only after live health/readiness evidence. Rollback
criteria and alerts require live baselines; no threshold is established as a
confirmed Staging SLO.

## Pub/Sub outage or backlog

1. Preserve topic/subscription and unresolved quarantine objects.
2. Bound retries and avoid duplicate promotion.
3. Review dead-letter backlog; never acknowledge permanently invalid events.
4. Repository implementation provides a Platform Owner-only Staging API
   dead-letter recovery operation and a bounded operator CLI. The operator must
   supply a separately authorized bearer credential and explicit dead-letter
   subscription configuration.
5. Reprocess only events whose asset ID, object key, bucket and generation
   match the stored media work. The API performs a compare-and-set recovery
   claim and reuses normal validation, processing, scanning and promotion.
6. The CLI acknowledges only explicit approved, rejected or already-completed
   API outcomes. Malformed, mismatched, retryable or unconfirmed work remains
   unacknowledged; permanent failures must be investigated rather than dropped.
7. Do not mark a clean asset approved unless the normal scanner status was
   approved. Live Pub/Sub and GCS behavior remains unverified.

## GCS outage or promotion failure

1. Leave assets in `SCANNING`/`FAILED` and inaccessible.
2. Revoke or expire signed delivery URLs.
3. Retry promotion only after source generation and ownership verification.
4. Roll back approved promotion by deleting the newly promoted object if
   quarantine cleanup fails.
5. Preserve audit codes and quarantine evidence.

## Accidental deletion or replacement

1. Stop new upload/publish operations for the affected resource.
2. Verify profile/post/community ownership and media state.
3. Restore only from approved lifecycle backups or object recovery where policy
   and privacy requirements permit.
4. Reissue signed URLs only after authorization and state revalidation.
5. Record operator and asset identifiers without secret URLs or raw payloads.

## Credential compromise

1. Revoke/rotate the affected runtime identity or secret.
2. Disable signed URL issuance and media initiation.
3. Audit GCS, Pub/Sub, Cloud Run and IAM logs.
4. Verify bucket public-access prevention and object metadata.
5. Replace scanner OIDC/audience and Pub/Sub credentials after targeted review.
6. Re-enable each service only after least-privilege validation.

## Cost increase

1. Freeze nonessential media processing and minimum instances.
2. Inspect GCS operation/storage, Pub/Sub throughput/storage, Cloud Run, logs
   and network SKU charges.
3. Preserve security controls; do not disable scanning or quarantine.
4. Apply budget alert escalation and operator review.
5. Require separate approval before any USD $20 ceiling change.

## Application rollback

Keep previous API, web and scanner revisions. The Staging deployer captures and
validates the exact positive-percentage revision allocation for all three
services before candidate deployment. Candidates remain on no-primary-traffic
routes through their readiness probes; promotion remains Scanner, API, then
Web.

If a promotion command or final traffic verification fails, the workflow first
attempts compensating restoration for every promotion it attempted, including
the service whose command failed because the remote update may have applied
despite a command error. It then retries the captured allocation for all three
services in an `always()` recovery step. Each restore uses the captured
revision/percentage pairs, verifies the observed service traffic, and continues
even if another service's restore fails. The workflow summary lists each
service's intended prior allocation, attempted action, and verified outcome.
Only confirmed restoration of all affected allocations is reported as full;
partial or failed restoration remains a failed deployment and requires operator
review. Re-running the recovery operation is safe because it targets only the
captured previous revisions.

The workflow serializes Staging releases and does not delete previous or
candidate revisions. Candidate readiness failure occurs before candidate
promotion; the recovery step reapplies the captured baseline. If the runner is
forcibly terminated before its recovery step can execute, the automatic
recovery cannot be confirmed and an operator must inspect the recorded workflow
output and restore the captured allocation. No live rollback rehearsal has
been performed. This traffic-only procedure does not execute migrations or
establish database/schema compatibility; release preconditions must ensure the
previous API revision remains compatible with the database throughout the
rollback window. Recheck signed-URL/configuration compatibility during release
review. A database migration rollback requires a separate approved procedure
and backup evidence.
