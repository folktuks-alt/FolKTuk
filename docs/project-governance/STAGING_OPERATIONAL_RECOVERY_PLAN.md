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

## Neon database branch recovery assessment (2026-12-27)

**Target:** project `divine-sun-22909949`, Staging child branch
`br-gentle-heart-zaxgxkkr`, database `neondb`.

- Existing same-day Console evidence shows a rolling six-hour PITR window, no
  snapshot or backup schedule, and no snapshot control for this child branch.
  The branch-specific Backup & Restore page was subsequently reloaded and
  reconfirmed these facts. No restore operation has been performed.
- A repository-guarded read-only Staging catalog check found two connectable
  databases on the branch: `neondb` and `postgres`. Neon restore replaces the
  entire branch timeline for all databases and schemas and interrupts
  connections; it is not scoped to `neondb`.
- Neon documents copy-on-write branches from existing branches and PITR for
  child branches. A disposable recovery test can be isolated beneath Staging
  without modifying the original Staging or Production branch, but requires
  branch creation, test-only database writes and a restore operation. The
  owner authorized a bounded rehearsal on 2026-12-27, subject to successful
  preflight. One disposable target was created, but no test database write or
  restore was performed. The Console guide's
  root-source rule and the API's `source_branch_id` behavior leave cross-branch
  restore from a child copy unverified; test this only on disposable branches
  before relying on it.
- Neon public plan documentation describes plan-specific branch quotas and
  storage/compute/history charges. On 2026-12-27, the Console showed the Free
  plan, four project branches before rehearsal and five afterward, approximately
  2.1 CU-hours, 110.9 MB storage
  and 0 GB history for the current period. Public Free limits are 10 branches,
  100 CU-hours and 1 GB storage; expected paid spend is $0 while included
  limits are not exceeded, but usage is delayed and an exact operation cost
  was not established. The account was identified as an organization admin;
  creation of the first branch succeeded. The GCP ST-08
  spending ceiling is not Neon spending authorization. PITR history-window
  changes apply to every branch in the project and require separate approval.
- Public plan documentation lists 10 branches per project on Free/Launch and
  25 on Scale; paid extra branches are $1.50/branch-month, storage is
  $0.35/GB-month, history is $0.20/GB-month, and compute is plan-dependent.
  These are published rates, not a project-specific estimate. The configured
  six-hour window is the actual observed retention; plan maximums differ (Free
  6 hours, Launch up to 7 days, Scale up to 30 days). Console-created branches
  default to one-day expiry; API/CLI branches have no default expiry, and branch
  expiry is permanent.
- A retained child branch would be a logical copy in the same Neon project,
  not an independent project/region backup. It duplicates the demo data,
  inherits database roles/passwords, and may incur storage/compute charges.
  Its expiry and retention must be explicit; automatic branch deletion is
  permanent. The owner's 2026-12-27 rehearsal authorization includes deleting
  only the exact rehearsal-created branches, including a generated
  preservation branch, after successful evidence capture; if any verification
  fails, preserve the branches and stop.
- Existing project policy sets a 30-day maximum backup-retention period and
  account deletion has a 30-day grace period plus 180-day lifecycle/hold audit
  retention. Any temporary recovery copy must be treated as a backup,
  access-restricted, and removed within the approved retention limit. Do not
  shorten the account grace period or purge lifecycle evidence for this
  cleanup.
- The media design has separate GCS storage, outside the Neon timeline. The
  readiness register reports the quarantine and approved buckets live as of
  2026-12-25, with a seven-day quarantine lifecycle. No object inventory was
  performed; the approved-bucket lifecycle and current object contents remain
  unknown. The live Staging schema lacks `MediaAsset`, and the account
  finalizer does not invoke the media service. The canonical account flow has a
  30-day grace period, legal-hold checks, lifecycle audit retention, and
  scheduled/completion notices; no direct-delete shortcut is approved. A GCS
  metadata inventory requires separate read-only authorization scoped to GCP
  project `project-b34c4fa4-3cc5-4cf6-95b` and the exact buckets
  `folktuk-staging-media-quarantine` and `folktuk-staging-media-approved`.
  No download or deletion is included.
