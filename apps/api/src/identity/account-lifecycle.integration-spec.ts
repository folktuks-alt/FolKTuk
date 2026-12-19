import { ValidationPipe } from '@nestjs/common';
import type { INestApplication } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { Reflector } from '@nestjs/core';
import { Test } from '@nestjs/testing';
import {
  AccountLegalHoldReason,
  RecoveryReviewerRole,
} from '@prisma/client';
import { afterAll, beforeAll, beforeEach, describe, expect, it, jest } from '@jest/globals';
import { randomUUID } from 'node:crypto';
import request from 'supertest';
import { getRuntimeDatabaseUrl } from '../prisma/database-config';
import { PrismaService } from '../prisma/prisma.service';
import { AccountLegalHoldController } from './account-legal-hold.controller';
import { AccountLifecycleService } from './account-lifecycle.service';
import { MfaService } from './mfa.service';
import { AuthCryptoService } from './auth-crypto.service';
import { AuthSessionService } from './auth-session.service';
import { IdentityController } from './identity.controller';
import { IdentityService, REQUIRED_POLICIES } from './identity.service';
import { JwtAuthGuard } from './guards/jwt-auth.guard';
import { RecoveryReviewerGuard } from './guards/recovery-reviewer.guard';
import { RecoveryService } from './recovery.service';
import { jwtModuleOptions } from './jwt-config';
import { hashPassword } from './password-hasher';
import { VerificationEmailService } from './verification-email.service';
import { PersonalDataExportService } from './personal-data-export.service';
import databaseTestGuard from '../../test/database-test-guard.cjs';

const TEST_JWT_SECRET = 'account-lifecycle-integration-secret-not-for-deployment';
const DATABASE_TEST_TIMEOUT_MS = 30_000;
const DAY_MS = 24 * 60 * 60 * 1000;
const DELETION_GRACE_MS = 30 * DAY_MS;
const LIFECYCLE_RETENTION_MS = 180 * DAY_MS;
const TEST_PASSWORD = 'account-lifecycle-integration-password';
const { verifyTestDatabaseTarget } = databaseTestGuard as {
  verifyTestDatabaseTarget: (configuration: NodeJS.ProcessEnv) => Promise<void>;
};

type LifecycleUserStatus = 'ACTIVE' | 'PENDING_DELETION';
type LifecycleUser = { id: string; email: string };
type LifecycleSession = {
  accessToken: string;
  sessionId: string;
  refreshTokenHash: string;
};
type LifecycleQueryScope = {
  userIds: readonly string[];
  auditEventIds?: readonly string[];
};

let prisma: PrismaService | undefined;
let lifecycleService: AccountLifecycleService;
let authSessionService: AuthSessionService;
let authCrypto: AuthCryptoService;
let jwtService: JwtService;
let identityService: IdentityService;
let verificationEmailService: VerificationEmailService;
let app: INestApplication | undefined;
let passwordHash: string;
let lifecycleNoticeDelivery = true;
let lifecycleNotices: Array<{
  email: string;
  eventType: string;
  deletionScheduledAt?: Date | null;
}> = [];
const fixtureUserIds = new Set<string>();
const fixtureLifecycleAuditEventIds = new Set<string>();

