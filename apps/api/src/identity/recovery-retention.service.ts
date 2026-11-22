import { Injectable, Logger } from '@nestjs/common';
import { Cron, CronExpression } from '@nestjs/schedule';
import { AccountRecoveryCaseStatus } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';

const REQUEST_RETENTION_DAYS = 180;
const CASE_RECORD_RETENTION_DAYS = 730;
const RATE_LIMIT_RETENTION_DAYS = 7;
const DAY_MS = 24 * 60 * 60 * 1000;

@Injectable()
export class RecoveryRetentionService {
  private readonly logger = new Logger(RecoveryRetentionService.name);

  constructor(private readonly prisma: PrismaService) {}

  @Cron(CronExpression.EVERY_DAY_AT_1AM)
  async handleRecoveryRetention() {
    if (process.env.NODE_ENV === 'test' || process.env.APP_ENV === 'test') return;

    const now = new Date();
    const requestCutoff = new Date(now.getTime() - REQUEST_RETENTION_DAYS * DAY_MS);
    const caseCutoff = new Date(now.getTime() - CASE_RECORD_RETENTION_DAYS * DAY_MS);
    const rateLimitCutoff = new Date(now.getTime() - RATE_LIMIT_RETENTION_DAYS * DAY_MS);

    const result = await this.prisma.$transaction(async (transaction) => {
      const expiredTokens = await transaction.recoveryToken.deleteMany({
        where: { expiresAt: { lt: now } },
      });
      const expiredRequests = await transaction.passwordRecoveryRequest.deleteMany({
        where: { expiresAt: { lt: now } },
      });
      const terminalSensitiveCases = {
        sensitiveDataExpiresAt: { lt: now },
        legalHold: false,
        status: {
          in: [
            AccountRecoveryCaseStatus.DENIED,
            AccountRecoveryCaseStatus.RESTORED,
            AccountRecoveryCaseStatus.CLOSED,
          ],
        },
      };
      const expiredEvidence = await transaction.accountRecoveryEvidence.deleteMany({
        where: { recoveryCase: terminalSensitiveCases },
      });
      const expiredAppeals = await transaction.accountRecoveryAppeal.deleteMany({
        where: { recoveryCase: terminalSensitiveCases },
      });
      const redactedCases = await transaction.accountRecoveryCase.updateMany({
        where: terminalSensitiveCases,
        data: {
          contactEmailCiphertext: null,
          contactEmailNonce: null,
          contactEmailAuthTag: null,
          proposedEmailCiphertext: null,
          proposedEmailNonce: null,
          proposedEmailAuthTag: null,
          proposedEmailVerifiedAt: null,
        },
      });
      const expiredNotifications = await transaction.recoveryNotification.deleteMany({
        where: {
          createdAt: { lt: requestCutoff },
          OR: [
            { caseId: null },
            { recoveryCase: { is: { legalHold: false } } },
          ],
        },
      });
      const expiredCases = await transaction.accountRecoveryCase.deleteMany({
        where: {
          recordExpiresAt: { lt: now },
          legalHold: false,
          status: { in: ['DENIED', 'RESTORED', 'CLOSED'] },
        },
      });
      const expiredRateLimits = await transaction.verificationRateLimit.deleteMany({
        where: {
          OR: [
            { operation: { startsWith: 'password-reset' } },
            { operation: { startsWith: 'lost-email' } },
            { operation: { startsWith: 'recovery-case' } },
            { operation: { startsWith: 'case-status' } },
            { operation: { startsWith: 'recovery-appeal' } },
          ],
          windowStartedAt: { lt: rateLimitCutoff },
        },
      });
      const expiredMfaRateLimits = await transaction.verificationRateLimit.deleteMany({
        where: {
          OR: [
            { operation: { startsWith: 'mfa-' } },
            { operation: { startsWith: 'backup-code-' } },
          ],
          updatedAt: { lt: rateLimitCutoff },
        },
      });
      const expiredMfaChallenges = await transaction.mfaLoginChallenge.deleteMany({
        where: { expiresAt: { lt: now } },
      });
      const expiredMfaEnrollments = await transaction.mfaFactor.deleteMany({
        where: {
          status: 'PENDING',
          enrollmentExpiresAt: { lt: now },
        },
      });
      const expiredStepUpAssertions = await transaction.stepUpAssertionUse.deleteMany({
        where: { expiresAt: { lt: now } },
      });
      const recoveryAudit = await transaction.$executeRaw`
        DELETE FROM "RecoveryAuditEvent" event
        WHERE event."createdAt" < ${caseCutoff}
          AND NOT EXISTS (
            SELECT 1 FROM "AccountRecoveryCase" recovery_case
            WHERE recovery_case."id" = event."caseId"
              AND recovery_case."legalHold" = true
          )
      `;
      return {
        expiredTokens: expiredTokens.count,
        expiredRequests: expiredRequests.count,
        expiredEvidence: expiredEvidence.count,
        expiredAppeals: expiredAppeals.count,
        redactedCases: redactedCases.count,
        expiredNotifications: expiredNotifications.count,
        expiredCases: expiredCases.count,
        expiredRateLimits: expiredRateLimits.count,
        expiredMfaRateLimits: expiredMfaRateLimits.count,
        expiredMfaChallenges: expiredMfaChallenges.count,
        expiredMfaEnrollments: expiredMfaEnrollments.count,
        expiredStepUpAssertions: expiredStepUpAssertions.count,
        expiredAuditEvents: recoveryAudit,
      };
    });

    this.logger.log(
      `Recovery retention completed: ${Object.values(result).reduce((sum, count) => sum + count, 0)} records affected.`,
    );
  }
}
