import { ValidationPipe } from '@nestjs/common';
import type { INestApplication } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtModule, JwtService } from '@nestjs/jwt';
import { Test } from '@nestjs/testing';
import { afterAll, beforeAll, describe, expect, it, jest } from '@jest/globals';
import { createHash, randomBytes, randomUUID } from 'node:crypto';
import request from 'supertest';
import { getRuntimeDatabaseUrl } from '../prisma/database-config';
import { PrismaService } from '../prisma/prisma.service';
import { IdentityController } from './identity.controller';
import { IdentityService } from './identity.service';
import { MfaService } from './mfa.service';
import { AuthSessionService } from './auth-session.service';
import { AccountLifecycleService } from './account-lifecycle.service';
import { AuthCryptoService } from './auth-crypto.service';
import { MfaCryptoService } from './mfa-crypto.service';
import { StepUpService } from './step-up.service';
import { hashPassword } from './password-hasher';
import { jwtModuleOptions } from './jwt-config';
import { VerificationEmailService } from './verification-email.service';
import { RecoveryNotificationService } from './recovery-notification.service';
import { RecoveryService } from './recovery.service';
import { PersonalDataExportService } from './personal-data-export.service';
import databaseTestGuard from '../../test/database-test-guard.cjs';

type AccountStatus = 'PENDING_VERIFICATION' | 'DEACTIVATED';
const DATABASE_TEST_TIMEOUT_MS = 30_000;
const TEST_JWT_SECRET = 'verification-integration-test-secret-not-for-deployment';
const { verifyTestDatabaseTarget } = databaseTestGuard as {
  verifyTestDatabaseTarget: (configuration: NodeJS.ProcessEnv) => Promise<void>;
};

let prisma: PrismaService | undefined;
let app: INestApplication | undefined;
let identityService: IdentityService;
let authSessionService: AuthSessionService;
let authCrypto: AuthCryptoService;
let jwtService: JwtService;
let mfaService: MfaService;
const fixtureSessions = new Map<string, Promise<{ sessionId: string; password: string }>>();
const TEST_ACCOUNT_PASSWORD = 'verification-integration-password';
const fixtureUserIds: string[] = [];
const fixtureEmailChangeRequestIds: string[] = [];
const rateLimitKeys: { operation: string; keyHash: string }[] = [];
const emailChangeDeliveries: Array<{
  email: string;
  token: string;
  side: 'current' | 'proposed';
}> = [];

function sha256(value: string) {
  return createHash('sha256').update(value).digest('hex');
}

function trackRateLimit(operation: string, value: string) {
  const keyHash = authCrypto.hashValue('rate-limit', value);
  rateLimitKeys.push({ operation, keyHash });
  return keyHash;
}

function uniqueClientAddress() {
  const suffix = randomUUID().replace(/-/g, '');
  return `2001:db8::${suffix.slice(0, 4)}:${suffix.slice(4, 8)}:${suffix.slice(8, 12)}`;
}

async function createVerificationFixture(
  status: AccountStatus = 'PENDING_VERIFICATION',
  expiresAt = new Date(Date.now() + 60_000),
) {
  if (!prisma) throw new Error('Integration database is not initialized.');

  const rawToken = randomBytes(32).toString('base64url');
  const tokenHash = sha256(rawToken);
  const clientAddress = uniqueClientAddress();
  const user = await prisma.user.create({
    data: {
      email: `verification-${randomUUID()}@example.test`,
      status,
    },
    select: { id: true },
  });
  fixtureUserIds.push(user.id);
  await prisma.emailVerificationToken.create({
    data: { userId: user.id, tokenHash, expiresAt },
  });
  trackRateLimit('verify-email', tokenHash);
  trackRateLimit('verify-email-source', clientAddress);

  return { userId: user.id, rawToken, tokenHash, clientAddress };
}

async function createActiveFixture() {
  if (!prisma) throw new Error('Integration database is not initialized.');
  const user = await prisma.user.create({
    data: {
      email: `email-change-${randomUUID()}@example.test`,
      emailVerifiedAt: new Date(),
      status: 'ACTIVE',
      passwordHash: await hashPassword(TEST_ACCOUNT_PASSWORD),
    },
    select: { id: true, email: true },
  });
  fixtureUserIds.push(user.id);
  return user;
}

