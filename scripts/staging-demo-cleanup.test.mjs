import assert from 'node:assert/strict';
import test from 'node:test';
import {
  aggregateScopeSnapshot,
  buildGcsCleanupPlan,
  executeGcsCleanupPlan,
  parseAllowlist,
  parseCleanupConfiguration,
  runDatabaseCleanup,
  verifyGcsEvidence,
  verifyScopeSnapshot,
} from './staging-demo-cleanup.mjs';

const allowlist = parseAllowlist({
  authorizationRecord: 'OWNER_CLEANUP_GATE',
  userIds: ['u1', 'u2', 'u3'],
  profileIds: ['p1', 'p2', 'p3'],
  postIds: ['post1', 'post2', 'post3', 'post4'],
  commentIds: ['comment1', 'comment2', 'comment3'],
  communityId: 'community1',
  communityMemberIds: ['member1'],
  postLikeIds: ['like1', 'like2', 'like3'],
  postReactionIds: [],
  commentLikeIds: [],
  mediaAssetIds: ['media1'],
});

function fixture(overrides = {}) {
  const snapshot = {
    users: [{ id: 'u1' }, { id: 'u2' }, { id: 'u3' }],
    profiles: [
      { id: 'p1', userId: 'u1' },
      { id: 'p2', userId: 'u2' },
      { id: 'p3', userId: 'u3' },
    ],
    posts: [
      { id: 'post1', authorId: 'u1' },
      { id: 'post2', authorId: 'u2' },
      { id: 'post3', authorId: 'u3' },
      { id: 'post4', authorId: 'u1' },
    ],
    comments: [
      { id: 'comment1', authorId: 'u1' },
      { id: 'comment2', authorId: 'u2' },
      { id: 'comment3', authorId: 'u3' },
    ],
    communities: [{ id: 'community1', creatorId: 'u1' }],
    communityMembers: [{ id: 'member1', userId: 'u1', communityId: 'community1' }],
    postLikes: [
      { id: 'like1', userId: 'u2', postId: 'post1' },
      { id: 'like2', userId: 'u3', postId: 'post2' },
      { id: 'like3', userId: 'u1', postId: 'post3' },
    ],
    postReactions: [],
    commentLikes: [],
    mediaAssets: [{ id: 'media1', ownerId: 'u1', postId: null, communityId: null, profileId: 'p1', objectKey: 'approved/profile/u1/media1/avatar' }],
    activeLegalHoldCount: 0,
    unexpectedUserCount: 0,
    unexpectedProfileCount: 0,
    unexpectedPostCount: 0,
    unexpectedCommentCount: 0,
    unexpectedCommunityCount: 0,
    unexpectedCommunityMemberCount: 0,
    unexpectedPostLikeCount: 0,
    unexpectedPostReactionCount: 0,
    unexpectedCommentLikeCount: 0,
    unexpectedMediaAssetCount: 0,
    ...overrides,
  };
  return snapshot;
}

test('dry-run planning accepts the exact disposable three-user fixture', () => {
  const snapshot = fixture();
  assert.equal(verifyScopeSnapshot(snapshot, allowlist), true);
  assert.deepEqual(aggregateScopeSnapshot(snapshot), {
    users: 3,
    profiles: 3,
    posts: 4,
    comments: 3,
    communities: 1,
    communityMembers: 1,
    postLikes: 3,
    postReactions: 0,
    commentLikes: 0,
    mediaAssets: 1,
  });
});

test('rejects production and unknown environments and does not permit hidden execute flags', () => {
  assert.throws(
    () => parseCleanupConfiguration({ APP_ENV: 'production' }, ['--allowlist', 'scope.json']),
    /APP_ENV must be staging/,
  );
  assert.throws(
    () => parseCleanupConfiguration({
      APP_ENV: 'staging',
      STAGING_NEON_PROJECT_ID: 'divine-sun-22909949',
      STAGING_NEON_BRANCH_ID: 'br-gentle-heart-zaxgxkkr',
      STAGING_DATABASE_URL: 'postgresql://user:pass@ep-autumn-dew-zat0182t-pooler.c-2.eu-west-2.aws.neon.tech/neondb?sslmode=verify-full',
    }, ['--allowlist', 'scope.json', '--execute']),
    /FOLKTUK_STAGING_DEMO_CLEANUP_AUTHORIZED=YES/,
  );
});

