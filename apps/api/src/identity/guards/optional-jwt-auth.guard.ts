import {
  CanActivate,
  ExecutionContext,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { PrismaService } from '../../prisma/prisma.service';
import type { AuthenticatedRequest, JwtPayload } from './jwt-auth.guard';

@Injectable()
export class OptionalJwtAuthGuard implements CanActivate {
  constructor(
    private readonly jwtService: JwtService,
    private readonly prisma: PrismaService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest<AuthenticatedRequest>();
    const authorization = request.headers.authorization;
    const token = authorization?.match(/^Bearer\s+(.+)$/i)?.[1];

    if (!authorization) return true;
    if (!token) {
      throw new UnauthorizedException('Invalid authorization header');
    }

    try {
      request.user = await this.jwtService.verifyAsync<JwtPayload>(token);
    } catch {
      throw new UnauthorizedException('Invalid or expired token');
    }

    if (!request.user.userId || !request.user.sid) {
      throw new UnauthorizedException('Invalid or expired token');
    }
    const now = new Date();
    const session = await this.prisma.authSession.findFirst({
      where: {
        id: request.user.sid,
        userId: request.user.userId,
        revokedAt: null,
        idleExpiresAt: { gt: now },
        absoluteExpiresAt: { gt: now },
        user: { status: 'ACTIVE', emailVerifiedAt: { not: null } },
      },
      select: { id: true },
    });
    if (!session) {
      throw new UnauthorizedException('Invalid or expired session');
    }

    return true;
  }
}
