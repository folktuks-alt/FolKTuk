# FolkTuk account-security and lifecycle operational procedures

**Status:** Repository procedures for authorized operators
**Last updated:** 2026-11-27

This document consolidates existing approved account-security and lifecycle
procedures. It does not authorize database migrations, Production access,
provider actions, backup changes or incident drills. Those actions require the
explicit authorization and protected environment controls recorded elsewhere
in this repository.

## General safeguards

- Keep Development, Test, Staging and Production credentials isolated.
- Do not commit secrets, TOTP key material, provider tokens or database URLs.
- Use the environment-specific ignored configuration file or an approved secret
  manager.
- Preserve audit and privacy restrictions: do not log passwords, raw
  verification or recovery tokens, cookies, authorization headers or raw
  sensitive identifiers.
- Preserve reviewer separation, active-session policy checks and existing
  account/lifecycle authorization.
- Record the exact commit hash, target environment, migration identifier,
  operator authorization and verification evidence in the handover record.

## Migration and rollback procedure

1. Confirm the target environment and obtain explicit human authorization for
   each migration operation. Production migrations remain blocked pending a
   separate protected workflow. Staging migrations may use only the manual
   [Staging migration workflow](../.github/workflows/staging-migrate.yml), with
   the GitHub `staging` environment externally configured and verified to
   require human reviewers for every run, restrict deployments to `main`, and
   hold isolated Staging secrets. The workflow reference and its environment
   variables do not prove that these protections exist. Ordinary CI and
   Development, Test and Staging work must not receive Production credentials.
2. Review the migration file and confirm that it is the sole intended schema
   change. Check for pre-existing duplicate or incompatible data required by
   the migration, including the documented case-insensitive email check before
   applying an email uniqueness migration.
3. Record the source commit and migration identifier. Apply Staging migrations
   only with `prisma migrate deploy` through the approved workflow and
   `STAGING_DIRECT_URL`; verify its host and database match the owner-confirmed
   Staging identity. Do not provide the direct URL to the API runtime.
   Staging reset, schema push, Studio, introspection and other administrative
   commands are blocked. Apply Production migrations only through a separately
   approved protected workflow.
4. Run migration status and focused post-migration verification in the approved
   environment. Do not infer database application from a committed migration
   file or a successful build.
5. If migration application fails or verification fails, stop rollout. Preserve
   migration output and database state, restore or roll back only with approved
   deployment controls, and reconcile the result before subsequent deployments.
6. Apply a new migration for a forward correction unless an approved rollback
   procedure specifically provides a different database-safe recovery.

No migration or rollback action is part of this repository procedure by itself;
it requires the target environment, direct credentials and authorization listed
above.

## Staging runtime build workflow

The repository provides
[`.github/workflows/staging-runtime.yml`](../.github/workflows/staging-runtime.yml)
for protected, manual Staging runtime build and verification. It is restricted
to `refs/heads/main` and the GitHub `staging` environment. It fails closed when
the pooled runtime URL, JWT secret, TOTP key version/keyring, web origin or API
origin secret is absent. It validates the Staging Compose configuration and
builds the API and web images.

The required GitHub `staging` environment names are `STAGING_DATABASE_URL`,
`JWT_SECRET`, `MFA_TOTP_ACTIVE_KEY_VERSION`, `MFA_TOTP_KEYRING_JSON`,
`WEB_APP_URL` and `NEXT_PUBLIC_API_URL`. `STAGING_DIRECT_URL` is restricted to
the migration workflow and must not be provided to the runtime workflow.

This workflow is an artifact/build-verification control, not a declaration of
a live Staging deployment. Actual host provisioning, container startup,
external DNS/TLS, provider configuration and a deployment target require a
separate approved action and credentials. The workflow must not receive
`STAGING_DIRECT_URL`; only migration automation receives that direct credential.

## Staging image publication