test('rejects incomplete allowlists and broad non-ID scope', () => {
  assert.throws(() => parseAllowlist({ authorizationRecord: 'record', userIds: ['u1'] }), /Allowlist profileIds/);
  assert.throws(
    () => parseAllowlist({
      authorizationRecord: 'record',
      userIds: ['u1', 'u2', 'u3'],
      profileIds: ['p1', 'p2', 'p3'],
      postIds: ['post1', 'post2', 'post3', 'post4'],
      commentIds: ['comment1', 'comment2', 'comment3'],
      communityId: 'community1',
      communityMemberIds: ['member1'],
      postLikeIds: ['like1', 'like2', 'like3'],
      displayName: 'Demo',
    }),
    /unsupported fields|exact record IDs/,
  );
});

test('unexpected external reference and incomplete exact scope are rejected', () => {
  assert.throws(
    () => verifyScopeSnapshot(fixture({
      unexpectedPostCount: 1,
    }), allowlist),
    /Unexpected records exist outside/,
  );
  assert.throws(
    () => verifyScopeSnapshot(fixture({
      posts: [
        { id: 'post1', authorId: 'u1' },
        { id: 'post2', authorId: 'u2' },
        { id: 'post3', authorId: 'u3' },
        { id: 'post4', authorId: 'external-user' },
      ],
    }), allowlist),
    /Unexpected external post author reference/,
  );
});

test('active legal hold rejects cleanup', () => {
  assert.throws(
    () => verifyScopeSnapshot(fixture({ activeLegalHoldCount: 1 }), allowlist),
    /Active legal hold/,
  );
});

function createFakePrisma(snapshotMode = 'complete') {
  const deleted = [];
  const emptyRows = [];
  const tx = {
    $queryRawUnsafe: async (query) => {
      if (query.includes('current_database')) {
        return [{ databaseName: 'neondb', schemaName: 'public' }];
      }
      return [{ exists: false }];
    },
    user: {
      findMany: async () => snapshotMode === 'complete'
        ? [{ id: 'u1' }, { id: 'u2' }, { id: 'u3' }]
        : emptyRows,
      count: async () => snapshotMode === 'complete' ? 3 : 0,
      deleteMany: async () => deleted.push('users'),
    },
    profile: {
      findMany: async () => snapshotMode === 'complete'
        ? [{ id: 'p1', userId: 'u1' }, { id: 'p2', userId: 'u2' }, { id: 'p3', userId: 'u3' }]
        : emptyRows,
      count: async () => snapshotMode === 'complete' ? 3 : 0,
      deleteMany: async () => deleted.push('profiles'),
    },
    post: {
      findMany: async () => snapshotMode === 'complete'
        ? [{ id: 'post1', authorId: 'u1' }, { id: 'post2', authorId: 'u2' }, { id: 'post3', authorId: 'u3' }, { id: 'post4', authorId: 'u1' }]
        : emptyRows,
      count: async () => snapshotMode === 'complete' ? 4 : 0,
      deleteMany: async () => deleted.push('posts'),
    },
    comment: {
      findMany: async () => snapshotMode === 'complete'
        ? [{ id: 'comment1', authorId: 'u1' }, { id: 'comment2', authorId: 'u2' }, { id: 'comment3', authorId: 'u3' }]
        : emptyRows,
      count: async () => snapshotMode === 'complete' ? 3 : 0,
      deleteMany: async () => deleted.push('comments'),
    },
    community: {
      findMany: async () => snapshotMode === 'complete'
        ? [{ id: 'community1', creatorId: 'u1' }]
        : emptyRows,
      count: async () => snapshotMode === 'complete' ? 1 : 0,
      deleteMany: async () => deleted.push('communities'),
    },
    communityMember: {
      findMany: async () => snapshotMode === 'complete'
        ? [{ id: 'member1', userId: 'u1', communityId: 'community1' }]
        : emptyRows,
      count: async () => snapshotMode === 'complete' ? 1 : 0,
      deleteMany: async () => deleted.push('communityMembers'),
    },
    postLike: {
      findMany: async () => snapshotMode === 'complete'
        ? [{ id: 'like1', userId: 'u2', postId: 'post1' }, { id: 'like2', userId: 'u3', postId: 'post2' }, { id: 'like3', userId: 'u1', postId: 'post3' }]
        : emptyRows,
      count: async () => snapshotMode === 'complete' ? 3 : 0,
      deleteMany: async () => deleted.push('postLikes'),
    },
    postReaction: {
      findMany: async () => emptyRows,
      count: async () => 0,
      deleteMany: async () => deleted.push('postReactions'),
    },
    commentLike: {
      findMany: async () => emptyRows,
      count: async () => 0,
      deleteMany: async () => deleted.push('commentLikes'),
    },
    accountLegalHold: {
      count: async () => snapshotMode === 'legalHold' ? 1 : 0,
    },
    accountLifecycleAuditEvent: {
      create: async () => ({ id: 'audit1' }),
    },
  };
  return {
    deleted,
    prisma: {
      $transaction: async (callback) => callback(tx),
    },
  };
}

