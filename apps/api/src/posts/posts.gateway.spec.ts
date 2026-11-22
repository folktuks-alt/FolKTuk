import { JwtService } from '@nestjs/jwt';
import { describe, expect, it, jest } from '@jest/globals';
import type { Socket } from 'socket.io';
import { PostsGateway } from './posts.gateway';
import { jwtModuleOptions } from '../identity/jwt-config';

const secret = 'test-secret-with-more-than-thirty-two-characters';
const sessionId = 'session-1';
const userId = 'user-1';

type SocketMiddleware = (
  packet: unknown[],
  next: (error?: Error) => void,
) => void;

function createSocket(token: string) {
  let packetMiddleware: SocketMiddleware | undefined;
  const socket = {
    id: 'socket-1',
    handshake: { auth: { token } },
    join: jest.fn().mockResolvedValue(undefined),
    disconnect: jest.fn(),
    use: jest.fn((middleware: SocketMiddleware) => {
      packetMiddleware = middleware;
    }),
    once: jest.fn(),
  };
  return {
    socket,
    getPacketMiddleware: () => packetMiddleware,
  };
}

function createGateway(
  authSession: {
    findFirst: ReturnType<typeof jest.fn>;
    findMany: ReturnType<typeof jest.fn>;
  },
) {
  const jwtService = new JwtService(jwtModuleOptions(secret));
  const prisma = {
    authSession,
    policyAcceptance: {
      findMany: jest.fn().mockResolvedValue([
        { policyId: 'terms-of-use', version: '1.0' },
        { policyId: 'privacy-policy', version: '1.0' },
      ]),
    },
  };
  const gateway = new PostsGateway(jwtService, prisma as never);
  const server = { emit: jest.fn(), to: jest.fn(() => ({ emit: jest.fn() })) };
  gateway.server = server as never;
  return { gateway, jwtService, prisma, server };
}

async function createToken(jwtService: JwtService) {
  return jwtService.signAsync({ userId, sid: sessionId });
}

describe('PostsGateway authentication sessions', () => {
  it('only joins the session-specific room after validating the account session', async () => {
    const activeSession = { id: sessionId };
    const authSession = {
      findFirst: jest.fn().mockResolvedValue(activeSession),
      findMany: jest.fn(),
    };
    const { gateway, jwtService, prisma } = createGateway(authSession);
    const { socket, getPacketMiddleware } = createSocket(await createToken(jwtService));

    await gateway.handleConnection(socket as never as Socket);

    expect(prisma.authSession.findFirst).toHaveBeenCalledWith(expect.objectContaining({
      where: expect.objectContaining({
        id: sessionId,
        userId,
        revokedAt: null,
        idleExpiresAt: { gt: expect.any(Date) },
        absoluteExpiresAt: { gt: expect.any(Date) },
        user: {
          status: 'ACTIVE',
          emailVerifiedAt: { not: null },
          recoveryRestrictedAt: null,
        },
      }),
    }));
    expect(socket.join).toHaveBeenCalledWith(`session:${sessionId}`);
    expect(socket.use).toHaveBeenCalledTimes(1);
    expect(getPacketMiddleware()).toEqual(expect.any(Function));
    expect(socket.disconnect).not.toHaveBeenCalled();
  });

  it.each(['revoked', 'expired'])(
    'rejects a %s session during the WebSocket handshake',
    async () => {
      const authSession = {
        findFirst: jest.fn().mockResolvedValue(null),
        findMany: jest.fn(),
      };
      const { gateway, jwtService, prisma } = createGateway(authSession);
      const { socket } = createSocket(await createToken(jwtService));

      await gateway.handleConnection(socket as never as Socket);

      expect(prisma.authSession.findFirst).toHaveBeenCalled();
      expect(socket.disconnect).toHaveBeenCalled();
      expect(socket.join).not.toHaveBeenCalled();
      expect(prisma.policyAcceptance.findMany).not.toHaveBeenCalled();
    },
  );

  it('disconnects an established socket when its session is revoked before its next event', async () => {
    const authSession = {
      findFirst: jest.fn()
        .mockResolvedValueOnce({ id: sessionId })
        .mockResolvedValueOnce(null),
      findMany: jest.fn(),
    };
    const { gateway, jwtService } = createGateway(authSession);
    const { socket, getPacketMiddleware } = createSocket(await createToken(jwtService));
    await gateway.handleConnection(socket as never as Socket);

    const middleware = getPacketMiddleware();
    expect(middleware).toEqual(expect.any(Function));
    const error = await new Promise<Error | undefined>((resolve) => {
      middleware!(['private:action'], resolve);
    });

    expect(error).toBeInstanceOf(Error);
    expect(socket.disconnect).toHaveBeenCalledWith(true);
    expect(authSession.findFirst).toHaveBeenCalledTimes(2);
  });

  it.each(['revoked', 'expired'])(
    'disconnects an established %s session before delivering private notifications',
    async () => {
      const authSession = {
        findFirst: jest.fn().mockResolvedValue({ id: sessionId }),
        findMany: jest.fn().mockResolvedValue([]),
      };
      const { gateway, jwtService, server } = createGateway(authSession);
      const { socket } = createSocket(await createToken(jwtService));
      await gateway.handleConnection(socket as never as Socket);

      await gateway.emitNotification(userId, { id: 'notification-1' });

      expect(authSession.findMany).toHaveBeenCalledWith(expect.objectContaining({
        where: expect.objectContaining({
          userId,
          revokedAt: null,
          idleExpiresAt: { gt: expect.any(Date) },
          absoluteExpiresAt: { gt: expect.any(Date) },
          user: {
            status: 'ACTIVE',
            emailVerifiedAt: { not: null },
            recoveryRestrictedAt: null,
          },
        }),
      }));
      expect(socket.disconnect).toHaveBeenCalledWith(true);
      expect(server.to).not.toHaveBeenCalled();
    },
  );

  it('delivers private notifications only to active session rooms', async () => {
    const authSession = {
      findFirst: jest.fn().mockResolvedValue({ id: sessionId }),
      findMany: jest.fn().mockResolvedValue([{ id: sessionId }]),
    };
    const { gateway, jwtService, server } = createGateway(authSession);
    const { socket } = createSocket(await createToken(jwtService));
    await gateway.handleConnection(socket as never as Socket);

    await gateway.emitNotification(userId, { id: 'notification-1' });

    expect(server.to).toHaveBeenCalledWith(`session:${sessionId}`);
    expect(socket.disconnect).not.toHaveBeenCalled();
  });
});
