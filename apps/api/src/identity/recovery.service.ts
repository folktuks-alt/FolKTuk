import {
  BadRequestException,
  HttpException,
  HttpStatus,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  AccountRecoveryCaseStatus,
  Prisma,
  RecoveryReviewerRole,
} from '@prisma/client';
import { createHash, randomBytes, randomUUID } from 'node:crypto';
import { PrismaService } from '../prisma/prisma.service';
import { AuthCryptoService } from './auth-crypto.service';
import { AuthSessionService } from './auth-session.service';
import { RecoveryNotificationService } from './recovery-notification.service';
import { hashPassword } from './password-hasher';
import { CompletePasswordRecoveryDto } from './dto/complete-password-recovery.dto';
import { RequestPasswordRecoveryDto } from './dto/request-password-recovery.dto';
import { SubmitRecoveryCaseDto } from './dto/submit-recovery-case.dto';
import { SubmitRecoveryAppealDto } from './dto/submit-recovery-appeal.dto';
import { RecoveryReviewDecisionDto } from './dto/recovery-review-decision.dto';
import { RecoveryEvidenceReviewDto } from './dto/recovery-evidence-review.dto';
import { RecoveryRestrictionDto } from './dto/recovery-restriction.dto';
import { RecoveryLegalHoldDto } from './dto/recovery-legal-hold.dto';

const PASSWORD_RESET_TTL_MS = 30 * 60 * 1000;
const LOST_EMAIL_CONFIRMATION_TTL_MS = 24 * 60 * 60 * 1000;
const CASE_ACCESS_TTL_MS = 30 * 24 * 60 * 60 * 1000;
const REQUEST_RETENTION_MS = 180 * 24 * 60 * 60 * 1000;
const CASE_SENSITIVE_RETENTION_MS = 90 * 24 * 60 * 60 * 1000;
const CASE_RECORD_RETENTION_MS = 730 * 24 * 60 * 60 * 1000;
const RESET_RATE_WINDOW_MS = 60 * 60 * 1000;
const CASE_RATE_WINDOW_MS = 24 * 60 * 60 * 1000;
const RECOVERY_TRANSACTION_OPTIONS = { maxWait: 10_000, timeout: 20_000 };
const CASE_READER_ROLES: RecoveryReviewerRole[] = [
  RecoveryReviewerRole.INVESTIGATOR,
  RecoveryReviewerRole.EVIDENCE_REVIEWER,
  RecoveryReviewerRole.DECISION_MAKER,
  RecoveryReviewerRole.APPEAL_REVIEWER,
];

const INVALID_RECOVERY_LINK =
  'This recovery link is invalid, expired, or already used.';

