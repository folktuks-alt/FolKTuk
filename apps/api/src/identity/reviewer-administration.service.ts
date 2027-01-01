import {
  BadRequestException,
  ConflictException,
  InternalServerErrorException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  Prisma,
  RecoveryReviewerRole,
  ReviewerAdministratorChangeAction,
  ReviewerAdministratorChangeStatus,
} from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';

const ADMIN_CHANGE_TTL_MS = 24 * 60 * 60 * 1000;
const ORDINARY_REVIEWER_ROLES = new Set<RecoveryReviewerRole>([
  RecoveryReviewerRole.INVESTIGATOR,
  RecoveryReviewerRole.DECISION_MAKER,
  RecoveryReviewerRole.EVIDENCE_REVIEWER,
  RecoveryReviewerRole.APPEAL_REVIEWER,
  RecoveryReviewerRole.LEGAL_PRIVACY_OFFICER,
]);
const ORDINARY_REVIEWER_ROLE_VALUES = new Set([
  'INVESTIGATOR',
  'DECISION_MAKER',
  'EVIDENCE_REVIEWER',
  'APPEAL_REVIEWER',
  'LEGAL_PRIVACY_OFFICER',
]);

class ExpiredAdministratorChangeError extends BadRequestException {}

@Injectable()
export class ReviewerAdministrationService {
  constructor(private readonly prisma: PrismaService) {}

