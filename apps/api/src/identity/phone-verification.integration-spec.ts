import { randomUUID } from 'node:crypto';
import type { INestApplication } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtModule, JwtService } from '@nestjs/jwt';
import { Test } from '@nestjs/testing';
import { afterAll, beforeAll, describe, expect, it, jest } from '@jest/globals';
import request from 'supertest';
import databaseTestGuard from '../../test/database-test-guard.cjs';
import { PrismaService } from '../prisma/prisma.service';
import { IdentityController } from './identity.controller';
import { JwtAuthGuard } from './guards/jwt-auth.guard';
import { jwtModuleOptions } from './jwt-config';
import { IdentityService, REQUIRED_POLICIES } from './identity.service';
import { AuthSessionService } from './auth-session.service';
import { RecoveryService } from './recovery.service';
import { AccountLifecycleService } from './account-lifecycle.service';
import { MfaService } from './mfa.service';
import { PersonalDataExportService } from './personal-data-export.service';
import {
  PHONE_VERIFICATION_PROVIDER,
  PhoneVerificationProvider,
  PhoneVerificationService,
} from './phone-verification.service';

const TEST_JWT_SECRET = 'phone-verification-integration-test-secret-not-for-deployment';
const PHONE_MIGRATION = '20261121160000_add_optional_phone_verification';
const DATABASE_TEST_TIMEOUT_MS = 30_000;
const { verifyTestDatabaseTarget } = databaseTestGuard as {
  verifyTestDatabaseTarget: (configuration: NodeJS.ProcessEnv) => Promise<void>;
};

let prisma: PrismaService | undefined;
let app: INestApplication | undefined;
let jwtService: JwtService;
let provider: jest.Mocked<PhoneVerificationProvider>;
const fixtureUserIds: string[] = [];

async function createOwner() {
  const suffix = randomUUID();
  const user = await prisma!.user.create({
    data: {
      email: `phone-${suffix}@example.test`,
      emailVerifiedAt: new Date(),
      status: 'ACTIVE',
      profile: {
        create: {
          username: `f@phone_${suffix.slice(0, 8)}`,
          displayName: 'Phone Owner',
          interests: [],
          visibility: 'PRIVATE',
        },
      },
    },
    select: { id: true, email: true },
  });
  fixtureUserIds.push(user.id);
  await prisma!.policyAcceptance.createMany({
    data: REQUIRED_POLICIES.map(({ policyId, version }) => ({
      userId: user.id,
      policyId,
      version,
    })),
  });
  return user;
}

async function createSession(user: { id: string; email: string }) {
  const now = new Date();
  const session = await prisma!.authSession.create({
    data: {
      id: randomUUID(),
      userId: user.id,
      idleExpiresAt: new Date(now.getTime() + 60_000),
      absoluteExpiresAt: new Date(now.getTime() + 120_000),
    },
    select: { id: true },
  });
  return jwtService.signAsync({
    userId: user.id,
    email: user.email,
    sid: session.id,
  });
}

