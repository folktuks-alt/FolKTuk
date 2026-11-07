import { Injectable, UnauthorizedException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { Prisma } from '@prisma/client';
import { randomBytes, randomUUID } from 'node:crypto';
import { PrismaService } from '../prisma/prisma.service';
import { AuthCryptoService } from './auth-crypto.service';

const ACCESS_TOKEN_TTL_SECONDS = 10 * 60;
const IDLE_SESSION_TTL_MS = 7 * 24 * 60 * 60 * 1000;
const ABSOLUTE_SESSION_TTL_MS = 30 * 24 * 60 * 60 * 1000;
const ROTATION_RETRY_TTL_MS = 60 * 1000;

type AuditContext = {
  ipAddress?: string;
  identifier?: string;
};

type RefreshResult = {
  accessToken: string;
  refreshToken: string;
};

@Injectable()
export class AuthSessionService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly jwtService: JwtService,
    private readonly authCrypto: AuthCryptoService,
  ) {}

  async createSession(
    user: { id: string; email: string; username?: string },
    context: AuditContext,
  ): Promise<RefreshResult> {
    const now = new Date();
    const sessionId = randomUUID();
    const absoluteExpiresAt = new Date(now.getTime() + ABSOLUTE_SESSION_TTL_MS);
    const idleExpiresAt = new Date(
      Math.min(now.getTime() + IDLE_SESSION_TTL_MS, absoluteExpiresAt.getTime()),
    );
    const refreshToken = this.newRefreshToken();
    const expiresAt = idleExpiresAt;
    const accessToken = await this.createAccessToken(user, sessionId);

    await this.prisma.$transaction(async (transaction) => {
      await transaction.authSession.create({
        data: {
          id: sessionId,
          userId: user.id,
          createdAt: now,
          lastRefreshedAt: now,
          idleExpiresAt,
          absoluteExpiresAt,
        },
      });
      await transaction.authRefreshToken.create({
        data: {
          sessionId,
          tokenHash: this.authCrypto.hashRefreshToken(refreshToken),
          createdAt: now,
          expiresAt,
        },
      });
      await this.writeAudit(transaction, {
        eventType: 'login',
        outcome: 'success',
        userId: user.id,
        sessionId,
        context,
      });
    });

    return { accessToken, refreshToken };
  }

  async recordLoginFailure(userId: string | null, context: AuditContext) {
    await this.prisma.authAuditEvent.create({
      data: {
        eventType: 'login',
        outcome: 'failure',
        reason: 'invalid_credentials',
        userId,
        identifierHash: context.identifier
          ? this.authCrypto.hashValue('audit-identifier', context.identifier)
          : null,
        ipHash: context.ipAddress
          ? this.authCrypto.hashValue('audit-ip', context.ipAddress)
          : null,
      },
    });
  }

  async refresh(rawToken: string, idempotencyKey: string, context: AuditContext) {
    const tokenHash = this.authCrypto.hashRefreshToken(rawToken);
    const idempotencyKeyHash = this.authCrypto.hashValue(
      'refresh-idempotency',
      idempotencyKey,
    );
    const now = new Date();

    const outcome = await this.prisma.$transaction(async (transaction) => {
      const sessionRefs = await transaction.$queryRaw<{ sessionId: string }[]>`
        SELECT "sessionId"
        FROM "AuthRefreshToken"
        WHERE "tokenHash" = ${tokenHash}
      `;
      const sessionId = sessionRefs[0]?.sessionId;
      if (!sessionId) return { kind: 'invalid' as const };

      const lockedSessions = await transaction.$queryRaw<{ id: string }[]>`
        SELECT "id"
        FROM "AuthSession"
        WHERE "id" = ${sessionId}
        FOR UPDATE
      `;
      if (lockedSessions.length !== 1) return { kind: 'invalid' as const };

      const lockedTokens = await transaction.$queryRaw<{ id: string }[]>`
        SELECT "id"
        FROM "AuthRefreshToken"
        WHERE "tokenHash" = ${tokenHash}
          AND "sessionId" = ${sessionId}
        FOR UPDATE
      `;
      if (lockedTokens.length !== 1) return { kind: 'invalid' as const };

      const token = await transaction.authRefreshToken.findUnique({
        where: { tokenHash },
      });
      const session = await transaction.authSession.findUnique({
        where: { id: sessionId },
        include: {
          user: {
            select: {
              id: true,
              email: true,
              emailVerifiedAt: true,
              status: true,
              profile: { select: { username: true } },
            },
          },
        },
      });
      if (!token || !session) return { kind: 'invalid' as const };

      const eligible =
        session.user.status === 'ACTIVE' &&
        session.user.emailVerifiedAt !== null &&
        session.revokedAt === null &&
        session.idleExpiresAt > now &&
        session.absoluteExpiresAt > now;
      if (!eligible) {
        await this.revokeWithinTransaction(
          transaction,
          sessionId,
          'account_or_session_ineligible',
          context,
          session.user.id,
        );
        return { kind: 'invalid' as const };
      }

      if (token.consumedAt) {
        const retryIsValid =
          token.idempotencyKeyHash === idempotencyKeyHash &&
          token.retryUntil !== null &&
          token.retryUntil > now &&
          token.successorCiphertext !== null &&
          token.successorNonce !== null &&
          token.successorAuthTag !== null &&
          token.successorKeyVersion !== null;
        if (retryIsValid) {
          const successor = this.authCrypto.decryptSuccessor({
            ciphertext: token.successorCiphertext!,
            nonce: token.successorNonce!,
            authTag: token.successorAuthTag!,
            keyVersion: token.successorKeyVersion!,
          });
          return {
            kind: 'success' as const,
            user: session.user,
            sessionId,
            refreshToken: successor,
          };
        }

        await this.revokeWithinTransaction(
          transaction,
          sessionId,
          'refresh_token_reuse',
          context,
          session.user.id,
        );
        return { kind: 'reused' as const };
      }

      if (token.revokedAt || token.expiresAt <= now) {
        return { kind: 'invalid' as const };
      }

      const refreshToken = this.newRefreshToken();
      const nextIdleExpiry = new Date(
        Math.min(now.getTime() + IDLE_SESSION_TTL_MS, session.absoluteExpiresAt.getTime()),
      );
      const retryUntil = new Date(now.getTime() + ROTATION_RETRY_TTL_MS);
      const encryptedSuccessor = this.authCrypto.encryptSuccessor(refreshToken);

      await transaction.authRefreshToken.update({
        where: { id: token.id },
        data: {
          consumedAt: now,
          idempotencyKeyHash,
          retryUntil,
          ...{
            successorCiphertext: encryptedSuccessor.ciphertext,
            successorNonce: encryptedSuccessor.nonce,
            successorAuthTag: encryptedSuccessor.authTag,
            successorKeyVersion: encryptedSuccessor.keyVersion,
          },
        },
      });
      await transaction.authRefreshToken.create({
        data: {
          sessionId,
          tokenHash: this.authCrypto.hashRefreshToken(refreshToken),
          createdAt: now,
          expiresAt: nextIdleExpiry,
        },
      });
      await transaction.authSession.update({
        where: { id: sessionId },
        data: { lastRefreshedAt: now, idleExpiresAt: nextIdleExpiry },
      });
      await this.writeAudit(transaction, {
        eventType: 'refresh',
        outcome: 'success',
        userId: session.user.id,
        sessionId,
        context,
      });

      return {
        kind: 'success' as const,
        user: session.user,
        sessionId,
        refreshToken,
      };
    });

    if (outcome.kind !== 'success') {
      throw new UnauthorizedException('Invalid or expired session');
    }
    return {
      accessToken: await this.createAccessToken(
        {
          id: outcome.user.id,
          email: outcome.user.email,
          username: outcome.user.profile?.username,
        },
        outcome.sessionId,
      ),
      refreshToken: outcome.refreshToken,
    };
  }

  async revokeSession(sessionId: string, userId: string, reason = 'user_logout') {
    const now = new Date();
    return this.prisma.$transaction(async (transaction) => {
      const result = await transaction.authSession.updateMany({
        where: { id: sessionId, userId, revokedAt: null },
        data: { revokedAt: now, revokedReason: reason },
      });
      if (result.count > 0) {
        await transaction.authRefreshToken.updateMany({
          where: { sessionId, revokedAt: null },
          data: { revokedAt: now },
        });
        await this.writeAudit(transaction, {
          eventType: 'logout',
          outcome: 'success',
          userId,
          sessionId,
        });
      }
      return { revoked: result.count > 0 };
    });
  }

  async listSessions(userId: string, currentSessionId: string) {
    const now = new Date();
    const sessions = await this.prisma.authSession.findMany({
      where: {
        userId,
        revokedAt: null,
        idleExpiresAt: { gt: now },
        absoluteExpiresAt: { gt: now },
      },
      orderBy: { lastRefreshedAt: 'desc' },
      select: {
        id: true,
        createdAt: true,
        lastRefreshedAt: true,
        idleExpiresAt: true,
        absoluteExpiresAt: true,
        deviceLabel: true,
      },
    });
    return sessions.map((session) => ({
      ...session,
      current: session.id === currentSessionId,
    }));
  }

  async revokeOtherSessions(userId: string, currentSessionId: string) {
    const now = new Date();
    return this.prisma.$transaction(async (transaction) => {
      const others = await transaction.authSession.findMany({
        where: { userId, id: { not: currentSessionId }, revokedAt: null },
        select: { id: true },
      });
      const sessionIds = others.map(({ id }) => id);
      if (sessionIds.length === 0) return { revokedCount: 0 };
      await transaction.authSession.updateMany({
        where: { id: { in: sessionIds }, userId, revokedAt: null },
        data: { revokedAt: now, revokedReason: 'user_revoked_others' },
      });
      await transaction.authRefreshToken.updateMany({
        where: { sessionId: { in: sessionIds }, revokedAt: null },
        data: { revokedAt: now },
      });
      await this.writeAudit(transaction, {
        eventType: 'session_revoke',
        outcome: 'success',
        userId,
        sessionId: currentSessionId,
      });
      return { revokedCount: sessionIds.length };
    });
  }

  async validateSession(sessionId: string, userId: string) {
    const now = new Date();
    const session = await this.prisma.authSession.findFirst({
      where: {
        id: sessionId,
        userId,
        revokedAt: null,
        idleExpiresAt: { gt: now },
        absoluteExpiresAt: { gt: now },
        user: { status: 'ACTIVE', emailVerifiedAt: { not: null } },
      },
      select: { id: true },
    });
    return session !== null;
  }

  private newRefreshToken() {
    return randomBytes(32).toString('base64url');
  }

  private createAccessToken(
    user: { id: string; email: string; username?: string | null },
    sessionId: string,
  ) {
    return this.jwtService.signAsync(
      {
        userId: user.id,
        email: user.email,
        username: user.username ?? undefined,
        sid: sessionId,
      },
      { expiresIn: ACCESS_TOKEN_TTL_SECONDS },
    );
  }

  private async revokeWithinTransaction(
    transaction: Prisma.TransactionClient,
    sessionId: string,
    reason: string,
    context: AuditContext,
    userId: string,
  ) {
    const now = new Date();
    await transaction.authSession.updateMany({
      where: { id: sessionId, revokedAt: null },
      data: { revokedAt: now, revokedReason: reason },
    });
    await transaction.authRefreshToken.updateMany({
      where: { sessionId, revokedAt: null },
      data: { revokedAt: now },
    });
    await this.writeAudit(transaction, {
      eventType: 'refresh',
      outcome: 'failure',
      reason,
      userId,
      sessionId,
      context,
    });
  }

  private writeAudit(
    transaction: Prisma.TransactionClient,
    input: {
      eventType: string;
      outcome: string;
      reason?: string;
      userId?: string;
      sessionId?: string;
      context?: AuditContext;
    },
  ) {
    return transaction.authAuditEvent.create({
      data: {
        eventType: input.eventType,
        outcome: input.outcome,
        reason: input.reason,
        userId: input.userId,
        sessionId: input.sessionId,
        identifierHash: input.context?.identifier
          ? this.authCrypto.hashValue('audit-identifier', input.context.identifier)
          : null,
        ipHash: input.context?.ipAddress
          ? this.authCrypto.hashValue('audit-ip', input.context.ipAddress)
          : null,
      },
    });
  }
}