async function requestFixtureEmailChange(userId: string, email: string) {
  const clientAddress = uniqueClientAddress();
  trackRateLimit('email-change-request-source', clientAddress);
  trackRateLimit('email-change-request-user', userId);
  let sessionPromise = fixtureSessions.get(userId);
  if (!sessionPromise) {
    sessionPromise = (async () => {
      const activeSession = await prisma!.authSession.findFirst({
        where: { userId, revokedAt: null },
        select: { id: true },
      });
      if (activeSession) {
        return { sessionId: activeSession.id, password: TEST_ACCOUNT_PASSWORD };
      }
      const user = await prisma!.user.findUniqueOrThrow({
        where: { id: userId },
        select: { id: true, email: true },
      });
      const createdSession = await authSessionService.createSession(user, {});
      const claims = await jwtService.verifyAsync<{ sid: string }>(createdSession.accessToken);
      return { sessionId: claims.sid, password: TEST_ACCOUNT_PASSWORD };
    })();
    fixtureSessions.set(userId, sessionPromise);
  }
  const session = await sessionPromise;
  const stepUp = await mfaService.issueStepUp(
    userId,
    session.sessionId,
    'email.change.request',
    session.password,
    undefined,
    { ipAddress: clientAddress },
  );
  const result = await identityService.requestEmailChange(
    userId,
    email,
    clientAddress,
    session.sessionId,
    stepUp.assertion,
  );
  const pendingRequest = await prisma!.emailChangeRequest.findFirstOrThrow({
    where: { userId, status: 'PENDING' },
    select: { id: true },
  });
  fixtureEmailChangeRequestIds.push(pendingRequest.id);
  return result;
}

async function confirmFixtureChallenge(
  token: string,
  clientAddress = uniqueClientAddress(),
) {
  const tokenHash = sha256(token);
  trackRateLimit('email-change-confirm-source', clientAddress);
  trackRateLimit('email-change-confirm', tokenHash);
  return identityService.confirmEmailChange(token, clientAddress);
}

async function setRateLimitAttempts(
  operation: string,
  value: string,
  attempts: number,
) {
  const keyHash = trackRateLimit(operation, value);
  await prisma!.verificationRateLimit.upsert({
    where: {
      operation_keyHash: {
        operation,
        keyHash,
      },
    },
    update: {
      attempts,
      windowStartedAt: new Date(),
      updatedAt: new Date(),
    },
    create: {
      operation,
      keyHash,
      attempts,
      windowStartedAt: new Date(),
      updatedAt: new Date(),
    },
  });
}

