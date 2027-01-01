import { UnauthorizedException } from '@nestjs/common';
import { describe, expect, it, jest } from '@jest/globals';
import { AuthSessionService } from './auth-session.service';

const sessionId = 'session-1';
const userId = 'user-1';

function createActiveSession() {
  const now = Date.now();
  return {
    id: sessionId,
    userId,
    revokedAt: null,
    idleExpiresAt: new Date(now + 60_000),
    absoluteExpiresAt: new Date(now + 120_000),
    user: {
      id: userId,
      email: 'person@example.test',
      emailVerifiedAt: new Date(now - 60_000),
      status: 'ACTIVE',
      recoveryRestrictedAt: null,
      profile: { username: 'person' },
    },
  };
}

function createService(options: {
  token?: Record<string, unknown>;
  session?: Record<string, unknown>;
  sessionRevocationCount?: number;
} = {}) {
  const refreshQueryResults = [
    [{ sessionId }],
    [{ id: sessionId }],
    [{ id: 'refresh-token-1' }],
  ];
  const transaction = {
    $queryRaw: jest.fn((query: TemplateStringsArray) => Promise.resolve(
      query[0].includes('FROM "User"')
        ? [{
            id: userId,
            email: 'person@example.test',
            emailVerifiedAt: new Date(),
            status: 'ACTIVE',
            recoveryRestrictedAt: null,
          }]
        : refreshQueryResults.shift() ?? [],
    )),
    authRefreshToken: {
      findUnique: jest.fn<(...args: unknown[]) => Promise<unknown>>().mockResolvedValue({
        id: 'refresh-token-1',
        sessionId,
        tokenHash: 'old-token-hash',
        expiresAt: new Date(Date.now() + 60_000),
        consumedAt: null,
        revokedAt: null,
        ...options.token,
      }),
      update: jest.fn<(...args: unknown[]) => Promise<unknown>>().mockResolvedValue({}),
      updateMany: jest.fn<(...args: unknown[]) => Promise<unknown>>().mockResolvedValue({ count: 1 }),
      create: jest.fn<(...args: unknown[]) => Promise<unknown>>().mockResolvedValue({}),
    },
    authSession: {
      create: jest.fn<(...args: unknown[]) => Promise<unknown>>().mockResolvedValue({}),
      findUnique: jest.fn<(...args: unknown[]) => Promise<unknown>>().mockResolvedValue({
        ...createActiveSession(),
        ...options.session,
      }),
      findMany: jest.fn<(...args: unknown[]) => Promise<unknown>>().mockResolvedValue([]),
      update: jest.fn<(...args: unknown[]) => Promise<unknown>>().mockResolvedValue({}),
      updateMany: jest.fn<(...args: unknown[]) => Promise<unknown>>().mockResolvedValue({
        count: options.sessionRevocationCount ?? 1,
      }),
    },
    authAuditEvent: {
      create: jest.fn<(...args: unknown[]) => Promise<unknown>>().mockResolvedValue({}),
    },
    stepUpAssertionUse: {
      updateMany: jest.fn<(...args: unknown[]) => Promise<unknown>>().mockResolvedValue({ count: 0 }),
    },
    user: {
      findUnique: jest.fn<(...args: unknown[]) => Promise<unknown>>().mockResolvedValue({ email: 'person@example.test' }),
    },
  };
  const prisma = {
    $transaction: jest.fn(async (operation: (tx: typeof transaction) => Promise<unknown>) =>
      operation(transaction),
    ),
    authAuditEvent: transaction.authAuditEvent,
    authSession: transaction.authSession,
  };
  const jwtService = {
    signAsync: jest.fn<(...args: unknown[]) => Promise<unknown>>().mockResolvedValue('access-token'),
  };
  const authCrypto = {
    hashRefreshToken: jest.fn((token: string) =>
      token === 'old-refresh-token' ? 'old-token-hash' : 'new-token-hash',
    ),
    hashValue: jest.fn((_purpose: string, value: string) => `hash:${value}`),
    encryptSuccessor: jest.fn().mockReturnValue({
      ciphertext: 'encrypted-successor',
      nonce: 'successor-nonce',
      authTag: 'successor-auth-tag',
      keyVersion: 'v1',
    }),
    decryptSuccessor: jest.fn().mockReturnValue('successor-refresh-token'),
  };
  const recoveryNotifications = {
    enqueueSecurityNotice: jest.fn<(...args: unknown[]) => Promise<unknown>>().mockResolvedValue({ id: 'notice-1' }),
  };
  const service = new AuthSessionService(
    prisma as never,
    jwtService as never,
    authCrypto as never,
    recoveryNotifications as never,
  );

  return { service, transaction, prisma, jwtService, authCrypto, recoveryNotifications };
}

