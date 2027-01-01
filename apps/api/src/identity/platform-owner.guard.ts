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
export class PlatformOwnerGuard implements CanActivate {
  constructor(private readonly prisma: PrismaService) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest<AuthenticatedRequest>();
    const actorUserId = request.user?.userId;
    if (!actorUserId) {
      throw new ForbiddenException('Platform owner access is required.');
    }

    const grant = await this.prisma.recoveryReviewerGrant.findFirst({
      where: {
        userId: actorUserId,
        role: RecoveryReviewerRole.PLATFORM_OWNER,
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
          eventType: 'platform_owner_authorization',
          action: 'ACCESS',
          outcome: 'failure',
          reason: 'platform_owner_grant_required',
        },
      });
      throw new ForbiddenException('Platform owner access is required.');
    }
    return true;
  }
}
