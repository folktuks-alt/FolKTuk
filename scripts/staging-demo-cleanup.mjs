import { readFile } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';

export const STAGING_PROJECT_ID = 'divine-sun-22909949';
export const STAGING_BRANCH_ID = 'br-gentle-heart-zaxgxkkr';
export const STAGING_DATABASE_NAME = 'neondb';
export const STAGING_POOLED_HOSTNAME =
  'ep-autumn-dew-zat0182t-pooler.c-2.eu-west-2.aws.neon.tech';

const ZERO_IDS = {
  postReactionIds: [],
  commentLikeIds: [],
  mediaAssetIds: [],
};

export function parseAllowlist(value) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    throw new Error('Cleanup allowlist must be a JSON object.');
  }
  const allowedFields = new Set([
    'authorizationRecord',
    'userIds',
    'profileIds',
    'postIds',
    'commentIds',
    'communityId',
    'communityMemberIds',
    'postLikeIds',
    'postReactionIds',
    'commentLikeIds',
    'mediaAssetIds',
  ]);
  const unknownFields = Object.keys(value).filter((field) => !allowedFields.has(field));
  if (unknownFields.length > 0) {
    throw new Error(`Allowlist contains unsupported fields: ${unknownFields.join(', ')}`);
  }

  const requiredStringArrays = [
    'userIds',
    'profileIds',
    'postIds',
    'commentIds',
    'communityMemberIds',
    'postLikeIds',
  ];
  for (const field of requiredStringArrays) {
    if (!Array.isArray(value[field]) || value[field].some((id) => typeof id !== 'string' || id.length === 0)) {
      throw new Error(`Allowlist ${field} must be an array of exact record IDs.`);
    }
  }

  const normalized = {
    userIds: [...value.userIds],
    profileIds: [...value.profileIds],
    postIds: [...value.postIds],
    commentIds: [...value.commentIds],
    communityId: value.communityId,
    communityMemberIds: [...value.communityMemberIds],
    postLikeIds: [...value.postLikeIds],
    postReactionIds: [...(value.postReactionIds ?? ZERO_IDS.postReactionIds)],
    commentLikeIds: [...(value.commentLikeIds ?? ZERO_IDS.commentLikeIds)],
    mediaAssetIds: [...(value.mediaAssetIds ?? ZERO_IDS.mediaAssetIds)],
  };

  if (normalized.userIds.length !== 3
    || normalized.profileIds.length !== 3
    || normalized.postIds.length !== 4
    || normalized.commentIds.length !== 3
    || typeof normalized.communityId !== 'string'
    || normalized.communityId.length === 0
    || normalized.communityMemberIds.length !== 1
    || normalized.postLikeIds.length !== 3
    || !Array.isArray(normalized.postReactionIds)
    || !Array.isArray(normalized.commentLikeIds)
    || !Array.isArray(normalized.mediaAssetIds)) {
    throw new Error(
      'Allowlist must contain exactly 3 users, 3 profiles, 4 posts, 3 comments, 1 community, 1 membership and 3 post likes.',
    );
  }

  for (const field of [
    'postReactionIds',
    'commentLikeIds',
    'mediaAssetIds',
  ]) {
    if (normalized[field].some((id) => typeof id !== 'string' || id.length === 0)) {
      throw new Error(`Allowlist ${field} must contain exact record IDs only.`);
    }
  }

  if (!value.authorizationRecord || typeof value.authorizationRecord !== 'string') {
    throw new Error('Allowlist must include a non-secret authorizationRecord reference.');
  }

  return normalized;
}

export async function readAllowlist(filePath) {
  if (!filePath) throw new Error('An exact allowlist JSON file is required.');
  const parsed = JSON.parse(await readFile(filePath, 'utf8'));
  return parseAllowlist(parsed);
}