- **Read-only preflight (2026-12-27, renewed owner direction):** The direct
  branch-list URL returned 404, but the in-app route through project
  row-actions > Settings > Branches succeeded. The list showed four branches:
  `folktuk production`, archived `Folktuk development`, `Folktuk staging`, and
  archived `Test folktuk`. Staging ID `br-gentle-heart-zaxgxkkr` is a child of
  `folktuk production` (`br-hidden-wind-za492twl`). The proposed rehearsal
  names `st09-recovery-target-20261227` and `st09-recovery-source-20261227`
  did not collide with listed branch names. The target branch was then created
  from Staging as explicitly authorized: `st09-recovery-target-20261227`,
  ID `br-rough-mode-za3giia7`, parent `br-gentle-heart-zaxgxkkr`, expiring
  Jan 25, 2027, 8:48 AM GMT+1. The project branch count is now five; the new
  target showed 0 CU-hours and 0 kB storage/history, with no paid spend observed.
- The target overview displayed Create child branch disabled, so no child
  source could be created through the available control. The Staging
  Backup & Restore page exposed an enabled Restore control, but no restore was
  invoked and effective restore permission was not proven. That page
  reconfirmed six-hour PITR, earliest restore time Dec 27, 2026, 2:44:44 AM
  GMT+1, no snapshots/schedule, and that snapshots can only be created for root
  branches. The source selector was disabled at `folktuk production`; restoring
  a disposable target from a child recovery branch remains unverified.
- The renewed navigation displayed default Production project/branch metadata
  while reaching the list; it did not connect to or query Production's
  database. One authorized temporary target branch was created and retained.
  No child source, marker write, restore, rewind, or deletion occurred.
- **Readiness at the initial preflight:** BLOCKED. Neon disabled
  child-branch creation from the authorized target, so the rehearsal stopped
  before marker write or restore. The target remained unchanged; the reason
  for the disabled control and current recommendation are recorded in the
  dated resolution below. Demo cleanup remains pending and requires its own
  authorization.

### Neon recovery-rehearsal blocker and next-step decision (2026-12-27)

**Cause of the disabled child-branch control**

