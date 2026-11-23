# FolkTuk account-security and lifecycle operational procedures

**Status:** Repository procedures for authorized operators
**Last updated:** 2026-11-22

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

## TOTP key provisioning and rotation

1. Provision `MFA_TOTP_ACTIVE_KEY_VERSION` and `MFA_TOTP_KEYRING_JSON` through
   an approved secret manager. Keep TOTP key material independent from the JWT
   signing secret.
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