test('repeat execution returns already-completed and performs no writes', async () => {
  const repeatAllowlist = parseAllowlist({
    authorizationRecord: 'OWNER_CLEANUP_GATE',
    userIds: ['u1', 'u2', 'u3'],
    profileIds: ['p1', 'p2', 'p3'],
    postIds: ['post1', 'post2', 'post3', 'post4'],
    commentIds: ['comment1', 'comment2', 'comment3'],
    communityId: 'community1',
    communityMemberIds: ['member1'],
    postLikeIds: ['like1', 'like2', 'like3'],
  });
  const { prisma, deleted } = createFakePrisma('repeat');
  const result = await runDatabaseCleanup(prisma, repeatAllowlist, {
    dryRun: false,
    operationId: 'repeat-1',
  });
  assert.equal(result.status, 'already-completed');
  assert.deepEqual(deleted, []);
});

test('unexpected relationship aborts before any delete and preserves transactional rollback', async () => {
  const repeatAllowlist = parseAllowlist({
    authorizationRecord: 'OWNER_CLEANUP_GATE',
    userIds: ['u1', 'u2', 'u3'],
    profileIds: ['p1', 'p2', 'p3'],
    postIds: ['post1', 'post2', 'post3', 'post4'],
    commentIds: ['comment1', 'comment2', 'comment3'],
    communityId: 'community1',
    communityMemberIds: ['member1'],
    postLikeIds: ['like1', 'like2', 'like3'],
  });
  const deleted = [];
  const tx = {
    $queryRawUnsafe: async (query) => query.includes('current_database')
      ? [{ databaseName: 'neondb', schemaName: 'public' }]
      : [{ exists: false }],
    user: {
      findMany: async () => [{ id: 'u1' }, { id: 'u2' }, { id: 'u3' }],
      count: async () => 0,
      deleteMany: async () => deleted.push('users'),
    },
    profile: {
      findMany: async () => [{ id: 'p1', userId: 'u1' }, { id: 'p2', userId: 'u2' }, { id: 'p3', userId: 'u3' }],
      count: async () => 0,
      deleteMany: async () => deleted.push('profiles'),
    },
    post: {
      findMany: async () => [{ id: 'post1', authorId: 'u1' }, { id: 'post2', authorId: 'u2' }, { id: 'post3', authorId: 'u3' }, { id: 'post4', authorId: 'u1' }],
      count: async (args) => args.where.id.notIn ? 1 : 4,
      deleteMany: async () => deleted.push('posts'),
    },
    comment: {
      findMany: async () => [{ id: 'comment1', authorId: 'u1' }, { id: 'comment2', authorId: 'u2' }, { id: 'comment3', authorId: 'u3' }],
      count: async () => 0,
      deleteMany: async () => deleted.push('comments'),
    },
    community: {
      findMany: async () => [{ id: 'community1', creatorId: 'u1' }],
      count: async () => 0,
      deleteMany: async () => deleted.push('communities'),
    },
    communityMember: {
      findMany: async () => [{ id: 'member1', userId: 'u1', communityId: 'community1' }],
      count: async () => 0,
      deleteMany: async () => deleted.push('communityMembers'),
    },
    postLike: {
      findMany: async () => [{ id: 'like1', userId: 'u2' }, { id: 'like2', userId: 'u3' }, { id: 'like3', userId: 'u1' }],
      count: async () => 0,
      deleteMany: async () => deleted.push('postLikes'),
    },
    postReaction: {
      findMany: async () => [],
      count: async () => 0,
      deleteMany: async () => deleted.push('postReactions'),
    },
    commentLike: {
      findMany: async () => [],
      count: async () => 0,
      deleteMany: async () => deleted.push('commentLikes'),
    },
    accountLegalHold: {
      count: async () => 0,
    },
  };
  const prisma = {
    $transaction: async (callback) => callback(tx),
  };

  await assert.rejects(
    () => runDatabaseCleanup(prisma, repeatAllowlist, {
      dryRun: false,
      operationId: 'rollback-1',
    }),
    /Unexpected records exist outside/,
  );
  assert.deepEqual(deleted, []);
});