describe('AuthSessionService refresh and revocation', () => {
  it('queues a security notice when other active sessions are revoked', async () => {
    const { service, transaction, recoveryNotifications } = createService();
    transaction.authSession.findMany.mockResolvedValue([{ id: 'session-2' }]);

    await expect(service.revokeOtherSessions(userId, sessionId))
      .resolves.toEqual({ revokedCount: 1 });
    expect(recoveryNotifications.enqueueSecurityNotice).toHaveBeenCalledWith(
      transaction,
      { email: 'person@example.test', eventType: 'other-sessions-revoked' },
    );
  });

  it('stores failed-login audit metadata as keyed hashes, not raw identifiers or IP addresses', async () => {
    const { service, prisma, authCrypto } = createService();
    const identifier = 'person@example.test';
    const ipAddress = '203.0.113.42';
    authCrypto.hashValue.mockImplementation((purpose: string) => `digest:${purpose}`);

    await service.recordLoginFailure(userId, { identifier, ipAddress });

    expect(authCrypto.hashValue).toHaveBeenCalledWith('audit-identifier', identifier);
    expect(authCrypto.hashValue).toHaveBeenCalledWith('audit-ip', ipAddress);
    const auditData = (prisma.authAuditEvent.create.mock.calls[0][0] as {
      data: Record<string, unknown>;
    }).data;
    expect(auditData).toEqual({
      eventType: 'login',
      outcome: 'failure',
      reason: 'invalid_credentials',
      userId,
      identifierHash: 'digest:audit-identifier',
      ipHash: 'digest:audit-ip',
    });
    expect(JSON.stringify(auditData)).not.toContain(identifier);
    expect(JSON.stringify(auditData)).not.toContain(ipAddress);
  });

  it('revokes active sessions and all unrevoked user refresh tokens in the supplied transaction', async () => {
    const { service, transaction } = createService();
    const now = new Date();

    await service.revokeUserSessionsWithinTransaction(
      transaction as never,
      userId,
      'password_changed',
      now,
    );

    expect(transaction.authSession.updateMany).toHaveBeenCalledWith({
      where: { userId, revokedAt: null },
      data: { revokedAt: now, revokedReason: 'password_changed' },
    });
    expect(transaction.authRefreshToken.updateMany).toHaveBeenCalledWith({
      where: { session: { userId }, revokedAt: null },
      data: { revokedAt: now },
    });
    expect(transaction.stepUpAssertionUse.updateMany).toHaveBeenCalledWith({
      where: { session: { is: { userId } }, consumedAt: null },
      data: { consumedAt: now },
    });
  });

  it('sets the seven-day idle and 30-day absolute expiry when creating a session', async () => {
    const { service, transaction, jwtService, authCrypto } = createService();
    authCrypto.hashValue.mockImplementation((purpose: string) => `hash:${purpose}`);
    const now = new Date('2026-11-08T12:00:00.000Z');
    jest.useFakeTimers();
    jest.setSystemTime(now);
    try {
      await service.createSession(
        { id: userId, email: 'person@example.test' },
        {
          ipAddress: '203.0.113.8',
          userAgent: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/142.0.0.0',
        },
      );
    } finally {
      jest.useRealTimers();
    }

    const session = (transaction.authSession.create.mock.calls[0][0] as {
      data: {
        id: string;
        createdAt: Date;
        idleExpiresAt: Date;
        absoluteExpiresAt: Date;
      };
    }).data;
    expect(session.createdAt).toEqual(now);
    expect(session.idleExpiresAt.getTime() - session.createdAt.getTime())
      .toBe(7 * 24 * 60 * 60 * 1000);
    expect(session.absoluteExpiresAt.getTime() - session.createdAt.getTime())
      .toBe(30 * 24 * 60 * 60 * 1000);
    expect(session).toMatchObject({
      browserDescription: 'Chrome 142',
      operatingSystemDescription: 'Windows',
      clientIpHash: 'hash:session-ip',
      deviceLabel: null,
    });
    expect(JSON.stringify(session)).not.toContain('Windows NT');
    expect(JSON.stringify(session)).not.toContain('203.0.113.8');
    expect(authCrypto.hashValue).toHaveBeenCalledWith(
      'session-ip',
      '203.0.113.8',
    );
    expect(transaction.authRefreshToken.create).toHaveBeenCalledWith(expect.objectContaining({
      data: expect.objectContaining({ expiresAt: session.idleExpiresAt }),
    }));
    expect(jwtService.signAsync).toHaveBeenCalledWith(
      expect.objectContaining({ userId, email: 'person@example.test', sid: session.id }),
      { expiresIn: 10 * 60 },
    );
  });

  it('rotates a refresh token and records the encrypted retry response', async () => {
    const { service, transaction, authCrypto } = createService();

    const result = await service.refresh('old-refresh-token', 'request-key-123456', {
      ipAddress: '203.0.113.1',
      userAgent: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 14_0) Chrome/142.0.0.0',
    });

    expect(result).toEqual({
      accessToken: 'access-token',
      refreshToken: expect.any(String),
    });
    expect(authCrypto.encryptSuccessor).toHaveBeenCalledWith(result.refreshToken);
    expect(transaction.authRefreshToken.update).toHaveBeenCalledWith(expect.objectContaining({
      where: { id: 'refresh-token-1' },
      data: expect.objectContaining({
        consumedAt: expect.any(Date),
        idempotencyKeyHash: 'hash:request-key-123456',
        retryUntil: expect.any(Date),
        successorCiphertext: 'encrypted-successor',
        successorNonce: 'successor-nonce',
        successorAuthTag: 'successor-auth-tag',
        successorKeyVersion: 'v1',
      }),
    }));
    expect(transaction.authRefreshToken.create).toHaveBeenCalledWith(expect.objectContaining({
      data: expect.objectContaining({
        sessionId,
        tokenHash: 'new-token-hash',
      }),
    }));
    expect(transaction.authSession.update).toHaveBeenCalledWith(expect.objectContaining({
      where: { id: sessionId },
      data: expect.objectContaining({
        lastRefreshedAt: expect.any(Date),
        idleExpiresAt: expect.any(Date),
        browserDescription: 'Chrome 142',
        operatingSystemDescription: 'macOS',
        clientIpHash: 'hash:203.0.113.1',
      }),
    }));
    expect(transaction.authAuditEvent.create).toHaveBeenCalledWith(expect.objectContaining({
      data: expect.objectContaining({
        eventType: 'refresh',
        outcome: 'success',
        userId,
        sessionId,
      }),
    }));
  });

  it('updates only the owner-selected active session label', async () => {
    const { service, transaction } = createService();
    await expect(service.updateSessionLabel(userId, sessionId, '  Work laptop  '))
      .resolves.toEqual({ updated: true });

    expect(transaction.authSession.updateMany).toHaveBeenCalledWith({
      where: {
        id: sessionId,
        userId,
        revokedAt: null,
        idleExpiresAt: { gt: expect.any(Date) },
        absoluteExpiresAt: { gt: expect.any(Date) },
      },
      data: { deviceLabel: 'Work laptop' },
    });

    transaction.authSession.updateMany.mockResolvedValueOnce({ count: 0 });
    await expect(service.updateSessionLabel('another-user', sessionId, 'My device'))
      .rejects.toThrow('Session was not found.');
    expect((transaction.authSession.updateMany.mock.calls[1][0] as {
      where: { userId: string };
    }).where.userId)
      .toBe('another-user');
  });

  it('returns the same successor for a valid same-key retry without rotating again', async () => {
    const { service, transaction, authCrypto } = createService({
      token: {
        consumedAt: new Date(Date.now() - 1_000),
        idempotencyKeyHash: 'hash:request-key-123456',
        retryUntil: new Date(Date.now() + 30_000),
        successorCiphertext: 'encrypted-successor',
        successorNonce: 'successor-nonce',
        successorAuthTag: 'successor-auth-tag',
        successorKeyVersion: 'v1',
      },
    });

    await expect(service.refresh('old-refresh-token', 'request-key-123456', {}))
      .resolves.toEqual({
        accessToken: 'access-token',
        refreshToken: 'successor-refresh-token',
      });

    expect(authCrypto.decryptSuccessor).toHaveBeenCalledWith({
      ciphertext: 'encrypted-successor',
      nonce: 'successor-nonce',
      authTag: 'successor-auth-tag',
      keyVersion: 'v1',
    });
    expect(transaction.authRefreshToken.update).not.toHaveBeenCalled();
    expect(transaction.authRefreshToken.create).not.toHaveBeenCalled();
    expect(transaction.authAuditEvent.create).not.toHaveBeenCalled();
  });

  it('revokes the session and rejects reuse of a consumed token with a different key', async () => {
    const { service, transaction } = createService({
      token: {
        consumedAt: new Date(Date.now() - 1_000),
        idempotencyKeyHash: 'hash:original-request-key',
        retryUntil: new Date(Date.now() + 30_000),
        successorCiphertext: 'encrypted-successor',
        successorNonce: 'successor-nonce',
        successorAuthTag: 'successor-auth-tag',
        successorKeyVersion: 'v1',
      },
    });

    await expect(service.refresh('old-refresh-token', 'different-request-key', {
      ipAddress: '203.0.113.2',
    })).rejects.toBeInstanceOf(UnauthorizedException);

    expect(transaction.authSession.updateMany).toHaveBeenCalledWith(expect.objectContaining({
      where: { id: sessionId, revokedAt: null },
      data: expect.objectContaining({
        revokedAt: expect.any(Date),
        revokedReason: 'refresh_token_reuse',
      }),
    }));
    expect(transaction.authRefreshToken.updateMany).toHaveBeenCalledWith(expect.objectContaining({
      where: { sessionId, revokedAt: null },
      data: { revokedAt: expect.any(Date) },
    }));
    expect(transaction.authAuditEvent.create).toHaveBeenCalledWith(expect.objectContaining({
      data: expect.objectContaining({
        eventType: 'refresh',
        outcome: 'failure',
        reason: 'refresh_token_reuse',
        userId,
        sessionId,
      }),
    }));
    expect(JSON.stringify(transaction.authAuditEvent.create.mock.calls))
      .not.toContain('old-refresh-token');
    expect(JSON.stringify(transaction.authAuditEvent.create.mock.calls))
      .not.toContain('successor-refresh-token');
    expect(transaction.authRefreshToken.create).not.toHaveBeenCalled();
  });

  it('logs out by revoking the current session and its refresh tokens', async () => {
    const { service, transaction } = createService();

    await expect(service.revokeSession(sessionId, userId)).resolves.toEqual({ revoked: true });

    expect(transaction.authSession.updateMany).toHaveBeenCalledWith(expect.objectContaining({
      where: { id: sessionId, userId, revokedAt: null },
      data: expect.objectContaining({
        revokedAt: expect.any(Date),
        revokedReason: 'user_logout',
      }),
    }));
    expect(transaction.authRefreshToken.updateMany).toHaveBeenCalledWith(expect.objectContaining({
      where: { sessionId, revokedAt: null },
      data: { revokedAt: expect.any(Date) },
    }));
    expect(transaction.authAuditEvent.create).toHaveBeenCalledWith(expect.objectContaining({
      data: expect.objectContaining({
        eventType: 'logout',
        outcome: 'success',
        userId,
        sessionId,
      }),
    }));
  });

  it('revokes an owned session with the supplied reason', async () => {
    const { service, transaction } = createService();

    await expect(service.revokeSession(sessionId, userId, 'user_terminated_session'))
      .resolves.toEqual({ revoked: true });

    expect(transaction.authSession.updateMany).toHaveBeenCalledWith(expect.objectContaining({
      where: { id: sessionId, userId, revokedAt: null },
      data: expect.objectContaining({
        revokedAt: expect.any(Date),
        revokedReason: 'user_terminated_session',
      }),
    }));
    expect(transaction.authRefreshToken.updateMany).toHaveBeenCalledTimes(1);
  });
});