export function parseCleanupConfiguration(environment, args = []) {
  if (environment.APP_ENV !== 'staging') {
    throw new Error('APP_ENV must be staging.');
  }
  const nonStagingDatabaseVariables = [
    'DATABASE_URL',
    'DIRECT_URL',
    'TEST_DATABASE_URL',
    'TEST_DIRECT_URL',
    'PRODUCTION_DATABASE_URL',
    'PRODUCTION_DIRECT_URL',
  ].filter((name) => typeof environment[name] === 'string' && environment[name].trim() !== '');
  if (nonStagingDatabaseVariables.length > 0) {
    throw new Error(
      `Cleanup rejects non-Staging database configuration (${nonStagingDatabaseVariables.join(', ')}).`,
    );
  }
  if (environment.STAGING_NEON_PROJECT_ID !== STAGING_PROJECT_ID) {
    throw new Error('STAGING_NEON_PROJECT_ID does not match the approved Staging project.');
  }
  if (environment.STAGING_NEON_BRANCH_ID !== STAGING_BRANCH_ID) {
    throw new Error('STAGING_NEON_BRANCH_ID does not match the approved Staging branch.');
  }
  if (!environment.STAGING_DATABASE_URL) {
    throw new Error('STAGING_DATABASE_URL is required.');
  }

  let url;
  try {
    url = new URL(environment.STAGING_DATABASE_URL);
  } catch {
    throw new Error('STAGING_DATABASE_URL must be a valid PostgreSQL URL.');
  }
  if (
    url.protocol !== 'postgres:' && url.protocol !== 'postgresql:'
  ) {
    throw new Error('STAGING_DATABASE_URL must use PostgreSQL.');
  }
  if (url.hostname !== STAGING_POOLED_HOSTNAME) {
    throw new Error('STAGING_DATABASE_URL does not target the approved Staging pooled endpoint.');
  }
  if (url.pathname !== `/${STAGING_DATABASE_NAME}`) {
    throw new Error('STAGING_DATABASE_URL does not target the approved Staging database neondb.');
  }
  if (!['require', 'verify-full'].includes(url.searchParams.get('sslmode'))) {
    throw new Error('STAGING_DATABASE_URL must require TLS verification.');
  }

  const execute = args.includes('--execute');
  const gcsPlan = args.includes('--gcs-plan');
  const allowlistIndex = args.indexOf('--allowlist');
  const allowlistFile = allowlistIndex >= 0 ? args[allowlistIndex + 1] : undefined;
  if (!allowlistFile) throw new Error('--allowlist is required.');
  if (gcsPlan && execute) {
    throw new Error('GCS planning and database execution are separate stages.');
  }

  if (execute) {
    if (args.includes('--dry-run')) {
      throw new Error('--dry-run cannot be combined with --execute.');
    }
    if (environment.FOLKTUK_STAGING_DEMO_CLEANUP_AUTHORIZED !== 'YES') {
      throw new Error('Explicit FOLKTUK_STAGING_DEMO_CLEANUP_AUTHORIZED=YES is required.');
    }
  }

  return {
    execute,
    gcsPlan,
    allowlistFile,
  };
}

export function verifyScopeSnapshot(snapshot, allowlist) {
  const exactFields = [
    ['users', snapshot.users, allowlist.userIds, 'user'],
    ['profiles', snapshot.profiles, allowlist.profileIds, 'profile'],
    ['posts', snapshot.posts, allowlist.postIds, 'post'],
    ['comments', snapshot.comments, allowlist.commentIds, 'comment'],
    ['communityMembers', snapshot.communityMembers, allowlist.communityMemberIds, 'community membership'],
    ['postLikes', snapshot.postLikes, allowlist.postLikeIds, 'post like'],
    ['postReactions', snapshot.postReactions, allowlist.postReactionIds, 'post reaction'],
    ['commentLikes', snapshot.commentLikes, allowlist.commentLikeIds, 'comment like'],
    ['mediaAssets', snapshot.mediaAssets, allowlist.mediaAssetIds, 'media asset'],
  ];

  for (const [field, rows, ids, label] of exactFields) {
    if (!Array.isArray(rows)) throw new Error(`Missing ${label} scope snapshot.`);
    const actualIds = rows.map((row) => row.id).sort();
    const expectedIds = [...ids].sort();
    if (JSON.stringify(actualIds) !== JSON.stringify(expectedIds)) {
      throw new Error(`Unexpected ${label} records; exact scope allowlist mismatch.`);
    }
  }

  if (snapshot.communities.length !== 1
    || snapshot.communities[0]?.id !== allowlist.communityId) {
    throw new Error('Unexpected community records; exact community allowlist mismatch.');
  }

  if (snapshot.activeLegalHoldCount !== 0) {
    throw new Error('Active legal hold rejected the cleanup scope.');
  }

  const targetUserSet = new Set(allowlist.userIds);
  if (snapshot.posts.some((post) => !targetUserSet.has(post.authorId))) {
    throw new Error('Unexpected external post author reference.');
  }
  if (snapshot.comments.some((comment) => !targetUserSet.has(comment.authorId))) {
    throw new Error('Unexpected external comment author reference.');
  }
  if (snapshot.communityMembers.some((member) => !targetUserSet.has(member.userId)
    || member.communityId !== allowlist.communityId)) {
    throw new Error('Unexpected external community membership reference.');
  }
  if (snapshot.postLikes.some((like) => !targetUserSet.has(like.userId))) {
    throw new Error('Unexpected external post-like reference.');
  }
  if (snapshot.postReactions.some((reaction) => !targetUserSet.has(reaction.userId))) {
    throw new Error('Unexpected external post-reaction reference.');
  }
  if (snapshot.commentLikes.some((like) => !targetUserSet.has(like.userId))) {
    throw new Error('Unexpected external comment-like reference.');
  }
  if (snapshot.mediaAssets.some((asset) => !targetUserSet.has(asset.ownerId))) {
    throw new Error('Unexpected external media-owner reference.');
  }
  if (snapshot.unexpectedPostCount > 0
    || snapshot.unexpectedCommentCount > 0
    || snapshot.unexpectedProfileCount > 0
    || snapshot.unexpectedCommunityMemberCount > 0
    || snapshot.unexpectedPostLikeCount > 0
    || snapshot.unexpectedPostReactionCount > 0
    || snapshot.unexpectedCommentLikeCount > 0
    || snapshot.unexpectedMediaAssetCount > 0
    || snapshot.unexpectedCommunityCount > 0
    || snapshot.unexpectedUserCount > 0) {
    throw new Error('Unexpected records exist outside the exact cleanup scope.');
  }

  return true;
}