type RecoveryTokenValue = { rawToken: string; tokenHash: string };
@Injectable()
export class RecoveryService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly authCrypto: AuthCryptoService,
    private readonly authSessionService: AuthSessionService,
    private readonly recoveryNotifications: RecoveryNotificationService,
  ) {}

  async requestPasswordReset(dto: RequestPasswordRecoveryDto, sourceAddress: string) {
    const startedAt = Date.now();
    const email = dto.email.trim().toLowerCase();
    await this.consumeRateLimit('password-reset-source', sourceAddress, 20, RESET_RATE_WINDOW_MS);
    await this.consumeRateLimit(
      'password-reset-email',
      email,
      3,
      RESET_RATE_WINDOW_MS,
    );

    const user = await this.prisma.user.findFirst({
      where: {
        email: { equals: email, mode: 'insensitive' },
        status: 'ACTIVE',
        emailVerifiedAt: { not: null },
        recoveryRestrictedAt: null,
      },
      select: { id: true, email: true },
    });
    const now = new Date();
    await this.prisma.$transaction(async (transaction) => {
      const request = await transaction.passwordRecoveryRequest.create({
        data: {
          userId: user?.id,
          emailHash: this.authCrypto.hashValue('recovery-email', email),
          sourceHash: this.authCrypto.hashValue('recovery-source', sourceAddress),
          expiresAt: new Date(now.getTime() + REQUEST_RETENTION_MS),
        },
        select: { id: true },
      });
      if (!user) return;

      await transaction.recoveryToken.updateMany({
        where: {
          userId: user.id,
          purpose: 'PASSWORD_RESET',
          consumedAt: null,
          revokedAt: null,
        },
        data: { revokedAt: now },
      });
      const token = this.newRecoveryToken();
      const expiresAt = new Date(now.getTime() + PASSWORD_RESET_TTL_MS);
      await transaction.recoveryToken.create({
        data: {
          userId: user.id,
          requestId: request.id,
          purpose: 'PASSWORD_RESET',
          tokenHash: token.tokenHash,
          expiresAt,
        },
      });
      await this.recoveryNotifications.enqueue(transaction, {
        email: user.email,
        eventType: 'password-reset',
        token: token.rawToken,
        expiresAt,
        requestId: request.id,
      });
    });

    const minimumDuration = 250;
    const remaining = minimumDuration - (Date.now() - startedAt);
    if (remaining > 0) await new Promise((resolve) => setTimeout(resolve, remaining));
    return {
      requested: true,
      message: 'If an eligible account matches, recovery instructions will be sent.',
    };
  }

  async completePasswordReset(dto: CompletePasswordRecoveryDto, sourceAddress: string) {
    await this.consumeRateLimit(
      'password-reset-confirm-source',
      sourceAddress,
      30,
      RESET_RATE_WINDOW_MS,
    );
    const tokenHash = createHash('sha256').update(dto.token).digest('hex');
    await this.consumeRateLimit('password-reset-confirm-token', tokenHash, 10, RESET_RATE_WINDOW_MS);
    const passwordHash = await hashPassword(dto.newPassword);
    const now = new Date();

    const result = await this.prisma.$transaction(async (transaction) => {
      const locked = await transaction.$queryRaw<{ id: string }[]>`
        SELECT "id" FROM "RecoveryToken"
        WHERE "tokenHash" = ${tokenHash}
        FOR UPDATE
      `;
      if (locked.length !== 1) return { completed: false as const };

      const token = await transaction.recoveryToken.findUnique({
        where: { tokenHash },
      });
      if (
        !token ||
        token.purpose !== 'PASSWORD_RESET' ||
        token.consumedAt ||
        token.revokedAt ||
        token.expiresAt <= now ||
        !token.userId
      ) {
        return { completed: false as const };
      }

      if (token.caseId) {
        const lockedCase = await transaction.$queryRaw<{ id: string }[]>`
          SELECT "id" FROM "AccountRecoveryCase" WHERE "id" = ${token.caseId} FOR UPDATE
        `;
        if (lockedCase.length !== 1) return { completed: false as const };
      }
      const recoveryCase = token.caseId
        ? await transaction.accountRecoveryCase.findUnique({
            where: { id: token.caseId },
            select: {
              id: true,
              type: true,
              status: true,
              targetUserId: true,
              decisionReviewerId: true,
              proposedEmailCiphertext: true,
              proposedEmailNonce: true,
              proposedEmailAuthTag: true,
              proposedEmailVerifiedAt: true,
            },
          })
        : null;
      if (
        token.caseId &&
        (!recoveryCase ||
          recoveryCase.status !== 'APPROVED' ||
          recoveryCase.targetUserId !== token.userId)
      ) {
        return { completed: false as const };
      }
      const factorResetAuthorization = token.caseId
        ? await transaction.recoveryAuditEvent.findFirst({
            where: {
              caseId: token.caseId,
              eventType: 'mfa_factor_reset_authorized',
              outcome: 'success',
            },
            select: { actorUserId: true },
          })
        : null;
      if (
        factorResetAuthorization &&
        factorResetAuthorization.actorUserId !== recoveryCase?.decisionReviewerId
      ) {
        return { completed: false as const };
      }

      const lockedUser = await transaction.$queryRaw<{ id: string }[]>`
        SELECT "id" FROM "User" WHERE "id" = ${token.userId} FOR UPDATE
      `;
      if (lockedUser.length !== 1) return { completed: false as const };
      const user = await transaction.user.findUnique({
        where: { id: token.userId },
        select: {
          id: true,
          email: true,
          status: true,
          emailVerifiedAt: true,
          recoveryRestrictedAt: true,
        },
      });
      if (!user || user.status !== 'ACTIVE' || !user.emailVerifiedAt) {
        return { completed: false as const };
      }

      let replacementEmail: string | undefined;
      if (token.caseId) {
        if (!recoveryCase || recoveryCase.targetUserId !== user.id) {
          return { completed: false as const };
        }
        if (recoveryCase.type === 'LOST_EMAIL') {
          if (
            !recoveryCase.proposedEmailCiphertext ||
            !recoveryCase.proposedEmailNonce ||
            !recoveryCase.proposedEmailAuthTag ||
            !recoveryCase.proposedEmailVerifiedAt
          ) {
            return { completed: false as const };
          }
          replacementEmail = this.decrypt({
            ciphertext: recoveryCase.proposedEmailCiphertext,
            nonce: recoveryCase.proposedEmailNonce,
            authTag: recoveryCase.proposedEmailAuthTag,
          });
        }
      } else if (!token.requestId) {
        return { completed: false as const };
      }

      const destination = replacementEmail ?? user.email;
      const consumed = await transaction.recoveryToken.updateMany({
        where: {
          id: token.id,
          consumedAt: null,
          revokedAt: null,
          expiresAt: { gt: now },
        },
        data: { consumedAt: now },
      });
      if (consumed.count !== 1) return { completed: false as const };

      await transaction.user.update({
        where: { id: user.id },
        data: {
          passwordHash,
          ...(token.caseId ? {
            recoveryRestrictedAt: null,
            recoveryRestrictionReason: null,
          } : {}),
          ...(replacementEmail ? {
            email: replacementEmail,
            emailVerifiedAt: now,
          } : {}),
        },
      });
      await transaction.mfaLoginChallenge.deleteMany({ where: { userId: user.id } });
      await transaction.recoveryToken.updateMany({
        where: {
          userId: user.id,
          purpose: 'PASSWORD_RESET',
          id: { not: token.id },
          consumedAt: null,
          revokedAt: null,
        },
        data: { revokedAt: now },
      });
      await this.authSessionService.revokeUserSessionsWithinTransaction(
        transaction,
        user.id,
        'password_reset',
        now,
      );
      await transaction.authAuditEvent.create({
        data: {
          eventType: 'password_reset',
          outcome: 'success',
          reason: token.caseId ? 'reviewed_account_recovery' : 'email_recovery',
          userId: user.id,
          identifierHash: this.authCrypto.hashValue('audit-identifier', user.email),
          ipHash: this.authCrypto.hashValue('audit-ip', sourceAddress),
        },
      });

      if (token.caseId) {
        await transaction.accountRecoveryCase.update({
          where: { id: token.caseId },
          data: { status: 'RESTORED', closedAt: now },
        });
        await transaction.recoveryAuditEvent.create({
          data: {
            caseId: token.caseId,
            eventType: 'account_restored',
            outcome: 'success',
          },
        });
        if (factorResetAuthorization) {
          if (!factorResetAuthorization.actorUserId) {
            throw new BadRequestException(INVALID_RECOVERY_LINK);
          }
          const removedFactor = await transaction.mfaFactor.deleteMany({
            where: { userId: user.id },
          });
          if (removedFactor.count !== 1) {
            throw new BadRequestException(INVALID_RECOVERY_LINK);
          }
          await transaction.mfaBackupCode.deleteMany({ where: { userId: user.id } });
          await transaction.stepUpAssertionUse.updateMany({
            where: { userId: user.id, consumedAt: null },
            data: { consumedAt: now },
          });
          await transaction.authAuditEvent.create({
            data: {
              eventType: 'mfa_factor_reset',
              outcome: 'success',
              reason: 'approved_recovery_case',
              userId: user.id,
            },
          });
          await transaction.recoveryAuditEvent.create({
            data: {
              caseId: token.caseId,
              actorUserId: factorResetAuthorization.actorUserId,
              eventType: 'mfa_factor_reset',
              outcome: 'success',
              reason: 'approved_recovery_case',
            },
          });
          await this.recoveryNotifications.enqueue(transaction, {
            email: destination,
            eventType: 'mfa-factor-reset',
            caseId: token.caseId,
          });
        }
      }

      await this.recoveryNotifications.enqueue(transaction, {
        email: destination,
        eventType: 'password-changed',
        caseId: token.caseId ?? undefined,
      });
      if (replacementEmail && replacementEmail.toLowerCase() !== user.email.toLowerCase()) {
        await this.recoveryNotifications.enqueue(transaction, {
          email: user.email,
          eventType: 'lost-email-recovered',
          caseId: token.caseId ?? undefined,
        });
      }
      return { completed: true as const };
    }, { maxWait: 10_000, timeout: 20_000 });
    if (!result.completed) throw new BadRequestException(INVALID_RECOVERY_LINK);
    return { completed: true, signInRequired: true };
  }

  async submitCase(dto: SubmitRecoveryCaseDto, sourceAddress: string) {
    const identifier = dto.identifier.trim();
    const contactEmail = dto.contactEmail.trim().toLowerCase();
    const replacementEmail = dto.replacementEmail?.trim().toLowerCase();
    if (dto.type === 'LOST_EMAIL' && !replacementEmail) {
      throw new BadRequestException('A replacement email is required for lost-email recovery.');
    }
    if (dto.type === 'COMPROMISED_ACCOUNT' && replacementEmail) {
      throw new BadRequestException('A replacement email is not accepted for compromise reports.');
    }

    await this.consumeRateLimit(
      'recovery-case-source',
      sourceAddress,
      10,
      CASE_RATE_WINDOW_MS,
    );
    const targetUser = await this.prisma.user.findFirst({
      where: {
        status: 'ACTIVE',
        emailVerifiedAt: { not: null },
        OR: [
          { email: { equals: identifier, mode: 'insensitive' } },
          { profile: { is: { username: { equals: identifier, mode: 'insensitive' } } } },
        ],
      },
      select: { id: true, email: true },
    });
    await this.consumeRateLimit(
      'recovery-case-identifier',
      this.authCrypto.hashValue('recovery-identifier', identifier.toLowerCase()),
      3,
      CASE_RATE_WINDOW_MS,
    );

    const contact = this.authCrypto.encryptRecoveryPayload(contactEmail);
    const proposed = replacementEmail
      ? this.authCrypto.encryptRecoveryPayload(replacementEmail)
      : undefined;
    const evidence = this.authCrypto.encryptRecoveryPayload(dto.ownershipStatement.trim());
    const accessToken = this.newRecoveryToken();
    const now = new Date();
    const recoveryCase = await this.prisma.$transaction(async (transaction) => {
      const item = await transaction.accountRecoveryCase.create({
        data: {
          type: dto.type,
          targetUserId: targetUser?.id,
          targetIdentifierHash: this.authCrypto.hashValue('recovery-identifier', identifier.toLowerCase()),
          contactEmailCiphertext: contact.ciphertext,
          contactEmailNonce: contact.nonce,
          contactEmailAuthTag: contact.authTag,
          ...(proposed ? {
            proposedEmailCiphertext: proposed.ciphertext,
            proposedEmailNonce: proposed.nonce,
            proposedEmailAuthTag: proposed.authTag,
          } : {}),
          sensitiveDataExpiresAt: new Date(now.getTime() + CASE_SENSITIVE_RETENTION_MS),
          recordExpiresAt: new Date(now.getTime() + CASE_RECORD_RETENTION_MS),
          evidence: {
            create: {
              submittedByUserId: targetUser?.id,
              evidenceType: 'ownership_statement',
              ciphertext: evidence.ciphertext,
              nonce: evidence.nonce,
              authTag: evidence.authTag,
            },
          },
        },
        select: { id: true },
      });
      await transaction.recoveryToken.create({
        data: {
          userId: targetUser?.id,
          caseId: item.id,
          purpose: 'CASE_ACCESS',
          tokenHash: accessToken.tokenHash,
          expiresAt: new Date(now.getTime() + CASE_ACCESS_TTL_MS),
        },
      });
      await this.recoveryNotifications.enqueue(transaction, {
        email: contactEmail,
        eventType: 'case-access',
        token: accessToken.rawToken,
        caseId: item.id,
        expiresAt: new Date(now.getTime() + CASE_ACCESS_TTL_MS),
      });
      if (replacementEmail) {
        const confirmation = this.newRecoveryToken();
        const expiresAt = new Date(now.getTime() + LOST_EMAIL_CONFIRMATION_TTL_MS);
        await transaction.recoveryToken.create({
          data: {
            userId: targetUser?.id,
            caseId: item.id,
            purpose: 'LOST_EMAIL_CONFIRMATION',
            tokenHash: confirmation.tokenHash,
            expiresAt,
          },
        });
        await this.recoveryNotifications.enqueue(transaction, {
          email: replacementEmail,
          eventType: 'lost-email-confirmation',
          token: confirmation.rawToken,
          caseId: item.id,
          expiresAt,
        });
      }
      await transaction.recoveryAuditEvent.create({
        data: {
          caseId: item.id,
          eventType: 'case_submitted',
          outcome: 'accepted',
        },
      });
      if (targetUser) {
        await this.recoveryNotifications.enqueue(transaction, {
          email: targetUser.email,
          eventType: 'recovery-report-received',
          caseId: item.id,
        });
      }
      return item;
    });
    return { submitted: true, caseReference: recoveryCase.id };
  }

  async confirmLostEmail(caseId: string, token: string, sourceAddress: string) {
    await this.consumeRateLimit('lost-email-confirm-source', sourceAddress, 30, RESET_RATE_WINDOW_MS);
    const tokenHash = createHash('sha256').update(token).digest('hex');
    await this.consumeRateLimit('lost-email-confirm-token', tokenHash, 10, RESET_RATE_WINDOW_MS);
    const now = new Date();
    const result = await this.prisma.$transaction(async (transaction) => {
      const locked = await transaction.$queryRaw<{ id: string }[]>`
        SELECT "id" FROM "RecoveryToken"
        WHERE "tokenHash" = ${tokenHash} AND "caseId" = ${caseId}
        FOR UPDATE
      `;
      if (locked.length !== 1) return false;
      const tokenRecord = await transaction.recoveryToken.findUnique({
        where: { tokenHash },
        select: {
          id: true,
          caseId: true,
          purpose: true,
          expiresAt: true,
          consumedAt: true,
          revokedAt: true,
        },
      });
      const recoveryCase = await transaction.accountRecoveryCase.findUnique({
        where: { id: caseId },
        select: { id: true, type: true, status: true },
      });
      if (
        !tokenRecord ||
        tokenRecord.caseId !== caseId ||
        tokenRecord.purpose !== 'LOST_EMAIL_CONFIRMATION' ||
        tokenRecord.expiresAt <= now ||
        tokenRecord.consumedAt ||
        tokenRecord.revokedAt ||
        recoveryCase?.type !== 'LOST_EMAIL' ||
        !['SUBMITTED', 'UNDER_REVIEW'].includes(recoveryCase.status)
      ) {
        return false;
      }
      await transaction.recoveryToken.update({
        where: { id: tokenRecord.id },
        data: { consumedAt: now },
      });
      await transaction.accountRecoveryCase.update({
        where: { id: caseId },
        data: { proposedEmailVerifiedAt: now },
      });
      await transaction.recoveryAuditEvent.create({
        data: { caseId, eventType: 'replacement_email_confirmed', outcome: 'success' },
      });
      return true;
    });
    if (!result) throw new BadRequestException(INVALID_RECOVERY_LINK);
    return { confirmed: true, reviewRequired: true };
  }

  async getCaseStatus(caseId: string, token: string, sourceAddress: string) {
    const tokenHash = createHash('sha256').update(token).digest('hex');
    await this.consumeRateLimit('case-status-source', sourceAddress, 30, CASE_RATE_WINDOW_MS);
    await this.consumeRateLimit('case-status-token', tokenHash, 30, CASE_RATE_WINDOW_MS);
    const access = await this.prisma.recoveryToken.findFirst({
      where: {
        caseId,
        tokenHash,
        purpose: 'CASE_ACCESS',
        revokedAt: null,
        expiresAt: { gt: new Date() },
      },
      select: { id: true, userId: true },
    });
    if (!access) throw new BadRequestException(INVALID_RECOVERY_LINK);
    const recoveryCase = await this.prisma.accountRecoveryCase.findUnique({
      where: { id: caseId },
      select: {
        id: true,
        type: true,
        status: true,
        targetUserId: true,
        createdAt: true,
        decisions: {
          where: { decision: { in: ['deny', 'appeal_denied'] } },
          orderBy: { createdAt: 'desc' },
          take: 1,
          select: {
            reasonCiphertext: true,
            reasonNonce: true,
            reasonAuthTag: true,
          },
        },
      },
    });
    if (!recoveryCase || access.userId !== recoveryCase.targetUserId) {
      throw new BadRequestException(INVALID_RECOVERY_LINK);
    }
    await this.prisma.recoveryAuditEvent.create({
      data: { caseId, eventType: 'case_status_accessed', outcome: 'success' },
    });
    return {
      caseReference: recoveryCase.id,
      type: recoveryCase.type,
      status: recoveryCase.status,
      createdAt: recoveryCase.createdAt,
      denialReason: recoveryCase.status === 'DENIED' && recoveryCase.decisions[0]
        ? this.decryptDecisionDetails({
            ciphertext: recoveryCase.decisions[0].reasonCiphertext,
            nonce: recoveryCase.decisions[0].reasonNonce,
            authTag: recoveryCase.decisions[0].reasonAuthTag,
          }).reason
        : null,
      appealAvailable: recoveryCase.status === 'DENIED',
    };
  }

  async submitAppeal(caseId: string, dto: SubmitRecoveryAppealDto, sourceAddress: string) {
    const tokenHash = createHash('sha256').update(dto.token).digest('hex');
    await this.consumeRateLimit('recovery-appeal-source', sourceAddress, 10, CASE_RATE_WINDOW_MS);
    await this.consumeRateLimit('recovery-appeal-token', tokenHash, 5, CASE_RATE_WINDOW_MS);
    const encryptedStatement = this.authCrypto.encryptRecoveryPayload(dto.statement.trim());
    return this.prisma.$transaction(async (transaction) => {
      const locked = await transaction.$queryRaw<{ id: string }[]>`
        SELECT "id" FROM "AccountRecoveryCase" WHERE "id" = ${caseId} FOR UPDATE
      `;
      if (locked.length !== 1) throw new BadRequestException(INVALID_RECOVERY_LINK);
      const access = await transaction.recoveryToken.findFirst({
        where: {
          caseId,
          tokenHash,
          purpose: 'CASE_ACCESS',
          revokedAt: null,
          expiresAt: { gt: new Date() },
        },
        select: { userId: true },
      });
      const recoveryCase = await transaction.accountRecoveryCase.findUnique({
        where: { id: caseId },
        select: { id: true, status: true, targetUserId: true },
      });
      if (
        !access ||
        !recoveryCase ||
        access.userId !== recoveryCase.targetUserId ||
        recoveryCase.status !== 'DENIED'
      ) {
        throw new BadRequestException(INVALID_RECOVERY_LINK);
      }
      const existing = await transaction.accountRecoveryAppeal.findFirst({
        where: { caseId, status: 'SUBMITTED' },
        select: { id: true },
      });
      if (existing) throw new BadRequestException('An appeal is already pending.');
      await transaction.accountRecoveryAppeal.create({
        data: {
          caseId,
          submittedByUserId: recoveryCase.targetUserId,
          ciphertext: encryptedStatement.ciphertext,
          nonce: encryptedStatement.nonce,
          authTag: encryptedStatement.authTag,
        },
      });
      await transaction.accountRecoveryCase.update({
        where: { id: caseId },
        data: { status: 'APPEALED' },
      });
      await transaction.recoveryAuditEvent.create({
        data: { caseId, eventType: 'appeal_submitted', outcome: 'accepted' },
      });
      const contactEmail = await this.readContactEmail(transaction, caseId);
      if (contactEmail) {
        await this.recoveryNotifications.enqueue(transaction, {
          email: contactEmail,
          eventType: 'appeal-received',
          caseId,
        });
      }
      return { submitted: true };
    });
  }

  async listReviewQueue(status: AccountRecoveryCaseStatus | undefined, reviewerId: string) {
    const cases = await this.prisma.accountRecoveryCase.findMany({
      where: status ? { status } : { status: { not: 'CLOSED' } },
      orderBy: { createdAt: 'asc' },
      take: 100,
      select: {
        id: true,
        type: true,
        status: true,
        targetUserId: true,
        assignedReviewerId: true,
        createdAt: true,
        proposedEmailVerifiedAt: true,
        legalHold: true,
        evidence: {
          select: { id: true, evidenceType: true, createdAt: true, reviewedAt: true, reviewOutcome: true },
        },
      },
    });
    await this.prisma.recoveryAuditEvent.create({
      data: {
        actorUserId: reviewerId,
        eventType: 'review_queue_accessed',
        outcome: 'success',
      },
    });
    return cases;
  }

  async listReviewQueuePaginated(
    query: {
      status?: AccountRecoveryCaseStatus;
      limit: number;
      cursor?: string;
    },
    reviewerId: string,
  ) {
    const eligibilityWhere = query.status
      ? { status: query.status }
      : { status: { not: AccountRecoveryCaseStatus.CLOSED } };

    let cursorWhere: Prisma.AccountRecoveryCaseWhereInput = {};
    if (query.cursor) {
      let decoded: { createdAt: string; id: string };
      try {
        decoded = JSON.parse(
          Buffer.from(query.cursor, 'base64url').toString('utf8'),
        ) as { createdAt: string; id: string };
        if (
          typeof decoded.createdAt !== 'string' ||
          typeof decoded.id !== 'string' ||
          !decoded.id ||
          !Number.isFinite(Date.parse(decoded.createdAt))
        ) {
          throw new Error('Malformed cursor');
        }
      } catch {
        throw new BadRequestException('Invalid recovery queue cursor.');
      }

      const cursorRecord = await this.prisma.accountRecoveryCase.findFirst({
        where: {
          id: decoded.id,
          createdAt: new Date(decoded.createdAt),
          ...eligibilityWhere,
        },
        select: { id: true },
      });
      if (!cursorRecord) {
        throw new BadRequestException('Invalid recovery queue cursor.');
      }

      cursorWhere = {
        OR: [
          { createdAt: { gt: new Date(decoded.createdAt) } },
          {
            createdAt: new Date(decoded.createdAt),
            id: { gt: decoded.id },
          },
        ],
      };
    }

    const cases = await this.prisma.accountRecoveryCase.findMany({
      where: {
        ...eligibilityWhere,
        ...cursorWhere,
      },
      orderBy: [
        { createdAt: 'asc' },
        { id: 'asc' },
      ],
      take: query.limit + 1,
      select: {
        id: true,
        type: true,
        status: true,
        targetUserId: true,
        assignedReviewerId: true,
        createdAt: true,
        proposedEmailVerifiedAt: true,
        legalHold: true,
        evidence: {
          select: {
            id: true,
            evidenceType: true,
            createdAt: true,
            reviewedAt: true,
            reviewOutcome: true,
          },
        },
      },
    });

    const hasNextPage = cases.length > query.limit;
    const items = cases.slice(0, query.limit);
    const nextCursor = hasNextPage
      ? Buffer.from(
          JSON.stringify({
            createdAt: items[items.length - 1].createdAt.toISOString(),
            id: items[items.length - 1].id,
          }),
          'utf8',
        ).toString('base64url')
      : null;

    await this.prisma.recoveryAuditEvent.create({
      data: {
        actorUserId: reviewerId,
        eventType: 'review_queue_accessed',
        outcome: 'success',
      },
    });

    return {
      items,
      limit: query.limit,
      nextCursor,
    };
  }

  async getReviewCase(
    caseId: string,
    reviewerId: string,
    reviewerRoles: RecoveryReviewerRole[],
  ) {
    if (!reviewerRoles.some((role) => CASE_READER_ROLES.includes(role))) {
      throw new NotFoundException('Recovery case was not found.');
    }

    const recoveryCase = await this.prisma.accountRecoveryCase.findUnique({
      where: { id: caseId },
      include: {
        evidence: { orderBy: { createdAt: 'asc' } },
        appeals: { orderBy: { createdAt: 'asc' } },
        decisions: { orderBy: { createdAt: 'asc' } },
        targetUser: {
          select: {
            id: true,
            status: true,
            createdAt: true,
            profile: {
              select: { username: true, displayName: true, updatedAt: true },
            },
            authAuditEvents: {
              orderBy: { createdAt: 'desc' },
              take: 50,
              select: { eventType: true, outcome: true, reason: true, createdAt: true },
            },
            verificationAudits: {
              orderBy: { createdAt: 'desc' },
              take: 50,
              select: { eventType: true, outcome: true, reason: true, createdAt: true },
            },
          },
        },
      },
    });
    if (!recoveryCase) throw new NotFoundException('Recovery case was not found.');
    await this.prisma.recoveryAuditEvent.create({
      data: { caseId, actorUserId: reviewerId, eventType: 'case_reviewed', outcome: 'accessed' },
    });
    const caseDetails = {
      id: recoveryCase.id,
      type: recoveryCase.type,
      status: recoveryCase.status,
      targetUserId: recoveryCase.targetUserId,
      accountHistory: recoveryCase.targetUser
        ? {
            status: recoveryCase.targetUser.status,
            createdAt: recoveryCase.targetUser.createdAt,
            profile: recoveryCase.targetUser.profile,
            authenticationEvents: recoveryCase.targetUser.authAuditEvents,
            verificationEvents: recoveryCase.targetUser.verificationAudits,
          }
        : null,
      targetIdentifierHash: recoveryCase.targetIdentifierHash,
      contactEmail: this.decryptOptional({
        ciphertext: recoveryCase.contactEmailCiphertext,
        nonce: recoveryCase.contactEmailNonce,
        authTag: recoveryCase.contactEmailAuthTag,
      }),
      replacementEmail: this.decryptOptional({
        ciphertext: recoveryCase.proposedEmailCiphertext,
        nonce: recoveryCase.proposedEmailNonce,
        authTag: recoveryCase.proposedEmailAuthTag,
      }),
      proposedEmailVerifiedAt: recoveryCase.proposedEmailVerifiedAt,
      assignedReviewerId: recoveryCase.assignedReviewerId,
      decisionReviewerId: recoveryCase.decisionReviewerId,
      createdAt: recoveryCase.createdAt,
      updatedAt: recoveryCase.updatedAt,
      legalHold: recoveryCase.legalHold,
      evidence: recoveryCase.evidence.map((item) => ({
        id: item.id,
        type: item.evidenceType,
        statement: this.decrypt({
          ciphertext: item.ciphertext,
          nonce: item.nonce,
          authTag: item.authTag,
        }),
        createdAt: item.createdAt,
        reviewedAt: item.reviewedAt,
        reviewedByUserId: item.reviewedByUserId,
        reviewOutcome: item.reviewOutcome,
        reviewNote: this.decryptOptional({
          ciphertext: item.reviewNoteCiphertext,
          nonce: item.reviewNoteNonce,
          authTag: item.reviewNoteAuthTag,
        }),
      })),
      appeals: recoveryCase.appeals.map((appeal) => ({
        id: appeal.id,
        status: appeal.status,
        statement: this.decrypt({
          ciphertext: appeal.ciphertext,
          nonce: appeal.nonce,
          authTag: appeal.authTag,
        }),
        createdAt: appeal.createdAt,
        reviewerId: appeal.reviewerId,
        decidedAt: appeal.decidedAt,
      })),
      decisions: recoveryCase.decisions.map((decision) => {
        const details = this.decryptDecisionDetails({
          ciphertext: decision.reasonCiphertext,
          nonce: decision.reasonNonce,
          authTag: decision.reasonAuthTag,
        });
        return {
          id: decision.id,
          decision: decision.decision,
          reviewerUserId: decision.reviewerUserId,
          reason: details.reason,
          checks: details.checks,
          createdAt: decision.createdAt,
        };
      }),
    };

    if (reviewerRoles.includes(RecoveryReviewerRole.INVESTIGATOR)) {
      return {
        id: caseDetails.id,
        type: caseDetails.type,
        status: caseDetails.status,
        targetUserId: caseDetails.targetUserId,
        accountHistory: caseDetails.accountHistory,
        targetIdentifierHash: caseDetails.targetIdentifierHash,
        contactEmail: caseDetails.contactEmail,
        replacementEmail: caseDetails.replacementEmail,
        proposedEmailVerifiedAt: caseDetails.proposedEmailVerifiedAt,
        assignedReviewerId: caseDetails.assignedReviewerId,
        createdAt: caseDetails.createdAt,
        updatedAt: caseDetails.updatedAt,
        legalHold: caseDetails.legalHold,
        evidence: caseDetails.evidence,
      };
    }

    if (reviewerRoles.includes(RecoveryReviewerRole.EVIDENCE_REVIEWER)) {
      return {
        id: caseDetails.id,
        type: caseDetails.type,
        status: caseDetails.status,
        createdAt: caseDetails.createdAt,
        evidence: caseDetails.evidence,
      };
    }

    if (reviewerRoles.includes(RecoveryReviewerRole.DECISION_MAKER)) {
      return {
        id: caseDetails.id,
        type: caseDetails.type,
        status: caseDetails.status,
        targetUserId: caseDetails.targetUserId,
        accountHistory: caseDetails.accountHistory,
        proposedEmailVerifiedAt: caseDetails.proposedEmailVerifiedAt,
        evidence: caseDetails.evidence.map((item) => ({
          id: item.id,
          type: item.type,
          createdAt: item.createdAt,
          reviewedAt: item.reviewedAt,
          reviewedByUserId: item.reviewedByUserId,
          reviewOutcome: item.reviewOutcome,
        })),
        decisions: caseDetails.decisions,
      };
    }

    if (reviewerRoles.includes(RecoveryReviewerRole.APPEAL_REVIEWER)) {
      return {
        id: caseDetails.id,
        type: caseDetails.type,
        status: caseDetails.status,
        evidence: caseDetails.evidence.map((item) => ({
          id: item.id,
          type: item.type,
          createdAt: item.createdAt,
          reviewedAt: item.reviewedAt,
          reviewedByUserId: item.reviewedByUserId,
          reviewOutcome: item.reviewOutcome,
        })),
        appeals: caseDetails.appeals,
        decisions: caseDetails.decisions,
      };
    }

    throw new NotFoundException('Recovery case was not found.');
  }

  async assignCase(caseId: string, reviewerId: string) {
    return this.prisma.$transaction(async (transaction) => {
      const recoveryCase = await transaction.accountRecoveryCase.findUnique({
        where: { id: caseId },
        select: { status: true },
      });
      if (!recoveryCase || ['DENIED', 'RESTORED', 'CLOSED'].includes(recoveryCase.status)) {
        throw new NotFoundException('An open recovery case was not found.');
      }
      const updated = await transaction.accountRecoveryCase.update({
        where: { id: caseId },
        data: {
          assignedReviewerId: reviewerId,
          ...(recoveryCase.status === 'SUBMITTED' ? { status: 'UNDER_REVIEW' } : {}),
        },
        select: { id: true, status: true, assignedReviewerId: true },
      });
      await transaction.recoveryAuditEvent.create({
        data: {
          caseId,
          actorUserId: reviewerId,
          eventType: 'case_assigned',
          outcome: 'success',
        },
      });
      return updated;
    });
  }

  async reviewEvidence(
    caseId: string,
    evidenceId: string,
    reviewerId: string,
    dto: RecoveryEvidenceReviewDto,
  ) {
    const encryptedNote = this.authCrypto.encryptRecoveryPayload(dto.note.trim());
    return this.prisma.$transaction(async (transaction) => {
      const updated = await transaction.accountRecoveryEvidence.updateMany({
        where: { id: evidenceId, caseId },
        data: {
          reviewedAt: new Date(),
          reviewedByUserId: reviewerId,
          reviewOutcome: dto.outcome,
          reviewNoteCiphertext: encryptedNote.ciphertext,
          reviewNoteNonce: encryptedNote.nonce,
          reviewNoteAuthTag: encryptedNote.authTag,
        },
      });
      if (updated.count !== 1) throw new NotFoundException('Recovery evidence was not found.');
      await transaction.recoveryAuditEvent.create({
        data: {
          caseId,
          actorUserId: reviewerId,
          eventType: 'evidence_reviewed',
          outcome: dto.outcome,
        },
      });
      return { reviewed: true };
    });
  }

  async decideCase(
    caseId: string,
    reviewerId: string,
    dto: RecoveryReviewDecisionDto,
  ) {
    if (dto.resetMfa && dto.decision !== 'approve') {
      throw new BadRequestException('MFA factor reset can only accompany an approved case.');
    }
    const checks = [...new Set(dto.checks.map((check) => check.trim()).filter(Boolean))];
    if (checks.length < 2) {
      throw new BadRequestException('At least two distinct ownership checks must be recorded.');
    }
    const encryptedReason = this.encryptDecisionDetails(dto.reason.trim(), checks);
    const now = new Date();
    return this.prisma.$transaction(async (transaction) => {
      const locked = await transaction.$queryRaw<{ id: string }[]>`
        SELECT "id" FROM "AccountRecoveryCase" WHERE "id" = ${caseId} FOR UPDATE
      `;
      if (locked.length !== 1) throw new NotFoundException('Recovery case was not found.');
      const recoveryCase = await transaction.accountRecoveryCase.findUnique({
        where: { id: caseId },
        include: {
          evidence: {
            select: { id: true, reviewOutcome: true, reviewedAt: true, reviewedByUserId: true },
          },
          targetUser: {
            select: {
              id: true,
              email: true,
              status: true,
              mfaFactor: { select: { status: true } },
            },
          },
        },
      });
      if (
        !recoveryCase ||
        !['SUBMITTED', 'UNDER_REVIEW', 'RESTRICTED'].includes(recoveryCase.status)
      ) {
        throw new BadRequestException('This recovery case is not awaiting a decision.');
      }
      if (dto.decision === 'approve') {
        if (
          !recoveryCase.targetUser ||
          recoveryCase.targetUser.status !== 'ACTIVE' ||
          !recoveryCase.evidence.some(
            (item) =>
              item.reviewedAt &&
              item.reviewOutcome === 'supports' &&
              item.reviewedByUserId !== reviewerId,
          )
        ) {
          throw new BadRequestException(
            'Approval requires an active target account and evidence reviewed as supporting ownership.',
          );
        }
        if (dto.resetMfa && !recoveryCase.targetUser?.mfaFactor) {
          throw new BadRequestException('The recovery target does not have an MFA factor to reset.');
        }
      }
      if (
        recoveryCase.status === 'UNDER_REVIEW' &&
        (await transaction.recoveryDecisionRecord.findFirst({
          where: {
            caseId,
            decision: 'appeal_approved',
          },
          select: { id: true },
        }))
      ) {
        const previousDecision = await transaction.recoveryDecisionRecord.findFirst({
          where: { caseId, decision: 'deny' },
          orderBy: { createdAt: 'desc' },
          select: { reviewerUserId: true },
        });
        if (previousDecision?.reviewerUserId === reviewerId) {
          throw new BadRequestException('The original decision maker cannot decide after an appeal.');
        }
      }

      let replacementEmail: string | undefined;
      if (dto.decision === 'approve' && recoveryCase.type === 'LOST_EMAIL') {
        if (
          !recoveryCase.proposedEmailCiphertext ||
          !recoveryCase.proposedEmailNonce ||
          !recoveryCase.proposedEmailAuthTag ||
          !recoveryCase.proposedEmailVerifiedAt
        ) {
          throw new BadRequestException('The replacement email must be confirmed before approval.');
        }
        replacementEmail = this.decrypt({
          ciphertext: recoveryCase.proposedEmailCiphertext,
          nonce: recoveryCase.proposedEmailNonce,
          authTag: recoveryCase.proposedEmailAuthTag,
        });
        const collision = await transaction.user.findFirst({
          where: {
            email: { equals: replacementEmail, mode: 'insensitive' },
            id: { not: recoveryCase.targetUserId ?? '' },
          },
          select: { id: true },
        });
        if (collision) throw new BadRequestException('The replacement email cannot be used.');
      }

      const decision = dto.decision === 'approve' ? 'APPROVED' : 'DENIED';
      await transaction.accountRecoveryCase.update({
        where: { id: caseId },
        data: {
          status: decision,
          decisionReviewerId: reviewerId,
          ...(dto.decision === 'deny' ? { closedAt: now } : { closedAt: null }),
        },
      });
      await transaction.recoveryDecisionRecord.create({
        data: {
          caseId,
          reviewerUserId: reviewerId,
          decision: dto.decision,
          ...encryptedReason,
        },
      });
      if (dto.resetMfa) {
        await transaction.recoveryAuditEvent.create({
          data: {
            caseId,
            actorUserId: reviewerId,
            eventType: 'mfa_factor_reset_authorized',
            outcome: 'success',
            reason: 'approved_recovery_action',
          },
        });
      }

      if (dto.decision === 'approve') {
        const target = recoveryCase.targetUser!;
        await transaction.user.update({
          where: { id: target.id },
          data: {
            recoveryRestrictedAt: now,
            recoveryRestrictionReason: 'account_recovery_in_progress',
          },
        });
        await this.authSessionService.revokeUserSessionsWithinTransaction(
          transaction,
          target.id,
          'account_recovery',
          now,
        );
        await transaction.recoveryToken.updateMany({
          where: {
            userId: target.id,
            purpose: 'PASSWORD_RESET',
            consumedAt: null,
            revokedAt: null,
          },
          data: { revokedAt: now },
        });
        const reset = this.newRecoveryToken();
        const resetExpiresAt = new Date(now.getTime() + PASSWORD_RESET_TTL_MS);
        await transaction.recoveryToken.create({
          data: {
            userId: target.id,
            caseId,
            purpose: 'PASSWORD_RESET',
            tokenHash: reset.tokenHash,
            expiresAt: resetExpiresAt,
          },
        });
        await this.recoveryNotifications.enqueue(transaction, {
          email: replacementEmail ?? target.email,
          eventType: 'password-reset',
          token: reset.rawToken,
          caseId,
          expiresAt: resetExpiresAt,
        });
        if (replacementEmail && replacementEmail.toLowerCase() !== target.email.toLowerCase()) {
          await this.recoveryNotifications.enqueue(transaction, {
            email: target.email,
            eventType: 'lost-email-recovery-approved',
            caseId,
          });
        }
      } else {
        const contactEmail = await this.readContactEmail(transaction, caseId);
        if (contactEmail) {
          await this.recoveryNotifications.enqueue(transaction, {
            email: contactEmail,
            eventType: 'recovery-denied',
            caseId,
          });
        }
      }

      await transaction.recoveryAuditEvent.create({
        data: {
          caseId,
          actorUserId: reviewerId,
          eventType: dto.decision === 'approve' ? 'case_approved' : 'case_denied',
          outcome: 'success',
        },
      });
      return { caseReference: caseId, status: decision };
    }, RECOVERY_TRANSACTION_OPTIONS);
  }

  async restrictAccount(caseId: string, reviewerId: string, dto: RecoveryRestrictionDto) {
    const now = new Date();
    return this.prisma.$transaction(async (transaction) => {
      const recoveryCase = await transaction.accountRecoveryCase.findUnique({
        where: { id: caseId },
        select: {
          targetUserId: true,
          status: true,
          targetUser: { select: { email: true } },
        },
      });
      if (!recoveryCase?.targetUserId || ['CLOSED', 'DENIED', 'RESTORED'].includes(recoveryCase.status)) {
        throw new BadRequestException('This case cannot restrict an account.');
      }
      await transaction.user.update({
        where: { id: recoveryCase.targetUserId },
        data: {
          recoveryRestrictedAt: now,
          recoveryRestrictionReason: 'suspected_account_compromise',
        },
      });
      await this.authSessionService.revokeUserSessionsWithinTransaction(
        transaction,
        recoveryCase.targetUserId,
        'suspected_compromise',
        now,
      );
      await transaction.accountRecoveryCase.update({
        where: { id: caseId },
        data: {
          status: 'RESTRICTED',
          assignedReviewerId: reviewerId,
        },
      });
      await transaction.recoveryDecisionRecord.create({
        data: {
          caseId,
          reviewerUserId: reviewerId,
          decision: 'restricted',
          ...this.encryptDecisionDetails(dto.reason.trim(), ['reviewer_restriction']),
        },
      });
      await transaction.recoveryAuditEvent.create({
        data: {
          caseId,
          actorUserId: reviewerId,
          eventType: 'account_restricted',
          outcome: 'success',
          reason: 'suspicious_activity_review',
        },
      });
      if (recoveryCase.targetUser?.email) {
        await this.recoveryNotifications.enqueue(transaction, {
          email: recoveryCase.targetUser.email,
          eventType: 'account-restricted',
          caseId,
        });
      }
      return { restricted: true };
    });
  }

  async decideAppeal(
    caseId: string,
    appealId: string,
    reviewerId: string,
    dto: RecoveryReviewDecisionDto,
  ) {
    if (dto.resetMfa) {
      throw new BadRequestException('MFA factor reset must be authorized by a case decision.');
    }
    const checks = [...new Set(dto.checks.map((check) => check.trim()).filter(Boolean))];
    if (checks.length < 2) {
      throw new BadRequestException('At least two distinct review checks must be recorded.');
    }
    const encryptedReason = this.encryptDecisionDetails(dto.reason.trim(), checks);
    return this.prisma.$transaction(async (transaction) => {
      const locked = await transaction.$queryRaw<{ id: string }[]>`
        SELECT "id" FROM "AccountRecoveryCase" WHERE "id" = ${caseId} FOR UPDATE
      `;
      if (locked.length !== 1) throw new NotFoundException('An open appeal was not found.');
      const recoveryCase = await transaction.accountRecoveryCase.findUnique({
        where: { id: caseId },
        select: { status: true, decisionReviewerId: true },
      });
      const appeal = await transaction.accountRecoveryAppeal.findFirst({
        where: { id: appealId, caseId, status: 'SUBMITTED' },
        select: { id: true },
      });
      if (!recoveryCase || recoveryCase.status !== 'APPEALED' || !appeal) {
        throw new NotFoundException('An open appeal was not found.');
      }
      if (recoveryCase.decisionReviewerId === reviewerId) {
        throw new BadRequestException('The original decision maker cannot review the appeal.');
      }
      const approved = dto.decision === 'approve';
      await transaction.accountRecoveryAppeal.update({
        where: { id: appealId },
        data: {
          status: approved ? 'APPROVED' : 'DENIED',
          reviewerId,
          decidedAt: new Date(),
        },
      });
      await transaction.accountRecoveryCase.update({
        where: { id: caseId },
        data: approved
          ? {
            status: 'UNDER_REVIEW',
            decisionReviewerId: null,
            closedAt: null,
          }
          : { status: 'DENIED', closedAt: new Date() },
      });
      await transaction.recoveryDecisionRecord.create({
        data: {
          caseId,
          reviewerUserId: reviewerId,
          decision: approved ? 'appeal_approved' : 'appeal_denied',
          ...encryptedReason,
        },
      });
      await transaction.recoveryAuditEvent.create({
        data: {
          caseId,
          actorUserId: reviewerId,
          eventType: approved ? 'appeal_approved' : 'appeal_denied',
          outcome: 'success',
        },
      });
      const contactEmail = await this.readContactEmail(transaction, caseId);
      if (contactEmail) {
        await this.recoveryNotifications.enqueue(transaction, {
          email: contactEmail,
          eventType: approved ? 'appeal-approved' : 'appeal-denied',
          caseId,
        });
      }
      return { appealId, status: approved ? 'APPROVED' : 'DENIED' };
    });
  }

  async setLegalHold(caseId: string, reviewerId: string, dto: RecoveryLegalHoldDto) {
    return this.prisma.$transaction(async (transaction) => {
      const recoveryCase = await transaction.accountRecoveryCase.update({
        where: { id: caseId },
        data: { legalHold: dto.legalHold },
        select: { id: true, legalHold: true },
      });
      await transaction.recoveryDecisionRecord.create({
        data: {
          caseId,
          reviewerUserId: reviewerId,
          decision: dto.legalHold ? 'legal_hold_applied' : 'legal_hold_released',
          ...this.encryptDecisionDetails(dto.reason.trim(), []),
        },
      });
      await transaction.recoveryAuditEvent.create({
        data: {
          caseId,
          actorUserId: reviewerId,
          eventType: dto.legalHold ? 'legal_hold_applied' : 'legal_hold_released',
          outcome: 'success',
        },
      });
      return recoveryCase;
    });
  }

  private newRecoveryToken(): RecoveryTokenValue {
    const rawToken = randomBytes(32).toString('base64url');
    return {
      rawToken,
      tokenHash: createHash('sha256').update(rawToken).digest('hex'),
    };
  }

  private async consumeRateLimit(
    operation: string,
    value: string,
    maxAttempts: number,
    windowMs: number,
  ) {
    const keyHash = this.authCrypto.hashValue('recovery-rate-limit', value);
    const [rateLimit] = await this.prisma.$queryRaw<{ attempts: number }[]>`
      INSERT INTO "VerificationRateLimit"
        ("id", "operation", "keyHash", "attempts", "windowStartedAt", "updatedAt")
      VALUES (
        ${randomUUID()},
        ${operation},
        ${keyHash},
        1,
        CURRENT_TIMESTAMP,
        CURRENT_TIMESTAMP
      )
      ON CONFLICT ("operation", "keyHash")
      DO UPDATE SET
        "attempts" = CASE
          WHEN "VerificationRateLimit"."windowStartedAt" <=
            CURRENT_TIMESTAMP - (${windowMs} * INTERVAL '1 millisecond')
            THEN 1
          WHEN "VerificationRateLimit"."attempts" <= ${maxAttempts}
            THEN "VerificationRateLimit"."attempts" + 1
          ELSE "VerificationRateLimit"."attempts"
        END,
        "windowStartedAt" = CASE
          WHEN "VerificationRateLimit"."windowStartedAt" <=
            CURRENT_TIMESTAMP - (${windowMs} * INTERVAL '1 millisecond')
            THEN CURRENT_TIMESTAMP
          ELSE "VerificationRateLimit"."windowStartedAt"
        END,
        "updatedAt" = CURRENT_TIMESTAMP
      RETURNING "attempts"
    `;
    if (rateLimit.attempts > maxAttempts) {
      await this.prisma.recoveryAuditEvent.create({
        data: {
          eventType: 'security_rate_limit',
          outcome: 'blocked',
          reason: operation.slice(0, 96),
          sourceHash: keyHash,
        },
      });
      throw new HttpException('Too many recovery attempts. Try again later.', HttpStatus.TOO_MANY_REQUESTS);
    }
  }

  private encryptDecisionDetails(reason: string, checks: string[]) {
    const encrypted = this.authCrypto.encryptRecoveryPayload(JSON.stringify({ reason, checks }));
    return {
      reasonCiphertext: encrypted.ciphertext,
      reasonNonce: encrypted.nonce,
      reasonAuthTag: encrypted.authTag,
    };
  }

  private decryptDecisionDetails(value: {
    ciphertext: string;
    nonce: string;
    authTag: string;
  }) {
    const details = JSON.parse(this.decrypt(value)) as { reason: string; checks: string[] };
    if (typeof details.reason !== 'string' || !Array.isArray(details.checks)) {
      throw new Error('Stored recovery decision record is invalid.');
    }
    return details;
  }

  private decrypt(value: { ciphertext: string; nonce: string; authTag: string }) {
    return this.authCrypto.decryptRecoveryPayload({ ...value, keyVersion: 'v1' });
  }

  private decryptOptional(value: {
    ciphertext: string | null;
    nonce: string | null;
    authTag: string | null;
  }) {
    if (!value.ciphertext || !value.nonce || !value.authTag) return null;
    return this.decrypt({
      ciphertext: value.ciphertext,
      nonce: value.nonce,
      authTag: value.authTag,
    });
  }

  private async readContactEmail(
    transaction: Prisma.TransactionClient,
    caseId: string,
  ) {
    const recoveryCase = await transaction.accountRecoveryCase.findUnique({
      where: { id: caseId },
      select: {
        contactEmailCiphertext: true,
        contactEmailNonce: true,
        contactEmailAuthTag: true,
      },
    });
    return recoveryCase
      ? this.decryptOptional({
          ciphertext: recoveryCase.contactEmailCiphertext,
          nonce: recoveryCase.contactEmailNonce,
          authTag: recoveryCase.contactEmailAuthTag,
        })
      : null;
  }
}
