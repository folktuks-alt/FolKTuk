import { ForbiddenException, Logger, UnauthorizedException } from '@nestjs/common';
import {
  OnGatewayConnection,
  OnGatewayInit,
  WebSocketGateway,
  WebSocketServer,
} from '@nestjs/websockets';
import { Server } from 'socket.io';
import type { Socket } from 'socket.io';
import type { Comment } from '@prisma/client';
import type { Post } from '@prisma/client';
import { JwtAuthGuard } from '../identity/guards/jwt-auth.guard';
import type { JwtPayload } from '../identity/guards/jwt-auth.guard';

type AuthenticatedSocket = Socket & {
  data: Socket['data'] & { folkTukUser?: JwtPayload };
};

type AuthenticatedConnection = {
  userId: string;
  sessionId: string;
  token: string;
  socket: AuthenticatedSocket;
};

@WebSocketGateway({
  cors: {
    origin: process.env.WEB_APP_URL
      ? new URL(process.env.WEB_APP_URL).origin
      : 'http://localhost:3001',
    credentials: true,
  },
})
export class PostsGateway implements OnGatewayInit, OnGatewayConnection {
  @WebSocketServer()
  server!: Server;

  private readonly logger = new Logger(PostsGateway.name);
  private readonly authenticatedSockets = new Map<string, AuthenticatedConnection>();

  constructor(private readonly jwtAuthGuard: JwtAuthGuard) {}

  afterInit(server: Server) {
    this.server = server;
    server.use((socket, next) => {
      const token = this.getToken(socket);
      if (!token) {
        next(new Error('Authentication is required.'));
        return;
      }

      void this.jwtAuthGuard
        .authenticateToken(token, '/socket.io')
        .then((user) => {
          (socket as AuthenticatedSocket).data.folkTukUser = user;
          next();
        })
        .catch((error: unknown) => {
          this.logUnexpectedAuthorizationFailure(error);
          next(new Error('WebSocket authentication failed.'));
        });
    });
  }

  async handleConnection(socket: Socket) {
    const authenticatedSocket = socket as AuthenticatedSocket;
    const token = this.getToken(socket);
    const user = authenticatedSocket.data.folkTukUser;
    if (!token || !user?.userId || !user.sid) {
      socket.disconnect(true);
      return;
    }

    const connection: AuthenticatedConnection = {
      userId: user.userId,
      sessionId: user.sid,
      token,
      socket: authenticatedSocket,
    };
    this.authenticatedSockets.set(socket.id, connection);

    socket.use((_packet, next) => {
      void this.validateConnection(connection)
        .then(() => next())
        .catch((error: unknown) => {
          this.disconnectSocket(connection);
          this.logUnexpectedAuthorizationFailure(error);
          next(new Error('WebSocket authentication is no longer valid.'));
        });
    });
    socket.once('disconnect', () => this.authenticatedSockets.delete(socket.id));

    try {
      await socket.join(`session:${user.sid}`);
    } catch {
      this.disconnectSocket(connection);
      this.logger.error('WebSocket session room assignment failed; connection was closed.');
    }
  }

  async emitPostCreated(post: Post) {
    await this.emitToAuthorizedSockets('post:created', post);
  }

  async emitPostLiked(postId: string, count: number) {
    await this.emitToAuthorizedSockets('post:liked', { postId, count });
  }

  async emitPostCommented(comment: Comment) {
    await this.emitToAuthorizedSockets('post:commented', comment);
  }

  async emitNotification(recipientId: string, notification: unknown) {
    await this.emitToAuthorizedSockets('notification:received', notification, recipientId);
  }

  private getToken(socket: Socket): string | undefined {
    const token = socket.handshake.auth?.token;
    return typeof token === 'string' && token.trim() ? token : undefined;
  }

  private async validateConnection(connection: AuthenticatedConnection) {
    const user = await this.jwtAuthGuard.authenticateToken(connection.token, '/socket.io');
    if (user.userId !== connection.userId || user.sid !== connection.sessionId) {
      throw new UnauthorizedException('WebSocket identity changed.');
    }
  }

  private async emitToAuthorizedSockets(
    event: string,
    payload: unknown,
    recipientId?: string,
  ) {
    for (const connection of this.authenticatedSockets.values()) {
      if (recipientId && connection.userId !== recipientId) continue;

      try {
        await this.validateConnection(connection);
        connection.socket.emit(event, payload);
      } catch (error) {
        this.disconnectSocket(connection);
        this.logUnexpectedAuthorizationFailure(error);
      }
    }
  }

  private disconnectSocket(connection: AuthenticatedConnection) {
    this.authenticatedSockets.delete(connection.socket.id);
    connection.socket.disconnect(true);
  }

  private logUnexpectedAuthorizationFailure(error: unknown) {
    if (
      error instanceof UnauthorizedException ||
      error instanceof ForbiddenException
    ) {
      return;
    }
    const errorType = error instanceof Error ? error.name : 'UnknownError';
    this.logger.error(`WebSocket authorization failed closed (${errorType}).`);
  }
}
