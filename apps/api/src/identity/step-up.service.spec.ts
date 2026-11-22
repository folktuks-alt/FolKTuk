import { describe, expect, it, jest } from '@jest/globals';
import { ForbiddenException } from '@nestjs/common';
import { StepUpService } from './step-up.service';

function createHarness() {
  const transaction = {
    authSession: {
      findFirst: jest.fn().mockResolvedValue({ id: 'session-1' }),
    },
    stepUpAssertionUse: {
      create: jest.fn().mockResolvedValue({}),
      updateMany: jest.fn().mockResolvedValue({ count: 1 }),
    },
  };
  const jwtService = {
    signAsync: jest.fn().mockResolvedValue('signed-assertion'),
    verifyAsync: jest.fn().mockResolvedValue({
      sub: 'user-1',
      sid: 'session-1',
      scope: 'mfa.disable',
      resource: 'user-1',
      jti: 'token-1',
      exp: Math.floor(Date.now() / 1000) + 300,
      purpose: 'step_up',
    }),
  };
  const authCrypto = {
    hashValue: jest.fn((_purpose: string, value: string) => `hash:${value}`),
  };
  return {
    transaction,
    jwtService,
    authCrypto,
    service: new StepUpService(jwtService as never, authCrypto as never),
  };
}

describe('StepUpService', () => {
  it('creates a five-minute assertion bound to one user, session, and action', async () => {
    const { transaction, jwtService, service } = createHarness();
    const now = new Date('2026-11-15T00:00:00.000Z');

    await expect(service.createInTransaction(
      transaction as never,
      'user-1',
      'session-1',
      'mfa.disable',
      now,
    )).resolves.toMatchObject({
      assertion: 'signed-assertion',
      expiresAt: new Date(now.getTime() + 5 * 60 * 1000),
    });

    expect(jwtService.signAsync).toHaveBeenCalledWith(
      expect.objectContaining({
        sub: 'user-1',
        sid: 'session-1',
        scope: 'mfa.disable',
        resource: 'user-1',
        purpose: 'step_up',
      }),
      { algorithm: 'HS256', expiresIn: '5m' },
    );
    expect(transaction.stepUpAssertionUse.create).toHaveBeenCalledWith({
      data: expect.objectContaining({
        userId: 'user-1',
        sessionId: 'session-1',
        action: 'mfa.disable',
        resourceHash: 'hash:user-1',
        expiresAt: new Date(now.getTime() + 5 * 60 * 1000),
      }),
    });
  });

  it('rejects a scope or session mismatch without consuming the assertion', async () => {
    const { transaction, service, jwtService } = createHarness();

    await expect(service.consumeInTransaction(
      transaction as never,
      'signed-assertion',
      'user-1',
      'another-session',
      'mfa.disable',
    )).rejects.toBeInstanceOf(ForbiddenException);
    await expect(service.consumeInTransaction(
      transaction as never,
      'signed-assertion',
      'user-1',
      'session-1',
      'mfa.enrollment.start',
    )).rejects.toBeInstanceOf(ForbiddenException);
    await expect(service.consumeInTransaction(
      transaction as never,
      'signed-assertion',
      'another-user',
      'session-1',
      'mfa.disable',
    )).rejects.toBeInstanceOf(ForbiddenException);
    jwtService.verifyAsync.mockResolvedValueOnce({
      sub: 'user-1',
      sid: 'session-1',
      scope: 'mfa.disable',
      resource: 'another-user',
      jti: 'token-1',
      exp: Math.floor(Date.now() / 1000) + 300,
      purpose: 'step_up',
    });
    await expect(service.consumeInTransaction(
      transaction as never,
      'wrong-resource',
      'user-1',
      'session-1',
      'mfa.disable',
    )).rejects.toBeInstanceOf(ForbiddenException);
    expect(transaction.stepUpAssertionUse.updateMany).not.toHaveBeenCalled();
  });

  it('atomically consumes a valid assertion and rejects reuse', async () => {
    const { transaction, jwtService, service } = createHarness();

    await expect(service.consumeInTransaction(
      transaction as never,
      'signed-assertion',
      'user-1',
      'session-1',
      'mfa.disable',
    )).resolves.toBeUndefined();
    expect(transaction.stepUpAssertionUse.updateMany).toHaveBeenCalledWith({
      where: expect.objectContaining({
        tokenIdHash: 'hash:token-1',
        userId: 'user-1',
        sessionId: 'session-1',
        action: 'mfa.disable',
        resourceHash: 'hash:user-1',
        consumedAt: null,
        expiresAt: { gt: expect.any(Date) },
      }),
      data: { consumedAt: expect.any(Date) },
    });

    transaction.stepUpAssertionUse.updateMany.mockResolvedValue({ count: 0 });
    await expect(service.consumeInTransaction(
      transaction as never,
      'signed-assertion',
      'user-1',
      'session-1',
      'mfa.disable',
    )).rejects.toBeInstanceOf(ForbiddenException);
    expect(jwtService.verifyAsync).toHaveBeenCalledTimes(2);
  });

  it('rejects missing and malformed assertions', async () => {
    const { jwtService, service, transaction } = createHarness();
    jwtService.verifyAsync.mockRejectedValue(new Error('invalid token'));

    await expect(service.consumeInTransaction(
      transaction as never,
      undefined,
      'user-1',
      'session-1',
      'mfa.disable',
    )).rejects.toBeInstanceOf(ForbiddenException);
    await expect(service.consumeInTransaction(
      transaction as never,
      'invalid',
      'user-1',
      'session-1',
      'mfa.disable',
    )).rejects.toBeInstanceOf(ForbiddenException);
    expect(transaction.stepUpAssertionUse.updateMany).not.toHaveBeenCalled();
  });

  it('rejects expired, wrong-purpose, and revoked-session assertions', async () => {
    const { jwtService, service, transaction } = createHarness();
    jwtService.verifyAsync.mockResolvedValueOnce({
      sub: 'user-1',
      sid: 'session-1',
      scope: 'mfa.disable',
      resource: 'user-1',
      jti: 'token-1',
      exp: Math.floor(Date.now() / 1000) - 1,
      purpose: 'step_up',
    });
    await expect(service.consumeInTransaction(
      transaction as never,
      'expired',
      'user-1',
      'session-1',
      'mfa.disable',
    )).rejects.toBeInstanceOf(ForbiddenException);

    jwtService.verifyAsync.mockResolvedValueOnce({
      sub: 'user-1',
      sid: 'session-1',
      scope: 'mfa.disable',
      resource: 'user-1',
      jti: 'token-1',
      exp: Math.floor(Date.now() / 1000) + 300,
      purpose: 'access',
    });
    await expect(service.consumeInTransaction(
      transaction as never,
      'wrong-purpose',
      'user-1',
      'session-1',
      'mfa.disable',
    )).rejects.toBeInstanceOf(ForbiddenException);

    jwtService.verifyAsync.mockResolvedValueOnce({
      sub: 'user-1',
      sid: 'session-1',
      scope: 'mfa.disable',
      resource: 'user-1',
      jti: 'token-1',
      exp: Math.floor(Date.now() / 1000) + 300,
      purpose: 'step_up',
    });
    transaction.authSession.findFirst.mockResolvedValueOnce(null);
    await expect(service.consumeInTransaction(
      transaction as never,
      'revoked-session',
      'user-1',
      'session-1',
      'mfa.disable',
    )).rejects.toBeInstanceOf(ForbiddenException);
    expect(transaction.stepUpAssertionUse.updateMany).not.toHaveBeenCalled();
  });

  it('supports only enumerated sensitive-action scopes', async () => {
    const { transaction, service } = createHarness();
    await expect(service.createInTransaction(
      transaction as never,
      'user-1',
      'session-1',
      'password.change',
    )).resolves.toMatchObject({ assertion: 'signed-assertion' });
    expect(transaction.stepUpAssertionUse.create).toHaveBeenCalledWith({
      data: expect.objectContaining({
        action: 'password.change',
      }),
    });
  });
});
