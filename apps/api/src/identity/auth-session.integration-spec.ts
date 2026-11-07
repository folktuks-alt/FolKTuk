import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { afterAll, beforeAll, describe, expect, it } from '@jest/globals';
import { randomUUID } from 'node:crypto';
import { getRuntimeDatabaseUrl } from '../prisma/database-config';
import { PrismaService } from '../prisma/prisma.service';
import { AuthCryptoService } from './auth-crypto.service';
import { AuthSessionService } from './auth-session.service';
import { AuditRetentionService } from './audit-retention.service';
import { JwtAuthGuard } from './guards/jwt-auth.guard';
import { REQUIRED_POLICIES } from './identity.service';
import { jwtModuleOptions } from './jwt-config';
import { PostsGateway } from '../posts/posts.gateway';

const TEST_JWT_SECRET = 'integration-session-test-secret-not-for-deployment';
const DATABASE_TEST_TIMEOUT_MS = 30_000;

let prisma: PrismaService | undefined;
let authSessionService: AuthSessionService;
let auditRetentionService: AuditRetentionService;
let jwtService: JwtService;
const fixtureUserIds: string[] = [];
const fixtureAuditEventIds: string[] = [];

type SocketPacketMiddleware = (
  packet: unknown[],
  next: (error?: Error) => void,
) => void;

async function createActiveUser() {
  if (!prisma) throw new Error('Integration database is not initialized.');
  const user = await prisma.user.create({
    data: {
      email: `session-${randomUUID()}@example.test`,
      emailVerifiedAt: new Date(),
      status: 'ACTIVE',
    },
    select: { id: true, email: true },
  });
  fixtureUserIds.push(user.id);
  return user;
}

async function createSession(user: { id: string; email: string }) {
  return authSessionService.createSession(user, {});
}

function createGuardContext(accessToken: string) {
  const request = {
    headers: { authorization: `Bearer ${accessToken}` },
    url: '/identity/me',
  };
  return {
    switchToHttp: () => ({ getRequest: () => request }),
  } as never;
}

async function expectAccessTokenRejected(accessToken: string) {
  const guard = new JwtAuthGuard(jwtService, prisma!);
  await expect(guard.canActivate(createGuardContext(accessToken))).rejects.toThrow(
    'Invalid or expired session',
  );
}

