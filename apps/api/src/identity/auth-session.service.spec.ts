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
      profile: { username: 'person' },
    },
  };
}

function createService(options: {
  token?: Record<string, unknown>;
  session?: Record<string, unknown>;
  sessionRevocationCount?: number;
} = {}) {
  const transaction = {
    $queryRaw: jest.fn()
      .mockResolvedValueOnce([{ sessionId }])
      .mockResolvedValueOnce([{ id: sessionId }])
      .mockResolvedValueOnce([{ id: 'refresh-token-1' }]),
    authRefreshToken: {
      findUnique: jest.fn().mockResolvedValue({
        id: 'refresh-token-1',
        sessionId,
        tokenHash: 'old-token-hash',
        expiresAt: new Date(Date.now() + 60_000),
        consumedAt: null,
        revokedAt: null,
        ...options.token,
      }),
      update: jest.fn().mockResolvedValue({}),
      updateMany: jest.fn().mockResolvedValue({ count: 1 }),
      create: jest.fn().mockResolvedValue({}),
    },
    authSession: {
      findUnique: jest.fn().mockResolvedValue({
        ...createActiveSession(),
        ...options.session,
      }),
      update: jest.fn().mockResolvedValue({}),
      updateMany: jest.fn().mockResolvedValue({
        count: options.sessionRevocationCount ?? 1,
      }),
    },
    authAuditEvent: {
      create: jest.fn().mockResolvedValue({}),
    },
  };
  const prisma = {
    $transaction: jest.fn(async (operation: (tx: typeof transaction) => Promise<unknown>) =>
      operation(transaction),
    ),
  };
  const jwtService = {
    signAsync: jest.fn().mockResolvedValue('access-token'),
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
  const service = new AuthSessionService(
    prisma as never,
    jwtService as never,
    authCrypto as never,
  );

  return { service, transaction, prisma, jwtService, authCrypto };
}

describe('AuthSessionService refresh and revocation', () => {
  it('rotates a refresh token and records the encrypted retry response', async () => {
    const { service, transaction, authCrypto } = createService();

    const result = await service.refresh('old-refresh-token', 'request-key-123456', {
      ipAddress: '203.0.113.1',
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