function createLifecycleService(scope?: LifecycleQueryScope) {
  const trackedPrisma = prisma!.$extends({
    query: {
      accountLifecycleAuditEvent: {
        async create({ args, query }) {
          const event = await query(args);
          if (typeof event.id !== 'string') {
            throw new Error('Lifecycle audit event did not include its identifier.');
          }
          fixtureLifecycleAuditEventIds.add(event.id);
          return event;
        },
        async deleteMany({ args, query }) {
          if (!scope?.auditEventIds) return query(args);
          return query({
            ...args,
            where: {
              AND: [
                args.where ?? {},
                { id: { in: [...scope.auditEventIds] } },
              ],
            },
          });
        },
      },
      user: {
        async findMany({ args, query }) {
          if (!scope) return query(args);
          return query({
            ...args,
            where: {
              AND: [
                args.where ?? {},
                { id: { in: [...scope.userIds] } },
              ],
            },
          });
        },
      },
      accountLegalHold: {
        async deleteMany({ args, query }) {
          if (!scope) return query(args);
          return query({
            ...args,
            where: {
              AND: [
                args.where ?? {},
                { userId: { in: [...scope.userIds] } },
              ],
            },
          });
        },
      },
      passwordRecoveryRequest: {
        async deleteMany({ args, query }) {
          if (!scope) return query(args);
          return query({
            ...args,
            where: {
              AND: [
                args.where ?? {},
                { userId: { in: [...scope.userIds] } },
              ],
            },
          });
        },
      },
      accountRecoveryCase: {
        async deleteMany({ args, query }) {
          if (!scope) return query(args);
          return query({
            ...args,
            where: {
              AND: [
                args.where ?? {},
                { targetUserId: { in: [...scope.userIds] } },
              ],
            },
          });
        },
      },
    },
  });

  return new AccountLifecycleService(
    trackedPrisma as unknown as PrismaService,
    authSessionService,
    verificationEmailService,
  );
}

async function createUser(options: {
  status?: LifecycleUserStatus;
  deletionScheduledAt?: Date;
} = {}): Promise<LifecycleUser> {
  if (!prisma) throw new Error('Integration database is not initialized.');
  const deletionScheduledAt = options.deletionScheduledAt;
  const user = await prisma.user.create({
    data: {
      email: `account-lifecycle-${randomUUID()}@example.test`,
      emailVerifiedAt: new Date(),
      passwordHash,
      status: options.status ?? 'ACTIVE',
      ...(deletionScheduledAt
        ? {
            deletionRequestedAt: new Date(deletionScheduledAt.getTime() - DELETION_GRACE_MS),
            deletionScheduledAt,
          }
        : {}),
    },
    select: { id: true, email: true },
  });
  fixtureUserIds.add(user.id);
  await prisma.policyAcceptance.createMany({
    data: REQUIRED_POLICIES.map(({ policyId, version }) => ({
      userId: user.id,
      policyId,
      version,
    })),
  });
  return user;
}

async function createSession(user: LifecycleUser): Promise<LifecycleSession> {
  if (!authSessionService || !authCrypto || !jwtService) {
    throw new Error('Integration authentication is not initialized.');
  }
  const session = await authSessionService.createSession(user, {});
  const claims = await jwtService.verifyAsync<{ sid: string }>(session.accessToken);
  return {
    accessToken: session.accessToken,
    sessionId: claims.sid,
    refreshTokenHash: authCrypto.hashRefreshToken(session.refreshToken),
  };
}

async function createReviewer(role: RecoveryReviewerRole) {
  const reviewer = await createUser();
  await prisma!.recoveryReviewerGrant.create({
    data: { userId: reviewer.id, role },
  });
  return reviewer;
}

function authenticatedPost(path: string, accessToken: string) {
  return request(app!.getHttpServer())
    .post(path)
    .set('Authorization', `Bearer ${accessToken}`);
}

function trackLifecycleEvents(events: Array<{ id: string }>) {
  for (const event of events) fixtureLifecycleAuditEventIds.add(event.id);
}

async function withScheduledJobsEnabled<T>(operation: () => Promise<T>) {
  const previousAppEnv = process.env.APP_ENV;
  const previousNodeEnv = process.env.NODE_ENV;

  // The Prisma client was already connected through the verified Test profile.
  process.env.APP_ENV = 'lifecycle-integration';
  process.env.NODE_ENV = 'lifecycle-integration';
  try {
    return await operation();
  } finally {
    if (previousAppEnv === undefined) delete process.env.APP_ENV;
    else process.env.APP_ENV = previousAppEnv;
    if (previousNodeEnv === undefined) delete process.env.NODE_ENV;
    else process.env.NODE_ENV = previousNodeEnv;
  }
}

