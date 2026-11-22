import {
  OnGatewayConnection,
  OnGatewayInit,
  WebSocketGateway,
  WebSocketServer,
} from '@nestjs/websockets';
import { Server } from 'socket.io';
import type { Socket } from 'socket.io';
import { JwtService } from '@nestjs/jwt';
import type { Post } from '@prisma/client';
import type { Comment } from '@prisma/client';
import { REQUIRED_POLICIES } from '../identity/identity.service';
import { PrismaService } from '../prisma/prisma.service';

@WebSocketGateway({
  cors: {
    origin: process.env.WEB_APP_URL ?? 'http://localhost:3001',
    credentials: true,
  },
})
export class PostsGateway implements OnGatewayInit, OnGatewayConnection {
  @WebSocketServer()
  server!: Server;

  constructor(
    private readonly jwtService: JwtService,
    private readonly prisma: PrismaService,
  ) {}

  private readonly authenticatedSockets = new Map<
    string,
    { userId: string; sessionId: string; socket: Socket }
  >();

  afterInit(server: Server) {
    this.server = server;
  }

  async handleConnection(socket: Socket) {
    const token = typeof socket.handshake.auth?.token === 'string'
      ? socket.handshake.auth.token
      : undefined;
    if (!token) return;
    try {
      const payload = await this.jwtService.verifyAsync<{ userId: string; sid: string }>(token);
      if (!payload.userId || !payload.sid) {
        socket.disconnect();
        return;
      }
      const now = new Date();
      const session = await this.prisma.authSession.findFirst({
        where: {
          id: payload.sid,
          userId: payload.userId,
          revokedAt: null,
          idleExpiresAt: { gt: now },
          absoluteExpiresAt: { gt: now },
          user: {
            status: 'ACTIVE',
            emailVerifiedAt: { not: null },
            recoveryRestrictedAt: null,
          },
        },
        select: { id: true },
      });
      if (!session) {
        socket.disconnect();
        return;
      }
      const acceptances = await this.prisma.policyAcceptance.findMany({
        where: { userId: payload.userId },
        select: { policyId: true, version: true },
      });
      const acceptedCurrentPolicies = REQUIRED_POLICIES.every((required) =>
        acceptances.some(
          (acceptance) =>
            acceptance.policyId === required.policyId &&
            acceptance.version === required.version,
        ),
      );
      if (!acceptedCurrentPolicies) {
        socket.disconnect();
        return;
      }
      socket.use((_packet, next) => {
        this.prisma.authSession.findFirst({
          where: {
            id: payload.sid,
            userId: payload.userId,
            revokedAt: null,
            idleExpiresAt: { gt: new Date() },
            absoluteExpiresAt: { gt: new Date() },
            user: {
              status: 'ACTIVE',
              emailVerifiedAt: { not: null },
              recoveryRestrictedAt: null,
            },
          },
          select: { id: true },
        }).then((activeSession) => {
          if (!activeSession) {
            socket.disconnect(true);
            next(new Error('Authentication session is no longer active.'));
            return;
          }
          next();
        }).catch(() => {
          socket.disconnect(true);
          next(new Error('Authentication session validation failed.'));
        });
      });
      this.authenticatedSockets.set(socket.id, {
        userId: payload.userId,
        sessionId: payload.sid,
        socket,
      });
      socket.once('disconnect', () => this.authenticatedSockets.delete(socket.id));
      await socket.join(`session:${payload.sid}`);
    } catch {
      socket.disconnect();
    }
  }

  emitPostCreated(post: Post) {
    this.server.emit('post:created', post);
  }

  emitPostLiked(postId: string, count: number) {
    this.server.emit('post:liked', { postId, count });
  }

  emitPostCommented(comment: Comment) {
    this.server.emit('post:commented', comment);
  }

  async emitNotification(recipientId: string, notification: unknown) {
    const now = new Date();
    const sessions = await this.prisma.authSession.findMany({
      where: {
        userId: recipientId,
        revokedAt: null,
        idleExpiresAt: { gt: now },
        absoluteExpiresAt: { gt: now },
        user: {
          status: 'ACTIVE',
          emailVerifiedAt: { not: null },
          recoveryRestrictedAt: null,
        },
      },
      select: { id: true },
    });
    const activeSessionIds = new Set(sessions.map(({ id }) => id));

    for (const authenticated of this.authenticatedSockets.values()) {
      if (
        authenticated.userId === recipientId &&
        !activeSessionIds.has(authenticated.sessionId)
      ) {
        authenticated.socket.disconnect(true);
      }
    }

    for (const sessionId of activeSessionIds) {
      this.server.to(`session:${sessionId}`).emit('notification:received', notification);
    }
  }
}