The same manually dispatched workflow has a separate `image-publish` mode,
restricted in code to `refs/heads/main` and the GitHub `staging` environment.
It invokes the publisher reusable workflow with publication explicitly enabled;
the reusable workflow input defaults to `false`, so existing identity-diagnostic
callers do not build or publish images. The `identity-diagnostics` path remains
diagnostic-only, and the `runtime-build` job remains unchanged.

Publication builds both application images from the repository root using
`apps/api/Dockerfile` and `apps/web/Dockerfile`. The web build uses the
`NEXT_PUBLIC_API_URL` secret as its build argument; API runtime secrets are not
needed during image construction. Both builds must succeed before the
publisher authenticates Docker to Artifact Registry. Images are tagged only
with the dispatch commit SHA and pushed to
`europe-west2-docker.pkg.dev/project-b34c4fa4-3cc5-4cf6-95b/folktuk-staging`
as `folktuk-api` and `folktuk-web`. The workflow captures immutable registry
digest references as reusable-workflow outputs. Its temporary Docker
credential configuration is removed on exit.

Image publication does not deploy services, run migrations, or establish that
Staging is live. It requires the protected Staging environment's
`NEXT_PUBLIC_API_URL`; the other Staging runtime secrets are not build inputs
for this publication path.

## Staging infrastructure preparation scope

The isolated change set is for Staging infrastructure preparation only:
environment-bound configuration, protected workflows, Compose wiring and the
schema/migration history those workflows require. It is not a feature-completion
change set or evidence that Staging is deployed or operational.

The included schema and migrations represent database structures for features
including MFA, authentication sessions, account recovery and lifecycle, and
reviewer administration. Their inclusion does not mean the corresponding API
services, user flows or operational capabilities are implemented or complete
in this change set. Do not infer feature availability, feature approval,
database application or release readiness from the schema or migration files.

## Pending migrations before a requested migration

Prisma migration deployment applies pending migrations in their recorded
lexicographic order; it does not provide a supported “apply only this later
migration” operation. Do not skip earlier migrations by editing
`_prisma_migrations`, using `prisma migrate resolve`, executing SQL manually,
or using `db push`.

The read-only Development inspection on 2026-11-27 verified project
`divine-sun-22909949`, branch `br-broad-dream-za0czd1o`, database `neondb`.
Prisma found 28 repository migrations; the database ledger contained 19
successful migrations through
`20261113152000_account_management_lifecycle`, with no unfinished or
rolled-back ledger rows. The following nine local migrations were pending:

1. `20261114080500_add_component6_security_foundations` — adds MFA/step-up
   tables and session metadata, using the existing User and AuthSession tables.
2. `20261115043000_add_mfa_rate_limit_progression` — adds failure-streak and
   blocked-until columns to VerificationRateLimit.
3. `20261115140000_repair_component6_security_foundations` — idempotently
   repairs the MFA/step-up tables, indexes and foreign keys created by item 1;
   it depends on item 1's `MfaFactorStatus` enum and tables.
4. `20261120130000_add_profile_interests` — adds Profile interests.
5. `20261120150000_add_personal_data_export` — adds the personal-data export
   status enum, table, index and User foreign key.
6. `20261121160000_add_optional_phone_verification` — adds optional phone
   verification fields to Profile.
7. `20261121173500_add_profile_represented_identity` — adds the Profile
   representation enum and organization fields, defaulting existing rows to
   `INDIVIDUAL`.
8. `20261123043000_add_reviewer_administrator_governance` — adds the
   `REVIEWER_ADMINISTRATOR` enum value, reviewer-grant/audit columns and
   administrator change-request table and indexes.
9. `20261127074100_add_platform_owner_role` — adds the `PLATFORM_OWNER` enum
   value to the existing RecoveryReviewerRole type.

