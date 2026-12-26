# Managed Media Migration Rehearsal Plan

**Migration:** `20261219000000_add_managed_media_foundation`
**Database:** disposable PostgreSQL rehearsal only
**Live/Staging/Production:** not authorized

## Preconditions

- Explicit disposable database authorization.
- PostgreSQL 18 rehearsal tooling available.
- Repository migration inventory intact.
- Exact migration checksum recorded.
- Backup/rollback evidence for the target, if migration is later authorized.
- Owner confirmation of target Neon project/branch and direct endpoint.
- No Development, Test, Staging or Production credentials in the rehearsal
  environment.

## Rehearsal sequence

1. Start an isolated disposable PostgreSQL database.
2. Replay the 29 canonical migrations in repository order.
3. Replay the four existing proposed migrations.
4. Deploy the managed-media migration as the fifth proposed migration.
5. Generate Prisma Client and validate schema.
6. Verify enum values for `MediaCategory`, `MediaState`, `MediaScanStatus`,
   `CommunityMemberRole.MODERATOR`.
7. Verify `MediaAsset` primary key, indexes and foreign keys.
8. Verify profile `avatarMediaId` and `bannerMediaId` columns and uniqueness.
9. Verify profile/post/community relationship behavior.
10. Verify existing URL columns and values remain intact.
11. Run focused media migration tests and schema diff.
12. Stop and destroy disposable data.

## Required integrity checks

- Migration history is 34 entries with no duplicate timestamp or directory.
- No historical migration bytes changed.
- No duplicate profile media IDs.
- No orphaned media asset ownership.
- Existing community and post rows remain readable.
- Existing community URL and profile URL columns remain populated/unchanged.
- Moderator role is available but no data or grant is assumed.
- Migration is replayable from a clean database.

## Rollback

Do not use reset/destructive rollback against a live target.
In a disposable rehearsal, destroy the disposable database after evidence
capture. Against a later Staging target, migration rollback requires a separate
reviewed SQL/data plan and explicit target approval. Do not drop legacy URL
columns or existing account/community/profile data.