describe('authentication session database integration', () => {
  beforeAll(async () => {
    getRuntimeDatabaseUrl();
    prisma = new PrismaService();
    await prisma.$connect().catch((cause: unknown) => {
      throw new Error(
        'Authentication session integration tests require the dedicated TEST_DATABASE_URL database.',
        { cause },
      );
    });

    const config = new ConfigService({ JWT_SECRET: TEST_JWT_SECRET });
    jwtService = new JwtService(jwtModuleOptions(TEST_JWT_SECRET));
    authSessionService = new AuthSessionService(
      prisma,
      jwtService,
      new AuthCryptoService(config),
    );
    auditRetentionService = new AuditRetentionService(prisma);
  });

  afterAll(async () => {
    if (!prisma) return;
    if (fixtureAuditEventIds.length > 0) {
      await prisma.authAuditEvent.deleteMany({
        where: { id: { in: fixtureAuditEventIds } },
      });
    }
    if (fixtureUserIds.length > 0) {
      await prisma.user.deleteMany({ where: { id: { in: fixtureUserIds } } });
    }
    await prisma.$disconnect();
  });

  it('rotates a refresh token and returns the same successor for a same-key retry', async () => {
    const user = await createActiveUser();
    const original = await createSession(user);
    const sessionId = (await jwtService.verifyAsync<{ sid: string }>(original.accessToken)).sid;

    const rotated = await authSessionService.refresh(
      original.refreshToken,
      'integration-rotation-key-0001',
      {},
    );
    const retried = await authSessionService.refresh(
      original.refreshToken,
      'integration-rotation-key-0001',
      {},
    );

    expect(rotated.refreshToken).not.toBe(original.refreshToken);
    expect(retried.refreshToken).toBe(rotated.refreshToken);
    await expect(prisma!.authRefreshToken.count({
      where: { sessionId },
    })).resolves.toBe(2);
  }, DATABASE_TEST_TIMEOUT_MS);

  it('detects refresh-token reuse, revokes the session and rejects its access token', async () => {
    const user = await createActiveUser();
    const original = await createSession(user);
    const rotated = await authSessionService.refresh(
      original.refreshToken,
      'integration-rotation-key-0002',
      {},
    );

    await expect(authSessionService.refresh(
      original.refreshToken,
      'integration-different-key-0002',
      {},
    )).rejects.toThrow('Invalid or expired session');

    const sessionId = (await jwtService.verifyAsync<{ sid: string }>(rotated.accessToken)).sid;
    await expect(prisma!.authSession.findUnique({
      where: { id: sessionId },
      select: { revokedAt: true, revokedReason: true },
    })).resolves.toMatchObject({
      revokedAt: expect.any(Date),
      revokedReason: 'refresh_token_reuse',
    });
    await expect(prisma!.authRefreshToken.count({
      where: { sessionId, revokedAt: { not: null } },
    })).resolves.toBe(2);
    await expectAccessTokenRejected(rotated.accessToken);
  }, DATABASE_TEST_TIMEOUT_MS);

  it('revokes a logged-out session, its refresh token, and its access token', async () => {
    const user = await createActiveUser();
    const created = await createSession(user);
    const sessionId = (await jwtService.verifyAsync<{ sid: string }>(created.accessToken)).sid;

    await expect(authSessionService.revokeSession(sessionId, user.id))
      .resolves.toEqual({ revoked: true });

    await expect(prisma!.authSession.findUnique({
      where: { id: sessionId },
      select: { revokedAt: true, revokedReason: true },
    })).resolves.toMatchObject({
      revokedAt: expect.any(Date),
      revokedReason: 'user_logout',
    });
    await expect(prisma!.authRefreshToken.count({
      where: { sessionId, revokedAt: { not: null } },
    })).resolves.toBe(1);
    await expectAccessTokenRejected(created.accessToken);
  }, DATABASE_TEST_TIMEOUT_MS);

  it('rejects expired sessions for refresh and access-token use', async () => {
    const user = await createActiveUser();
    const created = await createSession(user);
    const sessionId = (await jwtService.verifyAsync<{ sid: string }>(created.accessToken)).sid;
    const now = Date.now();
    await prisma!.authSession.update({
      where: { id: sessionId },
      data: {
        createdAt: new Date(now - 60_000),
        idleExpiresAt: new Date(now - 1_000),
        absoluteExpiresAt: new Date(now - 500),
      },
    });

    await expect(authSessionService.refresh(
      created.refreshToken,
      'integration-expiry-key-0001',
      {},
    )).rejects.toThrow('Invalid or expired session');
    await expectAccessTokenRejected(created.accessToken);
    await expect(prisma!.authSession.findUnique({
      where: { id: sessionId },
      select: { revokedAt: true, revokedReason: true },
    })).resolves.toMatchObject({
      revokedAt: expect.any(Date),
      revokedReason: 'account_or_session_ineligible',
    });
  }, DATABASE_TEST_TIMEOUT_MS);

  it('lists multiple device sessions and revokes other sessions and their refresh tokens', async () => {
    const user = await createActiveUser();
    const first = await createSession(user);
    const current = await createSession(user);
    const third = await createSession(user);
    const firstSessionId = (await jwtService.verifyAsync<{ sid: string }>(first.accessToken)).sid;
    const currentSessionId = (await jwtService.verifyAsync<{ sid: string }>(current.accessToken)).sid;
    const thirdSessionId = (await jwtService.verifyAsync<{ sid: string }>(third.accessToken)).sid;

    const listed = await authSessionService.listSessions(user.id, currentSessionId);
    expect(listed).toHaveLength(3);
    expect(listed.filter(({ current: isCurrent }) => isCurrent)).toHaveLength(1);
    expect(listed.find(({ id }) => id === currentSessionId)?.current).toBe(true);

    await expect(authSessionService.revokeOtherSessions(user.id, currentSessionId))
      .resolves.toEqual({ revokedCount: 2 });
    await expect(authSessionService.listSessions(user.id, currentSessionId))
      .resolves.toEqual([expect.objectContaining({ id: currentSessionId, current: true })]);
    await expect(prisma!.authSession.findMany({
      where: { id: { in: [firstSessionId, thirdSessionId] }, userId: user.id },
      select: { revokedReason: true },
    })).resolves.toEqual([
      { revokedReason: 'user_revoked_others' },
      { revokedReason: 'user_revoked_others' },
    ]);
    await expect(prisma!.authRefreshToken.count({
      where: {
        sessionId: { in: [firstSessionId, thirdSessionId] },
        revokedAt: { not: null },
      },
    })).resolves.toBe(2);
    await expectAccessTokenRejected(first.accessToken);
    await expectAccessTokenRejected(third.accessToken);
  }, DATABASE_TEST_TIMEOUT_MS);

  it('rejects and revokes refresh and access tokens when the account is ineligible', async () => {
    const user = await createActiveUser();
    const created = await createSession(user);
    const sessionId = (await jwtService.verifyAsync<{ sid: string }>(created.accessToken)).sid;
    await prisma!.user.update({
      where: { id: user.id },
      data: { status: 'DEACTIVATED' },
    });

    await expect(authSessionService.refresh(
      created.refreshToken,
      'integration-status-key-0001',
      {},
    )).rejects.toThrow('Invalid or expired session');
    await expectAccessTokenRejected(created.accessToken);
    await expect(prisma!.authSession.findUnique({
      where: { id: sessionId },
      select: { revokedAt: true, revokedReason: true },
    })).resolves.toMatchObject({
      revokedAt: expect.any(Date),
      revokedReason: 'account_or_session_ineligible',
    });
  }, DATABASE_TEST_TIMEOUT_MS);

  it.each(['revoked', 'expired'])(
    'disconnects an established WebSocket when its persisted session becomes %s',
    async (sessionState) => {
      const user = await createActiveUser();
      await prisma!.policyAcceptance.createMany({
        data: REQUIRED_POLICIES.map(({ policyId, version }) => ({
          userId: user.id,
          policyId,
          version,
        })),
      });
      const created = await createSession(user);
      const sessionId = (await jwtService.verifyAsync<{ sid: string }>(
        created.accessToken,
      )).sid;
      const gateway = new PostsGateway(jwtService, prisma!);
      let packetMiddleware: SocketPacketMiddleware | undefined;
      let joinedRoom: string | undefined;
      const disconnectCalls: unknown[][] = [];
      const socket = {
        id: randomUUID(),
        handshake: { auth: { token: created.accessToken } },
        use: (middleware: SocketPacketMiddleware) => {
          packetMiddleware = middleware;
        },
        join: async (room: string) => {
          joinedRoom = room;
        },
        once: () => undefined,
        disconnect: (...args: unknown[]) => {
          disconnectCalls.push(args);
        },
      };

      await gateway.handleConnection(socket as never);
      expect(joinedRoom).toBe(`session:${sessionId}`);
      expect(packetMiddleware).toEqual(expect.any(Function));

      if (sessionState === 'revoked') {
        await authSessionService.revokeSession(sessionId, user.id);
      } else {
        const now = Date.now();
        await prisma!.authSession.update({
          where: { id: sessionId },
          data: {
            createdAt: new Date(now - 60_000),
            idleExpiresAt: new Date(now - 1_000),
            absoluteExpiresAt: new Date(now - 500),
          },
        });
      }

      const error = await new Promise<Error | undefined>((resolve) => {
        packetMiddleware!(['private:action'], resolve);
      });

      expect(error).toBeInstanceOf(Error);
      expect(disconnectCalls).toEqual([[true]]);
    },
    DATABASE_TEST_TIMEOUT_MS,
  );

  it('deletes only audit events older than 180 days', async () => {
    const now = Date.now();
    const withinRetentionId = randomUUID();
    const expiredId = randomUUID();
    fixtureAuditEventIds.push(withinRetentionId, expiredId);

    await prisma!.authAuditEvent.createMany({
      data: [
        {
          id: withinRetentionId,
          eventType: 'retention_test',
          outcome: 'success',
          createdAt: new Date(now - 179 * 24 * 60 * 60 * 1000),
        },
        {
          id: expiredId,
          eventType: 'retention_test',
          outcome: 'success',
          createdAt: new Date(now - 181 * 24 * 60 * 60 * 1000),
        },
      ],
    });

    await auditRetentionService.handleAuditCleanup();

    const remaining = await prisma!.authAuditEvent.findMany({
      where: { id: { in: [withinRetentionId, expiredId] } },
      select: { id: true },
    });
    expect(remaining).toEqual([{ id: withinRetentionId }]);
  }, DATABASE_TEST_TIMEOUT_MS);
});
