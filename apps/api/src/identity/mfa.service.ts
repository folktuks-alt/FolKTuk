import {
  ForbiddenException,
  HttpException,
  HttpStatus,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Prisma } from '@prisma/client';
import { createHash, randomBytes, randomUUID } from 'node:crypto';
import * as qrcode from 'qrcode';
import { PrismaService } from '../prisma/prisma.service';
import { AuthCryptoService } from './auth-crypto.service';
import { AuthSessionService } from './auth-session.service';
import { MfaCryptoService } from './mfa-crypto.service';
import { hashBackupCode } from './backup-code-hasher';
import { getMfaRateLimitEscalationPolicy } from './mfa-rate-limit-policy';
import { verifyPassword } from './password-hasher';
import {
  RecoveryNotificationService,
  SecurityNoticeType,
} from './recovery-notification.service';
import {
  createTotpProvisioningUri,
  findAcceptedTotpCounter,
  generateTotpSecret,
} from './totp';
import { StepUpAction, StepUpService } from './step-up.service';

const ENROLLMENT_TTL_MS = 10 * 60 * 1000;
const LOGIN_CHALLENGE_TTL_MS = 5 * 60 * 1000;
const RATE_LIMIT_WINDOW_MS = 10 * 60 * 1000;
const MFA_TRANSACTION_OPTIONS = { maxWait: 10_000, timeout: 20_000 };

type RequestContext = { ipAddress?: string };

type FactorProofResult = {
  accepted: boolean;
  method?: 'totp' | 'backup_code';
};

