import { Injectable, Logger } from '@nestjs/common';
import { Cron, CronExpression } from '@nestjs/schedule';
import { Prisma } from '@prisma/client';
import { createHash } from 'node:crypto';
import { PrismaService } from '../prisma/prisma.service';
import { AuthCryptoService } from './auth-crypto.service';
import { VerificationEmailService } from './verification-email.service';

type RecoveryNotificationPayload = {
  email: string;
  eventType: string;
  token?: string;
  caseId?: string;
  expiresAt?: Date | string;
};

export type SecurityNoticeType =
  | 'password-changed'
  | 'mfa-enabled'
  | 'mfa-disabled'
  | 'mfa-backup-codes-regenerated'
  | 'mfa-backup-code-used'
  | 'mfa-factor-reset'
  | 'other-sessions-revoked';

@Injectable()
export class RecoveryNotificationService {
  private readonly logger = new Logger(RecoveryNotificationService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly authCrypto: AuthCryptoService,
    private readonly emailService: VerificationEmailService,
  ) {}

  async enqueue(
    transaction: Prisma.TransactionClient,
    input: RecoveryNotificationPayload & { requestId?: string; caseId?: string },
  ) {
    const encrypted = this.authCrypto.encryptRecoveryPayload(JSON.stringify({
      ...input,
      expiresAt: input.expiresAt instanceof Date ? input.expiresAt.toISOString() : input.expiresAt,
    }));
    return transaction.recoveryNotification.create({
      data: {
        requestId: input.requestId,
        caseId: input.caseId,
        eventType: input.eventType,
        recipientHash: this.authCrypto.hashValue('recovery-recipient', input.email),
        ciphertext: encrypted.ciphertext,
        nonce: encrypted.nonce,
        authTag: encrypted.authTag,
      },
      select: { id: true },
    });
  }

  enqueueSecurityNotice(
    transaction: Prisma.TransactionClient,
    input: { email: string; eventType: SecurityNoticeType; caseId?: string },
  ) {
    return this.enqueue(transaction, input);
  }

  @Cron(CronExpression.EVERY_MINUTE)
  async dispatchPending() {
    if (process.env.NODE_ENV === 'test' || process.env.APP_ENV === 'test') return;

    const interruptedBeforeFinalAttempt = {
      status: 'SENDING' as const,
      createdAt: { lt: new Date(Date.now() - 10 * 60 * 1000) },
    };
    await this.prisma.recoveryNotification.updateMany({
      where: {
        ...interruptedBeforeFinalAttempt,
        attempts: { lt: 5 },
      },
      data: {
        status: 'PENDING',
        availableAt: new Date(),
        lastFailureCode: 'delivery_interrupted',
      },
    });
    await this.prisma.recoveryNotification.updateMany({
      where: {
        ...interruptedBeforeFinalAttempt,
        attempts: { gte: 5 },
      },
      data: { status: 'FAILED', lastFailureCode: 'delivery_interrupted' },
    });
    const pending = await this.prisma.recoveryNotification.findMany({
      where: {
        status: 'PENDING',
        availableAt: { lte: new Date() },
        attempts: { lt: 5 },
      },
      orderBy: { createdAt: 'asc' },
      take: 25,
      select: { id: true },
    });

    for (const { id } of pending) {
      const claimed = await this.prisma.recoveryNotification.updateMany({
        where: { id, status: 'PENDING', availableAt: { lte: new Date() }, attempts: { lt: 5 } },
        data: { status: 'SENDING', attempts: { increment: 1 } },
      });
      if (claimed.count !== 1) continue;

      const notification = await this.prisma.recoveryNotification.findUniqueOrThrow({
        where: { id },
        select: { ciphertext: true, nonce: true, authTag: true, attempts: true },
      });
      try {
        const payload = JSON.parse(
          this.authCrypto.decryptRecoveryPayload({
            ciphertext: notification.ciphertext,
            nonce: notification.nonce,
            authTag: notification.authTag,
            keyVersion: 'v1',
          }),
        ) as RecoveryNotificationPayload;
        if (payload.token) {
          const tokenHash = createHash('sha256').update(payload.token).digest('hex');
          const activeToken = await this.prisma.recoveryToken.findFirst({
            where: {
              tokenHash,
              consumedAt: null,
              revokedAt: null,
              expiresAt: { gt: new Date() },
            },
            select: { id: true },
          });
          if (!activeToken) {
            await this.prisma.recoveryNotification.update({
              where: { id },
              data: { status: 'FAILED', lastFailureCode: 'recovery_token_unavailable' },
            });
            continue;
          }
        }
        if (
          typeof payload.email !== 'string' ||
          typeof payload.eventType !== 'string' ||
          !(await this.emailService.sendRecoveryNotice({
            ...payload,
            expiresAt: payload.expiresAt ? new Date(String(payload.expiresAt)) : undefined,
          }))
        ) {
          throw new Error('Recovery notification delivery was not accepted.');
        }
        await this.prisma.recoveryNotification.update({
          where: { id },
          data: { status: 'DELIVERED', deliveredAt: new Date(), lastFailureCode: null },
        });
      } catch {
        const terminal = notification.attempts >= 5;
        await this.prisma.recoveryNotification.update({
          where: { id },
          data: {
            status: terminal ? 'FAILED' : 'PENDING',
            availableAt: new Date(Date.now() + Math.min(60_000 * 2 ** notification.attempts, 3_600_000)),
            lastFailureCode: 'delivery_failed',
          },
        });
        this.logger.warn(`Recovery notification ${id} delivery attempt failed.`);
      }
    }
  }
}