describe('email verification database integration', () => {
  beforeAll(async () => {
    await verifyTestDatabaseTarget(process.env);
    getRuntimeDatabaseUrl();
    const connectedPrisma = new PrismaService();
    prisma = connectedPrisma;
    await connectedPrisma.$connect().catch((cause: unknown) => {
      throw Object.assign(
        new Error('Email verification integration tests require a reachable dedicated TEST_DATABASE_URL database.'),
        { cause },
      );
    });

    const config = new ConfigService({
      ...process.env,
      JWT_SECRET: TEST_JWT_SECRET,
      APP_ENV: 'test',
    });
    authCrypto = new AuthCryptoService(config);
    const testingModule = await Test.createTestingModule({
      imports: [JwtModule.register(jwtModuleOptions(TEST_JWT_SECRET))],
      controllers: [IdentityController],
      providers: [
        { provide: PrismaService, useValue: connectedPrisma },
        { provide: ConfigService, useValue: config },
        { provide: AuthCryptoService, useValue: authCrypto },
        { provide: MfaCryptoService, useFactory: () => new MfaCryptoService(config) },
        { provide: RecoveryService, useValue: {} },
        { provide: PersonalDataExportService, useValue: {} },
        {
          provide: AuthSessionService,
          useFactory: (
            prismaService: PrismaService,
            jwt: JwtService,
            crypto: AuthCryptoService,
            recoveryNotifications: RecoveryNotificationService,
          ) =>
            new AuthSessionService(
              prismaService,
              jwt,
              crypto,
              recoveryNotifications,
            ),
          inject: [
            PrismaService,
            JwtService,
            AuthCryptoService,
            RecoveryNotificationService,
          ],
        },
        {
          provide: StepUpService,
          useFactory: (jwt: JwtService, crypto: AuthCryptoService) =>
            new StepUpService(jwt, crypto),
          inject: [JwtService, AuthCryptoService],
        },
        {
          provide: MfaService,
          useFactory: (
            prismaService: PrismaService,
            configService: ConfigService,
            cryptoService: MfaCryptoService,
            authCryptoService: AuthCryptoService,
            sessionService: AuthSessionService,
            stepUpService: StepUpService,
            recoveryNotifications: RecoveryNotificationService,
          ) =>
            new MfaService(
              prismaService,
              configService,
              cryptoService,
              authCryptoService,
              sessionService,
              stepUpService,
              recoveryNotifications,
            ),
          inject: [
            PrismaService,
            ConfigService,
            MfaCryptoService,
            AuthCryptoService,
            AuthSessionService,
            StepUpService,
            RecoveryNotificationService,
          ],
        },
        {
          provide: VerificationEmailService,
          useValue: {
            isConfigured: jest.fn().mockReturnValue(false),
            send: jest.fn<(...args: unknown[]) => Promise<unknown>>().mockResolvedValue(false),
            sendEmailChangeConfirmation: jest.fn(async (
              email: string,
              token: string,
              _expiresAt: Date,
              side: 'current' | 'proposed',
            ) => {
              emailChangeDeliveries.push({ email, token, side });
              return true;
            }),
            sendEmailChangeNotice: jest.fn<(...args: unknown[]) => Promise<unknown>>().mockResolvedValue(true),
          },
        },
        {
          provide: RecoveryNotificationService,
          useValue: {
            enqueue: jest.fn<(...args: unknown[]) => Promise<unknown>>().mockResolvedValue({ id: 'notice-1' }),
            enqueueSecurityNotice: jest.fn<(...args: unknown[]) => Promise<unknown>>().mockResolvedValue({ id: 'notice-1' }),
          },
        },
        {
          provide: AccountLifecycleService,
          useFactory: (
            prismaService: PrismaService,
            authSessionService: AuthSessionService,
            verificationEmailService: VerificationEmailService,
          ) =>
            new AccountLifecycleService(
              prismaService,
              authSessionService,
              verificationEmailService,
            ),
          inject: [
            PrismaService,
            AuthSessionService,
            VerificationEmailService,
          ],
        },
        {
          provide: IdentityService,
          useFactory: (
            prismaService: PrismaService,
            verificationEmailService: VerificationEmailService,
            authSessionService: AuthSessionService,
            authCrypto: AuthCryptoService,
            accountLifecycleService: AccountLifecycleService,
            mfaService: MfaService,
            recoveryNotifications: RecoveryNotificationService,
          ) =>
            new IdentityService(
              prismaService,
              verificationEmailService,
              authSessionService,
              authCrypto,
              accountLifecycleService,
              mfaService,
              recoveryNotifications,
            ),
          inject: [
            PrismaService,
            VerificationEmailService,
            AuthSessionService,
            AuthCryptoService,
            AccountLifecycleService,
            MfaService,
            RecoveryNotificationService,
          ],
        },
      ],
    }).compile();
    identityService = testingModule.get(IdentityService);
    authSessionService = testingModule.get(AuthSessionService);
    jwtService = testingModule.get(JwtService);
    mfaService = testingModule.get(MfaService);
    authSessionService = testingModule.get(AuthSessionService);
    jwtService = testingModule.get(JwtService);
    app = testingModule.createNestApplication();
    app.getHttpAdapter().getInstance().set('trust proxy', true);
    app.useGlobalPipes(new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
    }));
    await app.init();
  }, DATABASE_TEST_TIMEOUT_MS);

  afterAll(async () => {
    await app?.close();
    if (!prisma) return;

    if (rateLimitKeys.length > 0) {
      await prisma.verificationRateLimit.deleteMany({
        where: { OR: rateLimitKeys.map(({ operation, keyHash }) => ({ operation, keyHash })) },
      });
    }
    if (fixtureUserIds.length > 0 || fixtureEmailChangeRequestIds.length > 0) {
      await prisma.verificationAuditEvent.deleteMany({
        where: {
          OR: [
            ...(fixtureUserIds.length > 0 ? [{ userId: { in: fixtureUserIds } }] : []),
            ...(fixtureEmailChangeRequestIds.length > 0
              ? [{ requestId: { in: fixtureEmailChangeRequestIds } }]
              : []),
          ],
        },
      });
    }
    if (fixtureUserIds.length > 0) {
      await prisma.authAuditEvent.deleteMany({
        where: { userId: { in: fixtureUserIds } },
      });
    }
    if (fixtureUserIds.length > 0) {
      await prisma.user.deleteMany({ where: { id: { in: fixtureUserIds } } });
    }
    await prisma.$disconnect();
  });

  it('verifies a valid token and returns no token material', async () => {
    const fixture = await createVerificationFixture();
    const [tokenBefore, userBefore] = await Promise.all([
      prisma!.emailVerificationToken.findUnique({
        where: { tokenHash: fixture.tokenHash },
        select: { purpose: true, expiresAt: true, usedAt: true },
      }),
      prisma!.user.findUnique({
        where: { id: fixture.userId },
        select: { status: true, emailVerifiedAt: true },
      }),
    ]);
    expect(tokenBefore).toMatchObject({ purpose: 'ACTIVATION', usedAt: null });
    expect(tokenBefore?.expiresAt.getTime()).toBeGreaterThan(Date.now());
    expect(userBefore).toEqual({
      status: 'PENDING_VERIFICATION',
      emailVerifiedAt: null,
    });

    const response = await request(app!.getHttpServer())
      .post('/identity/verify-email')
      .set('x-forwarded-for', fixture.clientAddress)
      .send({ token: fixture.rawToken });
    if (response.status !== 201) {
      const [tokenAfter, userAfter] = await Promise.all([
        prisma!.emailVerificationToken.findUnique({
          where: { tokenHash: fixture.tokenHash },
          select: { purpose: true, expiresAt: true, usedAt: true },
        }),
        prisma!.user.findUnique({
          where: { id: fixture.userId },
          select: { status: true, emailVerifiedAt: true },
        }),
      ]);
      const diagnostic = JSON.stringify({
        response: response.body,
        tokenBefore: {
          purpose: tokenBefore?.purpose,
          expiresAt: tokenBefore?.expiresAt,
          usedAt: tokenBefore?.usedAt,
        },
        tokenAfter,
        userBefore,
        userAfter,
      }).split(fixture.rawToken).join('[redacted]')
        .split(fixture.tokenHash).join('[redacted]');
      throw new Error(diagnostic);
    }
    expect(response.status).toBe(201);

    expect(response.body).toEqual({ verified: true });
    expect(JSON.stringify(response.body)).not.toContain(fixture.rawToken);
    expect(JSON.stringify(response.body)).not.toContain(fixture.tokenHash);
    await expect(prisma!.user.findUnique({
      where: { id: fixture.userId },
      select: { status: true, emailVerifiedAt: true },
    })).resolves.toMatchObject({
      status: 'ACTIVE',
      emailVerifiedAt: expect.any(Date),
    });
    await expect(prisma!.emailVerificationToken.findUnique({
      where: { tokenHash: fixture.tokenHash },
      select: { usedAt: true },
    })).resolves.toMatchObject({ usedAt: expect.any(Date) });
  }, DATABASE_TEST_TIMEOUT_MS);

  it('rejects an expired token without activating the account', async () => {
    const fixture = await createVerificationFixture(
      'PENDING_VERIFICATION',
      new Date(Date.now() - 1_000),
    );

    await request(app!.getHttpServer())
      .post('/identity/verify-email')
      .set('x-forwarded-for', fixture.clientAddress)
      .send({ token: fixture.rawToken })
      .expect(400);
    await expect(prisma!.user.findUnique({
      where: { id: fixture.userId },
      select: { status: true, emailVerifiedAt: true },
    })).resolves.toMatchObject({
      status: 'PENDING_VERIFICATION',
      emailVerifiedAt: null,
    });
    await expect(prisma!.emailVerificationToken.findUnique({
      where: { tokenHash: fixture.tokenHash },
      select: { usedAt: true },
    })).resolves.toMatchObject({ usedAt: null });
  }, DATABASE_TEST_TIMEOUT_MS);

  it('rejects a previously consumed token without activating the account', async () => {
    const fixture = await createVerificationFixture();
    await prisma!.emailVerificationToken.update({
      where: { tokenHash: fixture.tokenHash },
      data: { usedAt: new Date() },
    });

    await request(app!.getHttpServer())
      .post('/identity/verify-email')
      .set('x-forwarded-for', fixture.clientAddress)
      .send({ token: fixture.rawToken })
      .expect(400);
    await expect(prisma!.user.findUnique({
      where: { id: fixture.userId },
      select: { status: true, emailVerifiedAt: true },
    })).resolves.toMatchObject({
      status: 'PENDING_VERIFICATION',
      emailVerifiedAt: null,
    });
  }, DATABASE_TEST_TIMEOUT_MS);

  it('allows only one simultaneous request to consume a token', async () => {
    const fixture = await createVerificationFixture();
    const responses = await Promise.all([
      request(app!.getHttpServer())
        .post('/identity/verify-email')
        .set('x-forwarded-for', fixture.clientAddress)
        .send({ token: fixture.rawToken }),
      request(app!.getHttpServer())
        .post('/identity/verify-email')
        .set('x-forwarded-for', fixture.clientAddress)
        .send({ token: fixture.rawToken }),
    ]);

    expect(responses.map((response) => response.status).sort()).toEqual([201, 400]);
    expect(responses.find((response) => response.status === 201)?.body)
      .toEqual({ verified: true });
    await expect(prisma!.user.findUnique({
      where: { id: fixture.userId },
      select: { status: true, emailVerifiedAt: true },
    })).resolves.toMatchObject({
      status: 'ACTIVE',
      emailVerifiedAt: expect.any(Date),
    });
  }, DATABASE_TEST_TIMEOUT_MS);

  it('rolls token consumption back when account activation fails', async () => {
    const fixture = await createVerificationFixture('DEACTIVATED');

    await request(app!.getHttpServer())
      .post('/identity/verify-email')
      .set('x-forwarded-for', fixture.clientAddress)
      .send({ token: fixture.rawToken })
      .expect(400);
    await expect(prisma!.emailVerificationToken.findUnique({
      where: { tokenHash: fixture.tokenHash },
      select: { usedAt: true },
    })).resolves.toMatchObject({ usedAt: null });
    await expect(prisma!.user.findUnique({
      where: { id: fixture.userId },
      select: { status: true, emailVerifiedAt: true },
    })).resolves.toMatchObject({
      status: 'DEACTIVATED',
      emailVerifiedAt: null,
    });
  }, DATABASE_TEST_TIMEOUT_MS);

  it('throttles activation confirmations by aggregate source address', async () => {
    const clientAddress = uniqueClientAddress();
    await setRateLimitAttempts('verify-email-source', clientAddress, 60);
    const token = randomBytes(32).toString('base64url');

    await expect(identityService.verifyEmail(token, clientAddress)).rejects.toMatchObject({
      status: 429,
    });

    const sourceLimit = await prisma!.verificationRateLimit.findUnique({
      where: {
        operation_keyHash: {
          operation: 'verify-email-source',
          keyHash: authCrypto.hashValue('rate-limit', clientAddress),
        },
      },
    });
    expect(sourceLimit?.attempts).toBe(61);
    await expect(prisma!.emailVerificationToken.findUnique({
      where: { tokenHash: sha256(token) },
    })).resolves.toBeNull();
    await expect(prisma!.verificationAuditEvent.findFirst({
      where: {
        eventType: 'verification_security_limit',
        reason: 'verify-email-source',
        sourceHash: authCrypto.hashValue('rate-limit', clientAddress),
      },
    })).resolves.toMatchObject({ outcome: 'blocked' });
  }, DATABASE_TEST_TIMEOUT_MS);

  it('throttles email-change confirmation by source independently of candidate token', async () => {
    const clientAddress = uniqueClientAddress();
    const token = randomBytes(32).toString('base64url');
    const tokenHash = sha256(token);
    await setRateLimitAttempts('email-change-confirm-source', clientAddress, 60);

    await expect(identityService.confirmEmailChange(token, clientAddress))
      .rejects.toMatchObject({ status: 429 });

    await expect(prisma!.verificationRateLimit.findUnique({
      where: {
        operation_keyHash: {
          operation: 'email-change-confirm-source',
          keyHash: authCrypto.hashValue('rate-limit', clientAddress),
        },
      },
    })).resolves.toMatchObject({ attempts: 61 });
    await expect(prisma!.verificationRateLimit.findUnique({
      where: {
        operation_keyHash: {
          operation: 'email-change-confirm',
          keyHash: authCrypto.hashValue('rate-limit', tokenHash),
        },
      },
    })).resolves.toBeNull();
  }, DATABASE_TEST_TIMEOUT_MS);

  it('throttles email-change confirmation by candidate token independently of source', async () => {
    const clientAddress = uniqueClientAddress();
    const token = randomBytes(32).toString('base64url');
    const tokenHash = sha256(token);
    await setRateLimitAttempts('email-change-confirm', tokenHash, 5);
    trackRateLimit('email-change-confirm-source', clientAddress);

    await expect(identityService.confirmEmailChange(token, clientAddress))
      .rejects.toMatchObject({ status: 429 });

    await expect(prisma!.verificationRateLimit.findUnique({
      where: {
        operation_keyHash: {
          operation: 'email-change-confirm-source',
          keyHash: authCrypto.hashValue('rate-limit', clientAddress),
        },
      },
    })).resolves.toMatchObject({ attempts: 1 });
    await expect(prisma!.verificationRateLimit.findUnique({
      where: {
        operation_keyHash: {
          operation: 'email-change-confirm',
          keyHash: authCrypto.hashValue('rate-limit', tokenHash),
        },
      },
    })).resolves.toMatchObject({ attempts: 6 });
    await expect(prisma!.verificationAuditEvent.findFirst({
      where: {
        eventType: 'verification_security_limit',
        reason: 'email-change-confirm',
        sourceHash: null,
      },
    })).resolves.toMatchObject({ outcome: 'blocked' });
  }, DATABASE_TEST_TIMEOUT_MS);

  it('rejects email-change initiation without step-up and creates no request', async () => {
    const user = await createActiveFixture();
    const session = await authSessionService.createSession(user, {});
    const claims = await jwtService.verifyAsync<{ sid: string }>(session.accessToken);
    const clientAddress = uniqueClientAddress();
    trackRateLimit('email-change-request-source', clientAddress);
    trackRateLimit('email-change-request-user', user.id);

    await expect(identityService.requestEmailChange(
      user.id,
      'unverified-target@example.test',
      clientAddress,
      claims.sid,
      undefined,
    )).rejects.toMatchObject({ status: 403 });

    await expect(prisma!.emailChangeRequest.count({ where: { userId: user.id } }))
      .resolves.toBe(0);
    await expect(prisma!.authSession.count({
      where: { userId: user.id, revokedAt: null },
    })).resolves.toBe(1);
  }, DATABASE_TEST_TIMEOUT_MS);

  it('keeps the existing email and sessions until both email-change addresses confirm, then atomically updates and revokes them', async () => {
    const user = await createActiveFixture();
    const firstSession = await authSessionService.createSession(user, {});
    const secondSession = await authSessionService.createSession(user, {});
    emailChangeDeliveries.length = 0;

    await requestFixtureEmailChange(user.id, '  NEW-ADDRESS@EXAMPLE.TEST ');
    const currentToken = emailChangeDeliveries.find(({ side }) => side === 'current')!.token;
    const proposedToken = emailChangeDeliveries.find(({ side }) => side === 'proposed')!.token;

    await expect(confirmFixtureChallenge(currentToken)).resolves.toEqual({
      confirmed: true,
      completed: false,
    });
    await expect(prisma!.user.findUnique({
      where: { id: user.id },
      select: { email: true },
    })).resolves.toEqual({ email: user.email });
    await expect(prisma!.authSession.findMany({
      where: { userId: user.id },
      select: { revokedAt: true },
    })).resolves.toEqual([{ revokedAt: null }, { revokedAt: null }]);
    await expect(prisma!.authRefreshToken.findMany({
      where: { session: { userId: user.id } },
      select: { revokedAt: true },
    })).resolves.toEqual([{ revokedAt: null }, { revokedAt: null }]);

    await expect(confirmFixtureChallenge(proposedToken)).resolves.toEqual({
      confirmed: true,
      completed: true,
      notificationsSent: true,
    });

    const finalizedUser = await prisma!.user.findUnique({
      where: { id: user.id },
      select: { email: true, emailVerifiedAt: true, status: true },
    });
    expect(finalizedUser).toMatchObject({
      email: 'new-address@example.test',
      emailVerifiedAt: expect.any(Date),
      status: 'ACTIVE',
    });
    await expect(prisma!.emailChangeRequest.findFirst({
      where: { userId: user.id },
      select: {
        status: true,
        proposedEmail: true,
        currentConfirmedAt: true,
        proposedConfirmedAt: true,
        completedAt: true,
      },
    })).resolves.toMatchObject({
      status: 'COMPLETED',
      proposedEmail: null,
      currentConfirmedAt: expect.any(Date),
      proposedConfirmedAt: expect.any(Date),
      completedAt: expect.any(Date),
    });
    await expect(prisma!.authSession.findMany({
      where: { userId: user.id },
      select: { revokedAt: true, revokedReason: true },
    })).resolves.toEqual([
      { revokedAt: expect.any(Date), revokedReason: 'email_changed' },
      { revokedAt: expect.any(Date), revokedReason: 'email_changed' },
    ]);
    await expect(prisma!.authRefreshToken.findMany({
      where: { session: { userId: user.id } },
      select: { revokedAt: true },
    })).resolves.toEqual([
      { revokedAt: expect.any(Date) },
      { revokedAt: expect.any(Date) },
    ]);
    const auditEvents = await prisma!.verificationAuditEvent.findMany({
      where: { userId: user.id },
      select: { eventType: true, outcome: true, reason: true, sourceHash: true },
    });
    expect(auditEvents.map(({ eventType }) => eventType)).toEqual(expect.arrayContaining([
      'email_change_requested',
      'email_change_confirmation_sent',
      'email_change_confirmation_confirmed',
      'email_change_completed',
      'email_change_notification_sent',
    ]));
    expect(JSON.stringify(auditEvents)).not.toContain(currentToken);
    expect(JSON.stringify(auditEvents)).not.toContain(proposedToken);
    expect(firstSession.refreshToken).not.toBe('');
    expect(secondSession.refreshToken).not.toBe('');
  }, DATABASE_TEST_TIMEOUT_MS);

  it('serializes competing email-change requests and invalidates the replaced request challenges', async () => {
    const user = await createActiveFixture();
    emailChangeDeliveries.length = 0;
    const outcomes = await Promise.all([
      requestFixtureEmailChange(user.id, 'first-target@example.test'),
      requestFixtureEmailChange(user.id, 'second-target@example.test'),
    ]);

    expect(outcomes).toEqual([
      { requested: true, confirmationsRequired: 2 },
      { requested: true, confirmationsRequired: 2 },
    ]);
    const requests = await prisma!.emailChangeRequest.findMany({
      where: { userId: user.id },
      orderBy: { requestedAt: 'asc' },
      select: { id: true, status: true, proposedEmail: true },
    });
    expect(requests).toHaveLength(2);
    expect(requests.map(({ status }) => status).sort()).toEqual(['PENDING', 'REPLACED']);
    expect(requests.find(({ status }) => status === 'PENDING')?.proposedEmail)
      .toMatch(/^(first|second)-target@example\.test$/);
    await expect(prisma!.emailVerificationToken.count({
      where: { emailChangeRequestId: requests.find(({ status }) => status === 'REPLACED')!.id, usedAt: { not: null } },
    })).resolves.toBe(2);
    await expect(prisma!.emailChangeRequest.count({
      where: { userId: user.id, status: 'PENDING' },
    })).resolves.toBe(1);
    expect(emailChangeDeliveries).toHaveLength(4);
  }, DATABASE_TEST_TIMEOUT_MS);

  it('serializes confirmations from both addresses and rejects replay after completion', async () => {
    const user = await createActiveFixture();
    await authSessionService.createSession(user, {});
    emailChangeDeliveries.length = 0;
    await requestFixtureEmailChange(user.id, 'concurrent-target@example.test');
    const currentToken = emailChangeDeliveries.find(({ side }) => side === 'current')!.token;
    const proposedToken = emailChangeDeliveries.find(({ side }) => side === 'proposed')!.token;

    const outcomes = await Promise.allSettled([
      confirmFixtureChallenge(currentToken),
      confirmFixtureChallenge(proposedToken),
    ]);
    const completed = outcomes.filter(
      (outcome) => outcome.status === 'fulfilled' && outcome.value.completed,
    );
    const waiting = outcomes.filter(
      (outcome) => outcome.status === 'fulfilled' && !outcome.value.completed,
    );
    expect(completed).toHaveLength(1);
    expect(waiting).toHaveLength(1);
    await expect(prisma!.user.findUnique({
      where: { id: user.id },
      select: { email: true },
    })).resolves.toEqual({ email: 'concurrent-target@example.test' });

    await expect(confirmFixtureChallenge(currentToken))
      .rejects.toMatchObject({ status: 400 });
    await expect(prisma!.emailChangeRequest.count({
      where: { userId: user.id, status: 'COMPLETED' },
    })).resolves.toBe(1);
    await expect(prisma!.authSession.count({
      where: { userId: user.id, revokedReason: 'email_changed', revokedAt: { not: null } },
    })).resolves.toBe(1);
  }, DATABASE_TEST_TIMEOUT_MS);

  it('expires an email-change challenge without replacing the email or revoking sessions', async () => {
    const user = await createActiveFixture();
    await authSessionService.createSession(user, {});
    emailChangeDeliveries.length = 0;
    await requestFixtureEmailChange(user.id, 'expired-target@example.test');
    const currentToken = emailChangeDeliveries.find(({ side }) => side === 'current')!.token;
    const pendingRequest = await prisma!.emailChangeRequest.findFirstOrThrow({
      where: { userId: user.id, status: 'PENDING' },
      select: { id: true },
    });
    await prisma!.emailChangeRequest.update({
      where: { id: pendingRequest.id },
      data: { expiresAt: new Date(Date.now() - 1_000) },
    });

    await expect(confirmFixtureChallenge(currentToken))
      .rejects.toMatchObject({ status: 400 });
    await expect(prisma!.user.findUnique({
      where: { id: user.id },
      select: { email: true },
    })).resolves.toEqual({ email: user.email });
    await expect(prisma!.emailChangeRequest.findUnique({
      where: { id: pendingRequest.id },
      select: { status: true, proposedEmail: true },
    })).resolves.toEqual({ status: 'EXPIRED', proposedEmail: null });
    await expect(prisma!.authSession.count({
      where: { userId: user.id, revokedAt: { not: null } },
    })).resolves.toBe(0);
    await expect(prisma!.verificationAuditEvent.findFirst({
      where: {
        userId: user.id,
        requestId: pendingRequest.id,
        eventType: 'email_change_expired',
      },
    })).resolves.toMatchObject({ outcome: 'success' });
  }, DATABASE_TEST_TIMEOUT_MS);

  it('enforces the resend cooldown for concurrent requests', async () => {
    if (!prisma) throw new Error('Integration database is not initialized.');
    const email = `resend-${randomUUID()}@example.test`;
    const user = await prisma.user.create({
      data: { email, status: 'PENDING_VERIFICATION' },
      select: { id: true },
    });
    fixtureUserIds.push(user.id);
    const clientAddress = uniqueClientAddress();
    trackRateLimit('resend-verification-email', email);
    trackRateLimit('resend-verification-ip', clientAddress);

    const responses = await Promise.all([
      request(app!.getHttpServer())
        .post('/identity/resend-verification')
        .set('x-forwarded-for', clientAddress)
        .send({ email }),
      request(app!.getHttpServer())
        .post('/identity/resend-verification')
        .set('x-forwarded-for', clientAddress)
        .send({ email }),
    ]);

    expect(responses.map((response) => response.status)).toEqual([201, 201]);
    expect(responses.map((response) => response.body)).toEqual([
      { accepted: true },
      { accepted: true },
    ]);
    await expect(prisma.emailVerificationToken.count({
      where: { userId: user.id },
    })).resolves.toBe(1);
  }, DATABASE_TEST_TIMEOUT_MS);
});