  async listOrdinaryGrants(
    actorUserId: string,
    query: {
      status: 'ACTIVE' | 'REVOKED' | 'ALL';
      role?: string;
      limit: number;
      cursor?: string;
    },
  ) {
    const statusWhere =
      query.status === 'ACTIVE'
        ? { revokedAt: null }
        : query.status === 'REVOKED'
          ? { revokedAt: { not: null } }
          : {};
    const roleWhere =
      query.role && ORDINARY_REVIEWER_ROLE_VALUES.has(query.role)
        ? { role: query.role as RecoveryReviewerRole }
        : { role: { in: Array.from(ORDINARY_REVIEWER_ROLES) } };

    try {
      const grants = await this.prisma.recoveryReviewerGrant.findMany({
        where: {
          ...statusWhere,
          ...roleWhere,
        },
        orderBy: [
          { grantedAt: 'desc' },
          { id: 'desc' },
        ],
        ...(query.cursor
          ? { cursor: { id: query.cursor }, skip: 1 }
          : {}),
        take: query.limit + 1,
        select: {
          id: true,
          userId: true,
          role: true,
          grantedById: true,
          grantedAt: true,
          revokedById: true,
          revokedAt: true,
        },
      });

      const hasNextPage = grants.length > query.limit;
      const items = grants.slice(0, query.limit).map((grant) => ({
        id: grant.id,
        recipientUserId: grant.userId,
        role: grant.role,
        status: grant.revokedAt ? 'REVOKED' : 'ACTIVE',
        grantedById: grant.grantedById,
        grantedAt: grant.grantedAt,
        revokedById: grant.revokedById,
        revokedAt: grant.revokedAt,
      }));
      const nextCursor = hasNextPage ? items[items.length - 1].id : null;

      try {
        await this.prisma.recoveryAuditEvent.create({
          data: {
            actorUserId,
            eventType: 'reviewer_grant_directory_read',
            action: 'LIST',
            outcome: 'success',
            reason: `status=${query.status};role=${query.role ?? 'ALL'}`,
          },
        });
      } catch (auditError) {
        throw new InternalServerErrorException(
          'Reviewer grant directory read audit could not be persisted.',
          { cause: auditError },
        );
      }

      return { items, nextCursor };
    } catch (error) {
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        (error.code === 'P2025' || error.code === 'P2023')
      ) {
        throw new BadRequestException('Invalid reviewer grant cursor.');
      }
      if (error instanceof InternalServerErrorException) {
        throw error;
      }
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code !== 'P2002'
      ) {
        throw error;
      }
      throw error;
    }
  }

  async listAdministratorChangeRequests(
    actorUserId: string,
    query: {
      status: 'PENDING' | 'APPROVED' | 'EXPIRED' | 'CANCELLED';
      action?: 'GRANT' | 'REVOKE';
      limit: number;
      cursor?: string;
    },
  ) {
    try {
      const requests = await this.prisma.reviewerAdministratorChangeRequest.findMany({
        where: {
          status: query.status as ReviewerAdministratorChangeStatus,
          ...(query.action
            ? { action: query.action as ReviewerAdministratorChangeAction }
            : {}),
        },
        orderBy: [
          { createdAt: 'desc' },
          { id: 'desc' },
        ],
        ...(query.cursor
          ? { cursor: { id: query.cursor }, skip: 1 }
          : {}),
        take: query.limit + 1,
        select: {
          id: true,
          recipientUserId: true,
          requesterUserId: true,
          approverUserId: true,
          action: true,
          status: true,
          reason: true,
          createdAt: true,
          expiresAt: true,
          resolvedAt: true,
        },
      });

      const hasNextPage = requests.length > query.limit;
      const items = requests.slice(0, query.limit);
      const nextCursor = hasNextPage ? items[items.length - 1].id : null;

      try {
        await this.prisma.recoveryAuditEvent.create({
          data: {
            actorUserId,
            eventType: 'reviewer_administrator_change_directory_read',
            action: 'LIST',
            outcome: 'success',
            reason: `status=${query.status};action=${query.action ?? 'ALL'}`,
          },
        });
      } catch (auditError) {
        throw new InternalServerErrorException(
          'Reviewer administrator change-request read audit could not be persisted.',
          { cause: auditError },
        );
      }

      return { items, nextCursor };
    } catch (error) {
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        (error.code === 'P2025' || error.code === 'P2023')
      ) {
        throw new BadRequestException(
          'Invalid reviewer administrator change-request cursor.',
        );
      }
      throw error;
    }
  }

  async grantOrdinaryRole(
    actorUserId: string,
    recipientUserId: string,
    role: RecoveryReviewerRole,
    reason: string,
  ) {
    try {
      this.assertOrdinaryRole(role);
      await this.assertActiveRecipient(recipientUserId);
      if (recipientUserId === actorUserId) {
        throw new BadRequestException('A reviewer administrator cannot grant a role to themselves.');
      }

      const existing = await this.prisma.recoveryReviewerGrant.findFirst({
        where: { userId: recipientUserId, role, revokedAt: null },
        select: { id: true },
      });
      if (existing) {
        throw new ConflictException('The recipient already has this active reviewer role.');
      }

      const revokedGrant = await this.prisma.recoveryReviewerGrant.findFirst({
        where: { userId: recipientUserId, role, revokedAt: { not: null } },
        select: { id: true },
      });

      await this.prisma.$transaction(async (transaction) => {
        if (revokedGrant) {
          await transaction.recoveryReviewerGrant.update({
            where: { id: revokedGrant.id },
            data: {
              revokedAt: null,
              revokedById: null,
              revokedReason: null,
              grantedById: actorUserId,
              grantedAt: new Date(),
            },
          });
        } else {
          await transaction.recoveryReviewerGrant.create({
            data: {
              userId: recipientUserId,
              role,
              grantedById: actorUserId,
            },
          });
        }
        await transaction.recoveryAuditEvent.create({
          data: {
            actorUserId,
            recipientUserId,
            role,
            action: 'GRANT',
            eventType: 'reviewer_role_granted',
            outcome: 'success',
            reason,
          },
        });
      }, { maxWait: 10_000, timeout: 20_000 });

      return { granted: true, recipientUserId, role };
    } catch (error) {
      await this.recordFailure(actorUserId, recipientUserId, role, 'GRANT', reason, error);
      throw error;
    }
  }

  async revokeOrdinaryRole(
    actorUserId: string,
    recipientUserId: string,
    role: RecoveryReviewerRole,
    reason: string,
  ) {
    try {
      this.assertOrdinaryRole(role);
      if (recipientUserId === actorUserId) {
        throw new BadRequestException('A reviewer administrator cannot revoke a role from themselves.');
      }

      const existing = await this.prisma.recoveryReviewerGrant.findFirst({
        where: { userId: recipientUserId, role, revokedAt: null },
        select: { id: true },
      });
      if (!existing) {
        throw new NotFoundException('The recipient does not have this active reviewer role.');
      }

      await this.prisma.$transaction(async (transaction) => {
        await transaction.recoveryReviewerGrant.update({
          where: { id: existing.id },
          data: {
            revokedAt: new Date(),
            revokedById: actorUserId,
            revokedReason: reason,
          },
        });
        await transaction.recoveryAuditEvent.create({
          data: {
            actorUserId,
            recipientUserId,
            role,
            action: 'REVOKE',
            eventType: 'reviewer_role_revoked',
            outcome: 'success',
            reason,
          },
        });
      }, { maxWait: 10_000, timeout: 20_000 });

      return { revoked: true, recipientUserId, role };
    } catch (error) {
      await this.recordFailure(actorUserId, recipientUserId, role, 'REVOKE', reason, error);
      throw error;
    }
  }

  async requestAdministratorChange(
    actorUserId: string,
    recipientUserId: string,
    action: ReviewerAdministratorChangeAction,
    reason: string,
  ) {
    try {
      if (recipientUserId === actorUserId) {
        throw new BadRequestException('Self-grant and self-revocation are prohibited.');
      }
      if (action === ReviewerAdministratorChangeAction.GRANT) {
        await this.assertActiveRecipient(recipientUserId);
      }

      const activeGrant = await this.prisma.recoveryReviewerGrant.findFirst({
        where: {
          userId: recipientUserId,
          role: RecoveryReviewerRole.REVIEWER_ADMINISTRATOR,
          revokedAt: null,
        },
        select: { id: true },
      });
      if (action === ReviewerAdministratorChangeAction.GRANT && activeGrant) {
        throw new ConflictException('The recipient is already a reviewer administrator.');
      }
      if (action === ReviewerAdministratorChangeAction.REVOKE && !activeGrant) {
        throw new NotFoundException('The recipient is not an active reviewer administrator.');
      }

      const change = await this.prisma.$transaction(async (transaction) => {
        const now = new Date();
        const expiredRequests = await transaction.reviewerAdministratorChangeRequest.findMany({
          where: {
            recipientUserId,
            action,
            status: ReviewerAdministratorChangeStatus.PENDING,
            expiresAt: { lte: now },
          },
          select: { id: true, recipientUserId: true, action: true },
        });
        if (expiredRequests.length > 0) {
          const transition = await transaction.reviewerAdministratorChangeRequest.updateMany({
            where: {
              id: { in: expiredRequests.map((request) => request.id) },
              status: ReviewerAdministratorChangeStatus.PENDING,
              expiresAt: { lte: now },
            },
            data: {
              status: ReviewerAdministratorChangeStatus.EXPIRED,
              resolvedAt: now,
            },
          });
          if (transition.count !== expiredRequests.length) {
            throw new ConflictException(
              'Expired administrator change requests changed concurrently.',
            );
          }
          for (const expiredRequest of expiredRequests) {
            await transaction.recoveryAuditEvent.create({
              data: {
                actorUserId: null,
                recipientUserId: expiredRequest.recipientUserId,
                role: RecoveryReviewerRole.REVIEWER_ADMINISTRATOR,
                action: expiredRequest.action,
                eventType: 'reviewer_administrator_change_expired',
                outcome: 'success',
                reason: 'request_expired',
              },
            });
          }
        }

        const existingPending = await transaction.reviewerAdministratorChangeRequest.findFirst({
          where: {
            recipientUserId,
            action,
            status: ReviewerAdministratorChangeStatus.PENDING,
          },
          select: { id: true },
        });
        if (existingPending) {
          throw new ConflictException('A pending administrator change already exists.');
        }

        const created = await transaction.reviewerAdministratorChangeRequest.create({
          data: {
            recipientUserId,
            requesterUserId: actorUserId,
            action,
            reason,
            expiresAt: new Date(now.getTime() + ADMIN_CHANGE_TTL_MS),
          },
        });
        await transaction.recoveryAuditEvent.create({
          data: {
            actorUserId,
            recipientUserId,
            role: RecoveryReviewerRole.REVIEWER_ADMINISTRATOR,
            action,
            eventType: 'reviewer_administrator_change_requested',
            outcome: 'success',
            reason,
          },
        });
        return created;
      }, {
        isolationLevel: Prisma.TransactionIsolationLevel.Serializable,
        maxWait: 10_000,
        timeout: 20_000,
      });

      return { requestId: change.id, status: change.status, expiresAt: change.expiresAt };
    } catch (error) {
      const operationError = this.isUniqueConstraintError(error)
        ? new ConflictException('A pending administrator change already exists.')
        : error;
      await this.recordFailure(
        actorUserId,
        recipientUserId,
        RecoveryReviewerRole.REVIEWER_ADMINISTRATOR,
        action,
        reason,
        operationError,
      );
      throw operationError;
    }
  }

  async approveAdministratorChange(
    approverUserId: string,
    changeId: string,
  ) {
    let failureContext:
      | {
          recipientUserId: string;
          action: ReviewerAdministratorChangeAction;
          reason: string;
        }
      | undefined;
    try {
      const change = await this.prisma.reviewerAdministratorChangeRequest.findUnique({
        where: { id: changeId },
      });
      if (!change) throw new NotFoundException('Administrator change request was not found.');
      failureContext = {
        recipientUserId: change.recipientUserId,
        action: change.action,
        reason: change.reason,
      };
      if (change.status !== ReviewerAdministratorChangeStatus.PENDING) {
        throw new ConflictException('Administrator change request is no longer pending.');
      }
      if (approverUserId === change.requesterUserId) {
        throw new BadRequestException('The requester cannot approve their own administrator change.');
      }
      if (approverUserId === change.recipientUserId) {
        throw new BadRequestException('The recipient cannot approve their own administrator change.');
      }

      await this.prisma.$transaction(async (transaction) => {
        const liveChange = await transaction.reviewerAdministratorChangeRequest.findUnique({
          where: { id: changeId },
          select: {
            recipientUserId: true,
            requesterUserId: true,
            action: true,
            reason: true,
            status: true,
            expiresAt: true,
          },
        });
        if (
          !liveChange ||
          liveChange.status !== ReviewerAdministratorChangeStatus.PENDING
        ) {
          throw new ConflictException('Administrator change request is no longer pending.');
        }
        if (liveChange.expiresAt <= new Date()) {
          throw new ExpiredAdministratorChangeError(
            'Administrator change request has expired.',
          );
        }
        if (
          approverUserId === liveChange.requesterUserId ||
          approverUserId === liveChange.recipientUserId
        ) {
          throw new BadRequestException(
            'The approver must be distinct from the requester and recipient.',
          );
        }
        const requesterAdmin = await transaction.recoveryReviewerGrant.findFirst({
          where: {
            userId: liveChange.requesterUserId,
            role: RecoveryReviewerRole.REVIEWER_ADMINISTRATOR,
            revokedAt: null,
            user: {
              status: 'ACTIVE',
              emailVerifiedAt: { not: null },
              recoveryRestrictedAt: null,
            },
          },
          select: { id: true },
        });
        if (!requesterAdmin) {
          throw new ConflictException('The requester is no longer an eligible reviewer administrator.');
        }
        const approverAdmin = await transaction.recoveryReviewerGrant.findFirst({
          where: {
            userId: approverUserId,
            role: RecoveryReviewerRole.REVIEWER_ADMINISTRATOR,
            revokedAt: null,
            user: {
              status: 'ACTIVE',
              emailVerifiedAt: { not: null },
              recoveryRestrictedAt: null,
            },
          },
          select: { id: true },
        });
        if (!approverAdmin) {
          throw new ConflictException('The approver is not an eligible reviewer administrator.');
        }

        if (liveChange.action === ReviewerAdministratorChangeAction.GRANT) {
          const recipient = await transaction.user.findFirst({
            where: {
              id: liveChange.recipientUserId,
              status: 'ACTIVE',
              emailVerifiedAt: { not: null },
              recoveryRestrictedAt: null,
            },
            select: { id: true },
          });
          if (!recipient) {
            throw new BadRequestException('The recipient is not an eligible active account.');
          }
          const existing = await transaction.recoveryReviewerGrant.findFirst({
            where: {
              userId: liveChange.recipientUserId,
              role: RecoveryReviewerRole.REVIEWER_ADMINISTRATOR,
              revokedAt: null,
            },
            select: { id: true },
          });
          if (existing) {
            throw new ConflictException('The recipient is already a reviewer administrator.');
          }
          await transaction.recoveryReviewerGrant.create({
            data: {
              userId: liveChange.recipientUserId,
              role: RecoveryReviewerRole.REVIEWER_ADMINISTRATOR,
              grantedById: liveChange.requesterUserId,
            },
          });
        } else {
          const activeGrant = await transaction.recoveryReviewerGrant.findFirst({
            where: {
              userId: liveChange.recipientUserId,
              role: RecoveryReviewerRole.REVIEWER_ADMINISTRATOR,
              revokedAt: null,
            },
            select: { id: true },
          });
          if (!activeGrant) {
            throw new NotFoundException('The recipient is not an active reviewer administrator.');
          }
          const activeAdministratorCount = await transaction.recoveryReviewerGrant.count({
            where: {
              role: RecoveryReviewerRole.REVIEWER_ADMINISTRATOR,
              revokedAt: null,
              user: {
                status: 'ACTIVE',
                emailVerifiedAt: { not: null },
                recoveryRestrictedAt: null,
              },
            },
          });
          if (activeAdministratorCount <= 1) {
            throw new ConflictException('The last active reviewer administrator cannot be removed.');
          }
          await transaction.recoveryReviewerGrant.update({
            where: { id: activeGrant.id },
            data: {
              revokedAt: new Date(),
              revokedById: approverUserId,
              revokedReason: liveChange.reason,
            },
          });
        }

        await transaction.reviewerAdministratorChangeRequest.update({
          where: { id: changeId },
          data: {
            status: ReviewerAdministratorChangeStatus.APPROVED,
            approverUserId,
            resolvedAt: new Date(),
          },
        });
        await transaction.recoveryAuditEvent.create({
          data: {
            actorUserId: approverUserId,
            recipientUserId: liveChange.recipientUserId,
            role: RecoveryReviewerRole.REVIEWER_ADMINISTRATOR,
            action: liveChange.action,
            eventType: 'reviewer_administrator_change_approved',
            outcome: 'success',
            reason: liveChange.reason,
          },
        });
      }, {
        isolationLevel: Prisma.TransactionIsolationLevel.Serializable,
        maxWait: 10_000,
        timeout: 20_000,
      });

      return {
        approved: true,
        recipientUserId: change.recipientUserId,
        action: change.action,
      };
    } catch (error) {
      if (error instanceof ExpiredAdministratorChangeError && failureContext) {
        await this.recordExpiredApprovalFailure(
          approverUserId,
          changeId,
          failureContext,
        );
        throw new BadRequestException('Administrator change request has expired.');
      }
      await this.recordFailure(
        approverUserId,
        failureContext?.recipientUserId,
        RecoveryReviewerRole.REVIEWER_ADMINISTRATOR,
        failureContext?.action ?? 'APPROVE',
        failureContext?.reason ?? 'reviewer administrator change approval',
        error,
      );
      throw error;
    }
  }

  private assertOrdinaryRole(role: RecoveryReviewerRole) {
    if (!ORDINARY_REVIEWER_ROLES.has(role)) {
      throw new BadRequestException('Only ordinary recovery reviewer roles can be managed directly.');
    }
  }

  private async assertActiveRecipient(recipientUserId: string) {
    const recipient = await this.prisma.user.findFirst({
      where: {
        id: recipientUserId,
        status: 'ACTIVE',
        emailVerifiedAt: { not: null },
        recoveryRestrictedAt: null,
      },
      select: { id: true },
    });
    if (!recipient) {
      throw new NotFoundException('The recipient is not an eligible active account.');
    }
  }

  private async recordFailure(
    actorUserId: string,
    recipientUserId: string | undefined,
    role: RecoveryReviewerRole | string,
    action: string,
    reason: string,
    error: unknown,
  ) {
    const errorReason = error instanceof Error
      ? error.constructor.name === 'ConflictException'
        ? 'conflict'
        : error.constructor.name === 'NotFoundException'
          ? 'not_found'
          : error.constructor.name === 'BadRequestException'
            ? 'invalid_request'
            : 'operation_failed'
      : 'operation_failed';
    const context = reason.trim().slice(0, 72);
    const auditReason = context
      ? `${errorReason}:${context}`
      : errorReason;

    try {
      await this.prisma.recoveryAuditEvent.create({
        data: {
          actorUserId,
          recipientUserId,
          role,
          action,
          eventType: 'reviewer_privilege_management',
          outcome: 'failure',
          reason: auditReason.slice(0, 96),
        },
      });
    } catch (auditError) {
      throw new InternalServerErrorException(
        'Reviewer privilege management failed and its failure audit could not be persisted.',
        { cause: { operationError: error, auditError } },
      );
    }
  }

  private async recordExpiredApprovalFailure(
    actorUserId: string,
    changeId: string,
    change: {
      recipientUserId: string;
      action: ReviewerAdministratorChangeAction;
    },
  ) {
    const operationError = new BadRequestException(
      'Administrator change request has expired.',
    );
    try {
      await this.prisma.$transaction(async (transaction) => {
        const now = new Date();
        const transition = await transaction.reviewerAdministratorChangeRequest.updateMany({
          where: {
            id: changeId,
            status: ReviewerAdministratorChangeStatus.PENDING,
            expiresAt: { lte: now },
          },
          data: {
            status: ReviewerAdministratorChangeStatus.EXPIRED,
            resolvedAt: now,
          },
        });
        const currentRequest = transition.count === 1
          ? null
          : await transaction.reviewerAdministratorChangeRequest.findUnique({
              where: { id: changeId },
              select: { status: true },
            });
        const auditReason = transition.count === 1 ||
          currentRequest?.status === ReviewerAdministratorChangeStatus.EXPIRED
          ? 'expired_request'
          : currentRequest?.status === ReviewerAdministratorChangeStatus.PENDING
            ? 'expiration_transition_not_applied'
            : 'request_no_longer_pending';
        await transaction.recoveryAuditEvent.create({
          data: {
            actorUserId,
            recipientUserId: change.recipientUserId,
            role: RecoveryReviewerRole.REVIEWER_ADMINISTRATOR,
            action: change.action,
            eventType: 'reviewer_administrator_change_approval',
            outcome: 'failure',
            reason: auditReason,
          },
        });
      }, {
        isolationLevel: Prisma.TransactionIsolationLevel.Serializable,
        maxWait: 10_000,
        timeout: 20_000,
      });
    } catch (auditError) {
      throw new InternalServerErrorException(
        'Expired reviewer administrator approval could not be safely recorded.',
        { cause: { operationError, auditError } },
      );
    }
  }

  private isUniqueConstraintError(error: unknown): boolean {
    return typeof error === 'object' &&
      error !== null &&
      'code' in error &&
      error.code === 'P2002';
  }
}
