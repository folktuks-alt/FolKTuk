import { describe, expect, it, jest } from '@jest/globals';
import { ForbiddenException } from '@nestjs/common';
import { RecoveryReviewerRole } from '@prisma/client';
import { PlatformOwnerGuard } from './platform-owner.guard';

describe('PlatformOwnerGuard', () => {
  it('allows an explicitly provisioned active Platform Owner', async () => {
    const prisma = {
      recoveryReviewerGrant: {
        findFirst: jest.fn<(...args: unknown[]) => Promise<unknown>>().mockResolvedValue({ id: 'owner-grant-1' }),
      },
    };
    const guard = new PlatformOwnerGuard(prisma as never);
    const context = {
      switchToHttp: () => ({
        getRequest: () => ({ user: { userId: 'owner-1' } }),
      }),
    };

    await expect(guard.canActivate(context as never)).resolves.toBe(true);
    expect(prisma.recoveryReviewerGrant.findFirst).toHaveBeenCalledWith({
      where: expect.objectContaining({
        userId: 'owner-1',
        role: RecoveryReviewerRole.PLATFORM_OWNER,
        revokedAt: null,
      }),
      select: { id: true },
    });
  });

  it('rejects ordinary, reviewer, and community-only users with an audit failure', async () => {
    const prisma = {
      recoveryReviewerGrant: {
        findFirst: jest.fn<(...args: unknown[]) => Promise<unknown>>().mockResolvedValue(null),
      },
      recoveryAuditEvent: {
        create: jest.fn<(...args: unknown[]) => Promise<unknown>>().mockResolvedValue({}),
      },
    };
    const guard = new PlatformOwnerGuard(prisma as never);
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
        reason: 'platform_owner_grant_required',
      }),
    });
  });

  it('rejects a missing authenticated identity', async () => {
    const prisma = {
      recoveryReviewerGrant: { findFirst: jest.fn() },
      recoveryAuditEvent: { create: jest.fn() },
    };
    const guard = new PlatformOwnerGuard(prisma as never);
    const context = {
      switchToHttp: () => ({
        getRequest: () => ({ user: null }),
      }),
    };

    await expect(guard.canActivate(context as never))
      .rejects.toBeInstanceOf(ForbiddenException);
  });
});
