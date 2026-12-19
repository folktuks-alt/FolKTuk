import { beforeEach, describe, expect, it, jest } from '@jest/globals';
import { UnauthorizedException } from '@nestjs/common';
import { REQUIRED_POLICIES } from '../identity.service';
import { OptionalJwtAuthGuard } from './optional-jwt-auth.guard';

function context(request: { headers: { authorization?: string }; user?: unknown }) {
  return {
    switchToHttp: () => ({ getRequest: () => request }),
  } as never;
}

describe('OptionalJwtAuthGuard', () => {
  const prisma = {
    authSession: { findFirst: jest.fn<(...args: unknown[]) => Promise<unknown>>().mockResolvedValue({ id: 's1' }) },
    policyAcceptance: {
      findMany: jest.fn<(...args: unknown[]) => Promise<unknown>>().mockResolvedValue(
        REQUIRED_POLICIES.map(({ policyId, version }) => ({ policyId, version })),
      ),
    },
  };

  beforeEach(() => {
    prisma.authSession.findFirst.mockReset().mockResolvedValue({ id: 's1' });
    prisma.policyAcceptance.findMany.mockReset().mockResolvedValue(
      REQUIRED_POLICIES.map(({ policyId, version }) => ({ policyId, version })),
    );
  });

  it('allows requests without credentials', async () => {
    const request = { headers: {} };
    const guard = new OptionalJwtAuthGuard(
      { verifyAsync: jest.fn() } as never,
      prisma as never,
    );

    await expect(guard.canActivate(context(request))).resolves.toBe(true);
    expect(prisma.authSession.findFirst).not.toHaveBeenCalled();
    expect(prisma.policyAcceptance.findMany).not.toHaveBeenCalled();
  });

  it('populates the viewer only for an eligible session with current policy acceptance', async () => {
    const user = { userId: 'u1', email: 'user@example.com', sid: 's1' };
    const verifyAsync = jest.fn<(...args: unknown[]) => Promise<unknown>>().mockResolvedValue(user);
    const request: {
      headers: { authorization: string };
      user?: { userId: string; email: string; sid: string };
    } = { headers: { authorization: 'Bearer valid-token' } };
    const guard = new OptionalJwtAuthGuard({ verifyAsync } as never, prisma as never);

    await expect(guard.canActivate(context(request))).resolves.toBe(true);
    expect(request.user).toEqual(user);
    expect(prisma.authSession.findFirst).toHaveBeenCalledWith(expect.objectContaining({
      where: expect.objectContaining({
        user: {
          status: 'ACTIVE',
          emailVerifiedAt: { not: null },
          recoveryRestrictedAt: null,
        },
      }),
    }));
    expect(prisma.policyAcceptance.findMany).toHaveBeenCalledWith({
      where: { userId: user.userId },
      select: { policyId: true, version: true },
    });
  });

  it('rejects recovery-restricted sessions without attaching viewer identity', async () => {
    prisma.authSession.findFirst.mockResolvedValueOnce(null);
    const user = { userId: 'u1', email: 'user@example.com', sid: 's1' };
    const request = { headers: { authorization: 'Bearer valid-token' } };
    const guard = new OptionalJwtAuthGuard(
      { verifyAsync: jest.fn<(...args: unknown[]) => Promise<unknown>>().mockResolvedValue(user) } as never,
      prisma as never,
    );

    await expect(guard.canActivate(context(request))).rejects.toBeInstanceOf(
      UnauthorizedException,
    );
    expect(request).not.toHaveProperty('user');
    expect(prisma.policyAcceptance.findMany).not.toHaveBeenCalled();
  });

  it('rejects sessions that have not accepted all current policies', async () => {
    prisma.policyAcceptance.findMany.mockResolvedValueOnce([
      { ...REQUIRED_POLICIES[0] },
    ]);
    const request = {
      headers: { authorization: 'Bearer valid-token' },
    };
    const guard = new OptionalJwtAuthGuard(
      {
        verifyAsync: jest.fn<(...args: unknown[]) => Promise<unknown>>().mockResolvedValue({
          userId: 'u1',
          email: 'user@example.com',
          sid: 's1',
        }),
      } as never,
      prisma as never,
    );

    await expect(guard.canActivate(context(request))).rejects.toMatchObject({
      response: expect.objectContaining({
        code: 'POLICY_REACCEPTANCE_REQUIRED',
      }),
    });
    expect(request).not.toHaveProperty('user');
  });

  it.each(['invalid-token', 'expired-token'])('rejects an %s', async (token) => {
    const verifyAsync = jest.fn<(...args: unknown[]) => Promise<unknown>>().mockRejectedValue(new Error('invalid'));
    const request = { headers: { authorization: `Bearer ${token}` } };
    const guard = new OptionalJwtAuthGuard({ verifyAsync } as never, prisma as never);

    await expect(guard.canActivate(context(request))).rejects.toBeInstanceOf(UnauthorizedException);
  });

  it('rejects malformed authorization headers', async () => {
    const request = { headers: { authorization: 'Basic credentials' } };
    const guard = new OptionalJwtAuthGuard(
      { verifyAsync: jest.fn() } as never,
      prisma as never,
    );

    await expect(guard.canActivate(context(request))).rejects.toBeInstanceOf(UnauthorizedException);
  });
});
