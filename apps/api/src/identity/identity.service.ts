import {
  BadRequestException,
  Injectable,
  HttpException,
  HttpStatus,
  UnauthorizedException,
} from '@nestjs/common';
import { createHash, randomBytes, randomUUID } from 'node:crypto';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { CreateUserDto } from './dto/create-user.dto';
import { LoginDto } from './dto/login.dto';
import { UpdateProfileDto } from './dto/update-profile.dto';
import { hashPassword, verifyPassword } from './password-hasher';
import { VerificationEmailService } from './verification-email.service';
import { AuthCryptoService } from './auth-crypto.service';
import { AuthSessionService } from './auth-session.service';

export const TERMS_VERSION = '1.0';
export const PRIVACY_VERSION = '1.0';
export const REQUIRED_POLICIES = [
  { policyId: 'terms-of-use', version: TERMS_VERSION },
  { policyId: 'privacy-policy', version: PRIVACY_VERSION },
] as const;
const VERIFICATION_TTL_MS = 24 * 60 * 60 * 1000;
const RATE_LIMIT_WINDOW_MS = 10 * 60 * 1000;
const RATE_LIMIT_MAX_ATTEMPTS = 5;

@Injectable()
export class IdentityService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly verificationEmailService: VerificationEmailService,
    private readonly authSessionService: AuthSessionService,
    private readonly authCrypto: AuthCryptoService,
  ) {}

  async createUser(dto: CreateUserDto, clientAddress: string) {
    await this.consumeRateLimit('register', clientAddress);

    const email = dto.email.trim().toLowerCase();
    const displayName = dto.displayName.trim();
    if (!displayName) {
      throw new BadRequestException('Display name is required.');
    }

    if (!dto.termsAccepted) {
      throw new BadRequestException('Terms of Service acceptance is required.');
    }
    if (!dto.privacyAccepted) {
      throw new BadRequestException('Privacy Policy acceptance is required.');
    }
    const dateOfBirth = new Date(dto.dateOfBirth);
    const today = new Date();
    let age = today.getUTCFullYear() - dateOfBirth.getUTCFullYear();
    const birthdayNotReached =
      today.getUTCMonth() < dateOfBirth.getUTCMonth() ||
      (today.getUTCMonth() === dateOfBirth.getUTCMonth() &&
        today.getUTCDate() < dateOfBirth.getUTCDate());
    if (birthdayNotReached) age -= 1;
    if (!Number.isFinite(dateOfBirth.getTime()) || age < 15) {
      throw new BadRequestException('You must be at least 15 years old to register.');
    }

    const existingUser = await this.prisma.user.findFirst({
      where: { email: { equals: email, mode: 'insensitive' } },
    });

    if (existingUser) {
      return this.registrationAcknowledgement();
    }

    const existingProfile = await this.prisma.profile.findUnique({
      where: { username: dto.folkId },
    });

    if (existingProfile) {
      return this.registrationAcknowledgement();
    }

    const now = new Date();
    const passwordHash = await hashPassword(dto.password);
    let registration: {
      user: { id: string; email: string };
      rawToken: string;
      tokenHash: string;
      expiresAt: Date;
    };
    try {
      registration = await this.createRegistration({
        email,
        folkId: dto.folkId,
        displayName,
        bio: dto.bio,
        dateOfBirth,
        passwordHash,
        marketingConsent: dto.marketingConsent ?? false,
        acceptedAt: now,
      });
    } catch (error) {
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === 'P2002'
      ) {
        return this.registrationAcknowledgement();
      }
      throw error;
    }

    const deliveryConfigured = await this.sendVerification(
      registration.user.id,
      registration.user.email,
      registration,
    );
    return {
      verificationRequired: true,
      verificationDelivery: deliveryConfigured ? 'sent' : 'unconfigured',
    };
  }

  private registrationAcknowledgement() {
    return {
      verificationRequired: true,
      verificationDelivery: this.verificationEmailService.isConfigured()
        ? 'sent'
        : 'unconfigured',
    };
  }

  private async createRegistration(input: {
    email: string;
    folkId: string;
    displayName: string;
    bio?: string;
    dateOfBirth: Date;
    passwordHash: string;
    marketingConsent: boolean;
    acceptedAt: Date;
  }) {
    return this.prisma.$transaction(async (transaction) => {
      const user = await transaction.user.create({
        data: {
          email: input.email,
          status: 'PENDING_VERIFICATION',
          dateOfBirth: input.dateOfBirth,
          termsAcceptedAt: input.acceptedAt,
          termsVersion: TERMS_VERSION,
          privacyAcceptedAt: input.acceptedAt,
          privacyVersion: PRIVACY_VERSION,
          marketingConsent: input.marketingConsent,
          marketingConsentAt: input.marketingConsent ? input.acceptedAt : null,
          passwordHash: input.passwordHash,
          profile: {
            create: {
              username: input.folkId,
              displayName: input.displayName,
              bio: input.bio,
            },
          },
        },
        select: {
          id: true,
          email: true,
          status: true,
          createdAt: true,
          profile: {
            select: {
              username: true,
              displayName: true,
              bio: true,
              avatarUrl: true,
              bannerUrl: true,
            },
          },
        },
      });

      await transaction.policyAcceptance.createMany({
        data: [
          {
            userId: user.id,
            policyId: 'terms-of-use',
            version: TERMS_VERSION,
            acceptedAt: input.acceptedAt,
          },
          {
            userId: user.id,
            policyId: 'privacy-policy',
            version: PRIVACY_VERSION,
            acceptedAt: input.acceptedAt,
          },
        ],
      });
      await transaction.marketingConsentRecord.create({
        data: {
          userId: user.id,
          granted: input.marketingConsent,
          version: input.marketingConsent ? '1.0' : null,
          grantedAt: input.marketingConsent ? input.acceptedAt : null,
        },
      });
      const verification = await this.createVerificationToken(transaction, user.id);
      return { user, ...verification };
    });
  }

  private async sendVerification(
    userId: string,
    email: string,
    verification: { rawToken: string; tokenHash: string; expiresAt: Date },
  ) {
    try {
      return await this.verificationEmailService.send(
        email,
        verification.rawToken,
        verification.expiresAt,
      );
    } catch (error) {
      await this.prisma.emailVerificationToken.deleteMany({
        where: {
          userId,
          tokenHash: verification.tokenHash,
          usedAt: null,
        },
      });
      throw error;
    }
  }

  private async createVerificationToken(
    transaction: Prisma.TransactionClient,
    userId: string,
  ) {
    const rawToken = randomBytes(32).toString('base64url');
    const tokenHash = createHash('sha256').update(rawToken).digest('hex');
    const expiresAt = new Date(Date.now() + VERIFICATION_TTL_MS);
    await transaction.emailVerificationToken.deleteMany({ where: { userId, usedAt: null } });
    await transaction.emailVerificationToken.create({
      data: { userId, tokenHash, expiresAt },
    });
    return { rawToken, tokenHash, expiresAt };
  }

  async verifyEmail(token: string) {
    const tokenHash = createHash('sha256').update(token).digest('hex');
    await this.consumeRateLimit('verify-email', tokenHash);
    const record = await this.prisma.emailVerificationToken.findUnique({
      where: { tokenHash },
      select: { id: true },
    });
    if (!record) {
      throw new BadRequestException('This verification link is invalid or expired.');
    }

    await this.prisma.$transaction(async (transaction) => {
      const consumed = await transaction.$queryRaw<
        { userId: string; usedAt: Date }[]
      >`
        UPDATE "EmailVerificationToken"
        SET "usedAt" = clock_timestamp()
        WHERE "id" = ${record.id}
          AND "tokenHash" = ${tokenHash}
          AND "usedAt" IS NULL
          AND "expiresAt" > clock_timestamp()
        RETURNING "userId", "usedAt"
      `;
      if (consumed.length !== 1) {
        throw new BadRequestException('This verification link is invalid or expired.');
      }

      const activated = await transaction.user.updateMany({
        where: {
          id: consumed[0].userId,
          emailVerifiedAt: null,
          status: 'PENDING_VERIFICATION',
        },
        data: {
          emailVerifiedAt: consumed[0].usedAt,
          status: 'ACTIVE',
        },
      });
      if (activated.count !== 1) {
        throw new BadRequestException('This verification link is invalid or expired.');
      }
    });
    return { verified: true };
  }

  async resendVerification(email: string) {
    await this.consumeRateLimit('resend-verification', email.trim().toLowerCase());
    const user = await this.prisma.user.findUnique({ where: { email: email.trim().toLowerCase() } });
    if (!user || user.emailVerifiedAt || user.status !== 'PENDING_VERIFICATION') {
      return { accepted: true };
    }
    const verification = await this.prisma.$transaction(async (transaction) => {
      const eligibleUser = await transaction.$queryRaw<{ id: string }[]>`
        SELECT "id"
        FROM "User"
        WHERE "id" = ${user.id}
          AND "emailVerifiedAt" IS NULL
          AND "status" = 'PENDING_VERIFICATION'
        FOR UPDATE
      `;
      if (eligibleUser.length !== 1) return null;

      const recent = await transaction.emailVerificationToken.findFirst({
        where: {
          userId: user.id,
          createdAt: { gt: new Date(Date.now() - 10 * 60 * 1000) },
        },
        select: { id: true },
      });
      if (recent) return null;
      return this.createVerificationToken(transaction, user.id);
    });
    if (verification) await this.sendVerification(user.id, user.email, verification);
    return { accepted: true };
  }

  async getPolicyStatus(userId: string) {
      const acceptances = await this.prisma.policyAcceptance.findMany({
        where: { userId },
        orderBy: { acceptedAt: 'desc' },
        select: { policyId: true, version: true, acceptedAt: true },
      });
      const requiredPolicies = REQUIRED_POLICIES.map((required) => ({
        ...required,
        accepted: acceptances.some(
          (acceptance) =>
            acceptance.policyId === required.policyId && acceptance.version === required.version,
        ),
      }));
      return {
        requiredPolicies,
        missingPolicies: requiredPolicies.filter((policy) => !policy.accepted),
        allAccepted: requiredPolicies.every((policy) => policy.accepted),
      };
    }

  async acceptPolicies(userId: string, dto: { termsAccepted: boolean; privacyAccepted: boolean }) {
      if (!dto.termsAccepted || !dto.privacyAccepted) {
        throw new BadRequestException('Both current policies must be accepted.');
      }
      const acceptedAt = new Date();
      await this.prisma.$transaction(async (transaction) => {
        const acceptances = await transaction.policyAcceptance.findMany({
          where: { userId },
          select: { policyId: true, version: true },
        });
        const missing = REQUIRED_POLICIES.filter(
          (required) =>
            !acceptances.some(
              (acceptance) =>
                acceptance.policyId === required.policyId &&
                acceptance.version === required.version,
            ),
        );
        await transaction.policyAcceptance.createMany({
          data: missing.map(({ policyId, version }) => ({
            userId,
            policyId,
            version,
            acceptedAt,
          })),
        });
        const policySummary: {
          termsAcceptedAt?: Date;
          termsVersion?: string;
          privacyAcceptedAt?: Date;
          privacyVersion?: string;
        } = {};
        if (missing.some((policy) => policy.policyId === 'terms-of-use')) {
          policySummary.termsAcceptedAt = acceptedAt;
          policySummary.termsVersion = TERMS_VERSION;
        }
        if (missing.some((policy) => policy.policyId === 'privacy-policy')) {
          policySummary.privacyAcceptedAt = acceptedAt;
          policySummary.privacyVersion = PRIVACY_VERSION;
        }
        await transaction.user.update({
          where: { id: userId },
          data: policySummary,
        });
      });
      return this.getPolicyStatus(userId);
    }

  private async consumeRateLimit(operation: string, value: string, keyed = false) {
      const keyHash = keyed
        ? this.authCrypto.hashValue('rate-limit', value)
        : createHash('sha256').update(value).digest('hex');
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
              CURRENT_TIMESTAMP - (${RATE_LIMIT_WINDOW_MS} * INTERVAL '1 millisecond')
              THEN 1
            WHEN "VerificationRateLimit"."attempts" <= ${RATE_LIMIT_MAX_ATTEMPTS}
              THEN "VerificationRateLimit"."attempts" + 1
            ELSE "VerificationRateLimit"."attempts"
          END,
          "windowStartedAt" = CASE
            WHEN "VerificationRateLimit"."windowStartedAt" <=
              CURRENT_TIMESTAMP - (${RATE_LIMIT_WINDOW_MS} * INTERVAL '1 millisecond')
              THEN CURRENT_TIMESTAMP
            ELSE "VerificationRateLimit"."windowStartedAt"
          END,
          "updatedAt" = CURRENT_TIMESTAMP
        RETURNING "attempts"
      `;
      if (rateLimit.attempts > RATE_LIMIT_MAX_ATTEMPTS) {
        throw new HttpException('Too many verification attempts. Try again later.', HttpStatus.TOO_MANY_REQUESTS);
      }
  }

  async updateMarketingConsent(userId: string, granted: boolean) {
    const now = new Date();
    return this.prisma.$transaction(async (transaction) => {
      await transaction.marketingConsentRecord.create({
        data: {
          userId,
          granted,
          version: granted ? '1.0' : null,
          grantedAt: granted ? now : null,
          withdrawnAt: granted ? null : now,
        },
      });
      return transaction.user.update({
        where: { id: userId },
        data: { marketingConsent: granted, marketingConsentAt: granted ? now : null },
        select: { marketingConsent: true },
      });
    });
  }

  async login(dto: LoginDto, clientAddress = '') {
    const identifier = dto.identifier.trim().toLowerCase();
    await this.consumeRateLimit('login-ip', clientAddress || 'unknown', true);
    await this.consumeRateLimit('login-identifier', identifier, true);
    const user = await this.prisma.user.findFirst({
      where: {
        OR: [
          { email: identifier },
          { profile: { username: identifier } },
        ],
      },
      select: {
        id: true,
        email: true,
        emailVerifiedAt: true,
        passwordHash: true,
        status: true,
        createdAt: true,
        profile: {
          select: {
            username: true,
            displayName: true,
            bio: true,
            avatarUrl: true,
            bannerUrl: true,
          },
        },
      },
    });

    const validCredentials =
      user !== null &&
      user.status === 'ACTIVE' &&
      user.emailVerifiedAt !== null &&
      user.passwordHash !== null &&
      (await verifyPassword(dto.password, user.passwordHash));
    if (!validCredentials || !user) {
      await this.authSessionService.recordLoginFailure(user?.id ?? null, {
        ipAddress: clientAddress,
        identifier,
      });
      throw new UnauthorizedException('Invalid credentials');
    }

    const { passwordHash: _passwordHash, ...authenticatedUser } = user;
    const session = await this.authSessionService.createSession(
      {
        id: user.id,
        email: user.email,
        username: user.profile?.username,
      },
      {
        ipAddress: clientAddress,
        identifier,
      },
    );

    return {
      user: authenticatedUser,
      accessToken: session.accessToken,
      refreshToken: session.refreshToken,
    };
  }

  async updateProfile(userId: string, dto: UpdateProfileDto) {
    return this.prisma.profile.update({
      where: { userId },
      data: dto,
    });
  }
}
