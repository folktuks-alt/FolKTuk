import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { afterAll, beforeAll, describe, expect, it, jest } from '@jest/globals';
import { randomUUID } from 'node:crypto';
import { getRuntimeDatabaseUrl } from '../prisma/database-config';
import { PrismaService } from '../prisma/prisma.service';
import { AuthCryptoService } from './auth-crypto.service';
import { AuthSessionService } from './auth-session.service';
import { AccountLifecycleService } from './account-lifecycle.service';
import { JwtAuthGuard } from './guards/jwt-auth.guard';
import { IdentityService, REQUIRED_POLICIES } from './identity.service';
import { jwtModuleOptions } from './jwt-config';
import { PostsGateway } from '../posts/posts.gateway';
import { hashPassword } from './password-hasher';
import { VerificationEmailService } from './verification-email.service';
import { MfaCryptoService } from './mfa-crypto.service';
import { MfaService } from './mfa.service';
import { StepUpService } from './step-up.service';
import databaseTestGuard from '../../test/database-test-guard.cjs';

const TEST_JWT_SECRET = 'integration-session-test-secret-not-for-deployment';
const DATABASE_TEST_TIMEOUT_MS = 30_000;
const { verifyTestDatabaseTarget } = databaseTestGuard as {
  verifyTestDatabaseTarget: (configuration: NodeJS.ProcessEnv) => Promise<void>;
};

let prisma: PrismaService | undefined;
let authSessionService: AuthSessionService;
let identityService: IdentityService;
let authCrypto: AuthCryptoService;
let jwtService: JwtService;
let mfaService: MfaService;
const fixtureUserIds: string[] = [];
const fixtureAuditEventIds: string[] = [];
const fixtureRateLimitEntries: Array<{ operation: string; keyHash: string }> = [];

type SocketPacketMiddleware = (
  packet: unknown[],
  next: (error?: Error) => void,
) => void;

type SocketHandshakeMiddleware = (
  socket: never,
  next: (error?: Error) => void,
) => void;

function prepareSocketHandshake(gateway: PostsGateway) {
  let middleware: SocketHandshakeMiddleware | undefined;
  gateway.afterInit({
    use: (handler: SocketHandshakeMiddleware) => {
      middleware = handler;
    },
  } as never);
  return (socket: never) => {
    if (!middleware) throw new Error('WebSocket handshake middleware is not initialized.');
    return new Promise<Error | undefined>((resolve) => middleware!(socket, resolve));
  };
}

