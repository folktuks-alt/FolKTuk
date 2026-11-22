import { randomUUID } from 'node:crypto';
import type { INestApplication } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtModule, JwtService } from '@nestjs/jwt';
import { Test } from '@nestjs/testing';
import { afterAll, beforeAll, describe, expect, it } from '@jest/globals';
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
import { PhoneVerificationService } from './phone-verification.service';

const TEST_JWT_SECRET = 'represented-identity-integration-test-secret-not-for-deployment';
const DATABASE_TEST_TIMEOUT_MS = 30_000;
const MIGRATION_NAME = '20261121173500_add_profile_represented_identity';

let prisma: PrismaService | undefined;
let app: INestApplication | undefined;
const fixtureUserIds: string[] = [];

describe('M1-062 represented identity database integration', () => {
  beforeAll(async () => {
    const { verifyTestDatabaseTarget } = databaseTestGuard as {
      verifyTestDatabaseTarget: (configuration: NodeJS.ProcessEnv) => Promise<void>;
    };
    await verifyTestDatabaseTarget(process.env);
    prisma = new PrismaService();
    await prisma.$connect();

    const testingModule = await Test.createTestingModule({
      imports: [JwtModule.register(jwtModuleOptions(TEST_JWT_SECRET))],
      controllers: [IdentityController],
      providers: [
        { provide: PrismaService, useValue: prisma },
        { provide: ConfigService, useValue: new ConfigService({ ...process.env, JWT_SECRET: TEST_JWT_SECRET, APP_ENV: 'test' }) },
        { provide: IdentityService, useValue: {} },
        { provide: AuthSessionService, useValue: {} },
        { provide: RecoveryService, useValue: {} },
        { provide: AccountLifecycleService, useValue: {} },
        { provide: MfaService, useValue: {} },
        { provide: PersonalDataExportService, useValue: {} },
        PhoneVerificationService,
        JwtAuthGuard,
      ],
    }).compile();

    app = testingModule.createNestApplication();
    await app.init();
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

  it('records the migration as applied', async () => {
    const migrations = await prisma!.$queryRaw<
      { migration_name: string; finished_at: Date | null; rolled_back_at: Date | null }[]
    >`
      SELECT "migration_name", "finished_at", "rolled_back_at"
      FROM "_prisma_migrations"
      WHERE "migration_name" = ${MIGRATION_NAME}
    `;

    expect(migrations).toHaveLength(1);
    expect(migrations[0].migration_name).toBe(MIGRATION_NAME);
    expect(migrations[0].finished_at).toBeInstanceOf(Date);
    expect(migrations[0].rolled_back_at).toBeNull();
  }, DATABASE_TEST_TIMEOUT_MS);

  it('backfills existing profiles as individual while preserving controlling-user ownership', async () => {
    const existingProfiles = await prisma!.profile.findMany({
      select: {
        userId: true,
        username: true,
        displayName: true,
        representationType: true,
        organizationName: true,
        user: {
          select: { id: true },
        },
      },
    });

    expect(existingProfiles.length).toBeGreaterThanOrEqual(0);
    for (const profile of existingProfiles) {
      expect(profile.representationType).toBe('INDIVIDUAL');
      expect(profile.organizationName).toBeNull();
      expect(profile.userId).toBe(profile.user.id);
      expect(profile.username).toEqual(expect.any(String));
      expect(profile.displayName).toEqual(expect.any(String));
    }
  }, DATABASE_TEST_TIMEOUT_MS);

  it('preserves profile data, defaults it to individual, and keeps controlling-user ownership', async () => {
    const suffix = randomUUID();
    const user = await prisma!.user.create({
      data: {
        email: `represented-${suffix}@example.test`,
        emailVerifiedAt: new Date(),
        status: 'ACTIVE',
        profile: {
          create: {
            username: `f@represented_${suffix.slice(0, 8)}`,
            displayName: 'Preserved Person',
            bio: 'Preserved biography',
            interests: ['Reading'],
            visibility: 'PUBLIC',
          },
        },
      },
      select: { id: true },
    });
    fixtureUserIds.push(user.id);

    await prisma!.policyAcceptance.createMany({
      data: REQUIRED_POLICIES.map(({ policyId, version }) => ({
        userId: user.id,
        policyId,
        version,
      })),
    });

    const profile = await prisma!.profile.findUnique({
      where: { userId: user.id },
    });

    expect(profile).toMatchObject({
      userId: user.id,
      username: expect.stringMatching(/^f@represented_/),
      displayName: 'Preserved Person',
      bio: 'Preserved biography',
      interests: ['Reading'],
      representationType: 'INDIVIDUAL',
      organizationName: null,
    });
  }, DATABASE_TEST_TIMEOUT_MS);

  it('persists an organization profile with its controlling user intact', async () => {
    const suffix = randomUUID();
    const user = await prisma!.user.create({
      data: {
        email: `organization-${suffix}@example.test`,
        emailVerifiedAt: new Date(),
        status: 'ACTIVE',
        profile: {
          create: {
            username: `f@organization_${suffix.slice(0, 8)}`,
            displayName: 'Organization Manager',
            representationType: 'ORGANIZATION',
            organizationName: 'FolkTuk Test Organization',
            interests: [],
            visibility: 'PUBLIC',
          },
        },
      },
      select: { id: true, profile: true },
    });
    fixtureUserIds.push(user.id);

    await prisma!.policyAcceptance.createMany({
      data: REQUIRED_POLICIES.map(({ policyId, version }) => ({
        userId: user.id,
        policyId,
        version,
      })),
    });

    const profile = await prisma!.profile.findUnique({
      where: { userId: user.id },
      select: {
        userId: true,
        username: true,
        displayName: true,
        representationType: true,
        organizationName: true,
      },
    });

    expect(profile).toEqual({
      userId: user.id,
      username: expect.stringMatching(/^f@organization_/),
      displayName: 'Organization Manager',
      representationType: 'ORGANIZATION',
      organizationName: 'FolkTuk Test Organization',
    });
  }, DATABASE_TEST_TIMEOUT_MS);
});