The owner migration directly depends on the RecoveryReviewerRole enum already
created by `20261111100000_add_account_recovery`; its grant model also already
exists. The reviewer-administrator migration is not a direct SQL prerequisite
for the owner enum addition, but precedes it in source-controlled history and
must not be skipped. The pending MFA repair depends on the first MFA migration.
Other pending changes use previously migrated User/Profile/VerificationRateLimit
tables. No pending migration was found to create the base RecoveryReviewerRole
or RecoveryReviewerGrant.

Read-only catalog markers matched the applied-history boundary for the
inspected objects: the MFA, export, phone, interests and representation changes,
reviewer-administrator enum/columns/table, and Platform Owner enum value were
absent; account lifecycle objects were present, consistent with the successful
`20261113152000` ledger row. This is a focused catalog check, not a complete
schema-drift proof. The repository and migration ledger do not establish why
the nine migrations had not been applied; they establish only that the nine
migration records were absent and no failed/incomplete migration record was
present at inspection time.

### Pre-execution review result (2026-11-27)

The Development project, branch and database were reconfirmed through Neon
metadata on both pooled and direct endpoints. A read-only Prisma comparison
used the schema from the parent of the commit that introduced the first pending
migration, representing the expected state after the last applied migration.
That baseline does not declare two partial unique indexes that are present in
the already-applied migration SQL:

- `AccountLegalHold_one_active_per_user_idx`, with predicate
  `"releasedAt" IS NULL`;
- `EmailChangeRequest_one_pending_per_user_key`, with predicate
  `status = 'PENDING'`.

The live definitions match those migration files exactly. Adding those two
existing SQL-defined partial indexes to a temporary comparison-only baseline
produced a valid Prisma schema and `prisma migrate diff` reported no difference
from Development. No repository schema file was changed for this comparison.
The catalog review found no non-default extensions, public sequences, triggers,
views, materialized views or row-level-security policies; check constraints
match the already-applied migration definitions. No unexpected schema drift
remained against the migration-derived pre-pending state.

There is, however, a relevant Prisma datamodel discrepancy: the current
`schema.prisma` does not declare those two partial unique indexes. A separate
read-only diff from Development to the current Prisma schema emitted
`DROP INDEX` statements for both indexes, in addition to the intended pending
schema changes. Consequently, **do not use `prisma migrate dev` for this batch**:
it can detect the datamodel discrepancy and propose a new migration that drops
protections created by already-applied SQL. Do not execute that diff output or
accept any reset/new-migration prompt.

### Execution record (2026-11-27)

After explicit authorization for the complete batch, the repository command
`npm run prisma:migrate:deploy --workspace @folktuk/api` completed successfully
against the verified Development target. Immediately before execution, Prisma
reported exactly the nine migrations above as pending. After execution,
`prisma migrate status` reported all 28 repository migrations applied and the
database schema up to date.

Read-only post-run catalog checks confirmed the new MFA, export and reviewer
administrator tables; expected MFA/export/profile/reviewer enum values and
columns; and both pre-existing partial unique indexes listed above. Their
definitions were preserved. No user rows were read. The `PLATFORM_OWNER` enum
value is now present; no Platform Owner grant or account change was performed.

This is a historical repository record of the execution results reported at
that time. The current documentation review did not access Neon or
independently validate that record; it does not establish current Development
migration status.

**Source provenance deviation:** `git rev-parse HEAD` was
`bca48ceafaec95f4810e219a729037f8226c71a7`. At execution,
`20261127074100_add_platform_owner_role/` was an untracked working-tree
directory, not present in that commit, and Prisma applied the local migration
file. It was not staged or committed. Preserve it as existing work; before a
future environment deployment, review and establish its source-control
provenance through the normal change-control process. Do not reapply, resolve,
reset or roll back this successful Development migration as a way to address
that provenance gap.

