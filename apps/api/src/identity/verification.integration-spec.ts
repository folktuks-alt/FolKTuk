import { ValidationPipe } from '@nestjs/common';
import type { INestApplication } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtModule } from '@nestjs/jwt';
import { Test } from '@nestjs/testing';
import { afterAll, beforeAll, describe, expect, it, jest } from '@jest/globals';
import { createHash, randomBytes, randomUUID } from 'node:crypto';
import request from 'supertest';
import { getRuntimeDatabaseUrl } from '../prisma/database-config';
import { PrismaService } from '../prisma/prisma.service';
import { IdentityController } from './identity.controller';
import { IdentityService } from './identity.service';
import { AuthSessionService } from './auth-session.service';
import { AuthCryptoService } from './auth-crypto.service';
import { jwtModuleOptions } from './jwt-config';
import { VerificationEmailService } from './verification-email.service';

type AccountStatus = 'PENDING_VERIFICATION' | 'DEACTIVATED';
const DATABASE_TEST_TIMEOUT_MS = 15_000;

let prisma: PrismaService | undefined;
let app: INestApplication | undefined;
const fixtureUserIds: string[] = [];
const rateLimitHashes: string[] = [];
const resendRateLimitHashes: string[] = [];

function sha256(value: string) {
  return createHash('sha256').update(value).digest('hex');
}

async function createVerificationFixture(
  status: AccountStatus = 'PENDING_VERIFICATION',
  expiresAt = new Date(Date.now() + 60_000),
) {
  if (!prisma) throw new Error('Integration database is not initialized.');

  const rawToken = randomBytes(32).toString('base64url');
  const tokenHash = sha256(rawToken);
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
  rateLimitHashes.push(sha256(tokenHash));

  return { userId: user.id, rawToken, tokenHash };
}

describe('email verification database integration', () => {
  beforeAll(async () => {
    getRuntimeDatabaseUrl();
    const connectedPrisma = new PrismaService();
    prisma = connectedPrisma;
    await connectedPrisma.$connect().catch((cause: unknown) => {
      throw new Error(
        'Email verification integration tests require a reachable dedicated TEST_DATABASE_URL database.',
        { cause },
      );
    });

    const testingModule = await Test.createTestingModule({
      imports: [JwtModule.register(jwtModuleOptions('integration-test-secret'))],
      controllers: [IdentityController],
      providers: [
        { provide: PrismaService, useValue: connectedPrisma },
        { provide: ConfigService, useValue: new ConfigService({ APP_ENV: 'test' }) },
        {
          provide: AuthSessionService,
          useValue: {
            refresh: jest.fn(),
            revokeSession: jest.fn(),
            listSessions: jest.fn(),
            revokeOtherSessions: jest.fn(),
          },
        },
        {
          provide: VerificationEmailService,
          useValue: new VerificationEmailService(new ConfigService({})),
        },
        {
          provide: AuthCryptoService,
          useValue: { hashValue: jest.fn().mockReturnValue('test-hash') },
        },
        {
          provide: IdentityService,
          useFactory: (
            prismaService: PrismaService,
            verificationEmailService: VerificationEmailService,
            authSessionService: AuthSessionService,
            authCrypto: AuthCryptoService,
          ) =>
            new IdentityService(
              prismaService,
              verificationEmailService,
              authSessionService,
              authCrypto,
            ),
          inject: [
            PrismaService,
            VerificationEmailService,
            AuthSessionService,
            AuthCryptoService,
          ],
        },
      ],
    }).compile();
    app = testingModule.createNestApplication();
    app.useGlobalPipes(new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
    }));
    await app.init();
  });

  afterAll(async () => {
    await app?.close();
    if (!prisma) return;

    if (rateLimitHashes.length > 0) {
      await prisma.verificationRateLimit.deleteMany({
        where: {
          operation: 'verify-email',
          keyHash: { in: rateLimitHashes },
        },
      });
    }
    if (resendRateLimitHashes.length > 0) {
      await prisma.verificationRateLimit.deleteMany({
        where: {
          operation: 'resend-verification',
          keyHash: { in: resendRateLimitHashes },
        },
      });
    }
    if (fixtureUserIds.length > 0) {
      await prisma.user.deleteMany({ where: { id: { in: fixtureUserIds } } });
    }
    await prisma.$disconnect();
  });

  it('verifies a valid token and returns no token material', async () => {
    const fixture = await createVerificationFixture();
    const response = await request(app!.getHttpServer())
      .post('/identity/verify-email')
      .send({ token: fixture.rawToken })
      .expect(201);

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
        .send({ token: fixture.rawToken }),
      request(app!.getHttpServer())
        .post('/identity/verify-email')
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

  it('enforces the resend cooldown for concurrent requests', async () => {
    if (!prisma) throw new Error('Integration database is not initialized.');
    const email = `resend-${randomUUID()}@example.test`;
    const user = await prisma.user.create({
      data: { email, status: 'PENDING_VERIFICATION' },
      select: { id: true },
    });
    fixtureUserIds.push(user.id);
    resendRateLimitHashes.push(sha256(email));

    const responses = await Promise.all([
      request(app!.getHttpServer())
        .post('/identity/resend-verification')
        .send({ email }),
      request(app!.getHttpServer())
        .post('/identity/resend-verification')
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
