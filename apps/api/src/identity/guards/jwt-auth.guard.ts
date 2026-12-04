import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { PrismaService } from '../../prisma/prisma.service';
import { REQUIRED_POLICIES } from '../identity.service';

export interface AuthenticatedRequest {
  headers: {
    authorization?: string;
  };
  url: string;
  user: JwtPayload;
}

export interface JwtPayload {
  userId: string;
  email: string;
  sid: string;
  username?: string;
}

@Injectable()
export class JwtAuthGuard implements CanActivate {
  constructor(
    private readonly jwtService: JwtService,
    private readonly prisma: PrismaService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest<AuthenticatedRequest>();
    const authorization = request.headers.authorization;
    const token = authorization?.match(/^Bearer\s+(.+)$/i)?.[1];

    if (!token) {
      throw new UnauthorizedException('Bearer token is required');
    }

    request.user = await this.authenticateToken(token, request.url);
    return true;
  }

  async authenticateToken(token: string, requestUrl: string): Promise<JwtPayload> {
    let user: JwtPayload;
    try {
      user = await this.jwtService.verifyAsync<JwtPayload>(token);
    } catch {
      throw new UnauthorizedException('Invalid or expired token');
    }

    if (!user.userId || !user.sid) {
      throw new UnauthorizedException('Invalid or expired token');
    }

    const now = new Date();
    const session = await this.prisma.authSession.findFirst({
      where: {
        id: user.sid,
        userId: user.userId,
        revokedAt: null,
        idleExpiresAt: { gt: now },
        absoluteExpiresAt: { gt: now },
        user: {
          status: 'ACTIVE',
          emailVerifiedAt: { not: null },
          recoveryRestrictedAt: null,
        },
      },
      select: { id: true },
    });
    if (!session) {
      throw new UnauthorizedException('Invalid or expired session');
    }

    const path = requestUrl.split('?')[0];
    if (
      ![
        '/identity/me',
        '/identity/policies',
        '/identity/policies/accept',
        '/identity/marketing-consent',
        '/identity/verification-status',
      ]
        .includes(path) &&
      !path.startsWith('/identity/sessions')
    ) {
      const acceptances = await this.prisma.policyAcceptance.findMany({
        where: { userId: user.userId },
        select: { policyId: true, version: true },
      });
      const missing = REQUIRED_POLICIES.filter(
        (required) =>
          !acceptances.some(
            (acceptance) =>
              acceptance.policyId === required.policyId && acceptance.version === required.version,
          ),
      );
      if (missing.length > 0) {
        throw new ForbiddenException({
          code: 'POLICY_REACCEPTANCE_REQUIRED',
          message: 'Updated policy acceptance is required.',
          missingPolicies: missing,
        });
      }
    }

    return user;
  }
}