**Source-control reconciliation (2026-11-29):** The migration remains in
the exact directory `apps/api/prisma/migrations/20261127074100_add_platform_owner_role/`
and its SQL remains unchanged. Its SHA-256 is
`30738AD207F93C57BA161AEC24421F930067F653549970438AD1D3EC3EA37077`.
Repository inspection found no equivalent migration in the current branch or
other migration directories. The migration is complete and consistent with
the Platform Owner enum, guard, grant model and approved governance decision;
it creates no grant or account row. It belongs in the source-control change
set that includes the reviewed Platform Owner implementation, but no historical
commit can be identified as its creator from available Git history or reflog
evidence. This reconciliation changes neither the migration nor the
Development database ledger and does not recover authorship or historical
provenance. The file remains untracked and unstaged. It is suitable for
normal source-control inclusion through a separately reviewed future change
set, without rewriting it or assigning it to an existing historical commit.

The pending data effects were reviewed before execution: MFA/export/reviewer
change tables are new; reviewer and audit foreign-key columns are nullable;
rate-limit `failureStreak` uses default `0`; Profile interests use an
empty-array default; optional phone fields are nullable; representation type
backfills existing Profile rows to `INDIVIDUAL`. The reviewer partial unique
index is on a new table. No pending migration adds a unique constraint to
populated rows or required reading personal data to establish a precondition.
No tests were run. Production, Test and Staging were not accessed.

## Initial PLATFORM_OWNER provisioning

This procedure is a protected infrastructure operation. It authorizes a future
operator to provision the role; it does not itself grant the role, apply a
migration or authorize database access. It must not be converted into an API,
self-service registration flow, environment-variable allowlist or automatic
application bootstrap.

### Prerequisites

1. Select exactly one target environment and obtain explicit human
   authorization for that environment. Never use Development, Test or Staging
   when Production was approved, or the reverse.
2. Verify the Neon project and branch against
   [`DATABASE_CONFIGURATION.md`](./DATABASE_CONFIGURATION.md) before execution:
   project `divine-sun-22909949`; Production `br-hidden-wind-za492twl`;
   Development `br-broad-dream-za0czd1o`; Test `br-holy-bird-zahrjdja`;
   Staging `br-gentle-heart-zaxgxkkr`. Repository identifiers are not a
   substitute for a live operator preflight. The exact target must be
   independently confirmed from the protected environment and approved
   credentials immediately before the operation.
3. Production provisioning requires a separate protected approval and isolated
   credentials. Staging migration application uses only the protected Staging
   migration workflow. Development and Test provisioning require their own
   explicit authorization and must never receive Production credentials.