- The temporary target `br-rough-mode-za3giia7` is configured to expire on
  Jan 25, 2027, 8:48 AM GMT+1. Neon's current
  [branch-expiration documentation](https://neon.com/docs/guides/branch-expiration)
  explicitly says children cannot be created from expiring branches and
  expiration cannot be set on a parent. This directly explains the disabled
  control. It is a branch-configuration restriction, not evidence that the
  Free plan disallows nested branches.
- The plan limit is not the blocker: the project has five branches against the
  Free-plan limit of ten. The first authorized target branch was successfully
  created from Staging. This establishes branch-creation access for that
  operation, but does not prove restore permission or exclude an additional
  Console/state restriction.
- Neon's
  [branch-management documentation](https://neon.com/docs/manage/branches)
  says a child may be created from a root or any existing branch. The
  [Create branch API](https://neon.com/docs/reference/api/branches/create-project-branch)
  accepts any existing branch as `branch.parent_id`; omitting `endpoints`
  creates no compute endpoint. Nested branches are therefore documented.
- The
  [Restore branch API](https://neon.com/docs/reference/api/branches/restore-project-branch)
  accepts `source_branch_id` for the branch being restored or another branch.
  Omitting `source_timestamp` and `source_lsn` selects the source branch's
  head. When the target has children, `preserve_under_name` is required, and
  Neon moves existing child branches under the preserved state. The API
  documents cross-branch restore; the inspected Console restore page exposed
  only its parent as a source. The API route is the supported way to test a
  child source. No API restore has been attempted.

**Recovery options**

1. **Preferred: child-source restore rehearsal on the existing target.**
   First verify the exact target metadata and current state. Then, in Neon
   Console's **Update expiration** control, uncheck **Automatically delete
   branch after** for this target. Neon documents this as the supported way to
   remove expiry. The
   [Update branch API](https://neon.com/docs/reference/api/branches/update-project-branch)
   also documents `expires_at: null`, but access to that API feature is
   currently limited to Early Access participants. After confirming the
   target is no longer expiring, create source child
   `st09-recovery-source-20261227` with
   `parent_id: br-rough-mode-za3giia7` and no compute endpoint, and write one
   synthetic marker to `neondb` on the target after the source fork. The
   documented Create branch API request omits `endpoints`:

   ```json
   {
     "branch": {
       "name": "st09-recovery-source-20261227",
       "parent_id": "br-rough-mode-za3giia7"
     }
   }
   ```

   Restore only the temporary target with `source_branch_id` set to the
   returned source ID, omit timestamp/LSN to use source head, and provide a
   unique `preserve_under_name`:
   `POST /api/v2/projects/divine-sun-22909949/branches/br-rough-mode-za3giia7/restore`.
   Verify the marker is absent after restore, the preservation/source branch
   relationships are as expected, and original Staging remains unchanged by
   read-only checks. This most directly tests the intended recovery path and
   resolves the UI blocker without adding a new target copy.
   - **Impact:** Clearing the target expiry is a configuration change.
     Restore replaces the temporary target's entire branch timeline, affects
     both `neondb` and `postgres` there, and interrupts its connections.
     Query only `neondb`; do not connect to Production or inspect `postgres`
     contents. The original Staging branch is read-only during verification.
   - **Usage:** Current state is five of ten Free-plan branches, about
     2.1/100 CU-hours and 110.9 MB/1 GB storage. The source branch can be
     created without a compute endpoint; target compute is already present.
     Restore may add a preservation branch, for at most seven project branches.
     Neon documents the [Free plan](https://neon.com/docs/introduction/plans)
     as $0/month, with no extra-branch purchases on Free and no charge for
     instant restore within its six-hour limit; expected paid spend is $0 if
     the project stays on Free and within included quotas.
     Storage/compute usage can still increase, so check headroom and stop
     rather than change plan or billing if limits are approached.
   - **Evidence value:** A passing test demonstrates the documented
     child-source restore and explicit preservation path. This is the
     preferred evidence for closing this recovery-rehearsal gate.
   - **Permissions:** Effective permission to create the API source branch and
     call Restore has not been exercised. Use only the existing owner-approved
     Neon access; if either operation is denied, stop without changing IAM,
     roles, keys, or plan.

2. **Lower-branch-count alternative: self-PITR restore on the target.**
   Write a synthetic marker on the target, then call Restore with
   `source_branch_id` equal to the target and a timestamp immediately before
   the marker, plus `preserve_under_name`. The API explicitly supports
   same-branch historical restore, but requires a timestamp or LSN when the
   source and target IDs match. This uses one preservation branch rather than
   a source child and demonstrates PITR recovery, not cross-child restore.
   The target's expiration must also be cleared if the restore's preservation
   branch would make it a parent. This is adequate only if the owner accepts
   same-branch PITR as the cleanup recovery method.

3. **Not available for Staging: manual snapshot.** The live Staging Backup &
   Restore page says snapshots are available only for root branches. Staging is
   a child branch and has no snapshot. Do not involve the Production root or
   alter project-wide history settings to work around this limitation.

**Actual Staging recovery path (not authorized in this investigation)**

- If a later authorized cleanup must be rolled back, the documented Restore
  API can target Staging `br-gentle-heart-zaxgxkkr` with the temporary target
  as `source_branch_id` and a required `preserve_under_name` because Staging
  has children. This would restore the entire Staging branch, including both
  databases, and interrupt its connections; it would not reset Production.
  This is a recovery procedure to authorize separately, not a rehearsal step.

**Current decision: NOT READY for relying on this recovery method.** Official
documentation supports the required operations and explains the disabled
control, but no child-source restore has been executed on this project, and
restore permission is unverified. The next useful gate is the bounded
child-source rehearsal below, not another Console/UI investigation. Demo
cleanup remains pending.

**Exact next executable gate**

- Obtain one explicit approval for the complete preferred rehearsal, including
  (a) read-only verification of target identity/state, current quota/headroom
  and source/preservation name availability, (b) removing expiry
  only from `br-rough-mode-za3giia7` through Console's Update expiration
  control, (c) creating `st09-recovery-source-20261227` as a child with no
  compute endpoint, (d) one synthetic `neondb` marker write on the target
  after the fork, (e) restoring only the target from the source branch using
  `preserve_under_name`; (f) read-only verification of target and original
  Staging; and (g) deletion
  of only the exact rehearsal target, source, and generated preservation
  branch after all checks pass. Keep the project on Free, do not exceed
  included quotas, and do not query Production or `postgres` contents. If any
  step fails, retain all branches and stop; because the target must be
  non-expiring while it has children, require a human retention follow-up
  within the documented 30-day backup-retention limit. Do not use the
  `expires_at: null` API update unless Early Access eligibility is confirmed.
- Required authorization does not include demo-account/community cleanup,
  Production access, GCS activity, migration, deployment, plan changes, or
  billing changes. The existing ST-09 disposable PostgreSQL migration-rehearsal
  approval/register status remains unchanged.

### Authorized rehearsal attempt stopped on compute-endpoint deviation (2026-12-28)

- The owner authorized the bounded rehearsal with the stated stop-on-failure
  condition. Neon Console was authenticated to project `divine-sun-22909949`.
- Read-only Console verification confirmed target
  `st09-recovery-target-20261227` / `br-rough-mode-za3giia7`, parent
  `br-gentle-heart-zaxgxkkr`, Free plan, five branches, and expiry
  Jan 25, 2027, 8:48 AM GMT+1. The Console showed target usage of 0.02
  CU-hours and 34.8 MB storage at inspection; usage remains within the
  published Free limits.
- Expiry was removed only from `br-rough-mode-za3giia7`; the Console then
  showed `Never` and enabled child creation.
- The Console-created child `st09-recovery-source-20261227` succeeded as
  `br-sweet-water-zazsgvy0`, parent `br-rough-mode-za3giia7`, with a default
  expiration of Dec 29, 2026, 9:10:40 AM GMT+1. Neon reported one database and
  one compute on the child; the Console's create flow did not offer a
  no-compute option. This differs from the approved procedure, which requires
  a child with no compute endpoint. The child showed 0 CU-hours and 0 kB
  storage at creation, but the compute endpoint exists.
- Per the explicit stop condition, no marker was written, no restore was
  attempted, and no rehearsal branch was deleted. Both target and source
  branches are retained. No database was connected to; no Production or
  `postgres` contents were accessed. Demo cleanup remains pending.
- The no-compute deviation was reported to the owner. The owner then explicitly
  approved continuing with the existing source compute endpoint while keeping
  the project on Free and making no other endpoint changes. This supersedes
  the stop condition limited to the no-compute deviation.

### Authorized rehearsal follow-up paused before restore (2026-12-28)

- On target `br-rough-mode-za3giia7`, Neon SQL Editor was explicitly set to
  `neondb`. Read-only preflight returned `current_database() = neondb`,
  `transaction_read_only = off`, and no existing
  `public.st09_recovery_marker_20261228` table.
- The approved synthetic marker table and one marker row were created on the
  target only. A read-only target query confirmed marker count 1. A separate
  read-only query on source `br-sweet-water-zazsgvy0` returned
  `current_database() = neondb` and no marker table, confirming the source
  snapshot predates the marker.
- The target Backup & Restore page's source selector is disabled and displays
  `folktuk production`. No Restore button was activated because that would not
  select the authorized child source. The documented API supports a
  cross-branch restore, but no `NEON_API_KEY` or `neonctl` client is available
  in this execution environment. No API call was made.
- **Status: NOT READY; rehearsal incomplete.** Target marker is written and
  both rehearsal branches remain. No restore, branch deletion, demo cleanup,
  Staging database query, Production database access, or `postgres` contents
  access occurred. Target expiry remains `Never`; source
  `br-sweet-water-zazsgvy0` remains scheduled to expire Dec 29, 2026,
  9:10:40 AM GMT+1. Do not alter it under the current authorization.
- **Next gate:** Provide an authorized Neon API credential securely to the
  execution environment (do not send credentials in chat) so the documented
  Restore API can target only `br-rough-mode-za3giia7` with source
  `br-sweet-water-zazsgvy0` and a unique `preserve_under_name`. Alternatively,
  separately authorize and establish a supported authenticated API method.
  Keep all branches and do not attempt the Console's Production-sourced
  restore. On any API error or mismatch, preserve branches and stop.

### Read-only Neon API 400 investigation (2026-12-29)

- **Operator-reported response:** At approximately 11:56 CET, the fixed
  read-only `GET
  https://console.neon.tech/api/v2/projects/divine-sun-22909949/branches?limit=100`
  returned HTTP 400. The diagnostic reported content type, Neon error code,
  message, details, and branch-array status as unavailable; it did not report a
  network/TLS failure. It returned identifier `a71846667d2e0b70-AMS`, but did
  not identify its source header. Its format resembles a Cloudflare Ray ID;
  it is not verified as a Cloudflare header value or a Neon request ID.
- The reviewed diagnostic used the documented endpoint and Bearer header,
  disabled redirects, and read response content when available. It captured
  content type and selected correlation headers but did not report the Server
  or Date headers, distinguish Cloudflare from Neon request IDs, or handle all
  error-body shapes. The reported result therefore does not establish the
  request's underlying rejection reason or whether a response body was empty.
- **Local checks (2026-12-29):** `NEON_API_KEY` was absent from the current
  execution process and `neonctl` was not installed. No API request was made
  during this investigation. A separate one-request read-only diagnostic was
  prepared at the Windows temporary path
  `folktuk-neon-api-readonly-investigation.ps1`; it has not been executed.
- **Branch status:** No successful branch-list response was available.
  Existence, parent relationship, current state, and expiry for Staging
  `br-gentle-heart-zaxgxkkr`, target `br-rough-mode-za3giia7`, and source
  `br-sweet-water-zazsgvy0` remain unverified. The source's previously recorded
  expiry time, Dec 29, 2026 at 9:10:40 AM GMT+1, has passed; its current
  existence and expiry must not be inferred from that historical value.
- Neon CLI is not installed. Official documentation gives `npm i -g neon@latest`
  (Node.js 20.19 or newer) and documents read-only
  `neon branches list --project-id divine-sun-22909949 --output json`;
  `NEON_API_KEY` can authenticate without placing the key in command arguments.
  Installation was not performed. The same single read-only request may be
  run by the operator over another network, such as a mobile hotspot; no
  network switch occurred, and a different response alone would not prove a
  root cause.
- **Current gate:** Run the prepared read-only investigation only after an
  authorized API key is available in that terminal. It makes one GET and
  reports branch metadata only if the response contains a valid branch array.
  Do not run recovery, alter expiry, create or delete branches, or proceed with
  demo cleanup until current branch state is verified and any newly required
  recovery operation is separately authorized. No restore, branch mutation,
  database connection, or database write occurred during this investigation.

### Read-only Neon Console branch-state check (2026-12-29)

- Following owner instruction, signed in to the Neon Console and inspected
  project `divine-sun-22909949` using the branch list and the Staging and
  recovery-target overview pages only.
- The Console displayed **5 branches**. Staging
  `Folktuk staging` / `br-gentle-heart-zaxgxkkr` is listed, expires `Never`,
  and has parent `folktuk production`. Recovery target
  `st09-recovery-target-20261227` / `br-rough-mode-za3giia7` is listed, expires
  `Never`, and has parent Staging. The target overview displayed one database
  and one compute endpoint. Project metadata continued to show the Free plan.
- Source `st09-recovery-source-20261227` / `br-sweet-water-zazsgvy0` was **not
  present in the current five-branch Console list**. Its current existence,
  expiry, and disposition are therefore not verified; the previously recorded
  expiry time has passed, but this inspection does not prove why it is absent.
- The target's Backup & Restore page still described a six-hour history window
  from `folktuk production` and had its source selector disabled. No Restore or
  Preview action was activated. No Production branch was opened; no database
  content, including `neondb` or `postgres`, was accessed. No branch, expiry,
  database, or project setting was changed.
- **Status:** Recovery remains NOT READY and demo cleanup remains pending.
  Do not recreate the missing source, change expiry, restore, or delete any
  branch under the prior exact-branch rehearsal authorization. First resolve
  the API 400 with Neon support and obtain a separately reviewed authorization
  for any revised rehearsal that creates a replacement source.

### Staging demo-data cleanup readiness assessment (2027-01-01)

**Verified baseline**

- Neon Staging is branch `br-gentle-heart-zaxgxkkr`, parented to Production
  `br-hidden-wind-za492twl`, in project `divine-sun-22909949`, targeting
  database `neondb`.
- The recovery target is `br-rough-mode-za3giia7`. The previous source
  `br-sweet-water-zazsgvy0` is no longer listed in the Console evidence
  available to the project. Its disappearance has not been traced to an
  expired, deleted, or otherwise unavailable state.
- No recovery restore, Neon API retry, branch mutation, database cleanup,
  GCS inventory, or GCS deletion has been authorized or executed in this
  assessment.
- A repository-guarded read-only Staging catalog check recorded 3 users,
  3 profiles, 4 posts, 3 comments, 1 community, 1 membership and 3 post likes.
  It found no active legal hold, no account audit/recovery reference, and no
  managed-media table. Those observations are historical, not evidence of the
  Staging database's state at the time cleanup might begin.
- The owner has classified all three current Staging accounts and their
  associated community/content as demo data. This is a current owner decision,
  not a statement that every historical Staging row was synthetic.

**Cleanup scope and data ownership**

The exact cleanup scope is a three-user allowlist, not an inferred account
name or email list. It includes all profiles owned by those users; posts and
comments authored by them; their membership and like/reaction records; the
single demo community and its membership; and any post/profile/community media
that is demonstrably owned or referenced by the scoped identities.

The scope must be resolved from exact identifiers at execution time. It must
also treat as blockers rather than assumed-delete cases:

- any fourth user;
- any profile, post, comment, community, membership or reaction not owned or
  referenced exclusively by the three-user set;
- any external author or community member;
- any active legal hold;
- any recovery, security, export or moderation record outside the approved
  retention policy;
- any media asset, object key or GCS object that cannot be matched safely;
- any unexpected FK or cascade reference.

**Schema and relationship findings**

- User deletion cascades Profile, Post, Comment, PostLike, PostReaction,
  CommentLike, Notification, CommunityMember, Follow, AuthSession,
  AuthRefreshToken, MfaFactor, MfaBackupCode, MfaLoginChallenge,
  StepUpAssertionUse, verification tokens, email-change records,
  password-recovery tokens, and MediaAsset owner references.
- Post deletion cascades Comment, PostLike, PostReaction, CommentLike and
  MediaAsset records linked to the post.
- Community deletion cascades CommunityMember and MediaAsset records linked to
  the community. It sets Post.communityId to null, while the creator relation
  is set to null.
- Profile deletion is cascaded by User; Profile avatar/banner media references
  are set null if the media relationship is deleted or replaced.
- AuthAuditEvent, VerificationAuditEvent, AccountLifecycleAuditEvent and
  recovery records contain detached/set-null or retained relationships. They
  must not be purged as part of account-content deletion unless a separate
  retention decision authorizes it.
- AccountLegalHold is restrictive. A non-released hold prevents scheduled
  deletion and must block demo cleanup until an authorized reviewer releases
  it.
- The existing account finalizer verifies the PENDING_DELETION status and
  legal-hold state, writes lifecycle audit evidence, deletes selected recovery
  and MFA records, and deletes the User. It is not a bulk transaction API,
  waits for the 30-day grace period, sends completion notices and does not
  invoke managed-media deletion or GCS cleanup.
- The repository has no Community delete operation and no bulk Staging
  cleanup implementation. `MediaAsset` deletion is terminal-state and
  step-up guarded per asset, and its GCS adapter deletes the quarantine or
  approved object after matching the object-key prefix.

**Required cleanup design**

The future procedure should be an explicitly authorized, environment-pinned
operator action that stops application writes, opens one database transaction
for target-set verification and database deletion, and separately reconciles
GCS with bounded, idempotent operations. It must not infer targets from names
or email patterns.

Preflight must verify environment and database identity, acquire an exclusive
application-maintenance state, count and lock the exact target set, validate
all dependents and unexpected references, verify no active hold/recovery case,
and record aggregate before/after counts. The transaction must abort on any
unexpected row or FK.

The deletion sequence should be:

1. Suspend or prevent application writes and new uploads.
2. Capture exact target IDs and aggregate counts in a reviewable artifact.
3. Inventory and match media metadata; if MediaAsset is absent, verify no
   database media references exist and stop media cleanup rather than guessing
   about GCS.
4. Delete scoped post and comment records, then memberships/likes/reactions;
   deleting the scoped posts explicitly makes their comment and post-level
   dependencies clear.
5. Delete the scoped demo community after confirming no post or member remains.
6. Delete scoped profiles and security/session/recovery/export/MFA records,
   preserving the configured audit and retention records.
7. Delete the three scoped users last.
8. Reconcile GCS separately: exact quarantine/approved object keys only,
   generation/ownership verification first, delete only after database
   references are marked and auditable; preserve an operation log and retry
   safely.
9. Finalize or remove MediaAsset records and verify database and object counts.

Community deletion and post deletion should not be replaced by deleting Users
first in a way that leaves community, post, media or external references
unverified. The four posts and three comments may be removed with scoped
explicit deletes; this must be transactionally verified.

**Media and backup assessment**

The existing Neon target is not an independent backup and does not contain GCS
objects. Neon PITR at the project level can demonstrate branch timeline
recovery, but it replaces the whole branch and does not recover GCS objects.
An independent backup/export should cover the exact database state and an
exact GCS inventory or object-generation manifest before cleanup, subject to
data-protection and 30-day backup-retention policy.

No independent backup/export is yet evidenced for this cleanup. The recovery
target does not protect against deletion of demo users if it is created after
the data; it may support rollback of a changed Staging branch only after a
separate successful rehearsal and explicit cleanup authorization.

**Readiness verdict**

NOT READY. Required blockers are:

- successful branch-level recovery evidence or an approved independent backup;
- exact live Staging target-set verification immediately before execution;
- an owner-approved cleanup transaction and notification/audit policy;
- a dedicated environment-pinned cleanup implementation or reviewed SQL
  procedure with unexpected-record abort guards;
- separate GCS inventory and deletion authorization;
- confirmation that no legal hold, recovery case or retained external record
  belongs to the target set;
- separately authorized Staging maintenance, database write, and GCS access.

### Staging demo-cleanup tooling (2027-01-01)

The repository operator tool is
[`scripts/staging-demo-cleanup.mjs`](../../scripts/staging-demo-cleanup.mjs),
with synthetic tests in
[`scripts/staging-demo-cleanup.test.mjs`](../../scripts/staging-demo-cleanup.test.mjs).
The tool defaults to dry-run, requires explicit Staging project/branch and
`neondb` identity, rejects generic/Test/Development/Production database
configuration, and accepts exact record-ID allowlists only.

Database execution requires `--execute`, explicit owner authorization in the
environment, and an exact allowlist authorization record. It verifies the live
database name and public schema, expected scoped aggregates, legal holds,
unexpected records and external relationship references. It executes one
transaction, writes lifecycle audit evidence and returns before/after counts.
A repeat run is already-completed and performs no writes. Failure or unexpected
scope aborts before deletion.

GCS reconciliation is separate. `--gcs-plan --gcs-manifest` creates a bounded
manifest plan and performs no GCS read or delete. Database cleanup refuses
MediaAsset rows until separate GCS evidence is supplied. Database success is
never evidence of GCS success.

Future live use requires approved downtime, an independent backup/export,
current exact IDs and counts, a legal-hold/recovery review, and separate GCS
inventory/deletion authorization. No live Neon, database, branch or GCS
operation was performed during tooling implementation or testing.

### Live Staging demo-data cleanup completed (2027-01-01)

- Live preflight verified project `divine-sun-22909949`, Staging branch
  `br-gentle-heart-zaxgxkkr`, database `neondb`, and public schema.
- Before the successful transaction, live counts were 3 users, 3 profiles,
  4 posts, 3 comments, 1 community, 1 membership and 3 post likes. Post
  reactions, comment likes and `MediaAsset` rows were zero. Active legal holds
  were zero.
- Deleted exact user IDs:
  `cmvwrybns0000ukwc66bcf7jp`,
  `cmvxg73z30000ncwcb4fypmo7`,
  `cmvy41kju00007wwc8h1nt1b8`.
- Deleted exact associated profile, post, comment, community, membership and
  post-like IDs captured by the cleanup allowlist. No unrelated record was
  present in the live scope and no external author/member reference or
  unexpected relationship was found.
- The first two execute attempts hit the old interactive-transaction timeout
  path. Immediate read-only verification confirmed both attempts rolled back
  unchanged. The tool was then corrected to use one explicit PostgreSQL
  transaction and was retried successfully.
- Successful operation ID:
  `staging-demo-cleanup-1798804074077`. The transaction recorded
  `staging_demo_cleanup_database_started` and
  `staging_demo_cleanup_database_completed` lifecycle audit events with success
  outcome and the operation ID.
- Post-cleanup verification confirmed all scoped counts were zero. The exact
  user/profile/post/community GCS prefixes in both Staging buckets contained
  zero objects, so no GCS deletion was required.
- Production was not accessed or modified. No branch, billing, IAM, secret,
  deployment or API-provider operation was performed. The unresolved recovery
  source did not affect this database cleanup.