async function createActiveUser(passwordHash?: string) {
  if (!prisma) throw new Error('Integration database is not initialized.');
  const user = await prisma.user.create({
    data: {
      email: `session-${randomUUID()}@example.test`,
      emailVerifiedAt: new Date(),
      status: 'ACTIVE',
      passwordHash,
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
    await verifyTestDatabaseTarget(process.env);
    getRuntimeDatabaseUrl();
    prisma = new PrismaService();
    await prisma.$connect().catch((cause: unknown) => {
      throw Object.assign(
        new Error('Authentication session integration tests require the dedicated TEST_DATABASE_URL database.'),
        { cause },
      );
    });

    const config = new ConfigService({
      ...process.env,
      JWT_SECRET: TEST_JWT_SECRET,
    });
    jwtService = new JwtService(jwtModuleOptions(TEST_JWT_SECRET));
    authCrypto = new AuthCryptoService(config);
    authSessionService = new AuthSessionService(
      prisma,
      jwtService,
      authCrypto,
      { enqueueSecurityNotice: jest.fn<(...args: unknown[]) => Promise<unknown>>().mockResolvedValue({ id: 'notice-1' }) } as never,
    );
    mfaService = new MfaService(
      prisma,
      config,
      new MfaCryptoService(config),
      authCrypto,
      authSessionService,
      new StepUpService(jwtService, authCrypto),
      { enqueueSecurityNotice: jest.fn<(...args: unknown[]) => Promise<unknown>>().mockResolvedValue({ id: 'notice-1' }) } as never,
    );
    identityService = new IdentityService(
      prisma,
      {} as VerificationEmailService,
      authSessionService,
      authCrypto,
      new AccountLifecycleService(
        prisma,
        authSessionService,
        {} as VerificationEmailService,
      ),
      mfaService,
      { enqueueSecurityNotice: jest.fn<(...args: unknown[]) => Promise<unknown>>().mockResolvedValue({ id: 'notice-1' }) } as never,
    );
  });

  afterAll(async () => {
    if (!prisma) return;
    if (fixtureUserIds.length > 0) {
      const userAuditEvents = await prisma.authAuditEvent.findMany({
        where: { userId: { in: fixtureUserIds } },
        select: { id: true },
      });
      fixtureAuditEventIds.push(...userAuditEvents.map(({ id }) => id));
    }
    if (fixtureRateLimitEntries.length > 0) {
      await prisma.verificationRateLimit.deleteMany({
        where: { OR: fixtureRateLimitEntries },
      });
    }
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

  it('creates a persisted session when a verified active user logs in', async () => {
    const password = 'integration-session-password';
    const user = await createActiveUser(await hashPassword(password));
    const ipAddress = `session-test-${randomUUID()}`;
    fixtureRateLimitEntries.push(
      {
        operation: 'login-failure-ip',
        keyHash: authCrypto.hashValue('rate-limit', ipAddress),
      },
      {
        operation: 'login-failure-identifier',
        keyHash: authCrypto.hashValue('rate-limit', user.email),
      },
    );

    const result = await identityService.login(
      { identifier: user.email, password },
      ipAddress,
    );
    if (!('accessToken' in result) || !('refreshToken' in result) || !('user' in result)) {
      throw new Error('Login unexpectedly required MFA.');
    }
    const claims = await jwtService.verifyAsync<{ sid: string; userId: string }>(
      result.accessToken,
    );

    expect(result.user.id).toBe(user.id);
    expect(claims.userId).toBe(user.id);
    await expect(prisma!.authSession.findUnique({
      where: { id: claims.sid },
      select: { userId: true, revokedAt: true },
    })).resolves.toEqual({ userId: user.id, revokedAt: null });
    await expect(prisma!.authRefreshToken.findUnique({
      where: { tokenHash: authCrypto.hashRefreshToken(result.refreshToken) },
      select: { sessionId: true, revokedAt: true },
    })).resolves.toEqual({ sessionId: claims.sid, revokedAt: null });
    expect(authCrypto.hashRefreshToken(result.refreshToken)).not.toBe(result.refreshToken);

    const auditEvents = await prisma!.authAuditEvent.findMany({
      where: { userId: user.id },
      select: { id: true },
    });
    fixtureAuditEventIds.push(...auditEvents.map(({ id }) => id));
  }, DATABASE_TEST_TIMEOUT_MS);

  it('rotates a refresh token and returns the same successor for a same-key retry', async () => {
    const user = await createActiveUser();
    const original = await createSession(user);
    const sessionId = (await jwtService.verifyAsync<{ sid: string }>(original.accessToken)).sid;

    const rotated = await authSessionService.refresh(
      original.refreshToken,
      'integration-rotation-key-0001',
      {
        ipAddress: '198.51.100.21',
        userAgent: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/142.0.0.0',
      },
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
    await expect(prisma!.authSession.findUnique({
      where: { id: sessionId },
      select: {
        browserDescription: true,
        operatingSystemDescription: true,
        clientIpHash: true,
      },
    })).resolves.toEqual({
      browserDescription: 'Chrome 142',
      operatingSystemDescription: 'Windows',
      clientIpHash: authCrypto.hashValue('session-ip', '198.51.100.21'),
    });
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

  it('serializes concurrent refresh attempts and revokes the session after token reuse', async () => {
    const user = await createActiveUser();
    const original = await createSession(user);
    const results = await Promise.allSettled([
      authSessionService.refresh(
        original.refreshToken,
        'integration-concurrent-refresh-key-0001',
        {},
      ),
      authSessionService.refresh(
        original.refreshToken,
        'integration-concurrent-refresh-key-0002',
        {},
      ),
    ]);

    expect(results.filter(({ status }) => status === 'fulfilled')).toHaveLength(1);
    expect(results.filter(({ status }) => status === 'rejected')).toHaveLength(1);
    const sessionId = (await jwtService.verifyAsync<{ sid: string }>(original.accessToken)).sid;
    await expect(prisma!.authSession.findUnique({
      where: { id: sessionId },
      select: { revokedAt: true, revokedReason: true },
    })).resolves.toMatchObject({
      revokedAt: expect.any(Date),
      revokedReason: 'refresh_token_reuse',
    });
    await expectAccessTokenRejected(original.accessToken);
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

  it('revokes an individually selected session and rejects its credentials', async () => {
    const user = await createActiveUser();
    const target = await createSession(user);
    const other = await createSession(user);
    const targetSessionId = (await jwtService.verifyAsync<{ sid: string }>(
      target.accessToken,
    )).sid;

    await expect(authSessionService.revokeSession(
      targetSessionId,
      user.id,
      'user_terminated_session',
    )).resolves.toEqual({ revoked: true });

    await expect(prisma!.authRefreshToken.count({
      where: { sessionId: targetSessionId, revokedAt: { not: null } },
    })).resolves.toBe(1);
    await expectAccessTokenRejected(target.accessToken);
    await expect(authSessionService.refresh(
      target.refreshToken,
      'integration-individual-revoke-key',
      {},
    )).rejects.toThrow('Invalid or expired session');
    const otherSessionId = (await jwtService.verifyAsync<{ sid: string }>(
      other.accessToken,
    )).sid;
    await expect(prisma!.authSession.findUnique({
      where: { id: otherSessionId },
      select: { revokedAt: true },
    })).resolves.toEqual({ revokedAt: null });
    await expect(new JwtAuthGuard(jwtService, prisma!).canActivate(
      createGuardContext(other.accessToken),
    )).resolves.toBe(true);
  }, DATABASE_TEST_TIMEOUT_MS);

  it('password change revokes all persisted sessions and refresh tokens atomically', async () => {
    const currentPassword = 'integration-current-password';
    const user = await createActiveUser(await hashPassword(currentPassword));
    const first = await authSessionService.createSession(user, {
      ipAddress: '198.51.100.22',
      userAgent: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 14_0) Chrome/142.0.0.0',
    });
    const second = await createSession(user);
    const sessionIds = [
      (await jwtService.verifyAsync<{ sid: string }>(first.accessToken)).sid,
      (await jwtService.verifyAsync<{ sid: string }>(second.accessToken)).sid,
    ];
    const stepUp = await mfaService.issueStepUp(
      user.id,
      sessionIds[0],
      'password.change',
      currentPassword,
      undefined,
      {},
    );

    await expect(identityService.changePassword(
      user.id,
      currentPassword,
      'integration-new-password',
      sessionIds[0],
      stepUp.assertion,
    )).resolves.toEqual({ changed: true });

    await expect(prisma!.authSession.count({
      where: {
        id: { in: sessionIds },
        revokedAt: { not: null },
        revokedReason: 'password_changed',
      },
    })).resolves.toBe(2);
    await expect(prisma!.authRefreshToken.count({
      where: { sessionId: { in: sessionIds }, revokedAt: { not: null } },
    })).resolves.toBe(2);
    await expect(authSessionService.refresh(
      first.refreshToken,
      'integration-password-change-refresh-key',
      {},
    )).rejects.toThrow('Invalid or expired session');
    await expectAccessTokenRejected(first.accessToken);
    await expectAccessTokenRejected(second.accessToken);

    const auditEvents = await prisma!.authAuditEvent.findMany({
      where: { userId: user.id, eventType: 'password_change' },
      select: { id: true, reason: true, outcome: true },
    });
    expect(auditEvents).toEqual([
      expect.objectContaining({ reason: 'sessions_revoked', outcome: 'success' }),
    ]);
    fixtureAuditEventIds.push(...auditEvents.map(({ id }) => id));
  }, DATABASE_TEST_TIMEOUT_MS);

  it('rejects password changes without step-up and leaves the current session active', async () => {
    const currentPassword = 'integration-current-password';
    const passwordHash = await hashPassword(currentPassword);
    const user = await createActiveUser(passwordHash);
    const session = await createSession(user);
    const claims = await jwtService.verifyAsync<{ sid: string }>(session.accessToken);

    await expect(identityService.changePassword(
      user.id,
      currentPassword,
      'integration-new-password',
      claims.sid,
      undefined,
    )).rejects.toMatchObject({ status: 403 });

    await expect(prisma!.user.findUnique({
      where: { id: user.id },
      select: { passwordHash: true },
    })).resolves.toEqual({ passwordHash });
    await expect(prisma!.authSession.findUnique({
      where: { id: claims.sid },
      select: { revokedAt: true },
    })).resolves.toEqual({ revokedAt: null });
  }, DATABASE_TEST_TIMEOUT_MS);

  it('does not make a consumed step-up assertion reusable when password mutation fails', async () => {
    const currentPassword = 'integration-current-password';
    const passwordHash = await hashPassword(currentPassword);
    const user = await createActiveUser(passwordHash);
    const session = await createSession(user);
    const claims = await jwtService.verifyAsync<{ sid: string }>(session.accessToken);
    const stepUp = await mfaService.issueStepUp(
      user.id,
      claims.sid,
      'password.change',
      currentPassword,
      undefined,
      {},
    );
    const revokeSpy = jest.spyOn(authSessionService, 'revokeUserSessionsWithinTransaction')
      .mockRejectedValueOnce(new Error('Injected mutation failure.'));

    try {
      await expect(identityService.changePassword(
        user.id,
        currentPassword,
        'integration-new-password',
        claims.sid,
        stepUp.assertion,
      )).rejects.toThrow('Injected mutation failure.');
    } finally {
      revokeSpy.mockRestore();
    }

    await expect(prisma!.stepUpAssertionUse.findFirst({
      where: { userId: user.id },
      select: { consumedAt: true },
    })).resolves.toEqual({ consumedAt: expect.any(Date) });
    await expect(prisma!.user.findUnique({
      where: { id: user.id },
      select: { passwordHash: true },
    })).resolves.toEqual({ passwordHash });
    await expect(identityService.changePassword(
      user.id,
      currentPassword,
      'integration-new-password',
      claims.sid,
      stepUp.assertion,
    )).rejects.toMatchObject({ status: 403 });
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
    const first = await authSessionService.createSession(user, {
      ipAddress: '198.51.100.22',
      userAgent: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 14_0) Chrome/142.0.0.0',
    });
    const current = await createSession(user);
    const third = await createSession(user);
    const firstSessionId = (await jwtService.verifyAsync<{ sid: string }>(first.accessToken)).sid;
    const currentSessionId = (await jwtService.verifyAsync<{ sid: string }>(current.accessToken)).sid;
    const thirdSessionId = (await jwtService.verifyAsync<{ sid: string }>(third.accessToken)).sid;

    const listed = await authSessionService.listSessions(user.id, currentSessionId);
    expect(listed).toHaveLength(3);
    expect(listed.filter(({ current: isCurrent }) => isCurrent)).toHaveLength(1);
    expect(listed.find(({ id }) => id === currentSessionId)?.current).toBe(true);
    expect(listed.find(({ id }) => id === firstSessionId)).toMatchObject({
      browserDescription: 'Chrome 142',
      operatingSystemDescription: 'macOS',
      ipHint: authCrypto.hashValue('session-ip', '198.51.100.22').slice(-8),
    });

    await expect(authSessionService.updateSessionLabel(
      user.id,
      currentSessionId,
      'Work laptop',
    )).resolves.toEqual({ updated: true });
    await expect(authSessionService.listSessions(user.id, currentSessionId))
      .resolves.toEqual(expect.arrayContaining([
        expect.objectContaining({ id: currentSessionId, deviceLabel: 'Work laptop' }),
      ]));
    const otherUser = await createActiveUser();
    const otherSession = await createSession(otherUser);
    const otherSessionId = (await jwtService.verifyAsync<{ sid: string }>(
      otherSession.accessToken,
    )).sid;
    await expect(authSessionService.updateSessionLabel(
      user.id,
      otherSessionId,
      'Not mine',
    )).rejects.toThrow('Session was not found.');
    await expect(prisma!.authSession.findUnique({
      where: { id: otherSessionId },
      select: { deviceLabel: true },
    })).resolves.toEqual({ deviceLabel: null });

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
      const gateway = new PostsGateway(new JwtAuthGuard(jwtService, prisma!));
      const runHandshake = prepareSocketHandshake(gateway);
      let packetMiddleware: SocketPacketMiddleware | undefined;
      let joinedRoom: string | undefined;
      const disconnectCalls: unknown[][] = [];
      const socket = {
        id: randomUUID(),
        data: {},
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

      await expect(runHandshake(socket as never)).resolves.toBeUndefined();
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

  it('does not deliver private notifications to a session revoked in the database', async () => {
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
    const disconnected: unknown[][] = [];
    const socketEvents: unknown[][] = [];
    const socket = {
      id: randomUUID(),
      data: {},
      handshake: { auth: { token: created.accessToken } },
      use: () => undefined,
      join: async () => undefined,
      once: () => undefined,
      emit: (...args: unknown[]) => socketEvents.push(args),
      disconnect: (...args: unknown[]) => disconnected.push(args),
    };
    const gateway = new PostsGateway(new JwtAuthGuard(jwtService, prisma!));
    const runHandshake = prepareSocketHandshake(gateway);

    await expect(runHandshake(socket as never)).resolves.toBeUndefined();
    await gateway.handleConnection(socket as never);
    await authSessionService.revokeSession(sessionId, user.id, 'password_changed');
    await gateway.emitNotification(user.id, { id: 'private-notification' });

    expect(disconnected).toContainEqual([true]);
    expect(socketEvents).toEqual([]);
  }, DATABASE_TEST_TIMEOUT_MS);

});