test('repeat planning reports already complete when all scoped rows are absent', () => {
  const empty = {
    users: [],
    profiles: [],
    posts: [],
    comments: [],
    communities: [],
    communityMembers: [],
    postLikes: [],
    postReactions: [],
    commentLikes: [],
    mediaAssets: [],
  };
  assert.deepEqual(aggregateScopeSnapshot(empty), {
    users: 0,
    profiles: 0,
    posts: 0,
    comments: 0,
    communities: 0,
    communityMembers: 0,
    postLikes: 0,
    postReactions: 0,
    commentLikes: 0,
    mediaAssets: 0,
  });
});

test('GCS cleanup is a separate bounded plan and requires explicit execution', async () => {
  const plan = buildGcsCleanupPlan({
    objects: [{
      bucket: 'folktuk-staging-media-approved',
      objectKey: 'approved/profile/u1/media1/avatar',
      generation: '123',
      assetId: 'media1',
    }],
  });
  assert.equal(plan.deletePerformed, false);
  assert.deepEqual(await executeGcsCleanupPlan(plan, () => {
    throw new Error('must not run');
  }), { deleted: 0, planned: 1 });

  const deleted = [];
  const result = await executeGcsCleanupPlan(plan, async (object) => deleted.push(object), { execute: true });
  assert.equal(result.deleted, 1);
  assert.equal(deleted.length, 1);
});

test('GCS planning rejects duplicate exact object entries and wrong buckets', () => {
  assert.throws(
    () => buildGcsCleanupPlan({
      objects: [
        { bucket: 'folktuk-staging-media-approved', objectKey: 'approved/a', generation: '1', assetId: 'a' },
        { bucket: 'folktuk-staging-media-approved', objectKey: 'approved/a', generation: '1', assetId: 'a' },
      ],
    }),
    /duplicate object entries/,
  );
  assert.throws(
    () => buildGcsCleanupPlan({
      objects: [{ bucket: 'another-bucket', objectKey: 'a', generation: '1', assetId: 'a' }],
    }),
    /outside the approved Staging media buckets/,
  );
});

test('GCS evidence must exactly match MediaAsset metadata', () => {
  const mediaAssets = [{
    id: 'media1',
    ownerId: 'u1',
    objectKey: 'approved/profile/u1/media1/avatar',
  }];
  assert.equal(verifyGcsEvidence({
    authorizationRecord: 'OWNER_GCS_GATE',
    manifestSha256: 'a'.repeat(64),
    objectCount: 1,
    objects: [{
      assetId: 'media1',
      objectKey: 'approved/profile/u1/media1/avatar',
      generation: '123',
      bucket: 'folktuk-staging-media-approved',
    }],
  }, mediaAssets), true);

  assert.throws(
    () => verifyGcsEvidence({
      authorizationRecord: 'OWNER_GCS_GATE',
      manifestSha256: 'a'.repeat(64),
      objectCount: 1,
      objects: [{
        assetId: 'media1',
        objectKey: 'different-key',
        generation: '123',
        bucket: 'folktuk-staging-media-approved',
      }],
    }, mediaAssets),
    /does not exactly match/,
  );
});

test('a GCS plan cannot be executed twice through the same process', async () => {
  const plan = buildGcsCleanupPlan({
    objects: [{
      bucket: 'folktuk-staging-media-approved',
      objectKey: 'approved/a',
      generation: '1',
      assetId: 'a',
    }],
  });
  await executeGcsCleanupPlan(plan, async () => {}, { execute: true });
  await assert.rejects(
    () => executeGcsCleanupPlan(plan, async () => {}, { execute: true }),
    /already been executed/,
  );
});