export function aggregateScopeSnapshot(snapshot) {
  return {
    users: snapshot.users.length,
    profiles: snapshot.profiles.length,
    posts: snapshot.posts.length,
    comments: snapshot.comments.length,
    communities: snapshot.communities.length,
    communityMembers: snapshot.communityMembers.length,
    postLikes: snapshot.postLikes.length,
    postReactions: snapshot.postReactions.length,
    commentLikes: snapshot.commentLikes.length,
    mediaAssets: snapshot.mediaAssets.length,
  };
}

export function buildGcsCleanupPlan(manifest) {
  if (!manifest || typeof manifest !== 'object' || !Array.isArray(manifest.objects)) {
    throw new Error('GCS cleanup manifest must contain an objects array.');
  }
  if (manifest.objects.length === 0) return { objects: [], deletePerformed: false };

  const seen = new Set();
  const objects = manifest.objects.map((object) => {
    if (!object || typeof object !== 'object'
      || typeof object.bucket !== 'string'
      || typeof object.objectKey !== 'string'
      || typeof object.generation !== 'string'
      || typeof object.assetId !== 'string') {
      throw new Error('Every GCS manifest entry requires bucket, objectKey, generation and assetId.');
    }
    if (!object.bucket.endsWith('-media-quarantine')
      && !object.bucket.endsWith('-media-approved')) {
      throw new Error('GCS manifest bucket is outside the approved Staging media buckets.');
    }
    const identity = `${object.bucket}/${object.objectKey}/${object.generation}`;
    if (seen.has(identity)) throw new Error('GCS manifest contains duplicate object entries.');
    seen.add(identity);
    return {
      bucket: object.bucket,
      objectKey: object.objectKey,
      generation: object.generation,
      assetId: object.assetId,
    };
  });
  return { objects, deletePerformed: false };
}

const executedGcsPlans = new WeakSet();

export async function executeGcsCleanupPlan(plan, deleter, { execute = false } = {}) {
  if (!plan || plan.deletePerformed) {
    throw new Error('GCS cleanup requires a fresh unexecuted plan.');
  }
  if (!execute) return { deleted: 0, planned: plan.objects.length };
  if (executedGcsPlans.has(plan)) {
    throw new Error('This GCS cleanup plan has already been executed.');
  }
  if (typeof deleter !== 'function') {
    throw new Error('An exact GCS deleter is required for an authorized GCS cleanup stage.');
  }

  let deleted = 0;
  for (const object of plan.objects) {
    await deleter(object);
    deleted += 1;
  }
  executedGcsPlans.add(plan);
  return { deleted, planned: plan.objects.length };
}

