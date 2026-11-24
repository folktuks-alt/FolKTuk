import { randomUUID } from 'node:crypto';
import { ConfigService } from '@nestjs/config';
import { JwtModule, JwtService } from '@nestjs/jwt';
import { Test } from '@nestjs/testing';
import type { INestApplication } from '@nestjs/common';
import { afterAll, beforeAll, describe, expect, it } from '@jest/globals';
import request from 'supertest';
import { strFromU8, unzipSync } from 'fflate';
import databaseTestGuard from '../../test/database-test-guard.cjs';
import { PrismaService } from '../prisma/prisma.service';
import { IdentityController } from './identity.controller';
import { PersonalDataExportService } from './personal-data-export.service';
import { JwtAuthGuard } from './guards/jwt-auth.guard';
import { IdentityService, REQUIRED_POLICIES } from './identity.service';
import { jwtModuleOptions } from './jwt-config';
import { AuthSessionService } from './auth-session.service';
import { RecoveryService } from './recovery.service';
import { AccountLifecycleService } from './account-lifecycle.service';
import { MfaService } from './mfa.service';

const DATABASE_TEST_TIMEOUT_MS = 30_000;
const TEST_JWT_SECRET = 'personal-data-export-integration-test-secret-not-for-deployment';
const { verifyTestDatabaseTarget } = databaseTestGuard as {
  verifyTestDatabaseTarget: (configuration: NodeJS.ProcessEnv) => Promise<void>;
};

let prisma: PrismaService | undefined;
let exportService: PersonalDataExportService;
let jwtService: JwtService;
let app: INestApplication | undefined;
const fixtureUserIds: string[] = [];

async function createFixtureUser(label: string) {
  if (!prisma) throw new Error('Integration database is not initialized.');
  const suffix = randomUUID();
  const user = await prisma.user.create({
    data: {
      email: `${label}-${suffix}@example.test`,
      emailVerifiedAt: new Date(),
      status: 'ACTIVE',
      profile: {
        create: {
          username: `f@${label}_${suffix.slice(0, 8)}`,
          displayName: `${label} ${suffix.slice(0, 8)}`,
          legalName: `Legal ${label}`,
          interests: ['Music'],
          visibility: 'PUBLIC',
        },
      },
    },
    select: { id: true, email: true },
  });
  fixtureUserIds.push(user.id);
  await prisma.policyAcceptance.createMany({
    data: REQUIRED_POLICIES.map(({ policyId, version }) => ({
      userId: user.id,
      policyId,
      version,
    })),
  });
  return user;
}

async function createHttpSession(
  user: { id: string; email: string },
  options: { revokedAt?: Date | null; idleExpiresAt?: Date; absoluteExpiresAt?: Date } = {},
) {
  if (!prisma) throw new Error('Integration database is not initialized.');
  const now = new Date();
  const session = await prisma.authSession.create({
    data: {
      id: randomUUID(),
      userId: user.id,
      revokedAt: options.revokedAt ?? null,
      idleExpiresAt: options.idleExpiresAt ?? new Date(now.getTime() + 60_000),
      absoluteExpiresAt: options.absoluteExpiresAt ?? new Date(now.getTime() + 120_000),
    },
    select: { id: true },
  });
  const accessToken = await jwtService.signAsync({
    userId: user.id,
    email: user.email,
    sid: session.id,
  });
  return { accessToken, sessionId: session.id };
}

