const { createHmac, hkdfSync, randomBytes, randomUUID, scrypt } = require('node:crypto');
const { promisify } = require('node:util');
const { PrismaClient } = require('@prisma/client');
const { PrismaPg } = require('@prisma/adapter-pg');
const { Pool } = require('pg');
const { assertApprovedTestTarget } = require('./live-e2e-target.cjs');

const scryptAsync = promisify(scrypt);
const REQUIRED_POLICIES = [
  { policyId: 'terms-of-use', version: '1.0' },
  { policyId: 'privacy-policy', version: '1.0' },
];

function createPrisma(testDatabaseUrl) {
  const connectionUrl = new URL(testDatabaseUrl);
  connectionUrl.searchParams.set('sslmode', 'verify-full');
  const pool = new Pool({
    connectionString: connectionUrl.toString(),
    connectionTimeoutMillis: 15_000,
    keepAlive: true,
  });
  return new PrismaClient({
    adapter: new PrismaPg(pool, { disposeExternalPool: true }),
  });
}

async function hashPassword(password) {
  const salt = randomBytes(16).toString('hex');
  const derivedKey = await scryptAsync(password, salt, 64);
  return `${salt}:${derivedKey.toString('hex')}`;
}

function rateLimitHash(jwtSecret, value) {
  const key = Buffer.from(hkdfSync(
    'sha256',
    jwtSecret,
    'folktuk-auth-key-derivation-v1',
    'folktuk:rate-limit',
    32,
  ));
  return createHmac('sha256', key).update(value).digest('hex');
}

async function deleteFixtures(prisma, fixtureIds, rateLimitKeys = []) {
  const sessionIds = [];
  await prisma.$transaction(async (transaction) => {
    if (fixtureIds.length > 0) {
      const sessions = await transaction.authSession.findMany({
        where: { userId: { in: fixtureIds } },
        select: { id: true },
      });
      sessionIds.push(...sessions.map(({ id }) => id));
      await transaction.authAuditEvent.deleteMany({
        where: { userId: { in: fixtureIds } },
      });
      await transaction.user.deleteMany({
        where: { id: { in: fixtureIds } },
      });
    }
    if (rateLimitKeys.length > 0) {
      await transaction.verificationRateLimit.deleteMany({
        where: { OR: rateLimitKeys },
      });
    }
  });

  const [
    remainingUsers,
    remainingProfiles,
    remainingPolicies,
    remainingSessions,
    remainingRefreshTokens,
    remainingAuditEvents,
    remainingRateLimits,
  ] = await Promise.all([
    prisma.user.count({ where: { id: { in: fixtureIds } } }),
    prisma.profile.count({ where: { userId: { in: fixtureIds } } }),
    prisma.policyAcceptance.count({ where: { userId: { in: fixtureIds } } }),
    prisma.authSession.count({ where: { userId: { in: fixtureIds } } }),
    sessionIds.length > 0
      ? prisma.authRefreshToken.count({ where: { sessionId: { in: sessionIds } } })
      : Promise.resolve(0),
    prisma.authAuditEvent.count({ where: { userId: { in: fixtureIds } } }),
    rateLimitKeys.length > 0
      ? prisma.verificationRateLimit.count({ where: { OR: rateLimitKeys } })
      : Promise.resolve(0),
  ]);
  if (
    remainingUsers ||
    remainingProfiles ||
    remainingPolicies ||
    remainingSessions ||
    remainingRefreshTokens ||
    remainingAuditEvents ||
    remainingRateLimits
  ) {
    throw new Error('Live E2E fixture cleanup left Test records behind.');
  }
}