export function verifyGcsEvidence(evidence, mediaAssets) {
  if (!evidence || typeof evidence !== 'object') {
    throw new Error('Separate GCS cleanup evidence is required.');
  }
  if (typeof evidence.authorizationRecord !== 'string' || evidence.authorizationRecord.length === 0) {
    throw new Error('GCS evidence must contain an authorizationRecord reference.');
  }
  if (!/^[a-f0-9]{64}$/i.test(evidence.manifestSha256 ?? '')) {
    throw new Error('GCS evidence must contain a SHA-256 manifest digest.');
  }
  if (!Array.isArray(evidence.objects)
    || evidence.objects.length !== mediaAssets.length
    || evidence.objectCount !== mediaAssets.length) {
    throw new Error('GCS evidence object count does not match scoped MediaAsset records.');
  }

  const evidenceByAsset = new Map(evidence.objects.map((object) => [object.assetId, object]));
  for (const asset of mediaAssets) {
    const object = evidenceByAsset.get(asset.id);
    if (!object
      || object.objectKey !== asset.objectKey
      || typeof object.generation !== 'string'
      || object.generation.length === 0) {
      throw new Error('GCS evidence does not exactly match scoped MediaAsset metadata.');
    }
  }
  return true;
}

export async function runDatabaseCleanup(prisma, allowlist, {
  dryRun = true,
  operationId,
  gcsEvidence,
} = {}) {
  if (typeof operationId !== 'string' || operationId.length === 0) {
    throw new Error('A unique operationId is required.');
  }
  if (dryRun !== true && dryRun !== false) {
    throw new Error('Dry-run mode must be explicit.');
  }

  return prisma.$transaction(async (tx) => {
    const dbRows = await tx.$queryRawUnsafe(
      'SELECT current_database() AS "databaseName", current_schema() AS "schemaName"',
    );
    const dbRow = dbRows[0];
    if (!dbRow || dbRow.databaseName !== STAGING_DATABASE_NAME) {
      throw new Error('Live database identity does not match approved Staging neondb.');
    }
    if (dbRow.schemaName !== 'public') {
      throw new Error('Live database schema is not public.');
    }

    const [
      users,
      profiles,
      posts,
      comments,
      communities,
      communityMembers,
      postLikes,
      postReactions,
      commentLikes,
      mediaTableRows,
    ] = await Promise.all([
      tx.user.findMany({ where: { id: { in: allowlist.userIds } }, select: { id: true } }),
      tx.profile.findMany({ where: { id: { in: allowlist.profileIds } }, select: { id: true, userId: true } }),
      tx.post.findMany({ where: { id: { in: allowlist.postIds } }, select: { id: true, authorId: true, communityId: true } }),
      tx.comment.findMany({ where: { id: { in: allowlist.commentIds } }, select: { id: true, authorId: true, postId: true } }),
      tx.community.findMany({ where: { id: allowlist.communityId }, select: { id: true, creatorId: true } }),
      tx.communityMember.findMany({ where: { id: { in: allowlist.communityMemberIds } }, select: { id: true, userId: true, communityId: true } }),
      tx.postLike.findMany({ where: { id: { in: allowlist.postLikeIds } }, select: { id: true, userId: true, postId: true } }),
      tx.postReaction.findMany({ where: { id: { in: allowlist.postReactionIds } }, select: { id: true, userId: true, postId: true } }),
      tx.commentLike.findMany({ where: { id: { in: allowlist.commentLikeIds } }, select: { id: true, userId: true, commentId: true } }),
      tx.$queryRawUnsafe(
        `SELECT to_regclass('"MediaAsset"') IS NOT NULL AS "exists"`,
      ),
    ]);

    let mediaAssets = [];
    if (mediaTableRows[0]?.exists === true) {
      mediaAssets = await tx.mediaAsset.findMany({
        where: { id: { in: allowlist.mediaAssetIds } },
        select: { id: true, ownerId: true, postId: true, communityId: true, profileId: true, objectKey: true },
      }, {
        maxWait: 10_000,
        timeout: 30_000,
      });
    }

    const [
      unexpectedUserCount,
      unexpectedProfileCount,
      unexpectedPostCount,
      unexpectedCommentCount,
      unexpectedCommunityCount,
      unexpectedCommunityMemberCount,
      unexpectedPostLikeCount,
      unexpectedPostReactionCount,
      unexpectedCommentLikeCount,
      unexpectedMediaAssetCount,
      activeLegalHoldCount,
    ] = await Promise.all([
      tx.user.count({ where: { id: { notIn: allowlist.userIds } } }),
      tx.profile.count({ where: { id: { notIn: allowlist.profileIds } } }),
      tx.post.count({ where: { id: { notIn: allowlist.postIds } } }),
      tx.comment.count({ where: { id: { notIn: allowlist.commentIds } } }),
      tx.community.count({ where: { id: { notIn: [allowlist.communityId] } } }),
      tx.communityMember.count({ where: { id: { notIn: allowlist.communityMemberIds } } }),
      tx.postLike.count({ where: { id: { notIn: allowlist.postLikeIds } } }),
      tx.postReaction.count({ where: { id: { notIn: allowlist.postReactionIds } } }),
      tx.commentLike.count({ where: { id: { notIn: allowlist.commentLikeIds } } }),
      mediaTableRows[0]?.exists === true
        ? tx.mediaAsset.count({ where: { id: { notIn: allowlist.mediaAssetIds } } })
        : Promise.resolve(0),
      tx.accountLegalHold.count({ where: { releasedAt: null } }),
    ]);

    const snapshot = {
      users,
      profiles,
      posts,
      comments,
      communities,
      communityMembers,
      postLikes,
      postReactions,
      commentLikes,
      mediaAssets,
      activeLegalHoldCount,
      unexpectedUserCount,
      unexpectedProfileCount,
      unexpectedPostCount,
      unexpectedCommentCount,
      unexpectedCommunityCount,
      unexpectedCommunityMemberCount,
      unexpectedPostLikeCount,
      unexpectedPostReactionCount,
      unexpectedCommentLikeCount,
      unexpectedMediaAssetCount,
    };

    const before = aggregateScopeSnapshot(snapshot);
    if (Object.values(before).every((count) => count === 0)) {
      return {
        operationId,
        mode: dryRun ? 'dry-run' : 'execute',
        status: 'already-completed',
        before,
        after: before,
        auditWritten: false,
      };
    }

    verifyScopeSnapshot(snapshot, allowlist);

    if (mediaAssets.length > 0) {
      verifyGcsEvidence(gcsEvidence, mediaAssets);
    }

    if (dryRun) {
      return {
        operationId,
        mode: 'dry-run',
        status: 'planned',
        before,
        after: { ...before },
        auditWritten: false,
      };
    }

    await tx.accountLifecycleAuditEvent.create({
      data: {
        subjectUserId: null,
        actorUserId: null,
        eventType: 'staging_demo_cleanup_database_started',
        outcome: 'success',
        reason: operationId,
      },
    });

    await tx.commentLike.deleteMany({ where: { id: { in: allowlist.commentLikeIds } } });
    await tx.postReaction.deleteMany({ where: { id: { in: allowlist.postReactionIds } } });
    await tx.postLike.deleteMany({ where: { id: { in: allowlist.postLikeIds } } });
    await tx.comment.deleteMany({ where: { id: { in: allowlist.commentIds } } });
    await tx.post.deleteMany({ where: { id: { in: allowlist.postIds } } });
    await tx.communityMember.deleteMany({ where: { id: { in: allowlist.communityMemberIds } } });

    if (mediaAssets.length > 0) {
      await tx.mediaAsset.deleteMany({ where: { id: { in: allowlist.mediaAssetIds } } });
    }
    await tx.community.deleteMany({ where: { id: allowlist.communityId } });
    await tx.profile.deleteMany({ where: { id: { in: allowlist.profileIds } } });
    await tx.user.deleteMany({ where: { id: { in: allowlist.userIds } } });

    await tx.accountLifecycleAuditEvent.create({
      data: {
        subjectUserId: null,
        actorUserId: null,
        eventType: 'staging_demo_cleanup_database_completed',
        outcome: 'success',
        reason: operationId,
      },
    });

    const after = {
      users: await tx.user.count({ where: { id: { in: allowlist.userIds } } }),
      profiles: await tx.profile.count({ where: { id: { in: allowlist.profileIds } } }),
      posts: await tx.post.count({ where: { id: { in: allowlist.postIds } } }),
      comments: await tx.comment.count({ where: { id: { in: allowlist.commentIds } } }),
      communities: await tx.community.count({ where: { id: allowlist.communityId } }),
      communityMembers: await tx.communityMember.count({ where: { id: { in: allowlist.communityMemberIds } } }),
      postLikes: await tx.postLike.count({ where: { id: { in: allowlist.postLikeIds } } }),
      postReactions: await tx.postReaction.count({ where: { id: { in: allowlist.postReactionIds } } }),
      commentLikes: await tx.commentLike.count({ where: { id: { in: allowlist.commentLikeIds } } }),
      mediaAssets: mediaAssets.length > 0
        ? await tx.mediaAsset.count({ where: { id: { in: allowlist.mediaAssetIds } } })
        : 0,
    };

    if (Object.values(after).some((count) => count !== 0)) {
      throw new Error('Post-cleanup verification failed; transaction will roll back.');
    }

    return {
      operationId,
      mode: 'execute',
      status: 'completed',
      before,
      after,
      auditWritten: true,
    };
  });
}

