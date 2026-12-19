import { ExecutionContext, UnauthorizedException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { jest } from '@jest/globals';
import { PrismaService } from '../../prisma/prisma.service';
import { JwtAuthGuard } from './jwt-auth.guard';

function createContext(request: object): ExecutionContext {
  return {
    switchToHttp: () => ({ getRequest: () => request }),
  } as unknown as ExecutionContext;
}

describe('JwtAuthGuard', () => {
  const payload = {
    userId: 'user-1',
    email: 'person@example.test',
    sid: 'session-1',
  };
  let jwtService: {
    verifyAsync: jest.Mock<(...args: unknown[]) => Promise<unknown>>;
  };
  let prisma: {
    authSession: {
      findFirst: jest.Mock<(...args: unknown[]) => Promise<unknown>>;
    };
    policyAcceptance: {
      findMany: jest.Mock<(...args: unknown[]) => Promise<unknown>>;
    };
  };
  let guard: JwtAuthGuard;

  beforeEach(() => {
    jwtService = { verifyAsync: jest.fn<(...args: unknown[]) => Promise<unknown>>().mockResolvedValue(payload) };
    prisma = {
      authSession: {
        findFirst: jest.fn<(...args: unknown[]) => Promise<unknown>>().mockResolvedValue({ id: 'session-1' }),
      },
      policyAcceptance: {
        findMany: jest.fn<(...args: unknown[]) => Promise<unknown>>().mockResolvedValue([]),
      },
    };
    guard = new JwtAuthGuard(
      jwtService as unknown as JwtService,
      prisma as unknown as PrismaService,
    );
  });

  it('accepts a signed token only after validating its active session', async () => {
    const request = { headers: { authorization: 'Bearer access-token' }, url: '/identity/me' };

    await expect(guard.canActivate(createContext(request))).resolves.toBe(true);
    expect(prisma.authSession.findFirst).toHaveBeenCalledWith(expect.objectContaining({
      where: expect.objectContaining({ id: 'session-1', userId: 'user-1', revokedAt: null }),
    }));
    expect(request).toHaveProperty('user', payload);
  });

  it('rejects expired JWTs and tokens without a session identifier', async () => {
    jwtService.verifyAsync.mockRejectedValueOnce(new Error('expired'));
    await expect(
      guard.canActivate(
        createContext({ headers: { authorization: 'Bearer expired' }, url: '/identity/me' }),
      ),
    ).rejects.toBeInstanceOf(UnauthorizedException);

    jwtService.verifyAsync.mockResolvedValueOnce({
      userId: 'user-1',
      email: 'person@example.test',
    });
    await expect(
      guard.canActivate(
        createContext({ headers: { authorization: 'Bearer missing-sid' }, url: '/identity/me' }),
      ),
    ).rejects.toBeInstanceOf(UnauthorizedException);
    expect(prisma.authSession.findFirst).not.toHaveBeenCalled();
  });

  it('rejects revoked or otherwise inactive sessions', async () => {
    prisma.authSession.findFirst.mockResolvedValueOnce(null);

    await expect(
      guard.canActivate(
        createContext({ headers: { authorization: 'Bearer access-token' }, url: '/identity/me' }),
      ),
    ).rejects.toBeInstanceOf(UnauthorizedException);
  });

  it('fails closed when session lookup fails', async () => {
    const databaseError = new Error('database unavailable');
    prisma.authSession.findFirst.mockRejectedValueOnce(databaseError);

    await expect(
      guard.canActivate(
        createContext({ headers: { authorization: 'Bearer access-token' }, url: '/identity/me' }),
      ),
    ).rejects.toBe(databaseError);
  });
});