@Injectable()
export class MfaService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly config: ConfigService,
    private readonly mfaCrypto: MfaCryptoService,
    private readonly authCrypto: AuthCryptoService,
    private readonly authSessionService: AuthSessionService,
    private readonly stepUpService: StepUpService,
    private readonly recoveryNotifications: RecoveryNotificationService,
  ) {}

  consumeStepUpInTransaction(
    transaction: Prisma.TransactionClient,
    assertion: string | undefined,
    userId: string,
    sessionId: string,
    action: StepUpAction,
    now = new Date(),
  ) {
    return this.stepUpService.consumeInTransaction(
      transaction,
      assertion,
      userId,
      sessionId,
      action,
      now,
    );
  }

  assertStepUpInTransaction(
    transaction: Prisma.TransactionClient,
    assertion: string | undefined,
    userId: string,
    sessionId: string,
    action: StepUpAction,
    now = new Date(),
  ) {
    return this.stepUpService.assertActiveInTransaction(
      transaction,
      assertion,
      userId,
      sessionId,
      action,
      now,
    );
  }

  async issueStepUp(
    userId: string,
    sessionId: string,
    action: StepUpAction,
    password: string,
    code: string | undefined,
    context: RequestContext,
  ) {
    const category = this.isBackupCodeAttempt(code ?? '') ? 'backup-code' : 'mfa';
    await this.assertMfaRateLimitsAvailable(userId, context, category);
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: { passwordHash: true, status: true, recoveryRestrictedAt: true },
    });
    if (
      !user?.passwordHash ||
      user.status !== 'ACTIVE' ||
      user.recoveryRestrictedAt ||
      !(await verifyPassword(password, user.passwordHash))
    ) {
      await this.recordStepUpFailure(userId, context);
      throw new UnauthorizedException('Fresh authentication is required.');
    }

    const now = new Date();
    const outcome = await this.prisma.$transaction(async (transaction) => {
      const factor = await transaction.mfaFactor.findUnique({
        where: { userId },
      });
      let verifiedCategory: 'mfa' | 'backup-code' | undefined;
      if (factor?.status === 'ACTIVE') {
        const proof = await this.consumeFactorProof(
          transaction,
          userId,
          code ?? '',
          now,
        );
        if (!proof.accepted) {
          return { failed: true as const };
        }
        verifiedCategory = proof.method === 'backup_code' ? 'backup-code' : 'mfa';
      } else if (
        factor?.status === 'PENDING' &&
        action !== 'mfa.enrollment.confirm'
      ) {
        throw new ForbiddenException('MFA enrollment is already pending.');
      }

      if (verifiedCategory) {
        await this.clearMfaFailureLimits(
          transaction,
          userId,
          context,
          verifiedCategory,
        );
      }
      const result = await this.stepUpService.createInTransaction(
        transaction,
        userId,
        sessionId,
        action,
        now,
      );
      await this.recordMfaAudit(transaction, userId, 'step_up', 'success', action, context, sessionId);
      return { failed: false as const, result };
    }, MFA_TRANSACTION_OPTIONS);
    if (outcome.failed) {
      await this.recordMfaFailure(
        userId,
        'mfa_verification',
        'step_up_proof_invalid',
        context,
        sessionId,
        this.isBackupCodeAttempt(code ?? '') ? 'backup-code' : 'mfa',
      );
      throw new UnauthorizedException('Fresh authentication is required.');
    }
    return outcome.result;
  }

  async startEnrollment(
    userId: string,
    sessionId: string,
    assertion: string | undefined,
    email: string,
    context: RequestContext,
  ) {
    const now = new Date();
    const factorId = randomUUID();
    const secret = generateTotpSecret();
    const encrypted = this.mfaCrypto.encryptTotpSecret(secret, { userId, factorId });
    const provisioningUri = createTotpProvisioningUri(email, secret);
    const qrCodeDataUrl = await qrcode.toDataURL(provisioningUri);

    await this.prisma.$transaction(async (transaction) => {
      await this.stepUpService.consumeInTransaction(
        transaction,
        assertion,
        userId,
        sessionId,
        'mfa.enrollment.start',
        now,
      );
      const existing = await transaction.mfaFactor.findUnique({ where: { userId } });
      if (existing?.status === 'ACTIVE') {
        throw new ForbiddenException('An MFA factor is already active.');
      }
      if (existing) {
        await transaction.mfaFactor.delete({ where: { id: existing.id } });
      }
      await transaction.mfaFactor.create({
        data: {
          id: factorId,
          userId,
          status: 'PENDING',
          secretCiphertext: encrypted.ciphertext,
          secretNonce: encrypted.nonce,
          secretAuthTag: encrypted.authTag,
          secretKeyVersion: encrypted.keyVersion,
          enrollmentExpiresAt: new Date(now.getTime() + ENROLLMENT_TTL_MS),
        },
      });
      await this.recordMfaAudit(transaction, userId, 'mfa_enrollment', 'pending', undefined, context, sessionId);
    }, MFA_TRANSACTION_OPTIONS);

    return {
      provisioningUri,
      qrCodeDataUrl,
      expiresAt: new Date(now.getTime() + ENROLLMENT_TTL_MS),
    };
  }

  async confirmEnrollment(
    userId: string,
    sessionId: string,
    assertion: string | undefined,
    code: string,
    context: RequestContext,
  ) {
    await this.assertMfaRateLimitsAvailable(userId, context);
    const now = new Date();
    const backupCodes = this.generateBackupCodes();
    const activated = await this.prisma.$transaction(async (transaction) => {
      await this.stepUpService.consumeInTransaction(
        transaction,
        assertion,
        userId,
        sessionId,
        'mfa.enrollment.confirm',
        now,
      );
      const factor = await transaction.mfaFactor.findUnique({ where: { userId } });
      if (
        !factor ||
        factor.status !== 'PENDING' ||
        !factor.enrollmentExpiresAt ||
        factor.enrollmentExpiresAt <= now
      ) {
        throw new UnauthorizedException('MFA enrollment has expired.');
      }
      const secret = this.mfaCrypto.decryptTotpSecret(
        this.toEncryptedSecret(factor),
        { userId, factorId: factor.id },
      );
      const counter = findAcceptedTotpCounter(secret, code, now, factor.lastAcceptedCounter);
      if (counter === null) {
        return false;
      }
      await this.clearMfaFailureLimits(transaction, userId, context, 'mfa');
      const activated = await transaction.mfaFactor.updateMany({
        where: {
          id: factor.id,
          status: 'PENDING',
          enrollmentExpiresAt: { gt: now },
          lastAcceptedCounter: factor.lastAcceptedCounter,
        },
        data: {
          status: 'ACTIVE',
          activatedAt: now,
          lastAcceptedCounter: counter,
          enrollmentExpiresAt: null,
        },
      });
      if (activated.count !== 1) throw new UnauthorizedException('MFA enrollment could not be completed.');
      await transaction.mfaBackupCode.createMany({
        data: backupCodes.map((backupCode) => ({
          userId,
          codeHash: hashBackupCode(backupCode),
        })),
      });
      await this.authSessionService.revokeUserSessionsWithinTransaction(
        transaction,
        userId,
        'mfa_material_changed',
        now,
      );
      await this.recordMfaAudit(transaction, userId, 'mfa_activation', 'success', undefined, context, sessionId);
      await this.recordMfaAudit(transaction, userId, 'mfa_backup_codes', 'success', 'generated', context, sessionId);
      await this.enqueueSecurityNotice(transaction, userId, 'mfa-enabled');
      return true;
    }, MFA_TRANSACTION_OPTIONS);
    if (!activated) {
      await this.recordMfaFailure(
        userId,
        'mfa_verification',
        'enrollment_code_invalid',
        context,
        sessionId,
      );
      throw new UnauthorizedException('The authenticator code is invalid.');
    }
    return { enabled: true, backupCodes };
  }

  async verifyLoginChallenge(
    rawChallenge: string,
    code: string,
    context: RequestContext,
  ) {
    const challengeHash = createHash('sha256').update(rawChallenge).digest('hex');
    const category = this.isBackupCodeAttempt(code) ? 'backup-code' : 'mfa';
    await this.assertMfaIpRateLimitAvailable(context, category);
    const challengeOwner = await this.prisma.mfaLoginChallenge.findUnique({
      where: { challengeHash },
      select: { userId: true, expiresAt: true, consumedAt: true },
    });
    if (
      !challengeOwner ||
      challengeOwner.consumedAt ||
      challengeOwner.expiresAt <= new Date()
    ) {
      await this.recordUnknownChallengeFailure(context, category);
      throw new UnauthorizedException('Invalid or expired MFA challenge.');
    }
    await this.assertMfaRateLimitsAvailable(
      challengeOwner.userId,
      context,
      category,
    );
    const now = new Date();
    const result = await this.prisma.$transaction(async (transaction) => {
      const challenges = await transaction.$queryRaw<{ id: string; userId: string }[]>`
        SELECT "id", "userId"
        FROM "MfaLoginChallenge"
        WHERE "challengeHash" = ${challengeHash}
          AND "consumedAt" IS NULL
          AND "expiresAt" > ${now}
        FOR UPDATE
      `;
      const challenge = challenges[0];
      if (!challenge) return null;

      const user = await transaction.user.findUnique({
        where: { id: challenge.userId },
        select: {
          id: true,
          email: true,
          emailVerifiedAt: true,
          status: true,
          recoveryRestrictedAt: true,
          deletionScheduledAt: true,
          createdAt: true,
          deactivatedAt: true,
          profile: {
            select: {
              username: true,
              displayName: true,
              bio: true,
              avatarUrl: true,
              bannerUrl: true,
            },
          },
        },
      });
      const factor = await transaction.mfaFactor.findUnique({
        where: { userId: challenge.userId },
      });
      if (
        !user ||
        !factor ||
        factor.status !== 'ACTIVE' ||
        !user.emailVerifiedAt ||
        user.recoveryRestrictedAt ||
        !this.isLifecycleEligible(user.status, user.deletionScheduledAt, now)
      ) {
        return null;
      }

      const proof = await this.consumeFactorProof(transaction, user.id, code, now);
      if (!proof.accepted) {
        await this.recordMfaAudit(transaction, user.id, 'mfa_verification', 'failure', 'login_proof_invalid', context);
        await this.applyMfaFailureLimits(
          transaction,
          user.id,
          context,
          category,
        );
        return null;
      }
      await this.clearMfaFailureLimits(
        transaction,
        user.id,
        context,
        proof.method === 'backup_code' ? 'backup-code' : 'mfa',
      );
      const consumed = await transaction.mfaLoginChallenge.updateMany({
        where: {
          id: challenge.id,
          consumedAt: null,
          expiresAt: { gt: now },
        },
        data: { consumedAt: now },
      });
      if (consumed.count !== 1) {
        throw new UnauthorizedException('Invalid or expired MFA challenge.');
      }

      await this.recordMfaAudit(transaction, user.id, 'mfa_verification', 'success', proof.method, context);
      if (proof.method === 'backup_code') {
        await this.recoveryNotifications.enqueueSecurityNotice(transaction, {
          email: user.email,
          eventType: 'mfa-backup-code-used',
        });
      }
      return user;
    }, MFA_TRANSACTION_OPTIONS);
    if (!result) throw new UnauthorizedException('Invalid or expired MFA challenge.');
    return result;
  }

  async createLoginChallenge(userId: string, context: RequestContext) {
    await this.assertMfaRateLimitsAvailable(userId, context);
    const rawChallenge = randomBytes(32).toString('base64url');
    const expiresAt = new Date(Date.now() + LOGIN_CHALLENGE_TTL_MS);
    await this.prisma.mfaLoginChallenge.create({
      data: {
        userId,
        challengeHash: createHash('sha256').update(rawChallenge).digest('hex'),
        expiresAt,
      },
    });
    return { mfaRequired: true, challenge: rawChallenge, expiresAt };
  }

  async factorStatus(userId: string) {
    const factor = await this.prisma.mfaFactor.findUnique({
      where: { userId },
      select: { status: true, activatedAt: true, enrollmentExpiresAt: true },
    });
    return {
      enabled: factor?.status === 'ACTIVE',
      enrollmentPending: factor?.status === 'PENDING' &&
        factor.enrollmentExpiresAt !== null &&
        factor.enrollmentExpiresAt > new Date(),
      activatedAt: factor?.status === 'ACTIVE' ? factor.activatedAt : null,
    };
  }

  async disable(
    userId: string,
    sessionId: string,
    assertion: string | undefined,
    context: RequestContext,
  ) {
    const now = new Date();
    await this.prisma.$transaction(async (transaction) => {
      await this.stepUpService.consumeInTransaction(
        transaction,
        assertion,
        userId,
        sessionId,
        'mfa.disable',
        now,
      );
      const factor = await transaction.mfaFactor.findUnique({ where: { userId } });
      if (!factor || factor.status !== 'ACTIVE') {
        throw new ForbiddenException('MFA is not enabled.');
      }
      await transaction.mfaFactor.delete({ where: { id: factor.id } });
      await transaction.mfaBackupCode.deleteMany({ where: { userId } });
      await this.authSessionService.revokeUserSessionsWithinTransaction(
        transaction,
        userId,
        'mfa_material_changed',
        now,
      );
      await this.recordMfaAudit(transaction, userId, 'mfa_disable', 'success', undefined, context, sessionId);
      await this.enqueueSecurityNotice(transaction, userId, 'mfa-disabled');
    }, MFA_TRANSACTION_OPTIONS);
    return { disabled: true };
  }

  async regenerateBackupCodes(
    userId: string,
    sessionId: string,
    assertion: string | undefined,
    context: RequestContext,
  ) {
    const codes = this.generateBackupCodes();
    const now = new Date();
    await this.prisma.$transaction(async (transaction) => {
      await this.stepUpService.consumeInTransaction(
        transaction,
        assertion,
        userId,
        sessionId,
        'mfa.backup-codes.regenerate',
        now,
      );
      const factor = await transaction.mfaFactor.findUnique({ where: { userId } });
      if (!factor || factor.status !== 'ACTIVE') {
        throw new ForbiddenException('MFA is not enabled.');
      }
      await transaction.mfaBackupCode.updateMany({
        where: { userId, consumedAt: null, invalidatedAt: null },
        data: { invalidatedAt: now },
      });
      await transaction.mfaBackupCode.createMany({
        data: codes.map((code) => ({ userId, codeHash: hashBackupCode(code) })),
      });
      await this.authSessionService.revokeUserSessionsWithinTransaction(
        transaction,
        userId,
        'mfa_material_changed',
        now,
      );
      await this.recordMfaAudit(transaction, userId, 'mfa_backup_codes', 'success', 'regenerated', context, sessionId);
      await this.enqueueSecurityNotice(
        transaction,
        userId,
        'mfa-backup-codes-regenerated',
      );
    }, MFA_TRANSACTION_OPTIONS);
    return { backupCodes: codes };
  }

  private async consumeFactorProof(
    transaction: Prisma.TransactionClient,
    userId: string,
    code: string,
    now: Date,
  ): Promise<FactorProofResult> {
    const normalizedCode = code.trim().toUpperCase();
    const factor = await transaction.mfaFactor.findUnique({ where: { userId } });
    if (factor?.status !== 'ACTIVE') return { accepted: false };

    const secret = this.mfaCrypto.decryptTotpSecret(
      this.toEncryptedSecret(factor),
      { userId, factorId: factor.id },
    );
    const counter = findAcceptedTotpCounter(
      secret,
      normalizedCode,
      now,
      factor.lastAcceptedCounter,
    );
    if (counter !== null) {
      const result = await transaction.mfaFactor.updateMany({
        where: {
          id: factor.id,
          status: 'ACTIVE',
          lastAcceptedCounter: factor.lastAcceptedCounter,
        },
        data: { lastAcceptedCounter: counter },
      });
      if (result.count === 1) return { accepted: true, method: 'totp' };
      return { accepted: false };
    }

    if (!normalizedCode) return { accepted: false };
    const codeHash = hashBackupCode(normalizedCode);
    const consumed = await transaction.mfaBackupCode.updateMany({
      where: {
        userId,
        codeHash,
        consumedAt: null,
        invalidatedAt: null,
      },
      data: { consumedAt: now },
    });
    return consumed.count === 1
      ? { accepted: true, method: 'backup_code' }
      : { accepted: false };
  }

  private generateBackupCodes(count = 8) {
    return Array.from({ length: count }, () =>
      randomBytes(16).toString('hex').toUpperCase(),
    );
  }

  private async enqueueSecurityNotice(
    transaction: Prisma.TransactionClient,
    userId: string,
    eventType: SecurityNoticeType,
  ) {
    const user = await transaction.user.findUnique({
      where: { id: userId },
      select: { email: true },
    });
    if (!user) throw new Error('Account for security notice was not found.');
    await this.recoveryNotifications.enqueueSecurityNotice(transaction, {
      email: user.email,
      eventType,
    });
  }

  private toEncryptedSecret(factor: {
    secretCiphertext: string;
    secretNonce: string;
    secretAuthTag: string;
    secretKeyVersion: string;
  }) {
    return {
      ciphertext: factor.secretCiphertext,
      nonce: factor.secretNonce,
      authTag: factor.secretAuthTag,
      keyVersion: factor.secretKeyVersion,
    };
  }

  private async applyMfaFailureLimits(
    transaction: Prisma.TransactionClient,
    userId: string,
    context: RequestContext,
    category: 'mfa' | 'backup-code' = 'mfa',
  ) {
    const operationPrefix = category === 'backup-code' ? 'backup-code' : 'mfa';
    await this.applyRateLimit(
      transaction,
      `${operationPrefix}-account`,
      this.authCrypto.hashValue('rate-limit', userId),
    );
    if (context.ipAddress) {
      await this.applyRateLimit(
        transaction,
        `${operationPrefix}-ip`,
        this.authCrypto.hashValue('rate-limit', context.ipAddress),
      );
    }
  }

  private async assertMfaRateLimitsAvailable(
    userId: string,
    context: RequestContext,
    category: 'mfa' | 'backup-code' = 'mfa',
  ) {
    const operationPrefix = category === 'backup-code' ? 'backup-code' : 'mfa';
    const keys: [string, string][] = [
      [`${operationPrefix}-account`, this.authCrypto.hashValue('rate-limit', userId)],
      ...(context.ipAddress
        ? [[`${operationPrefix}-ip`, this.authCrypto.hashValue('rate-limit', context.ipAddress)] as [string, string]]
        : []),
    ];
    for (const [operation, keyHash] of keys) {
      const rows = await this.prisma.$queryRaw<{ blockedUntil: Date | null }[]>`
        SELECT "blockedUntil"
        FROM "VerificationRateLimit"
        WHERE "operation" = ${operation}
          AND "keyHash" = ${keyHash}
      `;
      if (rows[0]?.blockedUntil && rows[0].blockedUntil > new Date()) {
        await this.prisma.$transaction(async (transaction) => {
          await this.recordMfaAudit(
            transaction,
            userId,
            'mfa_rate_limit',
            'blocked',
            operation,
            context,
          );
          await this.applyRateLimit(transaction, operation, keyHash);
        }, MFA_TRANSACTION_OPTIONS);
        throw new HttpException(
          'Too many MFA attempts. Try again later.',
          HttpStatus.TOO_MANY_REQUESTS,
        );
      }
    }
  }

  private async applyRateLimit(
    transaction: Prisma.TransactionClient,
    operation: string,
    keyHash: string,
  ) {
    const configuredMax = Number(this.config.get('MFA_RATE_LIMIT_MAX_ATTEMPTS') ?? 5);
    const maxAttempts = Number.isInteger(configuredMax) && configuredMax > 0
      ? Math.min(configuredMax, 100)
      : 5;
    const [dayEscalation, hourEscalation, initialEscalation] =
      getMfaRateLimitEscalationPolicy(maxAttempts);
    await transaction.$queryRaw<{ blockedUntil: Date | null }[]>`
      INSERT INTO "VerificationRateLimit"
        ("id", "operation", "keyHash", "attempts", "failureStreak", "windowStartedAt", "updatedAt")
      VALUES (
        ${randomUUID()},
        ${operation},
        ${keyHash},
        1,
        1,
        CURRENT_TIMESTAMP,
        CURRENT_TIMESTAMP
      )
      ON CONFLICT ("operation", "keyHash")
      DO UPDATE SET
        "attempts" = CASE
          WHEN "VerificationRateLimit"."windowStartedAt" <=
            CURRENT_TIMESTAMP - (${RATE_LIMIT_WINDOW_MS} * INTERVAL '1 millisecond')
            THEN 1
          ELSE "VerificationRateLimit"."attempts" + 1
        END,
        "failureStreak" = "VerificationRateLimit"."failureStreak" + 1,
        "windowStartedAt" = CASE
          WHEN "VerificationRateLimit"."windowStartedAt" <=
            CURRENT_TIMESTAMP - (${RATE_LIMIT_WINDOW_MS} * INTERVAL '1 millisecond')
            THEN CURRENT_TIMESTAMP
          ELSE "VerificationRateLimit"."windowStartedAt"
        END,
        "blockedUntil" = CASE
          WHEN "VerificationRateLimit"."failureStreak" + 1 >= ${dayEscalation.failureThreshold}
            THEN CURRENT_TIMESTAMP + (${dayEscalation.blockedForMs} * INTERVAL '1 millisecond')
          WHEN "VerificationRateLimit"."failureStreak" + 1 >= ${hourEscalation.failureThreshold}
            THEN CURRENT_TIMESTAMP + (${hourEscalation.blockedForMs} * INTERVAL '1 millisecond')
          WHEN "VerificationRateLimit"."failureStreak" + 1 >= ${initialEscalation.failureThreshold}
            THEN CURRENT_TIMESTAMP + (${initialEscalation.blockedForMs} * INTERVAL '1 millisecond')
          WHEN "VerificationRateLimit"."windowStartedAt" <=
            CURRENT_TIMESTAMP - (${RATE_LIMIT_WINDOW_MS} * INTERVAL '1 millisecond')
            THEN NULL
          ELSE "VerificationRateLimit"."blockedUntil"
        END,
        "updatedAt" = CURRENT_TIMESTAMP
      RETURNING "blockedUntil"
    `;
  }

  private clearMfaFailureLimits(
    transaction: Prisma.TransactionClient,
    userId: string,
    context: RequestContext,
    category: 'mfa' | 'backup-code',
  ) {
    const keys: [string, string][] = [];
    keys.push([`${category}-account`, this.authCrypto.hashValue('rate-limit', userId)]);
    if (context.ipAddress) {
      keys.push([
        `${category}-ip`,
        this.authCrypto.hashValue('rate-limit', context.ipAddress),
      ]);
    }
    return Promise.all(
      keys.map(([operation, keyHash]) =>
        transaction.verificationRateLimit.updateMany({
          where: { operation, keyHash },
          data: {
            attempts: 0,
            failureStreak: 0,
            blockedUntil: null,
            windowStartedAt: new Date(),
          },
        }),
      ),
    );
  }

  private isBackupCodeAttempt(code: string) {
    return !/^\d{6}$/.test(code.trim());
  }

  private async recordUnknownChallengeFailure(
    context: RequestContext,
    category: 'mfa' | 'backup-code',
  ) {
    if (!context.ipAddress) return;
    const keyHash = this.authCrypto.hashValue('rate-limit', context.ipAddress);
    const operation = `${category === 'backup-code' ? 'backup-code' : 'mfa'}-ip`;
    await this.prisma.$transaction(async (transaction) => {
      await transaction.authAuditEvent.create({
        data: {
          eventType: 'mfa_verification',
          outcome: 'failure',
          reason: 'invalid_challenge',
          ipHash: this.authCrypto.hashValue('audit-ip', context.ipAddress!),
        },
      });
      await this.applyRateLimit(transaction, operation, keyHash);
    }, MFA_TRANSACTION_OPTIONS);
  }

  private async assertMfaIpRateLimitAvailable(
    context: RequestContext,
    category: 'mfa' | 'backup-code',
  ) {
    if (!context.ipAddress) return;
    const operation = `${category === 'backup-code' ? 'backup-code' : 'mfa'}-ip`;
    const keyHash = this.authCrypto.hashValue('rate-limit', context.ipAddress);
    const rows = await this.prisma.$queryRaw<{ blockedUntil: Date | null }[]>`
      SELECT "blockedUntil"
      FROM "VerificationRateLimit"
      WHERE "operation" = ${operation}
        AND "keyHash" = ${keyHash}
    `;
    if (rows[0]?.blockedUntil && rows[0].blockedUntil > new Date()) {
      await this.prisma.$transaction(async (transaction) => {
        await transaction.authAuditEvent.create({
          data: {
            eventType: 'mfa_rate_limit',
            outcome: 'blocked',
            reason: operation,
            ipHash: this.authCrypto.hashValue('audit-ip', context.ipAddress!),
          },
        });
        await this.applyRateLimit(transaction, operation, keyHash);
      }, MFA_TRANSACTION_OPTIONS);
      throw new HttpException(
        'Too many MFA attempts. Try again later.',
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }
  }

  private async recordStepUpFailure(userId: string, context: RequestContext) {
    await this.recordMfaFailure(
      userId,
      'step_up',
      'fresh_authentication_failed',
      context,
    );
  }

  private async recordMfaFailure(
    userId: string,
    eventType: string,
    reason: string,
    context: RequestContext,
    sessionId?: string,
    category: 'mfa' | 'backup-code' = 'mfa',
  ) {
    await this.prisma.$transaction(async (transaction) => {
      await this.recordMfaAudit(
        transaction,
        userId,
        eventType,
        'failure',
        reason,
        context,
        sessionId,
      );
      await this.applyMfaFailureLimits(transaction, userId, context, category);
    }, MFA_TRANSACTION_OPTIONS);
  }

  private recordMfaAudit(
    transaction: Prisma.TransactionClient,
    userId: string,
    eventType: string,
    outcome: string,
    reason: string | undefined,
    context: RequestContext,
    sessionId?: string,
  ) {
    return transaction.authAuditEvent.create({
      data: {
        userId,
        sessionId,
        eventType,
        outcome,
        reason,
        ipHash: context.ipAddress
          ? this.authCrypto.hashValue('audit-ip', context.ipAddress)
          : null,
      },
    });
  }

  private isLifecycleEligible(status: string, deletionScheduledAt: Date | null, now: Date) {
    return status === 'ACTIVE' ||
      status === 'DEACTIVATED' ||
      (status === 'PENDING_DELETION' &&
        deletionScheduledAt !== null &&
        deletionScheduledAt > now);
  }
}