export async function runRawDatabaseCleanup(pool, allowlist, {
  dryRun = true,
  operationId,
  gcsEvidence,
} = {}) {
  if (typeof operationId !== 'string' || operationId.length === 0) {
    throw new Error('A unique operationId is required.');
  }
  if (dryRun !== true && dryRun !== false) {
    throw new Error('Dry-run mode must be explicit.');
  }

  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    await client.query("SET LOCAL statement_timeout = '30000ms'");

    const identity = await client.query(
      'SELECT current_database() AS "databaseName", current_schema() AS "schemaName"',
    );
    const identityRow = identity.rows[0];
    if (!identityRow
      || identityRow.databaseName !== STAGING_DATABASE_NAME
      || identityRow.schemaName !== 'public') {
      throw new Error('Live database identity does not match approved Staging neondb/public.');
    }

    const counts = await client.query(`
      SELECT
        (SELECT count(*)::int FROM "User") AS "userCount",
        (SELECT count(*)::int FROM "Profile") AS "profileCount",
        (SELECT count(*)::int FROM "Post") AS "postCount",
        (SELECT count(*)::int FROM "Comment") AS "commentCount",
        (SELECT count(*)::int FROM "Community") AS "communityCount",
        (SELECT count(*)::int FROM "CommunityMember") AS "communityMemberCount",
        (SELECT count(*)::int FROM "PostLike") AS "postLikeCount",
        (SELECT count(*)::int FROM "PostReaction") AS "postReactionCount",
        (SELECT count(*)::int FROM "CommentLike") AS "commentLikeCount",
        (SELECT count(*)::int FROM "AccountLegalHold" WHERE "releasedAt" IS NULL) AS "activeLegalHoldCount"
    `);
    const activeLegalHoldCount = counts.rows[0].activeLegalHoldCount;

    const users = await client.query('SELECT "id" FROM "User" WHERE "id" = ANY($1::text[]) ORDER BY "id"', [allowlist.userIds]);
    const profiles = await client.query('SELECT "id", "userId" FROM "Profile" WHERE "id" = ANY($1::text[]) ORDER BY "id"', [allowlist.profileIds]);
    const posts = await client.query('SELECT "id", "authorId", "communityId" FROM "Post" WHERE "id" = ANY($1::text[]) ORDER BY "id"', [allowlist.postIds]);
    const comments = await client.query('SELECT "id", "authorId", "postId" FROM "Comment" WHERE "id" = ANY($1::text[]) ORDER BY "id"', [allowlist.commentIds]);
    const communities = await client.query('SELECT "id", "creatorId" FROM "Community" WHERE "id" = $1', [allowlist.communityId]);
    const communityMembers = await client.query('SELECT "id", "userId", "communityId" FROM "CommunityMember" WHERE "id" = ANY($1::text[]) ORDER BY "id"', [allowlist.communityMemberIds]);
    const postLikes = await client.query('SELECT "id", "userId", "postId" FROM "PostLike" WHERE "id" = ANY($1::text[]) ORDER BY "id"', [allowlist.postLikeIds]);
    const postReactions = await client.query('SELECT "id", "userId", "postId", "type" FROM "PostReaction" WHERE "id" = ANY($1::text[]) ORDER BY "id"', [allowlist.postReactionIds]);
    const commentLikes = await client.query('SELECT "id", "userId", "commentId" FROM "CommentLike" WHERE "id" = ANY($1::text[]) ORDER BY "id"', [allowlist.commentLikeIds]);
    const mediaTable = await client.query(`SELECT to_regclass('"MediaAsset"') IS NOT NULL AS "exists"`);

    let mediaAssets = [];
    if (mediaTable.rows[0].exists) {
      const media = await client.query(
        'SELECT "id", "ownerId", "profileId", "postId", "communityId", "objectKey" FROM "MediaAsset" WHERE "id" = ANY($1::text[]) ORDER BY "id"',
        [allowlist.mediaAssetIds],
      );
      mediaAssets = media.rows;
    }

    const unexpectedUserCount = (await client.query('SELECT count(*)::int AS "count" FROM "User" WHERE "id" <> ALL($1::text[])', [allowlist.userIds])).rows[0].count;
    const unexpectedProfileCount = (await client.query('SELECT count(*)::int AS "count" FROM "Profile" WHERE "id" <> ALL($1::text[])', [allowlist.profileIds])).rows[0].count;
    const unexpectedPostCount = (await client.query('SELECT count(*)::int AS "count" FROM "Post" WHERE "id" <> ALL($1::text[])', [allowlist.postIds])).rows[0].count;
    const unexpectedCommentCount = (await client.query('SELECT count(*)::int AS "count" FROM "Comment" WHERE "id" <> ALL($1::text[])', [allowlist.commentIds])).rows[0].count;
    const unexpectedCommunityCount = (await client.query('SELECT count(*)::int AS "count" FROM "Community" WHERE "id" <> $1', [allowlist.communityId])).rows[0].count;
    const unexpectedCommunityMemberCount = (await client.query('SELECT count(*)::int AS "count" FROM "CommunityMember" WHERE "id" <> ALL($1::text[])', [allowlist.communityMemberIds])).rows[0].count;
    const unexpectedPostLikeCount = (await client.query('SELECT count(*)::int AS "count" FROM "PostLike" WHERE "id" <> ALL($1::text[])', [allowlist.postLikeIds])).rows[0].count;
    const unexpectedPostReactionCount = (await client.query('SELECT count(*)::int AS "count" FROM "PostReaction" WHERE "id" <> ALL($1::text[])', [allowlist.postReactionIds])).rows[0].count;
    const unexpectedCommentLikeCount = (await client.query('SELECT count(*)::int AS "count" FROM "CommentLike" WHERE "id" <> ALL($1::text[])', [allowlist.commentLikeIds])).rows[0].count;
    const unexpectedMediaAssetCount = mediaTable.rows[0].exists
      ? (await client.query('SELECT count(*)::int AS "count" FROM "MediaAsset" WHERE "id" <> ALL($1::text[])', [allowlist.mediaAssetIds])).rows[0].count
      : 0;

    const snapshot = {
      users: users.rows,
      profiles: profiles.rows,
      posts: posts.rows,
      comments: comments.rows,
      communities: communities.rows,
      communityMembers: communityMembers.rows,
      postLikes: postLikes.rows,
      postReactions: postReactions.rows,
      commentLikes: commentLikes.rows,
      mediaAssets,
      activeLegalHoldCount,
      unexpectedUserCount,
      unexpectedProfileCount,
      unexpectedPostCount,
      unexpectedCommentCount,
      unexpectedCommunityCount,
      unexpectedCommunityMemberCount,
      unexpectedPostLikeCount,
      unexpectedPostReactionCount,
      unexpectedCommentLikeCount,
      unexpectedMediaAssetCount,
    };

    const before = aggregateScopeSnapshot(snapshot);
    if (Object.values(before).every((count) => count === 0)) {
      await client.query('ROLLBACK');
      return {
        operationId,
        mode: dryRun ? 'dry-run' : 'execute',
        status: 'already-completed',
        before,
        after: before,
        auditWritten: false,
      };
    }

    verifyScopeSnapshot(snapshot, allowlist);

    if (mediaAssets.length > 0) {
      verifyGcsEvidence(gcsEvidence, mediaAssets);
    }

    if (dryRun) {
      await client.query('ROLLBACK');
      return {
        operationId,
        mode: 'dry-run',
        status: 'planned',
        before,
        after: { ...before },
        auditWritten: false,
      };
    }

    await client.query(
      `INSERT INTO "AccountLifecycleAuditEvent"
       ("id","subjectUserId","actorUserId","eventType","outcome","reason","createdAt")
       VALUES ($1,NULL,NULL,'staging_demo_cleanup_database_started','success',$2,CURRENT_TIMESTAMP)`,
      [`${operationId}-started`, operationId],
    );

    await client.query('DELETE FROM "CommentLike" WHERE "id" = ANY($1::text[])', [allowlist.commentLikeIds]);
    await client.query('DELETE FROM "PostReaction" WHERE "id" = ANY($1::text[])', [allowlist.postReactionIds]);
    await client.query('DELETE FROM "PostLike" WHERE "id" = ANY($1::text[])', [allowlist.postLikeIds]);
    await client.query('DELETE FROM "Comment" WHERE "id" = ANY($1::text[])', [allowlist.commentIds]);
    await client.query('DELETE FROM "Post" WHERE "id" = ANY($1::text[])', [allowlist.postIds]);
    await client.query('DELETE FROM "CommunityMember" WHERE "id" = ANY($1::text[])', [allowlist.communityMemberIds]);
    if (mediaTable.rows[0].exists) {
      await client.query('DELETE FROM "MediaAsset" WHERE "id" = ANY($1::text[])', [allowlist.mediaAssetIds]);
    }
    await client.query('DELETE FROM "Community" WHERE "id" = $1', [allowlist.communityId]);
    await client.query('DELETE FROM "Profile" WHERE "id" = ANY($1::text[])', [allowlist.profileIds]);
    await client.query('DELETE FROM "User" WHERE "id" = ANY($1::text[])', [allowlist.userIds]);

    await client.query(
      `INSERT INTO "AccountLifecycleAuditEvent"
       ("id","subjectUserId","actorUserId","eventType","outcome","reason","createdAt")
       VALUES ($1,NULL,NULL,'staging_demo_cleanup_database_completed','success',$2,CURRENT_TIMESTAMP)`,
      [`${operationId}-completed`, operationId],
    );

    const after = await client.query(`
      SELECT
        (SELECT count(*)::int FROM "User" WHERE "id" = ANY($1::text[])) AS "users",
        (SELECT count(*)::int FROM "Profile" WHERE "id" = ANY($2::text[])) AS "profiles",
        (SELECT count(*)::int FROM "Post" WHERE "id" = ANY($3::text[])) AS "posts",
        (SELECT count(*)::int FROM "Comment" WHERE "id" = ANY($4::text[])) AS "comments",
        (SELECT count(*)::int FROM "Community" WHERE "id" = $5) AS "communities",
        (SELECT count(*)::int FROM "CommunityMember" WHERE "id" = ANY($6::text[])) AS "communityMembers",
        (SELECT count(*)::int FROM "PostLike" WHERE "id" = ANY($7::text[])) AS "postLikes",
        (SELECT count(*)::int FROM "PostReaction" WHERE "id" = ANY($8::text[])) AS "postReactions",
        (SELECT count(*)::int FROM "CommentLike" WHERE "id" = ANY($9::text[])) AS "commentLikes",
        0 AS "mediaAssets"
    `, [
      allowlist.userIds,
      allowlist.profileIds,
      allowlist.postIds,
      allowlist.commentIds,
      allowlist.communityId,
      allowlist.communityMemberIds,
      allowlist.postLikeIds,
      allowlist.postReactionIds,
      allowlist.commentLikeIds,
    ]);
    const afterCounts = after.rows[0];
    if (Object.values(afterCounts).some((count) => count !== 0)) {
      throw new Error('Post-cleanup verification failed; transaction will roll back.');
    }

    await client.query('COMMIT');
    return {
      operationId,
      mode: 'execute',
      status: 'completed',
      before,
      after: afterCounts,
      auditWritten: true,
    };
  } catch (error) {
    await client.query('ROLLBACK').catch(() => undefined);
    throw error;
  } finally {
    client.release();
  }
}

