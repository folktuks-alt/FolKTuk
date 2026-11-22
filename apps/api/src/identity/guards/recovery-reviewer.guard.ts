import {
  CanActivate,
  createParamDecorator,
  ExecutionContext,
  ForbiddenException,
  Injectable,
  SetMetadata,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { RecoveryReviewerRole } from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.service';
import { AuthenticatedRequest } from './jwt-auth.guard';

const RECOVERY_REVIEWER_ROLES = 'recoveryReviewerRoles';

export const RecoveryRoles = (...roles: RecoveryReviewerRole[]) =>
  SetMetadata(RECOVERY_REVIEWER_ROLES, roles);

export const RecoveryReviewer = createParamDecorator(
  (_data: unknown, context: ExecutionContext) =>
    context.switchToHttp().getRequest<AuthenticatedRequest>().user,
);

export const RecoveryReviewerRoles = createParamDecorator(
  (_data: unknown, context: ExecutionContext) =>
    (context.switchToHttp().getRequest<
      AuthenticatedRequest & { recoveryReviewerRoles?: RecoveryReviewerRole[] }
    >()).recoveryReviewerRoles ?? [],
);

@Injectable()
export class RecoveryReviewerGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly prisma: PrismaService,
  ) {}

  async canActivate(context: ExecutionContext) {
    const roles = this.reflector.getAllAndOverride<RecoveryReviewerRole[]>(
      RECOVERY_REVIEWER_ROLES,
      [context.getHandler(), context.getClass()],
    );
    const request = context.switchToHttp().getRequest<
      AuthenticatedRequest & { recoveryReviewerRoles?: RecoveryReviewerRole[] }
    >();
    if (!roles?.length || !request.user?.userId) {
      throw new ForbiddenException('Recovery reviewer access is required.');
    }

    const grants = await this.prisma.recoveryReviewerGrant.findMany({
      where: {
        userId: request.user.userId,
        role: { in: roles },
        revokedAt: null,
      },
      select: { role: true },
    });
    if (grants.length === 0) {
      throw new ForbiddenException('Recovery reviewer access is required.');
    }

    request.recoveryReviewerRoles = grants.map(({ role }) => role);
    return true;
  }
}