describe('account lifecycle database integration', () => {
  beforeAll(async () => {
    await verifyTestDatabaseTarget(process.env);
    getRuntimeDatabaseUrl();

    prisma = new PrismaService();
    await prisma.$connect().catch((cause: unknown) => {
      throw Object.assign(
        new Error('Account lifecycle integration tests require the verified Test folktuk database.'),
        { cause },
      );
    });

    const config = new ConfigService({ JWT_SECRET: TEST_JWT_SECRET, APP_ENV: 'test' });
    authCrypto = new AuthCryptoService(config);
    jwtService = new JwtService(jwtModuleOptions(TEST_JWT_SECRET));
    authSessionService = new AuthSessionService(
      prisma,
      jwtService,
      authCrypto,
      { enqueueSecurityNotice: jest.fn<(...args: unknown[]) => Promise<unknown>>().mockResolvedValue({ id: 'notice-1' }) } as never,
    );
    passwordHash = await hashPassword(TEST_PASSWORD);

    verificationEmailService = new VerificationEmailService(config);
    jest.spyOn(verificationEmailService, 'sendAccountLifecycleNotice')
      .mockImplementation(async (
        email: string,
        eventType: string,
        deletionScheduledAt?: Date,
      ) => {
        lifecycleNotices.push({ email, eventType, deletionScheduledAt });
        return lifecycleNoticeDelivery;
      });

    lifecycleService = createLifecycleService();
    identityService = new IdentityService(
      prisma,
      verificationEmailService,
      authSessionService,
      authCrypto,
      lifecycleService,
      {} as never,
      { enqueueSecurityNotice: jest.fn<(...args: unknown[]) => Promise<unknown>>().mockResolvedValue({ id: 'notice-1' }) } as never,
    );

    const testingModule = await Test.createTestingModule({
      controllers: [IdentityController, AccountLegalHoldController],
      providers: [
        { provide: IdentityService, useValue: identityService },
        { provide: AuthSessionService, useValue: authSessionService },
        { provide: ConfigService, useValue: config },
        { provide: RecoveryService, useValue: {} },
        { provide: AccountLifecycleService, useValue: lifecycleService },
        { provide: MfaService, useValue: {} },
        { provide: PersonalDataExportService, useValue: {} },
        { provide: PrismaService, useValue: prisma },
        { provide: JwtService, useValue: jwtService },
        { provide: Reflector, useValue: new Reflector() },
        JwtAuthGuard,
        RecoveryReviewerGuard,
      ],
    }).compile();

    app = testingModule.createNestApplication();
    app.getHttpAdapter().getInstance().set('trust proxy', true);
    app.useGlobalPipes(new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
    }));
    await app.init();
  }, DATABASE_TEST_TIMEOUT_MS);

  beforeEach(() => {
    lifecycleNoticeDelivery = true;
    lifecycleNotices = [];
  });

  afterAll(async () => {
    await app?.close();
    if (!prisma) return;

    const userIds = [...fixtureUserIds];
    if (userIds.length > 0) {
      const relatedEvents = await prisma.accountLifecycleAuditEvent.findMany({
        where: {
          OR: [
            { subjectUserId: { in: userIds } },
            { actorUserId: { in: userIds } },
          ],
        },
        select: { id: true },
      });
      for (const event of relatedEvents) {
        fixtureLifecycleAuditEventIds.add(event.id);
      }

      await prisma.accountLegalHold.deleteMany({
        where: { userId: { in: userIds } },
      });
      await prisma.authAuditEvent.deleteMany({
        where: { userId: { in: userIds } },
      });
      await prisma.user.deleteMany({ where: { id: { in: userIds } } });
    }

    const auditEventIds = [...fixtureLifecycleAuditEventIds];
    if (auditEventIds.length > 0) {
      await prisma.accountLifecycleAuditEvent.deleteMany({
        where: { id: { in: auditEventIds } },
      });
    }
    await prisma.$disconnect();
  });

  it('deactivates only the authenticated owner, revokes sessions, and reactivates with audit and notices', async () => {
    const owner = await createUser();
    const unrelated = await createUser();
    const ownerSession = await createSession(owner);
    const unrelatedSession = await createSession(unrelated);
    const endpoint = '/identity/account/deactivation';

    await authenticatedPost(endpoint, ownerSession.accessToken)
      .send({
        currentPassword: TEST_PASSWORD,
        confirmation: 'DEACTIVATE',
        userId: unrelated.id,
      })
      .expect(400);
    await authenticatedPost(endpoint, ownerSession.accessToken)
      .send({ currentPassword: 'wrong-password', confirmation: 'DEACTIVATE' })
      .expect(401);
    await expect(prisma!.user.findUnique({
      where: { id: owner.id },
      select: { status: true },
    })).resolves.toEqual({ status: 'ACTIVE' });
    expect(lifecycleNotices).toHaveLength(0);

    await authenticatedPost(endpoint, ownerSession.accessToken)
      .send({ currentPassword: TEST_PASSWORD, confirmation: 'DEACTIVATE' })
      .expect(201);

    const deactivated = await prisma!.user.findUniqueOrThrow({
      where: { id: owner.id },
      select: { status: true, deactivatedAt: true },
    });
    expect(deactivated).toMatchObject({
      status: 'DEACTIVATED',
      deactivatedAt: expect.any(Date),
    });
    await expect(prisma!.authSession.findUnique({
      where: { id: ownerSession.sessionId },
      select: { revokedAt: true, revokedReason: true },
    })).resolves.toMatchObject({
      revokedAt: expect.any(Date),
      revokedReason: 'account_deactivated',
    });
    await expect(prisma!.authRefreshToken.findUnique({
      where: { tokenHash: ownerSession.refreshTokenHash },
      select: { revokedAt: true },
    })).resolves.toMatchObject({ revokedAt: expect.any(Date) });
    await expect(prisma!.authSession.findUnique({
      where: { id: unrelatedSession.sessionId },
      select: { revokedAt: true },
    })).resolves.toEqual({ revokedAt: null });
    await expect(authSessionService.validateSession(
      unrelatedSession.sessionId,
      unrelated.id,
    )).resolves.toBe(true);
    expect(lifecycleNotices).toEqual([
      { email: owner.email, eventType: 'account-deactivated', deletionScheduledAt: undefined },
    ]);

    await expect(lifecycleService.deactivate(owner.id, TEST_PASSWORD))
      .rejects.toMatchObject({ status: 409 });
    expect(lifecycleNotices).toHaveLength(1);

    await expect(lifecycleService.reactivateAfterLogin(owner.id, 'DEACTIVATED'))
      .resolves.toMatchObject({ action: 'reactivated', notificationSent: true });
    await expect(prisma!.user.findUnique({
      where: { id: owner.id },
      select: { status: true, deactivatedAt: true },
    })).resolves.toEqual({ status: 'ACTIVE', deactivatedAt: null });
    await expect(lifecycleService.reactivateAfterLogin(owner.id, 'DEACTIVATED'))
      .rejects.toMatchObject({ status: 401 });

    expect(lifecycleNotices.map(({ eventType }) => eventType)).toEqual([
      'account-deactivated',
      'account-reactivated',
    ]);
    const events = await prisma!.accountLifecycleAuditEvent.findMany({
      where: { subjectUserId: owner.id },
      select: { actorUserId: true, eventType: true, outcome: true, reason: true },
    });
    expect(events).toEqual(expect.arrayContaining([
      expect.objectContaining({
        actorUserId: owner.id,
        eventType: 'account_deactivated',
        outcome: 'success',
      }),
      expect.objectContaining({
        actorUserId: owner.id,
        eventType: 'account_reactivated',
        outcome: 'success',
      }),
      expect.objectContaining({
        eventType: 'lifecycle_notice',
        reason: 'account-deactivated',
      }),
      expect.objectContaining({
        eventType: 'lifecycle_notice',
        reason: 'account-reactivated',
      }),
    ]));
  }, DATABASE_TEST_TIMEOUT_MS);

  it('schedules deletion for exactly 30 days, cancels within grace, and rejects cancellation after the deadline', async () => {
    const owner = await createUser();
    const unrelated = await createUser();
    const ownerSession = await createSession(owner);
    const unrelatedSession = await createSession(unrelated);

    const response = await authenticatedPost(
      '/identity/account/deletion',
      ownerSession.accessToken,
    )
      .send({
        currentPassword: TEST_PASSWORD,
        confirmation: 'DELETE MY ACCOUNT',
      })
      .expect(201);
    const scheduledAt = new Date(response.body.deletionScheduledAt as string);
    const scheduledUser = await prisma!.user.findUniqueOrThrow({
      where: { id: owner.id },
      select: { status: true, deletionRequestedAt: true, deletionScheduledAt: true },
    });
    expect(scheduledUser.status).toBe('PENDING_DELETION');
    expect(scheduledUser.deletionScheduledAt).toEqual(scheduledAt);
    expect(
      scheduledUser.deletionScheduledAt!.getTime() -
        scheduledUser.deletionRequestedAt!.getTime(),
    ).toBe(DELETION_GRACE_MS);
    await expect(prisma!.authSession.findUnique({
      where: { id: ownerSession.sessionId },
      select: { revokedAt: true, revokedReason: true },
    })).resolves.toMatchObject({
      revokedAt: expect.any(Date),
      revokedReason: 'account_deletion_requested',
    });
    await expect(prisma!.authSession.findUnique({
      where: { id: unrelatedSession.sessionId },
      select: { revokedAt: true },
    })).resolves.toEqual({ revokedAt: null });
    expect(lifecycleNotices).toEqual([
      {
        email: owner.email,
        eventType: 'account-deletion-scheduled',
        deletionScheduledAt: scheduledAt,
      },
    ]);

    await expect(lifecycleService.requestDeletion(owner.id, TEST_PASSWORD))
      .rejects.toMatchObject({ status: 409 });
    expect(lifecycleNotices).toHaveLength(1);

    await expect(lifecycleService.reactivateAfterLogin(owner.id, 'PENDING_DELETION'))
      .resolves.toMatchObject({ action: 'deletion_cancelled', notificationSent: true });
    await expect(prisma!.user.findUnique({
      where: { id: owner.id },
      select: {
        status: true,
        deletionScheduledAt: true,
        deletionCancelledAt: true,
      },
    })).resolves.toMatchObject({
      status: 'ACTIVE',
      deletionScheduledAt: null,
      deletionCancelledAt: expect.any(Date),
    });
    await expect(lifecycleService.reactivateAfterLogin(owner.id, 'PENDING_DELETION'))
      .rejects.toMatchObject({ status: 401 });
    expect(lifecycleNotices.map(({ eventType }) => eventType)).toEqual([
      'account-deletion-scheduled',
      'account-deletion-cancelled',
    ]);

    const expiredAt = new Date('2020-01-01T00:00:00.000Z');
    await prisma!.user.update({
      where: { id: owner.id },
      data: {
        status: 'PENDING_DELETION',
        deletionRequestedAt: new Date(expiredAt.getTime() - DELETION_GRACE_MS),
        deletionScheduledAt: expiredAt,
        deletionCancelledAt: null,
      },
    });
    await expect(lifecycleService.reactivateAfterLogin(owner.id, 'PENDING_DELETION'))
      .rejects.toMatchObject({ status: 401 });
    await expect(prisma!.user.findUnique({
      where: { id: owner.id },
      select: { status: true, deletionScheduledAt: true },
    })).resolves.toEqual({ status: 'PENDING_DELETION', deletionScheduledAt: expiredAt });

    const events = await prisma!.accountLifecycleAuditEvent.findMany({
      where: { subjectUserId: owner.id },
      select: { actorUserId: true, eventType: true, outcome: true },
    });
    expect(events).toEqual(expect.arrayContaining([
      expect.objectContaining({
        actorUserId: owner.id,
        eventType: 'account_deletion_requested',
        outcome: 'success',
      }),
      expect.objectContaining({
        actorUserId: owner.id,
        eventType: 'account_deletion_cancelled',
        outcome: 'success',
      }),
    ]));
  }, DATABASE_TEST_TIMEOUT_MS);

  it('authorizes legal holds, enforces them for due deletion, and completes eligible deletion within seven days', async () => {
    const dueAt = new Date(Date.now() - 6 * DAY_MS);
    const dueUser = await createUser();
    const dueSession = await createSession(dueUser);
    await prisma!.user.update({
      where: { id: dueUser.id },
      data: {
        status: 'PENDING_DELETION',
        deletionRequestedAt: new Date(dueAt.getTime() - DELETION_GRACE_MS),
        deletionScheduledAt: dueAt,
      },
    });
    await prisma!.mfaFactor.create({
      data: {
        userId: dueUser.id,
        status: 'ACTIVE',
        secretCiphertext: 'encrypted-test-secret',
        secretNonce: 'test-nonce',
        secretAuthTag: 'test-auth-tag',
        secretKeyVersion: 'test-key-v1',
        activatedAt: new Date(),
        lastAcceptedCounter: 1n,
      },
    });
    await prisma!.mfaBackupCode.create({
      data: { userId: dueUser.id, codeHash: 'a'.repeat(64) },
    });
    await prisma!.mfaLoginChallenge.create({
      data: {
        userId: dueUser.id,
        challengeHash: 'b'.repeat(64),
        expiresAt: new Date(Date.now() + DAY_MS),
      },
    });
    await prisma!.stepUpAssertionUse.create({
      data: {
        userId: dueUser.id,
        sessionId: dueSession.sessionId,
        tokenIdHash: 'c'.repeat(64),
        action: 'mfa.disable',
        expiresAt: new Date(Date.now() + DAY_MS),
      },
    });
    const futureUser = await createUser({
      status: 'PENDING_DELETION',
      deletionScheduledAt: new Date(Date.now() + DAY_MS),
    });
    const ordinaryOwner = await createUser();
    const legalReviewer = await createReviewer(RecoveryReviewerRole.LEGAL_PRIVACY_OFFICER);
    const investigator = await createReviewer(RecoveryReviewerRole.INVESTIGATOR);
    const ownerSession = await createSession(ordinaryOwner);
    const legalSession = await createSession(legalReviewer);
    const investigatorSession = await createSession(investigator);
    const holdPath = `/identity/account-management/${dueUser.id}/legal-hold`;
    const reason = AccountLegalHoldReason.LEGAL_PROCESS;

    await authenticatedPost(holdPath, ownerSession.accessToken)
      .send({ reason })
      .expect(403);
    await authenticatedPost(holdPath, investigatorSession.accessToken)
      .send({ reason })
      .expect(403);
    await authenticatedPost('/identity/account-management/missing-user/legal-hold', legalSession.accessToken)
      .send({ reason })
      .expect(404);

    const applied = await authenticatedPost(holdPath, legalSession.accessToken)
      .send({ reason })
      .expect(201);
    const holdId = applied.body.id as string;
    trackLifecycleEvents(
      await prisma!.accountLifecycleAuditEvent.findMany({
        where: {
          subjectUserId: dueUser.id,
          eventType: 'account_legal_hold_applied',
        },
        select: { id: true },
      }),
    );
    await expect(prisma!.accountLegalHold.findUnique({
      where: { id: holdId },
      select: { userId: true, reason: true, appliedByUserId: true, releasedAt: true },
    })).resolves.toEqual({
      userId: dueUser.id,
      reason,
      appliedByUserId: legalReviewer.id,
      releasedAt: null,
    });
    await authenticatedPost(holdPath, legalSession.accessToken)
      .send({ reason })
      .expect(409);

    const scopedLifecycleService = createLifecycleService({
      userIds: [dueUser.id, futureUser.id],
    });
    await withScheduledJobsEnabled(() => scopedLifecycleService.processScheduledDeletions());
    await expect(prisma!.user.findUnique({
      where: { id: dueUser.id },
      select: { status: true },
    })).resolves.toEqual({ status: 'PENDING_DELETION' });
    await expect(prisma!.user.findUnique({
      where: { id: futureUser.id },
      select: { status: true },
    })).resolves.toEqual({ status: 'PENDING_DELETION' });
    expect(lifecycleNotices).toHaveLength(0);

    const releasePath = `${holdPath}/release`;
    await authenticatedPost(releasePath, ownerSession.accessToken)
      .send({ reason })
      .expect(403);
    await authenticatedPost(releasePath, investigatorSession.accessToken)
      .send({ reason })
      .expect(403);
    const released = await authenticatedPost(releasePath, legalSession.accessToken)
      .send({ reason })
      .expect(201);
    expect(released.body.releasedAt).toBeTruthy();
    const releasedHold = await prisma!.accountLegalHold.findUniqueOrThrow({
      where: { id: holdId },
      select: { releasedAt: true, releasedByUserId: true },
    });
    expect(releasedHold).toMatchObject({
      releasedAt: expect.any(Date),
      releasedByUserId: legalReviewer.id,
    });
    trackLifecycleEvents(
      await prisma!.accountLifecycleAuditEvent.findMany({
        where: {
          subjectUserId: dueUser.id,
          eventType: 'account_legal_hold_released',
        },
        select: { id: true },
      }),
    );
    await authenticatedPost(releasePath, legalSession.accessToken)
      .send({ reason })
      .expect(404);

    lifecycleNoticeDelivery = false;
    await withScheduledJobsEnabled(() => scopedLifecycleService.processScheduledDeletions());
    const processingFinishedAt = Date.now();
    expect(processingFinishedAt - dueAt.getTime()).toBeGreaterThanOrEqual(0);
    expect(processingFinishedAt - dueAt.getTime()).toBeLessThanOrEqual(7 * DAY_MS);
    await expect(prisma!.user.findUnique({ where: { id: dueUser.id }, select: { id: true } }))
      .resolves.toBeNull();
    await expect(prisma!.user.findUnique({
      where: { id: futureUser.id },
      select: { status: true },
    })).resolves.toEqual({ status: 'PENDING_DELETION' });
    await expect(prisma!.mfaFactor.count({ where: { userId: dueUser.id } }))
      .resolves.toBe(0);
    await expect(prisma!.mfaBackupCode.count({ where: { userId: dueUser.id } }))
      .resolves.toBe(0);
    await expect(prisma!.mfaLoginChallenge.count({ where: { userId: dueUser.id } }))
      .resolves.toBe(0);
    await expect(prisma!.stepUpAssertionUse.count({ where: { userId: dueUser.id } }))
      .resolves.toBe(0);
    await expect(prisma!.authSession.count({ where: { userId: dueUser.id } }))
      .resolves.toBe(0);
    expect(lifecycleNotices).toEqual([{
      email: dueUser.email,
      eventType: 'account-deletion-completed',
      deletionScheduledAt: dueAt,
    }]);

    const deletionAudit = await prisma!.accountLifecycleAuditEvent.findMany({
      where: {
        id: { in: [...fixtureLifecycleAuditEventIds] },
        eventType: { in: ['account_deletion_completed', 'lifecycle_notice'] },
      },
      select: { actorUserId: true, eventType: true, outcome: true, reason: true },
    });
    expect(deletionAudit).toEqual(expect.arrayContaining([
      expect.objectContaining({
        actorUserId: null,
        eventType: 'account_deletion_completed',
        outcome: 'success',
      }),
      expect.objectContaining({
        actorUserId: null,
        eventType: 'lifecycle_notice',
        outcome: 'failure',
        reason: 'account-deletion-completed',
      }),
    ]));

    await withScheduledJobsEnabled(() => scopedLifecycleService.processScheduledDeletions());
    expect(lifecycleNotices).toHaveLength(1);
  }, 60_000);

  it('purges only fixture lifecycle records older than 180 days and preserves recent and active holds', async () => {
    const subject = await createUser();
    const reviewer = await createUser();
    const oldAt = new Date(Date.now() - 181 * DAY_MS);
    const recentAt = new Date(Date.now() - 179 * DAY_MS);
    const oldEvent = await prisma!.accountLifecycleAuditEvent.create({
      data: {
        subjectUserId: subject.id,
        actorUserId: reviewer.id,
        eventType: 'integration-retention-old',
        outcome: 'success',
        createdAt: oldAt,
      },
      select: { id: true },
    });
    const recentEvent = await prisma!.accountLifecycleAuditEvent.create({
      data: {
        subjectUserId: subject.id,
        actorUserId: reviewer.id,
        eventType: 'integration-retention-recent',
        outcome: 'success',
        createdAt: recentAt,
      },
      select: { id: true },
    });
    fixtureLifecycleAuditEventIds.add(oldEvent.id);
    fixtureLifecycleAuditEventIds.add(recentEvent.id);

    const oldReleasedHold = await prisma!.accountLegalHold.create({
      data: {
        userId: subject.id,
        appliedByUserId: reviewer.id,
        releasedByUserId: reviewer.id,
        reason: AccountLegalHoldReason.LEGAL_PROCESS,
        createdAt: oldAt,
        releasedAt: oldAt,
      },
      select: { id: true },
    });
    const recentReleasedHold = await prisma!.accountLegalHold.create({
      data: {
        userId: subject.id,
        appliedByUserId: reviewer.id,
        releasedByUserId: reviewer.id,
        reason: AccountLegalHoldReason.REGULATORY_REQUIREMENT,
        createdAt: recentAt,
        releasedAt: recentAt,
      },
      select: { id: true },
    });
    const activeHold = await prisma!.accountLegalHold.create({
      data: {
        userId: subject.id,
        appliedByUserId: reviewer.id,
        reason: AccountLegalHoldReason.PRIVACY_OBLIGATION,
        createdAt: oldAt,
      },
      select: { id: true },
    });

    const scopedRetentionService = createLifecycleService({
      userIds: [subject.id],
      auditEventIds: [oldEvent.id, recentEvent.id],
    });
    await withScheduledJobsEnabled(() => scopedRetentionService.purgeExpiredLifecycleRecords());

    await expect(prisma!.accountLifecycleAuditEvent.findUnique({
      where: { id: oldEvent.id },
      select: { id: true },
    })).resolves.toBeNull();
    await expect(prisma!.accountLifecycleAuditEvent.findUnique({
      where: { id: recentEvent.id },
      select: { id: true },
    })).resolves.toEqual({ id: recentEvent.id });
    await expect(prisma!.accountLegalHold.findUnique({
      where: { id: oldReleasedHold.id },
      select: { id: true },
    })).resolves.toBeNull();
    await expect(prisma!.accountLegalHold.findMany({
      where: { id: { in: [recentReleasedHold.id, activeHold.id] } },
      select: { id: true },
    })).resolves.toHaveLength(2);
  }, DATABASE_TEST_TIMEOUT_MS);
});
