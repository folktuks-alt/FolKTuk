import { JwtService } from '@nestjs/jwt';
import { describe, expect, it, jest } from '@jest/globals';
import type { Socket } from 'socket.io';
import { PostsGateway } from './posts.gateway';
import { JwtAuthGuard } from '../identity/guards/jwt-auth.guard';
import { jwtModuleOptions } from '../identity/jwt-config';

const secret = 'test-secret-with-more-than-thirty-two-characters';
const sessionId = 'session-1';
const userId = 'user-1';
const activeSession = { id: sessionId };
const acceptedPolicies = [
  { policyId: 'terms-of-use', version: '1.0' },
  { policyId: 'privacy-policy', version: '1.0' },
];

type SocketMiddleware = (
  packet: unknown[],
  next: (error?: Error) => void,
) => void;
type ServerMiddleware = (
  socket: Socket,
  next: (error?: Error) => void,
) => void;
type SessionLookup = jest.Mock<(...args: unknown[]) => Promise<{ id: string } | null>>;
type PolicyLookup = jest.Mock<(...args: unknown[]) => Promise<{ policyId: string; version: string }[]>>;

function createSocket(token?: string, socketId = 'socket-1') {
  let packetMiddleware: SocketMiddleware | undefined;
  const socket = {
    id: socketId,
    data: {},
    handshake: { auth: token ? { token } : {} },
    join: jest.fn<(...args: unknown[]) => Promise<unknown>>().mockResolvedValue(undefined),
    emit: jest.fn(),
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
  sessionResult: SessionLookup = jest.fn<(...args: unknown[]) => Promise<{ id: string } | null>>()
    .mockResolvedValue(activeSession),
  policyResult: PolicyLookup = jest.fn<(...args: unknown[]) => Promise<{ policyId: string; version: string }[]>>()
    .mockResolvedValue(acceptedPolicies),
) {
  const jwtService = new JwtService(jwtModuleOptions(secret));
  const prisma = {
    authSession: { findFirst: sessionResult },
    policyAcceptance: { findMany: policyResult },
  };
  const authGuard = new JwtAuthGuard(jwtService, prisma as never);
  const gateway = new PostsGateway(authGuard);
  let middleware: ServerMiddleware | undefined;
  gateway.afterInit({
    use: jest.fn((handler: ServerMiddleware) => {
      middleware = handler;
    }),
  } as never);
  return { gateway, jwtService, prisma, getHandshakeMiddleware: () => middleware };
}

async function createToken(
  jwtService: JwtService,
  tokenUserId = userId,
  tokenSessionId = sessionId,
) {
  return jwtService.signAsync({ userId: tokenUserId, sid: tokenSessionId });
}

async function handshake(
  middleware: ServerMiddleware,
  socket: Socket,
): Promise<Error | undefined> {
  return new Promise((resolve) => middleware(socket, resolve));
}

describe('PostsGateway authentication sessions', () => {
  it('rejects connections without credentials before they are connected', async () => {
    const { getHandshakeMiddleware } = createGateway();
    const { socket } = createSocket();

    const error = await handshake(getHandshakeMiddleware()!, socket as never);

    expect(error).toBeInstanceOf(Error);
    expect(socket.join).not.toHaveBeenCalled();
  });

  it('rejects invalid credentials and ineligible account sessions', async () => {
    const { getHandshakeMiddleware } = createGateway();
    const { socket } = createSocket('not-a-valid-token');

    const error = await handshake(getHandshakeMiddleware()!, socket as never);

    expect(error).toBeInstanceOf(Error);
  });

  it('rejects revoked or expired sessions and ineligible accounts', async () => {
    const sessionLookup: SessionLookup = jest.fn<(...args: unknown[]) => Promise<{ id: string } | null>>()
      .mockResolvedValue(null);
    const { getHandshakeMiddleware, prisma } = createGateway(sessionLookup);
    const { socket } = createSocket(await createToken(new JwtService(jwtModuleOptions(secret))));

    const error = await handshake(getHandshakeMiddleware()!, socket as never);

    expect(error).toBeInstanceOf(Error);
    expect(sessionLookup).toHaveBeenCalledWith(expect.objectContaining({
      where: expect.objectContaining({
        user: {
          status: 'ACTIVE',
          emailVerifiedAt: { not: null },
          recoveryRestrictedAt: null,
        },
      }),
    }));
    expect(prisma.policyAcceptance.findMany).not.toHaveBeenCalled();
  });

  it('rejects a connection when mandatory policies are not accepted', async () => {
    const { getHandshakeMiddleware } = createGateway(
      jest.fn<(...args: unknown[]) => Promise<{ id: string } | null>>().mockResolvedValue(activeSession),
      jest.fn<(...args: unknown[]) => Promise<{ policyId: string; version: string }[]>>()
        .mockResolvedValue([{ policyId: 'terms-of-use', version: '1.0' }]),
    );
    const { socket } = createSocket(await createToken(new JwtService(jwtModuleOptions(secret))));

    const error = await handshake(getHandshakeMiddleware()!, socket as never);

    expect(error).toBeInstanceOf(Error);
  });

  it('joins the validated session room and delivers permitted events to its socket', async () => {
    const { gateway, jwtService, getHandshakeMiddleware } = createGateway();
    const { socket, getPacketMiddleware } = createSocket(await createToken(jwtService));
    const handshakeError = await handshake(getHandshakeMiddleware()!, socket as never);
    expect(handshakeError).toBeUndefined();

    await gateway.handleConnection(socket as never as Socket);
    await gateway.emitPostCreated({ id: 'post-1' } as never);

    expect(socket.join).toHaveBeenCalledWith(`session:${sessionId}`);
    expect(getPacketMiddleware()).toEqual(expect.any(Function));
    expect(socket.emit).toHaveBeenCalledWith('post:created', { id: 'post-1' });
    expect(socket.disconnect).not.toHaveBeenCalled();
  });

  it('disconnects and withholds events when a connected session is revoked', async () => {
    const sessionLookup: SessionLookup = jest.fn<(...args: unknown[]) => Promise<{ id: string } | null>>()
      .mockResolvedValueOnce(activeSession)
      .mockResolvedValueOnce(null);
    const { gateway, jwtService, getHandshakeMiddleware } = createGateway(sessionLookup);
    const { socket } = createSocket(await createToken(jwtService));
    await handshake(getHandshakeMiddleware()!, socket as never);
    await gateway.handleConnection(socket as never as Socket);

    await gateway.emitPostCommented({ id: 'comment-1' } as never);

    expect(socket.disconnect).toHaveBeenCalledWith(true);
    expect(socket.emit).not.toHaveBeenCalled();
  });

  it('disconnects and withholds events when mandatory policy acceptance is revoked', async () => {
    const policyLookup: PolicyLookup = jest.fn<(...args: unknown[]) => Promise<{ policyId: string; version: string }[]>>()
      .mockResolvedValueOnce(acceptedPolicies)
      .mockResolvedValueOnce([]);
    const { gateway, jwtService, getHandshakeMiddleware } = createGateway(
      jest.fn<(...args: unknown[]) => Promise<{ id: string } | null>>().mockResolvedValue(activeSession),
      policyLookup,
    );
    const { socket } = createSocket(await createToken(jwtService));
    await handshake(getHandshakeMiddleware()!, socket as never);
    await gateway.handleConnection(socket as never as Socket);

    await gateway.emitPostCreated({ id: 'post-1' } as never);

    expect(socket.disconnect).toHaveBeenCalledWith(true);
    expect(socket.emit).not.toHaveBeenCalled();
  });

  it('delivers private notifications only to the intended user', async () => {
    const { gateway, jwtService, getHandshakeMiddleware } = createGateway();
    const intendedSocket = createSocket(
      await createToken(jwtService),
      'socket-intended',
    ).socket;
    const otherSocket = createSocket(
      await createToken(jwtService, 'user-2', 'session-2'),
      'socket-other',
    ).socket;
    await handshake(getHandshakeMiddleware()!, intendedSocket as never);
    await handshake(getHandshakeMiddleware()!, otherSocket as never);
    await gateway.handleConnection(intendedSocket as never as Socket);
    await gateway.handleConnection(otherSocket as never as Socket);

    await gateway.emitNotification(userId, { id: 'notification-1' });

    expect(intendedSocket.emit).toHaveBeenCalledWith(
      'notification:received',
      { id: 'notification-1' },
    );
    expect(otherSocket.emit).not.toHaveBeenCalled();
  });

  it('rejects packets and removes sockets when their session becomes invalid', async () => {
    const sessionLookup: SessionLookup = jest.fn<(...args: unknown[]) => Promise<{ id: string } | null>>()
      .mockResolvedValueOnce(activeSession)
      .mockResolvedValueOnce(null);
    const { gateway, jwtService, getHandshakeMiddleware } = createGateway(sessionLookup);
    const { socket, getPacketMiddleware } = createSocket(await createToken(jwtService));
    await handshake(getHandshakeMiddleware()!, socket as never);
    await gateway.handleConnection(socket as never as Socket);

    const middleware = getPacketMiddleware();
    expect(middleware).toEqual(expect.any(Function));
    const error = await new Promise<Error | undefined>((resolve) => {
      middleware!(['private:action'], resolve);
    });

    expect(error).toBeInstanceOf(Error);
    expect(socket.disconnect).toHaveBeenCalledWith(true);
  });

  it('removes disconnected sockets from subsequent event delivery', async () => {
    const { gateway, jwtService, getHandshakeMiddleware } = createGateway();
    const { socket } = createSocket(await createToken(jwtService));
    await handshake(getHandshakeMiddleware()!, socket as never);
    await gateway.handleConnection(socket as never as Socket);

    const disconnectHandler = (socket.once as jest.Mock).mock.calls[0][1] as () => void;
    disconnectHandler();
    await gateway.emitNotification(userId, { id: 'notification-1' });

    expect(socket.emit).not.toHaveBeenCalled();
  });
});
