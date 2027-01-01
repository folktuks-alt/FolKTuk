import { describe, expect, it, jest } from '@jest/globals';
import { ForbiddenException } from '@nestjs/common';
import { RecoveryReviewerRole } from '@prisma/client';
import { ReviewerAdministratorGuard } from './reviewer-administrator.guard';

describe('ReviewerAdministratorGuard', () => {
  it('allows an authenticated active reviewer administrator grant', async () => {
    const prisma = {
      recoveryReviewerGrant: {
        findFirst: jest.fn<(...args: unknown[]) => Promise<unknown>>().mockResolvedValue({ id: 'grant-1' }),
      },
    };
    const guard = new ReviewerAdministratorGuard(prisma as never);
    const context = {
      switchToHttp: () => ({
        getRequest: () => ({ user: { userId: 'admin-1' } }),
      }),
    };

    await expect(guard.canActivate(context as never)).resolves.toBe(true);
    expect(prisma.recoveryReviewerGrant.findFirst).toHaveBeenCalledWith({
      where: expect.objectContaining({
        userId: 'admin-1',
        role: RecoveryReviewerRole.REVIEWER_ADMINISTRATOR,
        revokedAt: null,
      }),
      select: { id: true },
    });
  });

  it('rejects ordinary and community-only authorization with an audit failure', async () => {
    const prisma = {
      recoveryReviewerGrant: {
        findFirst: jest.fn<(...args: unknown[]) => Promise<unknown>>().mockResolvedValue(null),
      },
      recoveryAuditEvent: {
        create: jest.fn<(...args: unknown[]) => Promise<unknown>>().mockResolvedValue({}),
      },
    };
    const guard = new ReviewerAdministratorGuard(prisma as never);
    const context = {
      switchToHttp: () => ({
        getRequest: () => ({ user: { userId: 'ordinary-user' } }),
      }),
    };

    await expect(guard.canActivate(context as never))
      .rejects.toBeInstanceOf(ForbiddenException);
    expect(prisma.recoveryAuditEvent.create).toHaveBeenCalledWith({
      data: expect.objectContaining({
        actorUserId: 'ordinary-user',
        action: 'ACCESS',
        outcome: 'failure',
        reason: 'administrator_grant_required',
      }),
    });
  });
});
