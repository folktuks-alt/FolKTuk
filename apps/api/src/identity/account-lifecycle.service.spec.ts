import { describe, expect, it, jest } from '@jest/globals';
import { UnauthorizedException } from '@nestjs/common';
import { AccountLegalHoldReason } from '@prisma/client';
import { AccountLifecycleService } from './account-lifecycle.service';
import { hashPassword } from './password-hasher';

const userId = 'lifecycle-user';

function createService(status = 'ACTIVE', deletionScheduledAt: Date | null = null) {
  const passwordHashPromise = hashPassword('Correct-password-123');
  const user = {
    id: userId,
    email: 'person@example.test',
    passwordHash: '',
    status,
    deactivatedAt: null,
    deletionScheduledAt,
  };
  const transaction = {
    $queryRaw: jest.fn(async () => [{ ...user }]),
    user: {
      updateMany: jest.fn(async ({ data }: { data: Partial<typeof user> }) => {
        Object.assign(user, data);
        return { count: 1 };
      }),
      delete: jest.fn(async () => undefined),
    },
    authSession: { updateMany: jest.fn<(...args: unknown[]) => Promise<unknown>>().mockResolvedValue({ count: 1 }) },
    authRefreshToken: { updateMany: jest.fn<(...args: unknown[]) => Promise<unknown>>().mockResolvedValue({ count: 1 }) },
    accountLifecycleAuditEvent: { create: jest.fn<(...args: unknown[]) => Promise<unknown>>().mockResolvedValue({}) },
    accountLegalHold: {
      findFirst: jest.fn<(...args: unknown[]) => Promise<unknown>>().mockResolvedValue(null),
      create: jest.fn<(...args: unknown[]) => Promise<unknown>>().mockResolvedValue({
        id: 'hold-1',
        userId,
        reason: AccountLegalHoldReason.LEGAL_PROCESS,
        createdAt: new Date(),
      }),
      update: jest.fn<(...args: unknown[]) => Promise<unknown>>().mockResolvedValue({ id: 'hold-1', releasedAt: new Date() }),
      deleteMany: jest.fn<(...args: unknown[]) => Promise<unknown>>().mockResolvedValue({ count: 0 }),
    },
    passwordRecoveryRequest: { deleteMany: jest.fn<(...args: unknown[]) => Promise<unknown>>().mockResolvedValue({ count: 0 }) },
    accountRecoveryCase: { deleteMany: jest.fn<(...args: unknown[]) => Promise<unknown>>().mockResolvedValue({ count: 0 }) },
    mfaLoginChallenge: { deleteMany: jest.fn<(...args: unknown[]) => Promise<unknown>>().mockResolvedValue({ count: 0 }) },
    mfaBackupCode: { deleteMany: jest.fn<(...args: unknown[]) => Promise<unknown>>().mockResolvedValue({ count: 0 }) },
    mfaFactor: { deleteMany: jest.fn<(...args: unknown[]) => Promise<unknown>>().mockResolvedValue({ count: 0 }) },
    stepUpAssertionUse: { deleteMany: jest.fn<(...args: unknown[]) => Promise<unknown>>().mockResolvedValue({ count: 0 }) },
  };
  const prisma = {
    user: {
      findUnique: jest.fn(async () => ({
        ...user,
        passwordHash: await passwordHashPromise,
      })),
      findMany: jest.fn(),
    },
    accountLifecycleAuditEvent: { create: jest.fn<(...args: unknown[]) => Promise<unknown>>().mockResolvedValue({}) },
    accountLegalHold: { deleteMany: jest.fn() },
    $transaction: jest.fn(async (operation: (tx: typeof transaction) => Promise<unknown>) =>
      operation(transaction),
    ),
  };
  const authSessionService = {
    revokeUserSessionsWithinTransaction: jest.fn<(...args: unknown[]) => Promise<unknown>>().mockResolvedValue(undefined),
  };
  const verificationEmailService = {
    sendAccountLifecycleNotice: jest.fn<(...args: unknown[]) => Promise<unknown>>().mockResolvedValue(true),
  };
  const service = new AccountLifecycleService(
    prisma as never,
    authSessionService as never,
    verificationEmailService as never,
  );
  return {
    service,
    user,
    transaction,
    prisma,
    authSessionService,
    verificationEmailService,
    passwordHashPromise,
  };
}

