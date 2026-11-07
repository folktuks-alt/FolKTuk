import { describe, expect, it, jest } from '@jest/globals';
import { UnauthorizedException } from '@nestjs/common';
import { OptionalJwtAuthGuard } from './optional-jwt-auth.guard';

function context(request: { headers: { authorization?: string }; user?: unknown }) {
  return {
    switchToHttp: () => ({ getRequest: () => request }),
  } as never;
}

describe('OptionalJwtAuthGuard', () => {
  const prisma = {
    authSession: { findFirst: jest.fn().mockResolvedValue({ id: 's1' }) },
  };

  it('allows requests without credentials', async () => {
    const request = { headers: {} };
    const guard = new OptionalJwtAuthGuard(
      { verifyAsync: jest.fn() } as never,
      prisma as never,
    );

    await expect(guard.canActivate(context(request))).resolves.toBe(true);
  });

  it('populates the viewer for a valid bearer token', async () => {
    const user = { userId: 'u1', email: 'user@example.com', sid: 's1' };
    const verifyAsync = jest.fn().mockResolvedValue(user);
    const request = { headers: { authorization: 'Bearer valid-token' } };
    const guard = new OptionalJwtAuthGuard({ verifyAsync } as never, prisma as never);

    await expect(guard.canActivate(context(request))).resolves.toBe(true);
    expect(request.user).toEqual(user);
  });

  it.each(['invalid-token', 'expired-token'])('rejects an %s', async (token) => {
    const verifyAsync = jest.fn().mockRejectedValue(new Error('invalid'));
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
