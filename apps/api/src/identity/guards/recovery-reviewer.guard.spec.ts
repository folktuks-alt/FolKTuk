import { ForbiddenException } from '@nestjs/common';
import { describe, expect, it, jest } from '@jest/globals';
import { RecoveryReviewerRole } from '@prisma/client';
import {
  RecoveryReviewerGuard,
  RecoveryRoles,
} from './recovery-reviewer.guard';

describe('RecoveryReviewerGuard', () => {
  const handler = () => undefined;
  const controller = class {};

  it('requires an active grant for one of the route roles', async () => {
    const findMany = jest.fn<(...args: unknown[]) => Promise<unknown>>().mockResolvedValue([]);
    const reflector = {
      getAllAndOverride: jest.fn().mockReturnValue([RecoveryReviewerRole.DECISION_MAKER]),
    };
    const guard = new RecoveryReviewerGuard(reflector as never, {
      recoveryReviewerGrant: { findMany },
    } as never);
    const context = {
      getHandler: () => handler,
      getClass: () => controller,
      switchToHttp: () => ({
        getRequest: () => ({ user: { userId: 'user-1' } }),
      }),
    };

    await expect(guard.canActivate(context as never)).rejects.toBeInstanceOf(ForbiddenException);
    expect(findMany).toHaveBeenCalledWith({
      where: {
        userId: 'user-1',
        role: { in: [RecoveryReviewerRole.DECISION_MAKER] },
        revokedAt: null,
      },
      select: { role: true },
    });
  });

  it('allows an active grant matching a declared route role', async () => {
    const findMany = jest.fn<(...args: unknown[]) => Promise<unknown>>().mockResolvedValue([
      { role: RecoveryReviewerRole.INVESTIGATOR },
    ]);
    const reflector = {
      getAllAndOverride: jest.fn().mockReturnValue([RecoveryReviewerRole.INVESTIGATOR]),
    };
    const guard = new RecoveryReviewerGuard(reflector as never, {
      recoveryReviewerGrant: { findMany },
    } as never);
    const request: {
      user: { userId: string };
      recoveryReviewerRoles?: RecoveryReviewerRole[];
    } = { user: { userId: 'reviewer-1' } };

    await expect(guard.canActivate({
      getHandler: () => handler,
      getClass: () => controller,
      switchToHttp: () => ({ getRequest: () => request }),
    } as never)).resolves.toBe(true);
    expect(request).toHaveProperty('recoveryReviewerRoles', [
      RecoveryReviewerRole.INVESTIGATOR,
    ]);
  });

  it('does not allow a grant for another role to authorize the route', async () => {
    const findMany = jest.fn<(...args: unknown[]) => Promise<unknown>>().mockResolvedValue([]);
    const guard = new RecoveryReviewerGuard({
      getAllAndOverride: jest.fn().mockReturnValue([RecoveryReviewerRole.DECISION_MAKER]),
    } as never, {
      recoveryReviewerGrant: { findMany },
    } as never);

    await expect(guard.canActivate({
      getHandler: () => handler,
      getClass: () => controller,
      switchToHttp: () => ({
        getRequest: () => ({ user: { userId: 'investigator-1' } }),
      }),
    } as never)).rejects.toBeInstanceOf(ForbiddenException);
    expect(findMany).toHaveBeenCalledWith(expect.objectContaining({
      where: expect.objectContaining({
        role: { in: [RecoveryReviewerRole.DECISION_MAKER] },
        revokedAt: null,
      }),
    }));
  });

  it('fails closed if the authenticated reviewer identity is missing', async () => {
    const findMany = jest.fn();
    const guard = new RecoveryReviewerGuard({
      getAllAndOverride: jest.fn().mockReturnValue([RecoveryReviewerRole.INVESTIGATOR]),
    } as never, {
      recoveryReviewerGrant: { findMany },
    } as never);

    await expect(guard.canActivate({
      getHandler: () => handler,
      getClass: () => controller,
      switchToHttp: () => ({ getRequest: () => ({}) }),
    } as never)).rejects.toBeInstanceOf(ForbiddenException);
    expect(findMany).not.toHaveBeenCalled();
  });

  it('declares scoped reviewer roles in route metadata', () => {
    class ReviewController {
      decide() {}
    }
    RecoveryRoles(RecoveryReviewerRole.DECISION_MAKER)(
      ReviewController.prototype,
      'decide',
      Object.getOwnPropertyDescriptor(ReviewController.prototype, 'decide')!,
    );

    expect(Reflect.getMetadata('recoveryReviewerRoles', ReviewController.prototype.decide))
      .toEqual([RecoveryReviewerRole.DECISION_MAKER]);
  });
});
