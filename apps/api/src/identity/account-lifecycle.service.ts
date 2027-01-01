import {
  ConflictException,
  Injectable,
  Logger,
  NotFoundException,
  UnauthorizedException,
} from '@nestjs/common';
import { Cron, CronExpression } from '@nestjs/schedule';
import type { AccountLegalHoldReason, Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { AuthSessionService } from './auth-session.service';
import { VerificationEmailService } from './verification-email.service';
import { verifyPassword } from './password-hasher';

const DELETION_GRACE_MS = 30 * 24 * 60 * 60 * 1000;
const LIFECYCLE_RETENTION_MS = 180 * 24 * 60 * 60 * 1000;

type LifecycleUser = {
  id: string;
  email: string;
  passwordHash: string | null;
  status: string;
  deactivatedAt: Date | null;
  deletionScheduledAt: Date | null;
};

@Injectable()
export class AccountLifecycleService {
  private readonly logger = new Logger(AccountLifecycleService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly authSessionService: AuthSessionService,
    private readonly verificationEmailService: VerificationEmailService,
  ) {}

  async deactivate(userId: string, currentPassword: string) {
    const user = await this.getCredentialUser(userId, currentPassword);
    if (user.status !== 'ACTIVE') {
      throw new ConflictException('Only an active account can be deactivated.');
    }

    const now = new Date();
    const email = await this.prisma.$transaction(async (transaction) => {
      const lockedUser = await this.lockUser(transaction, userId);
      if (
        !lockedUser ||
        lockedUser.status !== 'ACTIVE' ||
        lockedUser.passwordHash !== user.passwordHash
      ) {
        throw new UnauthorizedException('Account credentials or status have changed.');
      }

      const updated = await transaction.user.updateMany({
        where: { id: userId, status: 'ACTIVE', passwordHash: user.passwordHash },
        data: { status: 'DEACTIVATED', deactivatedAt: now },
      });
      if (updated.count !== 1) {
        throw new UnauthorizedException('Account credentials or status have changed.');
      }
      await this.authSessionService.revokeUserSessionsWithinTransaction(
        transaction,
        userId,
        'account_deactivated',
        now,
      );
      await this.writeAudit(transaction, {
        subjectUserId: userId,
        actorUserId: userId,
        eventType: 'account_deactivated',
        outcome: 'success',
      });
      return lockedUser.email;
    });

    const notificationSent = await this.sendNotice(userId, email, 'account-deactivated');
    return { deactivated: true, notificationSent };
  }

  async requestDeletion(userId: string, currentPassword: string) {
    const user = await this.getCredentialUser(userId, currentPassword);
    if (user.status !== 'ACTIVE') {
      throw new ConflictException('Only an active account can be scheduled for deletion.');
    }

    const now = new Date();
    const deletionScheduledAt = new Date(now.getTime() + DELETION_GRACE_MS);
    const email = await this.prisma.$transaction(async (transaction) => {
      const lockedUser = await this.lockUser(transaction, userId);
      if (
        !lockedUser ||
        lockedUser.status !== 'ACTIVE' ||
        lockedUser.passwordHash !== user.passwordHash
      ) {
        throw new UnauthorizedException('Account credentials or status have changed.');
      }

      const updated = await transaction.user.updateMany({
        where: { id: userId, status: 'ACTIVE', passwordHash: user.passwordHash },
        data: {
          status: 'PENDING_DELETION',
          deactivatedAt: null,
          deletionRequestedAt: now,
          deletionScheduledAt,
          deletionCancelledAt: null,
        },
      });
      if (updated.count !== 1) {
        throw new UnauthorizedException('Account credentials or status have changed.');
      }
      await this.authSessionService.revokeUserSessionsWithinTransaction(
        transaction,
        userId,
        'account_deletion_requested',
        now,
      );
      await this.writeAudit(transaction, {
        subjectUserId: userId,
        actorUserId: userId,
        eventType: 'account_deletion_requested',
        outcome: 'success',
      });
      return lockedUser.email;
    });

    const notificationSent = await this.sendNotice(
      userId,
      email,
      'account-deletion-scheduled',
      deletionScheduledAt,
    );
    return { deletionScheduled: true, deletionScheduledAt, notificationSent };
  }

  async reactivateAfterLogin(userId: string, expectedStatus: string) {
    const now = new Date();
    const result = await this.prisma.$transaction(async (transaction) => {
      const user = await this.lockUser(transaction, userId);
      if (!user || user.status !== expectedStatus) {
        throw new UnauthorizedException('Invalid credentials.');
      }
      if (
        user.status !== 'DEACTIVATED' &&
        !(
          user.status === 'PENDING_DELETION' &&
          user.deletionScheduledAt !== null &&
          user.deletionScheduledAt > now
        )
      ) {
        throw new UnauthorizedException('Invalid credentials.');
      }

      const cancelledDeletion = user.status === 'PENDING_DELETION';
      const updated = await transaction.user.updateMany({
        where: {
          id: userId,
          status: user.status as 'DEACTIVATED' | 'PENDING_DELETION',
          ...(cancelledDeletion
            ? { deletionScheduledAt: { gt: now } }
            : {}),
        },
        data: {
          status: 'ACTIVE',
          deactivatedAt: null,
          ...(cancelledDeletion
            ? { deletionScheduledAt: null, deletionCancelledAt: now }
            : {}),
        },
      });
      if (updated.count !== 1) {
        throw new UnauthorizedException('Invalid credentials.');
      }
      await this.writeAudit(transaction, {
        subjectUserId: userId,
        actorUserId: userId,
        eventType: cancelledDeletion ? 'account_deletion_cancelled' : 'account_reactivated',
        outcome: 'success',
      });
      return {
        email: user.email,
        action: cancelledDeletion ? 'deletion_cancelled' as const : 'reactivated' as const,
      };
    });

    const notificationSent = await this.sendNotice(
      userId,
      result.email,
      result.action === 'deletion_cancelled'
        ? 'account-deletion-cancelled'
        : 'account-reactivated',
    );
    return { action: result.action, notificationSent };
  }

  async applyLegalHold(
    userId: string,
    reviewerId: string,
    reason: AccountLegalHoldReason,
  ) {
    return this.prisma.$transaction(async (transaction) => {
      const user = await this.lockUser(transaction, userId);
      if (!user) throw new NotFoundException('Account was not found.');
      const existing = await transaction.accountLegalHold.findFirst({
        where: { userId, releasedAt: null },
        select: { id: true },
      });
      if (existing) throw new ConflictException('An active legal hold already exists.');

      const hold = await transaction.accountLegalHold.create({
        data: { userId, reason, appliedByUserId: reviewerId },
        select: { id: true, userId: true, reason: true, createdAt: true },
      });
      await this.writeAudit(transaction, {
        subjectUserId: userId,
        actorUserId: reviewerId,
        eventType: 'account_legal_hold_applied',
        outcome: 'success',
        reason,
      });
      return hold;
    });
  }

  async releaseLegalHold(
    userId: string,
    reviewerId: string,
    reason: AccountLegalHoldReason,
  ) {
    return this.prisma.$transaction(async (transaction) => {
      const user = await this.lockUser(transaction, userId);
      if (!user) throw new NotFoundException('Account was not found.');
      const hold = await transaction.accountLegalHold.findFirst({
        where: { userId, releasedAt: null },
        select: { id: true },
      });
      if (!hold) throw new NotFoundException('An active legal hold was not found.');

      const now = new Date();
      const released = await transaction.accountLegalHold.update({
        where: { id: hold.id },
        data: { releasedAt: now, releasedByUserId: reviewerId },
        select: { id: true, releasedAt: true },
      });
      await this.writeAudit(transaction, {
        subjectUserId: userId,
        actorUserId: reviewerId,
        eventType: 'account_legal_hold_released',
        outcome: 'success',
        reason,
      });
      return released;
    });
  }

  @Cron(CronExpression.EVERY_DAY_AT_2AM)
  async processScheduledDeletions() {
    if (process.env.NODE_ENV === 'test' || process.env.APP_ENV === 'test') return;

    const now = new Date();
    const dueAccounts = await this.prisma.user.findMany({
      where: {
        status: 'PENDING_DELETION',
        deletionScheduledAt: { lte: now },
        accountLegalHolds: { none: { releasedAt: null } },
      },
      orderBy: { deletionScheduledAt: 'asc' },
      take: 100,
      select: { id: true, email: true, deletionScheduledAt: true },
    });

    for (const account of dueAccounts) {
      const notificationSent = await this.sendNotice(
        account.id,
        account.email,
        'account-deletion-completed',
        account.deletionScheduledAt ?? undefined,
      );
      if (!notificationSent) {
        this.logger.error(
          'Account deletion completion notice was not delivered; proceeding to honor the deletion deadline.',
        );
      }
      await this.finalizeDeletion(account.id, now);
    }
  }

  @Cron(CronExpression.EVERY_DAY_AT_3AM)
  async purgeExpiredLifecycleRecords() {
    if (process.env.NODE_ENV === 'test' || process.env.APP_ENV === 'test') return;

    const cutoff = new Date(Date.now() - LIFECYCLE_RETENTION_MS);
    const [events, releasedHolds] = await this.prisma.$transaction([
      this.prisma.accountLifecycleAuditEvent.deleteMany({
        where: { createdAt: { lt: cutoff } },
      }),
      this.prisma.accountLegalHold.deleteMany({
        where: { releasedAt: { lt: cutoff } },
      }),
    ]);
    this.logger.log(
      `Account lifecycle retention removed ${events.count} audit events and ${releasedHolds.count} released holds.`,
    );
  }

  private async finalizeDeletion(userId: string, now: Date) {
    await this.prisma.$transaction(async (transaction) => {
      const user = await this.lockUser(transaction, userId);
      if (
        !user ||
        user.status !== 'PENDING_DELETION' ||
        !user.deletionScheduledAt ||
        user.deletionScheduledAt > now
      ) {
        return;
      }
      const legalHold = await transaction.accountLegalHold.findFirst({
        where: { userId, releasedAt: null },
        select: { id: true },
      });
      if (legalHold) return;

      await transaction.passwordRecoveryRequest.deleteMany({ where: { userId } });
      await transaction.accountRecoveryCase.deleteMany({
        where: { targetUserId: userId, legalHold: false },
      });
      await transaction.accountLegalHold.deleteMany({
        where: { userId, releasedAt: { not: null } },
      });
      await transaction.mfaLoginChallenge.deleteMany({ where: { userId } });
      await transaction.mfaBackupCode.deleteMany({ where: { userId } });
      await transaction.mfaFactor.deleteMany({ where: { userId } });
      await transaction.stepUpAssertionUse.deleteMany({ where: { userId } });
      await this.writeAudit(transaction, {
        subjectUserId: userId,
        actorUserId: userId,
        eventType: 'account_deletion_completed',
        outcome: 'success',
      });
      await transaction.user.delete({ where: { id: userId } });
    });
  }

  private async getCredentialUser(userId: string, currentPassword: string) {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: {
        id: true,
        email: true,
        passwordHash: true,
        status: true,
        deactivatedAt: true,
        deletionScheduledAt: true,
      },
    });
    if (
      !user?.passwordHash ||
      !(await verifyPassword(currentPassword, user.passwordHash))
    ) {
      throw new UnauthorizedException('Invalid credentials.');
    }
    return user as LifecycleUser;
  }

  private lockUser(transaction: Prisma.TransactionClient, userId: string) {
    return transaction.$queryRaw<LifecycleUser[]>`
      SELECT "id", "email", "passwordHash", "status", "deactivatedAt", "deletionScheduledAt"
      FROM "User"
      WHERE "id" = ${userId}
      FOR UPDATE
    `.then(([user]) => user ?? null);
  }

  private async sendNotice(
    userId: string,
    email: string,
    eventType: string,
    deletionScheduledAt?: Date,
  ) {
    const results = await Promise.allSettled([
      this.verificationEmailService.sendAccountLifecycleNotice(
        email,
        eventType,
        deletionScheduledAt,
      ),
    ]);
    const result = results[0];
    const delivered = result.status === 'fulfilled' && result.value;
    if (!delivered) {
      this.logger.warn(`Account lifecycle notice ${eventType} was not delivered.`);
    }
    await this.prisma.accountLifecycleAuditEvent.create({
      data: {
        subjectUserId: userId,
        actorUserId: userId,
        eventType: 'lifecycle_notice',
        outcome: delivered ? 'success' : 'failure',
        reason: eventType,
      },
    });
    return delivered;
  }

  private writeAudit(
    transaction: Prisma.TransactionClient,
    input: {
      subjectUserId: string;
      actorUserId: string;
      eventType: string;
      outcome: string;
      reason?: string;
    },
  ) {
    return transaction.accountLifecycleAuditEvent.create({ data: input });
  }
}
