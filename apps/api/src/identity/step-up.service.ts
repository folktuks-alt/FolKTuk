import { ForbiddenException, Injectable } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import type { Prisma } from '@prisma/client';
import { randomUUID } from 'node:crypto';
import { AuthCryptoService } from './auth-crypto.service';

export const STEP_UP_ACTIONS = [
  'profile.settings.access',
  'mfa.enrollment.start',
  'mfa.enrollment.confirm',
  'mfa.disable',
  'mfa.backup-codes.regenerate',
  'password.change',
  'email.change.request',
] as const;

export type StepUpAction = (typeof STEP_UP_ACTIONS)[number];

const STEP_UP_TTL_MS = 5 * 60 * 1000;

type StepUpClaims = {
  sub: string;
  sid: string;
  scope: string;
  resource: string;
  jti: string;
  exp?: number;
  purpose: 'step_up';
};

@Injectable()
export class StepUpService {
  constructor(
    private readonly jwtService: JwtService,
    private readonly authCrypto: AuthCryptoService,
  ) {}

  async createInTransaction(
    transaction: Prisma.TransactionClient,
    userId: string,
    sessionId: string,
    action: StepUpAction,
    now = new Date(),
  ) {
    const activeSession = await transaction.authSession.findFirst({
      where: {
        id: sessionId,
        userId,
        revokedAt: null,
        idleExpiresAt: { gt: now },
        absoluteExpiresAt: { gt: now },
        user: { status: 'ACTIVE', recoveryRestrictedAt: null },
      },
      select: { id: true },
    });
    if (!activeSession) throw new ForbiddenException('Fresh authentication is required.');

    const tokenId = randomUUID();
    const tokenIdHash = this.authCrypto.hashValue('step-up-assertion', tokenId);
    const expiresAt = new Date(now.getTime() + STEP_UP_TTL_MS);
    const assertion = await this.jwtService.signAsync(
      {
        sub: userId,
        sid: sessionId,
        scope: action,
        resource: userId,
        jti: tokenId,
        purpose: 'step_up',
      },
      { algorithm: 'HS256', expiresIn: '5m' },
    );

    await transaction.stepUpAssertionUse.create({
      data: {
        userId,
        sessionId,
        tokenIdHash,
        action,
        resourceHash: this.authCrypto.hashValue('step-up-resource', userId),
        issuedAt: now,
        expiresAt,
      },
    });
    return { assertion, expiresAt };
  }

  async consumeInTransaction(
    transaction: Prisma.TransactionClient,
    assertion: string | undefined,
    userId: string,
    sessionId: string,
    action: StepUpAction,
    now = new Date(),
  ) {
    if (!assertion) throw new ForbiddenException('Fresh authentication is required.');

    let claims: StepUpClaims;
    try {
      claims = await this.jwtService.verifyAsync<StepUpClaims>(assertion, {
        algorithms: ['HS256'],
      });
    } catch {
      throw new ForbiddenException('Fresh authentication is required.');
    }

    if (
      claims.sub !== userId ||
      claims.sid !== sessionId ||
      claims.scope !== action ||
      claims.resource !== userId ||
      typeof claims.jti !== 'string' ||
      typeof claims.exp !== 'number' ||
      claims.purpose !== 'step_up' ||
      claims.exp <= Math.floor(now.getTime() / 1000)
    ) {
      throw new ForbiddenException('Fresh authentication is required.');
    }

    const activeSession = await transaction.authSession.findFirst({
      where: {
        id: sessionId,
        userId,
        revokedAt: null,
        idleExpiresAt: { gt: now },
        absoluteExpiresAt: { gt: now },
        user: { status: 'ACTIVE', recoveryRestrictedAt: null },
      },
      select: { id: true },
    });
    if (!activeSession) {
      throw new ForbiddenException('Fresh authentication is required.');
    }

    const consumed = await transaction.stepUpAssertionUse.updateMany({
      where: {
        tokenIdHash: this.authCrypto.hashValue('step-up-assertion', claims.jti),
        userId,
        sessionId,
        action,
        resourceHash: this.authCrypto.hashValue('step-up-resource', userId),
        consumedAt: null,
        expiresAt: { gt: now },
      },
      data: { consumedAt: now },
    });
    if (consumed.count !== 1) {
      throw new ForbiddenException('Fresh authentication is required.');
    }
  }

  async assertActiveInTransaction(
    transaction: Prisma.TransactionClient,
    assertion: string | undefined,
    userId: string,
    sessionId: string,
    action: StepUpAction,
    now = new Date(),
  ) {
    if (!assertion) throw new ForbiddenException('Fresh authentication is required.');

    let claims: StepUpClaims;
    try {
      claims = await this.jwtService.verifyAsync<StepUpClaims>(assertion, {
        algorithms: ['HS256'],
      });
    } catch {
      throw new ForbiddenException('Fresh authentication is required.');
    }

    if (
      claims.sub !== userId ||
      claims.sid !== sessionId ||
      claims.scope !== action ||
      claims.resource !== userId ||
      typeof claims.jti !== 'string' ||
      typeof claims.exp !== 'number' ||
      claims.purpose !== 'step_up' ||
      claims.exp <= Math.floor(now.getTime() / 1000)
    ) {
      throw new ForbiddenException('Fresh authentication is required.');
    }

    const activeSession = await transaction.authSession.findFirst({
      where: {
        id: sessionId,
        userId,
        revokedAt: null,
        idleExpiresAt: { gt: now },
        absoluteExpiresAt: { gt: now },
        user: { status: 'ACTIVE', recoveryRestrictedAt: null },
      },
      select: { id: true },
    });
    if (!activeSession) throw new ForbiddenException('Fresh authentication is required.');

    const activeAssertion = await transaction.stepUpAssertionUse.findFirst({
      where: {
        tokenIdHash: this.authCrypto.hashValue('step-up-assertion', claims.jti),
        userId,
        sessionId,
        action,
        resourceHash: this.authCrypto.hashValue('step-up-resource', userId),
        consumedAt: null,
        expiresAt: { gt: now },
      },
      select: { id: true },
    });
    if (!activeAssertion) throw new ForbiddenException('Fresh authentication is required.');
  }
}