describe('personal data export database integration', () => {
  beforeAll(async () => {
    await verifyTestDatabaseTarget(process.env);
    prisma = new PrismaService();
    await prisma.$connect();

    const exportTable = await prisma.$queryRaw<Array<{ exists: boolean }>>`
      SELECT EXISTS (
        SELECT 1
        FROM information_schema.tables
        WHERE table_schema = 'public'
          AND table_name = 'PersonalDataExport'
      ) AS exists
    `;
    if (!exportTable[0]?.exists) {
      throw new Error(
        'The personal data export migration must be applied to the Neon Test branch before this integration suite runs.',
      );
    }

    exportService = new PersonalDataExportService(prisma);
    const config = new ConfigService({
      ...process.env,
      JWT_SECRET: TEST_JWT_SECRET,
      APP_ENV: 'test',
    });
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
        { provide: PersonalDataExportService, useValue: exportService },
        JwtAuthGuard,
      ],
    }).compile();
    app = testingModule.createNestApplication();
    await app.init();
    jwtService = app.get(JwtService);
  }, DATABASE_TEST_TIMEOUT_MS);

  afterAll(async () => {
    if (app) {
      await app.close();
      app = undefined;
    }
    if (!prisma) return;
    const cleanupFailures: Array<{ label: string; error: unknown }> = [];
    const attemptCleanup = async (label: string, cleanup: () => Promise<unknown>) => {
      try {
        await cleanup();
      } catch (error) {
        cleanupFailures.push({ label, error });
      }
    };

    if (fixtureUserIds.length > 0) {
      await attemptCleanup('personal data exports', () =>
        prisma!.personalDataExport.deleteMany({
          where: { userId: { in: fixtureUserIds } },
        }),
      );
      await attemptCleanup('comments', () =>
        prisma!.comment.deleteMany({
          where: { authorId: { in: fixtureUserIds } },
        }),
      );
      await attemptCleanup('posts', () =>
        prisma!.post.deleteMany({
          where: { authorId: { in: fixtureUserIds } },
        }),
      );
      await attemptCleanup('audit events', () =>
        prisma!.authAuditEvent.deleteMany({
          where: { userId: { in: fixtureUserIds } },
        }),
      );
      await attemptCleanup('fixture users', () =>
        prisma!.user.deleteMany({
          where: { id: { in: fixtureUserIds } },
        }),
      );
    }
    await attemptCleanup('database disconnect', () => prisma!.$disconnect());
    if (cleanupFailures.length > 0) {
      throw new AggregateError(
        cleanupFailures.map(({ error }) => error),
        `Integration fixture cleanup failed: ${cleanupFailures.map(({ label }) => label).join(', ')}.`,
      );
    }
  });

  it('creates an authorized owner-scoped export and includes account-owned data', async () => {
    const owner = await createFixtureUser('export-owner');
    const post = await prisma!.post.create({
      data: {
        title: `export-${randomUUID()}`,
        content: 'owner post fixture',
        authorId: owner.id,
        published: true,
      },
    });
    const comment = await prisma!.comment.create({
      data: {
        content: 'owner comment fixture',
        postId: post.id,
        authorId: owner.id,
      },
    });
    const actor = await createFixtureUser('export-actor');
    await prisma!.notification.create({
      data: {
        recipientId: owner.id,
        actorId: actor.id,
        type: 'COMMENT',
        targetId: post.id,
      },
    });
    const result = await exportService.requestExport(owner.id);

    expect(result.status).toBe('READY');
    expect(result.expiresAt.getTime()).toBeGreaterThan(result.createdAt.getTime());

    const record = await prisma!.personalDataExport.findUnique({
      where: { id: result.id },
      select: { id: true, userId: true, status: true, expiresAt: true },
    });
    expect(record).toEqual(expect.objectContaining({
      id: result.id,
      userId: owner.id,
      status: 'READY',
    }));

    const archive = await exportService.getDownload(owner.id, result.id);
    expect(Buffer.isBuffer(archive)).toBe(true);

    const auditEvents = await prisma!.authAuditEvent.findMany({
      where: {
        userId: owner.id,
        eventType: {
          in: [
            'personal_data_export_requested',
            'personal_data_export_ready',
            'personal_data_export_downloaded',
          ],
        },
      },
      select: { eventType: true, outcome: true, reason: true },
    });
    expect(auditEvents).toEqual(expect.arrayContaining([
      expect.objectContaining({
        eventType: 'personal_data_export_requested',
        outcome: 'success',
        reason: 'owner_request',
      }),
      expect.objectContaining({
        eventType: 'personal_data_export_ready',
        outcome: 'success',
        reason: 'archive_ready',
      }),
      expect.objectContaining({
        eventType: 'personal_data_export_downloaded',
        outcome: 'success',
        reason: 'owner_download',
      }),
    ]));

    const files = unzipSync(archive);
    expect(Object.keys(files).sort()).toEqual([
      'README.txt',
      'account.json',
      'comments.json',
      'communities.json',
      'notifications.json',
      'posts.json',
      'profile.json',
      'reactions.json',
    ]);

    const account = JSON.parse(strFromU8(files['account.json']));
    expect(account).toEqual(expect.objectContaining({
      id: owner.id,
      email: owner.email,
    }));

    const posts = JSON.parse(strFromU8(files['posts.json']));
    expect(posts).toEqual(expect.arrayContaining([
      expect.objectContaining({ id: post.id, title: post.title }),
    ]));

    const comments = JSON.parse(strFromU8(files['comments.json']));
    expect(comments).toEqual(expect.arrayContaining([
      expect.objectContaining({ id: comment.id, postId: post.id }),
    ]));
    const notifications = JSON.parse(strFromU8(files['notifications.json']));
    expect(notifications).toEqual(expect.arrayContaining([
      expect.objectContaining({ type: 'COMMENT', read: false }),
    ]));
    expect(notifications).not.toContainEqual(expect.objectContaining({
      actorId: actor.id,
    }));
    expect(notifications).not.toContainEqual(expect.objectContaining({
      recipientId: owner.id,
    }));
    expect(notifications).not.toContainEqual(expect.objectContaining({
      targetId: post.id,
    }));
  }, DATABASE_TEST_TIMEOUT_MS);

  it('denies cross-account download and rejects a deleted account', async () => {
    const owner = await createFixtureUser('export-owner-two');
    const outsider = await createFixtureUser('export-outsider');
    const result = await exportService.requestExport(owner.id);

    await expect(exportService.getDownload(outsider.id, result.id))
      .rejects.toMatchObject({ status: 404 });

    await prisma!.user.update({
      where: { id: owner.id },
      data: { status: 'DELETED' },
    });
    await expect(exportService.requestExport(owner.id))
      .rejects.toMatchObject({ status: 404 });
  }, DATABASE_TEST_TIMEOUT_MS);

  it('expires an export after the 24-hour availability period', async () => {
    const owner = await createFixtureUser('export-expiry');
    const result = await exportService.requestExport(owner.id);

    await prisma!.personalDataExport.update({
      where: { id: result.id },
      data: { expiresAt: new Date(Date.now() - 1000) },
    });
    await expect(exportService.getDownload(owner.id, result.id))
      .rejects.toMatchObject({ status: 410 });
  }, DATABASE_TEST_TIMEOUT_MS);

  it('downloads an authenticated owner export through HTTP with no-store protection', async () => {
    const owner = await createFixtureUser('export-http-owner');
    const { accessToken } = await createHttpSession(owner);

    const requested = await request(app!.getHttpServer())
      .post('/identity/data-export/request')
      .set('Authorization', `Bearer ${accessToken}`)
      .send({})
      .expect(201);

    expect(requested.body.status).toBe('READY');
    expect(requested.body.expiresAt).toBeTruthy();
    const availabilityMs =
      new Date(requested.body.expiresAt).getTime() -
      new Date(requested.body.createdAt).getTime();
    expect(availabilityMs).toBeGreaterThanOrEqual(24 * 60 * 60 * 1000 - 5_000);
    expect(availabilityMs).toBeLessThanOrEqual(24 * 60 * 60 * 1000);

    const downloaded = await request(app!.getHttpServer())
      .get(`/identity/data-export/${requested.body.id}/download`)
      .set('Authorization', `Bearer ${accessToken}`)
      .buffer(true)
      .parse((response, callback) => {
        const chunks: Buffer[] = [];
        response.on('data', (chunk: Buffer | string) =>
          chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk)),
        );
        response.on('end', () => callback(null, Buffer.concat(chunks)));
      })
      .expect(200);

    expect(downloaded.headers['cache-control']).toBe('no-store');
    expect(downloaded.headers['content-type']).toContain('application/zip');
    expect(Buffer.isBuffer(downloaded.body)).toBe(true);

    const files = unzipSync(downloaded.body);
    expect(Object.keys(files).sort()).toContain('account.json');
  }, DATABASE_TEST_TIMEOUT_MS);

  it('returns HTTP 410 for expired exports and denies cross-account downloads', async () => {
    const owner = await createFixtureUser('export-http-owner-two');
    const outsider = await createFixtureUser('export-http-outsider');
    const ownerSession = await createHttpSession(owner);
    const outsiderSession = await createHttpSession(outsider);

    const requested = await request(app!.getHttpServer())
      .post('/identity/data-export/request')
      .set('Authorization', `Bearer ${ownerSession.accessToken}`)
      .send({})
      .expect(201);

    await request(app!.getHttpServer())
      .get(`/identity/data-export/${requested.body.id}/download`)
      .set('Authorization', `Bearer ${outsiderSession.accessToken}`)
      .expect(404);

    await prisma!.personalDataExport.update({
      where: { id: requested.body.id },
      data: { expiresAt: new Date(Date.now() - 1000) },
    });
    await request(app!.getHttpServer())
      .get(`/identity/data-export/${requested.body.id}/download`)
      .set('Authorization', `Bearer ${ownerSession.accessToken}`)
      .expect(410);
  }, DATABASE_TEST_TIMEOUT_MS);

  it('denies export routes for missing, invalid, revoked and expired sessions', async () => {
    const owner = await createFixtureUser('export-http-session');

    await request(app!.getHttpServer())
      .post('/identity/data-export/request')
      .send({})
      .expect(401);

    await request(app!.getHttpServer())
      .post('/identity/data-export/request')
      .set('Authorization', 'Bearer invalid-token')
      .send({})
      .expect(401);

    const revoked = await createHttpSession(owner, { revokedAt: new Date() });
    await request(app!.getHttpServer())
      .post('/identity/data-export/request')
      .set('Authorization', `Bearer ${revoked.accessToken}`)
      .send({})
      .expect(401);

    const now = Date.now();
    const expiredSession = await prisma!.authSession.create({
      data: {
        id: randomUUID(),
        userId: owner.id,
        createdAt: new Date(now - 120_000),
        idleExpiresAt: new Date(now - 1_000),
        absoluteExpiresAt: new Date(now - 500),
      },
      select: { id: true },
    });
    const expiredAccessToken = await jwtService.signAsync({
      userId: owner.id,
      email: owner.email,
      sid: expiredSession.id,
    });
    await request(app!.getHttpServer())
      .get('/identity/data-export')
      .set('Authorization', `Bearer ${expiredAccessToken}`)
      .expect(401);
  }, DATABASE_TEST_TIMEOUT_MS);
});
