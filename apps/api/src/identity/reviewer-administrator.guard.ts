import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
} from '@nestjs/common';
import { RecoveryReviewerRole } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { AuthenticatedRequest } from './guards/jwt-auth.guard';

@Injectable()
export class ReviewerAdministratorGuard implements CanActivate {
  constructor(private readonly prisma: PrismaService) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest<AuthenticatedRequest>();
    const actorUserId = request.user?.userId;
    if (!actorUserId) {
      throw new ForbiddenException('Reviewer administrator access is required.');
    }

    const grant = await this.prisma.recoveryReviewerGrant.findFirst({
      where: {
        userId: actorUserId,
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
    if (!grant) {
      await this.prisma.recoveryAuditEvent.create({
        data: {
          actorUserId,
          eventType: 'reviewer_administrator_authorization',
          action: 'ACCESS',
          outcome: 'failure',
          reason: 'administrator_grant_required',
        },
      });
      throw new ForbiddenException('Reviewer administrator access is required.');
    }
    return true;
  }
}