describe('optional phone verification database integration', () => {
  beforeAll(async () => {
    await verifyTestDatabaseTarget(process.env);
    prisma = new PrismaService();
    await prisma.$connect();

    const config = new ConfigService({
      ...process.env,
      JWT_SECRET: TEST_JWT_SECRET,
      APP_ENV: 'test',
    });
    provider = {
      sendVerificationCode: jest.fn<(phoneNumber: string, code: string, expiresAt: Date) => Promise<boolean>>().mockResolvedValue(true),
    };

    const testingModule = await Test.createTestingModule({
      imports: [JwtModule.register(jwtModuleOptions(TEST_JWT_SECRET))],
      controllers: [IdentityController],
      providers: [
        { provide: PrismaService, useValue: prisma },
        { provide: ConfigService, useValue: config },
        { provide: IdentityService, useValue: {} },
        { provide: AuthSessionService, useValue: {} },
        { provide: RecoveryService, useValue: {} },
        { provide: AccountLifecycleService, useValue: {} },
        { provide: MfaService, useValue: {} },
        { provide: PersonalDataExportService, useValue: {} },
        PhoneVerificationService,
        { provide: PHONE_VERIFICATION_PROVIDER, useValue: provider },
        JwtAuthGuard,
      ],
    }).compile();

    app = testingModule.createNestApplication();
    await app.init();
    jwtService = app.get(JwtService);
  }, DATABASE_TEST_TIMEOUT_MS);

  it('has the optional phone migration applied on the guarded Test database', async () => {
    const migrations = await prisma!.$queryRaw<
      { finished_at: Date | null; rolled_back_at: Date | null }[]
    >`
      SELECT "finished_at", "rolled_back_at"
      FROM "_prisma_migrations"
      WHERE "migration_name" = ${PHONE_MIGRATION}
    `;

    expect(migrations).toHaveLength(1);
    expect(migrations[0].finished_at).toBeInstanceOf(Date);
    expect(migrations[0].rolled_back_at).toBeNull();
  }, DATABASE_TEST_TIMEOUT_MS);

  afterAll(async () => {
    if (app) await app.close();
    if (!prisma) return;
    if (fixtureUserIds.length > 0) {
      await prisma.authSession.deleteMany({ where: { userId: { in: fixtureUserIds } } });
      await prisma.policyAcceptance.deleteMany({ where: { userId: { in: fixtureUserIds } } });
      await prisma.user.deleteMany({ where: { id: { in: fixtureUserIds } } });
    }
    await prisma.$disconnect();
  });

  it('requests and verifies a private phone for the authenticated owner', async () => {
    const owner = await createOwner();
    const accessToken = await createSession(owner);

    await request(app!.getHttpServer())
      .post('/identity/profile/phone/request')
      .set('Authorization', `Bearer ${accessToken}`)
      .send({ phoneNumber: '+971501234567' })
      .expect(201)
      .expect(({ body }) => expect(body.requested).toBe(true));

    const code = provider.sendVerificationCode.mock.calls.at(-1)?.[1];
    expect(code).toMatch(/^\d{6}$/);

    await request(app!.getHttpServer())
      .post('/identity/profile/phone/confirm')
      .set('Authorization', `Bearer ${accessToken}`)
      .send({ code })
      .expect(201)
      .expect(({ body }) => expect(body.verified).toBe(true));

    await request(app!.getHttpServer())
      .get('/identity/profile/phone')
      .set('Authorization', `Bearer ${accessToken}`)
      .expect(200)
      .expect(({ body }) => {
        expect(body.verified).toBe(true);
        expect(body.phoneNumber).not.toBe('+971501234567');
        expect(body.phoneNumber).toContain('4567');
      });
  }, DATABASE_TEST_TIMEOUT_MS);

  it('rejects invalid codes and permits removing the verified phone', async () => {
    const owner = await createOwner();
    const accessToken = await createSession(owner);

    await request(app!.getHttpServer())
      .post('/identity/profile/phone/request')
      .set('Authorization', `Bearer ${accessToken}`)
      .send({ phoneNumber: '+971502345678' })
      .expect(201);

    const deliveredCode = provider.sendVerificationCode.mock.calls.at(-1)?.[1];
    const wrongCode = deliveredCode === '654321' ? '123456' : '654321';
    await request(app!.getHttpServer())
      .post('/identity/profile/phone/confirm')
      .set('Authorization', `Bearer ${accessToken}`)
      .send({ code: wrongCode })
      .expect(401);

    const profileBefore = await prisma!.profile.findUnique({
      where: { userId: owner.id },
      select: { phoneNumber: true, phoneVerifiedAt: true },
    });
    expect(profileBefore).toEqual({ phoneNumber: null, phoneVerifiedAt: null });

    await request(app!.getHttpServer())
      .delete('/identity/profile/phone')
      .set('Authorization', `Bearer ${accessToken}`)
      .expect(200)
      .expect(({ body }) => expect(body.removed).toBe(true));
  }, DATABASE_TEST_TIMEOUT_MS);

  it('requires authentication for phone verification routes', async () => {
    await request(app!.getHttpServer())
      .post('/identity/profile/phone/request')
      .send({ phoneNumber: '+971503456789' })
      .expect(401);
  }, DATABASE_TEST_TIMEOUT_MS);

  it('keeps verified phone status scoped to its authenticated owner', async () => {
    const owner = await createOwner();
    const otherOwner = await createOwner();
    const ownerToken = await createSession(owner);
    const otherOwnerToken = await createSession(otherOwner);

    await request(app!.getHttpServer())
      .post('/identity/profile/phone/request')
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({ phoneNumber: '+971504567890' })
      .expect(201);
    const code = provider.sendVerificationCode.mock.calls.at(-1)?.[1];
    expect(code).toMatch(/^\d{6}$/);

    await request(app!.getHttpServer())
      .post('/identity/profile/phone/confirm')
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({ code })
      .expect(201);

    await request(app!.getHttpServer())
      .get('/identity/profile/phone')
      .set('Authorization', `Bearer ${otherOwnerToken}`)
      .expect(200)
      .expect(({ body }) => expect(body).toMatchObject({
        phoneNumber: null,
        verified: false,
        verifiedAt: null,
      }));
  }, DATABASE_TEST_TIMEOUT_MS);
});