async function createUser(prisma, label, passwordHash, initialInterest) {
  const suffix = randomUUID();
  const email = `live-e2e-${label}-${suffix}@example.test`;
  const username = `f@live_${suffix.slice(0, 12)}`;
  const displayName = `Live ${label} ${suffix.slice(0, 8)}`;
  const legalName = `Test ${displayName}`;
  const bio = `Public profile ${suffix}`;
  const interests = label === 'owner' ? [initialInterest] : [];
  const user = await prisma.user.create({
    data: {
      email,
      emailVerifiedAt: new Date(),
      passwordHash,
      status: 'ACTIVE',
      profile: {
        create: {
          username,
          displayName,
          legalName,
          bio,
          interests,
          visibility: 'PUBLIC',
        },
      },
      policyAcceptances: { create: REQUIRED_POLICIES },
    },
    select: {
      id: true,
      profile: {
        select: {
          username: true,
          displayName: true,
          representationType: true,
          organizationName: true,
          legalName: true,
          bio: true,
          avatarUrl: true,
          bannerUrl: true,
          interests: true,
          visibility: true,
        },
      },
    },
  });
  return {
    id: user.id,
    email,
    username: user.profile.username,
    displayName: user.profile.displayName,
    profile: user.profile,
  };
}

async function createLiveE2eFixtures(testConfiguration, jwtSecret) {
  assertApprovedTestTarget(testConfiguration);
  const prisma = createPrisma(testConfiguration.TEST_DATABASE_URL);
  const fixtureIds = [];
  try {
    await prisma.$connect();
    const sourceAddresses = ['127.0.0.1', '::ffff:127.0.0.1', '::1', 'unknown'];
    const sourceRateLimitKeys = sourceAddresses.map((address) => ({
      operation: 'login-failure-ip',
      keyHash: rateLimitHash(jwtSecret, address),
    }));
    const existingIpLimits = await prisma.verificationRateLimit.findMany({
      where: { OR: sourceRateLimitKeys },
      select: { operation: true },
    });
    if (existingIpLimits.length > 0) {
      throw new Error('Live E2E refused to use a Test source address with existing login-failure limits.');
    }

    const password = randomBytes(24).toString('base64url');
    const initialInterest = `public-${randomUUID().slice(0, 16)}`;
    const privateInterest = `private-${randomUUID().slice(0, 16)}`;
    const [ownerPasswordHash, viewerPasswordHash] = await Promise.all([
      hashPassword(password),
      hashPassword(password),
    ]);
    const { owner, viewer } = await prisma.$transaction(async (transaction) => {
      const ownerFixture = await createUser(
        transaction,
        'owner',
        ownerPasswordHash,
        initialInterest,
      );
      fixtureIds.push(ownerFixture.id);
      const viewerFixture = await createUser(
        transaction,
        'viewer',
        viewerPasswordHash,
        initialInterest,
      );
      fixtureIds.push(viewerFixture.id);
      return { owner: ownerFixture, viewer: viewerFixture };
    });

    const rateLimitKeys = [
      ...sourceRateLimitKeys,
      ...[owner.email, viewer.email].map((email) => ({
        operation: 'login-failure-identifier',
        keyHash: rateLimitHash(jwtSecret, email),
      })),
    ];
    return {
      fixture: { owner, viewer, password, initialInterest, privateInterest },
      cleanup: { fixtureIds, rateLimitKeys },
    };
  } catch (error) {
    await deleteFixtures(prisma, fixtureIds);
    throw error;
  } finally {
    await prisma.$disconnect();
  }
}

async function verifyPrivateProfile(testConfiguration, fixture) {
  assertApprovedTestTarget(testConfiguration);
  const prisma = createPrisma(testConfiguration.TEST_DATABASE_URL);
  try {
    await prisma.$connect();
    const profile = await prisma.profile.findUnique({
      where: { userId: fixture.owner.id },
      select: { visibility: true, interests: true },
    });
    if (
      profile?.visibility !== 'PRIVATE' ||
      !profile.interests.includes(fixture.privateInterest)
    ) {
      throw new Error('The live browser profile update was not persisted to the Test database.');
    }
  } finally {
    await prisma.$disconnect();
  }
}

async function cleanupLiveE2eFixtures(testConfiguration, cleanup) {
  assertApprovedTestTarget(testConfiguration);
  const prisma = createPrisma(testConfiguration.TEST_DATABASE_URL);
  try {
    await prisma.$connect();
    await deleteFixtures(prisma, cleanup.fixtureIds, cleanup.rateLimitKeys);
  } finally {
    await prisma.$disconnect();
  }
}

module.exports = {
  cleanupLiveE2eFixtures,
  createLiveE2eFixtures,
  verifyPrivateProfile,
};