4. Apply migration `20261127074100_add_platform_owner_role` in the same
   approved environment before provisioning the grant. If any earlier
   migrations are pending, follow [Pending migrations before a requested
   migration](#pending-migrations-before-a-requested-migration): authorization
   must cover the complete ordered pending batch. Migration application and
   grant provisioning are separate operations. The owner migration only adds
   `PLATFORM_OWNER` to `RecoveryReviewerRole`; it does not grant anyone the role.
5. Obtain from the Platform Owner approval record two independent, exact
   identity attributes: the canonical `User.id` and exact stored `User.email`.
   Do not identify the account by email alone, display name, profile username
   or an inferred owner alias.
6. Use separate, authorized identities for the infrastructure operator and the
   designated owner. Do not use shared credentials or self-promotion.
   `grantedById`, when recorded, is the separate operator or grant actor.

   **Recorded one-time Development exception (2026-11-27):** The user explicitly
   authorized the same account to be both recipient and provisioning actor for
   this Development-only initial grant because no separate operator account is
   available. This exception is limited to that single approved operation; it
   does not establish a general self-promotion mechanism or waive any identity,
   account-eligibility, target-verification, transaction or audit safeguard.
   The read-only preflight matched the approved identity and found the account
   active and recovery-unrestricted, but `emailVerifiedAt` was null. The
   eligibility check failed, so no grant or audit event was written. Recheck
   eligibility and obtain fresh explicit authorization before any later write.

### Fail-closed pre-execution checks

Before changing any row, the authorized operator must verify and record:

- migration status shows `20261127074100_add_platform_owner_role` applied to
  the exact approved target and no pending incompatible role/model migration;
- project and branch identifiers match the target environment;
- runtime and direct database variables belong to the same approved
  environment and branch;
- a query by canonical `User.id` returns exactly one row;
- that row's exact stored `email` equals the approved owner-email value;
- no alternate account has the approved email;
- `status = 'ACTIVE'`;
- `emailVerifiedAt` is non-null;
- `recoveryRestrictedAt` is null;
- no active `RecoveryReviewerGrant` row already has
  `userId = approvedOwnerId`, `role = 'PLATFORM_OWNER'` and
  `revokedAt = null`.

Do not print passwords, email-verification data, credential hashes, tokens,
recovery data or unrelated profile fields. Use IDs and boolean/count outcomes
in operational output. Abort if any count is not exactly the approved value,
any identity comparison is ambiguous, or the target account is inactive,
unverified or recovery-restricted.

### Provisioning transaction

The existing grant mechanism is `RecoveryReviewerGrant`. The grant requires:

- `userId`: the approved canonical owner `User.id`;
- `role`: `PLATFORM_OWNER`;
- `grantedById`: the separately authorized infrastructure operator, when
  that actor should be retained;
- `grantedAt`: the database default or an explicitly audited timestamp;
- `revokedAt = null`;
- `revokedById = null`;
- `revokedReason = null`.

The model already enforces a unique `[userId, role]` combination. The operator
must use an explicit, parameterized transaction that inserts one row only after
all prechecks pass and rechecks the exact owner ID and active-account conditions
inside the transaction. Perform no insert without an exact ID match and exact
stored-email match. Do not use email as the insert key or broad role creation.

When organizational authorization permits it, record a sanitized success event
through the existing `RecoveryAuditEvent` schema using
`recipientUserId = approvedOwnerId`, `eventType = 'platform_owner_authorization'`,
`action = 'GRANT'`, `outcome = 'success'` and a sanitized reason. Do not place
email addresses or unnecessary personal data in audit fields.

The parameter contract is:

```text
approvedOwnerUserId
approvedOwnerEmail
authorizedProvisionerUserId
```

The values must originate from separate approval, identity and operator records.
The procedure fails if the owner ID/email pair is not unique or does not identify
the exact approved account.

### Post-provisioning verification

After a successful transaction, verify without exposing sensitive account data:

- exactly one active `PLATFORM_OWNER` grant exists for the exact owner ID;
- `revokedAt` is null;
- no duplicate grant exists for `[approvedOwnerUserId, PLATFORM_OWNER]`;
- the owner account remains `ACTIVE`, email-verified and
  recovery-unrestricted;
- normal authentication works and `/identity/me/reviewer-roles` returns
  `PLATFORM_OWNER`;
- direct checks of `/admin/recovery`, `/admin/reviewers`, and `/admin/users`
  remain denied unless the account separately holds those exact roles;
- `PlatformOwnerGuard` authorizes only the owner grant and grants no
  private-profile, private-message, credential or impersonation access;
- the audit ticket contains target environment, project/branch, migration
  identifier, exact owner ID, provisioner identity and verification result,
  without secrets or unnecessary personal data.

Do not report the owner's email or full account profile as verification output.

### Failure handling and rollback

Stop immediately on migration failure, identity ambiguity, account-state
failure, duplicate-active-grant detection or transaction failure. Preserve
operation logs and database state according to the target-environment controls.
Do not retry with a broad query or substitute another account.

If the grant succeeded but verification failed, revoke only the exact
`PLATFORM_OWNER` grant for the exact owner ID. Set `revokedAt` and, when
supported by the infrastructure mechanism, `revokedById` and a sanitized
`revokedReason`; preserve the audit trail. Do not delete the account, grant,
unrelated role, session or profile, or revoke a separate role.

If provisioning is assigned to the wrong account, stop access, revoke only that
wrong-account grant, preserve audit evidence and perform a separate authorized
provisioning attempt for the exact approved owner identity. Forward-correct
database migrations; do not perform an unapproved migration rollback or reset.

## TOTP key provisioning and rotation

1. Provision `MFA_TOTP_ACTIVE_KEY_VERSION` and `MFA_TOTP_KEYRING_JSON` through
   an approved secret manager. Keep TOTP key material independent from the JWT
   signing secret and use only key material provisioned for the authorized
   environment.
2. Verify that the active version exists, key labels are valid, encoded keys are
   canonical 32-byte values and duplicate key material is rejected.
3. For rotation, add a new version while retaining required old versions,
   activate the new version, re-encrypt stored TOTP secrets and verify that
   persisted records use the active version.
4. Only retire an old version after retained decryption no longer requires it
   and re-encryption verification is complete.
5. Rehearse rotation against the authorized non-Production environment first.
   Record continuity, re-encryption and recovery evidence. Do not disable MFA
   or silently change ciphertext if a required key is unavailable.

## Lost TOTP key recovery

1. Stop affected decryption operations and preserve the service-failure event
   without logging key material or factor secrets.
2. Restore only the exact required versioned key through approved
   secret-management recovery controls.
3. Verify key identity and decryption tests, re-encrypt if authorized and
   resume only after the active and retained key set is complete.
4. Keep owner approval, re-encryption, key retirement and recovery actions
   separately audited.

## Recovery reviewer operations

1. Provision only authorized investigation, evidence, decision, appeal or
   legal/privacy roles through the existing reviewer-grant process.
2. Before a recovery decision, verify account ownership, case evidence,
   restrictions and any independent review requirements.
3. Record bounded decision, restriction or legal-hold outcomes through the
   existing audit and notification surfaces. Do not expose raw recovery
   evidence or verification credentials.
4. For factor reset or sensitive account change, preserve the existing
   separation of roles and require the approved authorization chain.
5. Escalate unresolved ownership, legal-hold or appeal disputes to the
   authorized reviewer leadership; do not bypass a denied or incomplete case.

## Notification, provider and scheduled-job failures

1. Verify delivery configuration and provider availability through the approved
   deployment environment. Provider outages are external operational evidence
   and must not be simulated without authorization.
2. Preserve privacy-safe delivery status and retry behavior. Do not log webhook
   bodies, bearer secrets or raw recovery/verification tokens.
3. When notification delivery fails, use the existing outbox and retry behavior;
   do not duplicate or resend a recovered credential outside the approved
   application flow.
4. For audit, recovery-retention or lifecycle scheduled-job failures, preserve
   the failure event, confirm retry behavior and verify no sensitive payload
   details entered logs.
5. Escalate persistent provider or scheduled-job failures to the operator
   responsible for the deployment. A source-code retry mechanism is not itself
   proof of provider or operational recovery.

## Account deletion and backup lifecycle

1. Apply lifecycle migrations and configuration only in an approved target
   environment after review.
2. Verify notification delivery, deletion eligibility, grace-period handling,
   legal holds and fixture cleanup in the authorized verification environment.
3. Configure external backup expiry according to the approved 30-day
   deleted-account backup condition and retain only necessary moderation or
   legal-hold records under the assigned schedule.
4. Record backup purge verification; do not claim a backup purge until the
   external backup destination has independently confirmed it.
5. Do not modify or delete records outside the approved account/lifecycle
   transaction and retention process.

## Incident escalation and evidence

1. Contain the affected operation without disabling required security controls
   or exposing credentials.
2. Use existing health, monitoring and audit surfaces. Escalate provider,
   database, key, clock, proxy, TLS, cookie or notification failures to the
   accountable operator or deployment owner.
3. Preserve only minimized, bounded evidence. Do not copy secrets or raw tokens
   into chat, tickets or source control.
4. Reconcile the incident in Git and the operational handover record: commit
   hash, migration identifier if applicable, environment, verification evidence,
   operator authorization and remaining release condition.