describe('AccountLifecycleService', () => {
  it('requires the current password and revokes sessions on deactivation', async () => {
    const context = createService();
    const passwordHash = await context.passwordHashPromise;
    context.user.passwordHash = passwordHash;
    context.prisma.user.findUnique.mockResolvedValue({
      ...context.user,
      passwordHash,
    } as never);

    await expect(context.service.deactivate(userId, 'incorrect')).rejects.toBeInstanceOf(
      UnauthorizedException,
    );
    expect(context.transaction.user.updateMany).not.toHaveBeenCalled();

    const result = await context.service.deactivate(userId, 'Correct-password-123');
    expect(result.deactivated).toBe(true);
    expect(context.transaction.user.updateMany).toHaveBeenCalledWith(
      expect.objectContaining({ data: expect.objectContaining({ status: 'DEACTIVATED' }) }),
    );
    expect(context.authSessionService.revokeUserSessionsWithinTransaction).toHaveBeenCalledWith(
      context.transaction,
      userId,
      'account_deactivated',
      expect.any(Date),
    );
  });

  it('schedules deletion after 30 days and revokes all sessions', async () => {
    const context = createService();
    const passwordHash = await context.passwordHashPromise;
    context.user.passwordHash = passwordHash;
    context.prisma.user.findUnique.mockResolvedValue({
      ...context.user,
      passwordHash,
    } as never);
    const requestedAt = Date.now();

    const result = await context.service.requestDeletion(userId, 'Correct-password-123');

    expect(result.deletionScheduled).toBe(true);
    expect(result.deletionScheduledAt.getTime() - requestedAt).toBeGreaterThanOrEqual(
      30 * 24 * 60 * 60 * 1000 - 1000,
    );
    expect(context.transaction.user.updateMany).toHaveBeenCalledWith(
      expect.objectContaining({ data: expect.objectContaining({ status: 'PENDING_DELETION' }) }),
    );
    expect(context.authSessionService.revokeUserSessionsWithinTransaction).toHaveBeenCalledWith(
      context.transaction,
      userId,
      'account_deletion_requested',
      expect.any(Date),
    );
  });

  it('reactivates a deactivated account and cancels deletion only within its grace period', async () => {
    const deactivated = createService('DEACTIVATED');
    expect(await deactivated.service.reactivateAfterLogin(userId, 'DEACTIVATED'))
      .toMatchObject({ action: 'reactivated' });
    expect(deactivated.transaction.user.updateMany).toHaveBeenCalledWith(
      expect.objectContaining({ data: expect.objectContaining({ status: 'ACTIVE' }) }),
    );

    const pending = createService(
      'PENDING_DELETION',
      new Date(Date.now() + 24 * 60 * 60 * 1000),
    );
    expect(await pending.service.reactivateAfterLogin(userId, 'PENDING_DELETION'))
      .toMatchObject({ action: 'deletion_cancelled' });
    expect(pending.transaction.user.updateMany).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ status: 'ACTIVE', deletionScheduledAt: null }),
      }),
    );

    const expired = createService('PENDING_DELETION', new Date(Date.now() - 1000));
    await expect(
      expired.service.reactivateAfterLogin(userId, 'PENDING_DELETION'),
    ).rejects.toBeInstanceOf(UnauthorizedException);
  });

  it('audits legal-hold application and release with reviewer identity and reason', async () => {
    const context = createService();
    const reason = AccountLegalHoldReason.LEGAL_PROCESS;

    await context.service.applyLegalHold(userId, 'legal-reviewer', reason);
    expect(context.transaction.accountLegalHold.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: { userId, reason, appliedByUserId: 'legal-reviewer' },
      }),
    );
    expect(context.transaction.accountLifecycleAuditEvent.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          actorUserId: 'legal-reviewer',
          eventType: 'account_legal_hold_applied',
          reason,
        }),
      }),
    );

    context.transaction.accountLegalHold.findFirst.mockResolvedValue({ id: 'hold-1' });
    await context.service.releaseLegalHold(userId, 'legal-reviewer', reason);
    expect(context.transaction.accountLegalHold.update).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          releasedByUserId: 'legal-reviewer',
          releasedAt: expect.any(Date),
        }),
      }),
    );
    expect(context.transaction.accountLifecycleAuditEvent.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          actorUserId: 'legal-reviewer',
          eventType: 'account_legal_hold_released',
          reason,
        }),
      }),
    );
  });

  it('completes due deletion even when the completion notice cannot be delivered', async () => {
    const context = createService('PENDING_DELETION', new Date(Date.now() - 1000));
    Object.assign(context.user, {
      status: 'PENDING_DELETION',
      deletionScheduledAt: new Date(Date.now() - 1000),
    });
    context.prisma.user.findMany.mockResolvedValue([{
      id: userId,
      email: 'person@example.test',
      deletionScheduledAt: context.user.deletionScheduledAt,
    }] as never);
    context.verificationEmailService.sendAccountLifecycleNotice.mockResolvedValue(false);

    const oldNodeEnv = process.env.NODE_ENV;
    const oldAppEnv = process.env.APP_ENV;
    process.env.NODE_ENV = 'production';
    process.env.APP_ENV = 'production';
    try {
      await context.service.processScheduledDeletions();
    } finally {
      if (oldNodeEnv === undefined) delete process.env.NODE_ENV;
      else process.env.NODE_ENV = oldNodeEnv;
      if (oldAppEnv === undefined) delete process.env.APP_ENV;
      else process.env.APP_ENV = oldAppEnv;
    }

    expect(context.verificationEmailService.sendAccountLifecycleNotice)
      .toHaveBeenCalledWith(
        'person@example.test',
        'account-deletion-completed',
        context.user.deletionScheduledAt,
      );
    expect(context.prisma.user.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({
          accountLegalHolds: { none: { releasedAt: null } },
        }),
      }),
    );
    expect(context.transaction.user.delete).toHaveBeenCalledWith({ where: { id: userId } });
  });
});
