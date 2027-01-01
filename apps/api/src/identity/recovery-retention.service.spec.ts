import { Logger } from '@nestjs/common';
import { afterEach, describe, expect, it, jest } from '@jest/globals';
import { RecoveryRetentionService } from './recovery-retention.service';

describe('RecoveryRetentionService', () => {
  const originalNodeEnv = process.env.NODE_ENV;
  const originalAppEnv = process.env.APP_ENV;

  afterEach(() => {
    if (originalNodeEnv === undefined) delete process.env.NODE_ENV;
    else process.env.NODE_ENV = originalNodeEnv;
    if (originalAppEnv === undefined) delete process.env.APP_ENV;
    else process.env.APP_ENV = originalAppEnv;
    jest.restoreAllMocks();
  });

  it('does not execute recovery cleanup in test environments', async () => {
    process.env.NODE_ENV = 'test';
    const transaction = { recoveryToken: { deleteMany: jest.fn() } };
    const prisma = {
      $transaction: jest.fn(async (operation: (tx: typeof transaction) => Promise<unknown>) =>
        operation(transaction),
      ),
    };

    await new RecoveryRetentionService(prisma as never).handleRecoveryRetention();

    expect(prisma.$transaction).not.toHaveBeenCalled();
  });

  it('scopes retention to recovery records and preserves held cases', async () => {
    process.env.NODE_ENV = 'production';
    process.env.APP_ENV = 'production';
    const deleteMany = jest.fn<(...args: unknown[]) => Promise<unknown>>().mockResolvedValue({ count: 0 });
    const updateMany = jest.fn<(...args: unknown[]) => Promise<unknown>>().mockResolvedValue({ count: 0 });
    const transaction = {
      recoveryToken: { deleteMany },
      passwordRecoveryRequest: { deleteMany },
      accountRecoveryEvidence: { deleteMany },
      accountRecoveryAppeal: { deleteMany },
      accountRecoveryCase: { updateMany, deleteMany },
      recoveryNotification: { deleteMany },
      verificationRateLimit: { deleteMany },
      mfaLoginChallenge: { deleteMany },
      mfaFactor: { deleteMany },
      stepUpAssertionUse: { deleteMany },
      $executeRaw: jest.fn<(...args: unknown[]) => Promise<unknown>>().mockResolvedValue(0),
    };
    const prisma = {
      $transaction: jest.fn(async (operation: (tx: typeof transaction) => Promise<unknown>) =>
        operation(transaction),
      ),
    };
    const log = jest.spyOn(Logger.prototype, 'log').mockImplementation(() => undefined);

    await new RecoveryRetentionService(prisma as never).handleRecoveryRetention();

    expect(transaction.accountRecoveryEvidence.deleteMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: {
          recoveryCase: {
            sensitiveDataExpiresAt: { lt: expect.any(Date) },
            legalHold: false,
            status: { in: ['DENIED', 'RESTORED', 'CLOSED'] },
          },
        },
      }),
    );
    expect(transaction.accountRecoveryCase.deleteMany).toHaveBeenCalledWith({
      where: {
        recordExpiresAt: { lt: expect.any(Date) },
        legalHold: false,
        status: { in: ['DENIED', 'RESTORED', 'CLOSED'] },
      },
    });
    expect(transaction.verificationRateLimit.deleteMany).toHaveBeenCalledWith({
      where: {
        OR: expect.any(Array),
        windowStartedAt: { lt: expect.any(Date) },
      },
    });
    expect(transaction.verificationRateLimit.deleteMany).toHaveBeenCalledWith({
      where: {
        OR: [
          { operation: { startsWith: 'mfa-' } },
          { operation: { startsWith: 'backup-code-' } },
        ],
        updatedAt: { lt: expect.any(Date) },
      },
    });
    expect(transaction.mfaLoginChallenge.deleteMany).toHaveBeenCalledWith({
      where: { expiresAt: { lt: expect.any(Date) } },
    });
    expect(transaction.mfaFactor.deleteMany).toHaveBeenCalledWith({
      where: { status: 'PENDING', enrollmentExpiresAt: { lt: expect.any(Date) } },
    });
    expect(transaction.stepUpAssertionUse.deleteMany).toHaveBeenCalledWith({
      where: { expiresAt: { lt: expect.any(Date) } },
    });
    expect(transaction.recoveryNotification.deleteMany).toHaveBeenCalledWith({
      where: {
        createdAt: { lt: expect.any(Date) },
        OR: [
          { caseId: null },
          { recoveryCase: { is: { legalHold: false } } },
        ],
      },
    });
    expect(transaction.$executeRaw).toHaveBeenCalledTimes(1);
    expect(log).toHaveBeenCalled();
  });

  it('deletes only MFA rate-limit rows strictly older than the seven-day cutoff', async () => {
    const now = new Date('2026-11-19T08:00:00.000Z');
    const cutoff = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);
    jest.useFakeTimers();
    jest.setSystemTime(now);
    process.env.NODE_ENV = 'production';
    process.env.APP_ENV = 'production';
    const rows = [
      { id: 'expired', updatedAt: new Date(cutoff.getTime() - 1) },
      { id: 'at-cutoff', updatedAt: cutoff },
      { id: 'newer', updatedAt: new Date(cutoff.getTime() + 1) },
    ];
    const deleteMany = jest.fn<(args: {
      where: { updatedAt?: { lt: Date } };
    }) => { count: number }>().mockImplementation(({ where }) => {
      const cutoff = where.updatedAt?.lt;
      if (!cutoff) return { count: 0 };
      return {
        count: rows.filter((row) => row.updatedAt < cutoff).length,
      };
    });
    const transaction = {
      recoveryToken: { deleteMany: jest.fn<(...args: unknown[]) => Promise<unknown>>().mockResolvedValue({ count: 0 }) },
      passwordRecoveryRequest: { deleteMany: jest.fn<(...args: unknown[]) => Promise<unknown>>().mockResolvedValue({ count: 0 }) },
      accountRecoveryEvidence: { deleteMany: jest.fn<(...args: unknown[]) => Promise<unknown>>().mockResolvedValue({ count: 0 }) },
      accountRecoveryAppeal: { deleteMany: jest.fn<(...args: unknown[]) => Promise<unknown>>().mockResolvedValue({ count: 0 }) },
      accountRecoveryCase: {
        updateMany: jest.fn<(...args: unknown[]) => Promise<unknown>>().mockResolvedValue({ count: 0 }),
        deleteMany: jest.fn<(...args: unknown[]) => Promise<unknown>>().mockResolvedValue({ count: 0 }),
      },
      recoveryNotification: { deleteMany: jest.fn<(...args: unknown[]) => Promise<unknown>>().mockResolvedValue({ count: 0 }) },
      verificationRateLimit: { deleteMany },
      mfaLoginChallenge: { deleteMany: jest.fn<(...args: unknown[]) => Promise<unknown>>().mockResolvedValue({ count: 0 }) },
      mfaFactor: { deleteMany: jest.fn<(...args: unknown[]) => Promise<unknown>>().mockResolvedValue({ count: 0 }) },
      stepUpAssertionUse: { deleteMany: jest.fn<(...args: unknown[]) => Promise<unknown>>().mockResolvedValue({ count: 0 }) },
      $executeRaw: jest.fn<(...args: unknown[]) => Promise<unknown>>().mockResolvedValue(0),
    };
    const prisma = {
      $transaction: jest.fn(async (operation: (tx: typeof transaction) => Promise<unknown>) =>
        operation(transaction),
      ),
    };

    await new RecoveryRetentionService(prisma as never).handleRecoveryRetention();

    expect(deleteMany).toHaveBeenCalledWith({
      where: {
        OR: [
          { operation: { startsWith: 'mfa-' } },
          { operation: { startsWith: 'backup-code-' } },
        ],
        updatedAt: { lt: cutoff },
      },
    });
    expect(rows.filter((row) => row.updatedAt < cutoff).map(({ id }) => id))
      .toEqual(['expired']);
    expect(rows.filter((row) => row.updatedAt >= cutoff).map(({ id }) => id))
      .toEqual(['at-cutoff', 'newer']);
  });
});
