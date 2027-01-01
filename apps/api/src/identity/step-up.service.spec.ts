import { describe, expect, it, jest } from '@jest/globals';
import { ForbiddenException } from '@nestjs/common';
import { StepUpService } from './step-up.service';

function createHarness() {
  const transaction = {
    authSession: {
      findFirst: jest
        .fn<(args: unknown) => Promise<{ id: string } | null>>()
        .mockResolvedValue({ id: 'session-1' }),
    },
    stepUpAssertionUse: {
      create: jest.fn<(args: unknown) => Promise<Record<string, unknown>>>().mockResolvedValue({}),
      updateMany: jest.fn<(args: unknown) => Promise<{ count: number }>>().mockResolvedValue({ count: 1 }),
    },
  };
  const jwtService = {
    signAsync: jest
      .fn<(payload: Record<string, unknown>, options?: Record<string, unknown>) => Promise<string>>()
      .mockResolvedValue('signed-assertion'),
    verifyAsync: jest.fn<(token: string, options?: Record<string, unknown>) => Promise<Record<string, unknown>>>().mockResolvedValue({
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

  it('allows only one concurrent use of a profile-settings assertion', async () => {
    const { transaction, jwtService, service } = createHarness();
    jwtService.verifyAsync.mockResolvedValue({
      sub: 'user-1',
      sid: 'session-1',
      scope: 'profile.settings.access',
      resource: 'user-1',
      jti: 'profile-token',
      exp: Math.floor(Date.now() / 1000) + 300,
      purpose: 'step_up',
    });
    transaction.stepUpAssertionUse.updateMany
      .mockResolvedValueOnce({ count: 1 })
      .mockResolvedValueOnce({ count: 0 });

    const attempts = await Promise.allSettled([
      service.consumeInTransaction(
        transaction as never,
        'profile-assertion',
        'user-1',
        'session-1',
        'profile.settings.access',
      ),
      service.consumeInTransaction(
        transaction as never,
        'profile-assertion',
        'user-1',
        'session-1',
        'profile.settings.access',
      ),
    ]);

    expect(attempts.filter(({ status }) => status === 'fulfilled')).toHaveLength(1);
    expect(attempts.filter(({ status }) => status === 'rejected')).toHaveLength(1);
    expect(transaction.stepUpAssertionUse.updateMany).toHaveBeenCalledTimes(2);
  });

  it('allows a newly issued profile assertion after the prior assertion is consumed', async () => {
    const { transaction, jwtService, service } = createHarness();
    const now = new Date();
    const claims = {
      sub: 'user-1',
      sid: 'session-1',
      scope: 'profile.settings.access',
      resource: 'user-1',
      exp: Math.floor(now.getTime() / 1000) + 300,
      purpose: 'step_up' as const,
    };
    jwtService.signAsync
      .mockResolvedValueOnce('first-profile-assertion')
      .mockResolvedValueOnce('second-profile-assertion');
    jwtService.verifyAsync
      .mockResolvedValueOnce({ ...claims, jti: 'first-token' })
      .mockResolvedValueOnce({ ...claims, jti: 'second-token' });

    await expect(service.createInTransaction(
      transaction as never,
      'user-1',
      'session-1',
      'profile.settings.access',
      now,
    )).resolves.toMatchObject({ assertion: 'first-profile-assertion' });
    await expect(service.consumeInTransaction(
      transaction as never,
      'first-profile-assertion',
      'user-1',
      'session-1',
      'profile.settings.access',
      now,
    )).resolves.toBeUndefined();

    await expect(service.createInTransaction(
      transaction as never,
      'user-1',
      'session-1',
      'profile.settings.access',
      now,
    )).resolves.toMatchObject({ assertion: 'second-profile-assertion' });
    await expect(service.consumeInTransaction(
      transaction as never,
      'second-profile-assertion',
      'user-1',
      'session-1',
      'profile.settings.access',
      now,
    )).resolves.toBeUndefined();

    expect(transaction.stepUpAssertionUse.create).toHaveBeenCalledTimes(2);
    expect(transaction.stepUpAssertionUse.updateMany).toHaveBeenCalledTimes(2);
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