async function main() {
  const args = process.argv.slice(2);
  const configuration = parseCleanupConfiguration(process.env, args);
  const allowlist = await readAllowlist(configuration.allowlistFile);

  if (configuration.gcsPlan) {
    const manifestPathIndex = args.indexOf('--gcs-manifest');
    const manifestPath = manifestPathIndex >= 0 ? args[manifestPathIndex + 1] : undefined;
    if (!manifestPath) throw new Error('--gcs-manifest is required with --gcs-plan.');
    const manifest = JSON.parse(await readFile(manifestPath, 'utf8'));
    const plan = buildGcsCleanupPlan(manifest);
    process.stdout.write(`${JSON.stringify(plan, null, 2)}\n`);
    return;
  }

  let gcsEvidence;
  if (allowlist.mediaAssetIds.length > 0) {
    const evidenceIndex = args.indexOf('--gcs-evidence');
    const evidencePath = evidenceIndex >= 0 ? args[evidenceIndex + 1] : undefined;
    if (!evidencePath) {
      throw new Error('--gcs-evidence is required when the allowlist contains MediaAsset IDs.');
    }
    gcsEvidence = JSON.parse(await readFile(evidencePath, 'utf8'));
  }

  const pg = await import('pg');
  const connectionUrl = new URL(process.env.STAGING_DATABASE_URL);
  connectionUrl.searchParams.set('sslmode', 'verify-full');
  const pool = new pg.Pool({
    connectionString: connectionUrl.toString(),
    connectionTimeoutMillis: 15_000,
    statement_timeout: 30_000,
  });

  try {
    const operationId = `staging-demo-cleanup-${Date.now()}`;
    const result = await runRawDatabaseCleanup(pool, allowlist, {
      dryRun: !configuration.execute,
      operationId,
      gcsEvidence,
    });
    process.stdout.write(`${JSON.stringify(result, null, 2)}\n`);
  } finally {
    await pool.end();
  }
}

if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
  main().catch((error) => {
    process.stderr.write(`${error instanceof Error ? error.message : 'Cleanup tool failed.'}\n`);
    process.exitCode = 1;
  });
}
