import {
  BadRequestException,
  ConflictException,
  Injectable,
  HttpException,
  HttpStatus,
  NotFoundException,
  ServiceUnavailableException,
  UnauthorizedException,
} from '@nestjs/common';
import { createHash, randomBytes, randomUUID } from 'node:crypto';
import { Prisma, RecoveryReviewerRole } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { CreateUserDto } from './dto/create-user.dto';
import { LoginDto } from './dto/login.dto';
import { UpdateProfileDto } from './dto/update-profile.dto';
import { hashPassword, verifyPassword } from './password-hasher';
import { VerificationEmailService } from './verification-email.service';
import { AuthCryptoService } from './auth-crypto.service';
import { AuthSessionService } from './auth-session.service';
import { AccountLifecycleService } from './account-lifecycle.service';
import { MfaService } from './mfa.service';
import { RecoveryNotificationService } from './recovery-notification.service';
import {
  createFolkIdCandidate,
  isValidFolkId,
  normalizeFolkId,
  normalizeNameForFolkId,
} from './folk-id';

export const TERMS_VERSION = '1.0';
export const PRIVACY_VERSION = '1.0';
export const REQUIRED_POLICIES = [
  { policyId: 'terms-of-use', version: TERMS_VERSION },
  { policyId: 'privacy-policy', version: PRIVACY_VERSION },
] as const;
const VERIFICATION_TTL_MS = 24 * 60 * 60 * 1000;
const EMAIL_CHANGE_TTL_MS = 24 * 60 * 60 * 1000;
const RATE_LIMIT_WINDOW_MS = 10 * 60 * 1000;
const RATE_LIMIT_MAX_ATTEMPTS = 5;
const INVALID_VERIFICATION_IP_MAX_ATTEMPTS = 60;
const RESEND_EMAIL_MAX_ATTEMPTS = 3;
const EMAIL_CHANGE_MAX_ATTEMPTS = 3;
const VERIFICATION_SOURCE_MAX_ATTEMPTS = 30;
const MAX_FOLK_ID_COLLISION_ATTEMPTS = 100;
const FOLK_ID_CHANGE_INTERVAL_MS = 30 * 24 * 60 * 60 * 1000;

const DUMMY_PASSWORD_HASH = `${'0'.repeat(32)}:${'0'.repeat(128)}`;

function isUniqueConstraintFor(error: unknown, field: string) {
  if (
    !(error instanceof Prisma.PrismaClientKnownRequestError) ||
    error.code !== 'P2002'
  ) {
    return false;
  }

  const target = error.meta?.target;
  if (Array.isArray(target)) {
    return target.some(
      (value) => typeof value === 'string' && value.includes(field),
    );
  }
  return typeof target === 'string' && target.includes(field);
}

@Injectable()
export class IdentityService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly verificationEmailService: VerificationEmailService,
    private readonly authSessionService: AuthSessionService,
    private readonly authCrypto: AuthCryptoService,
    private readonly accountLifecycleService: AccountLifecycleService,
    private readonly mfaService: MfaService,
    private readonly recoveryNotifications: RecoveryNotificationService,
  ) {}

  async createUser(dto: CreateUserDto, clientAddress: string) {
    await this.consumeRateLimit('register', clientAddress, true);

    const email = dto.email.trim().toLowerCase();
    const displayName = dto.displayName.trim();
    const firstName = normalizeNameForFolkId(dto.firstName ?? '');
    const lastName = normalizeNameForFolkId(dto.lastName ?? '');
    if (!displayName) {
      throw new BadRequestException('Display name is required.');
    }
    if (!firstName || !lastName) {
      throw new BadRequestException(
        'First and last names must contain supported letters or numbers.',
      );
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

    const now = new Date();
    const passwordHash = await hashPassword(dto.password);
    let registration:
      | {
          user: { id: string; email: string };
          rawToken: string;
          tokenHash: string;
          expiresAt: Date;
        }
      | undefined;
    let generatedFolkId: string | undefined;

    for (
      let collisionNumber = 1;
      collisionNumber <= MAX_FOLK_ID_COLLISION_ATTEMPTS;
      collisionNumber += 1
    ) {
      const folkId = createFolkIdCandidate(
        firstName,
        lastName,
        collisionNumber,
      );
      if (!folkId) {
        throw new BadRequestException('Unable to generate a valid Folk ID.');
      }

      const existingProfile = await this.prisma.profile.findUnique({
        where: { username: folkId },
        select: { id: true },
      });
      if (existingProfile) continue;

      try {
        registration = await this.createRegistration({
          email,
          folkId,
          displayName,
          bio: dto.bio,
          dateOfBirth,
          passwordHash,
          marketingConsent: dto.marketingConsent ?? false,
          acceptedAt: now,
        });
        generatedFolkId = folkId;
        break;
      } catch (error) {
        if (isUniqueConstraintFor(error, 'username')) continue;
        if (isUniqueConstraintFor(error, 'email')) {
          return this.registrationAcknowledgement();
        }
        throw error;
      }
    }

    if (!registration || !generatedFolkId) {
      throw new ConflictException(
        'A unique Folk ID could not be generated. Please try again.',
      );
    }

    const deliveryConfigured = await this.sendVerification(
      registration.user.id,
      registration.user.email,
      registration,
    );
    return {
      verificationRequired: true,
      verificationDelivery: deliveryConfigured ? 'sent' : 'unconfigured',
      folkId: generatedFolkId,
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
              folkIdChangedAt: input.acceptedAt,
              displayName: input.displayName,
              representationType: 'INDIVIDUAL',
              organizationName: null,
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
              representationType: true,
              organizationName: true,
              bio: true,
              avatarUrl: true,
              bannerUrl: true,
              interests: true,
              visibility: true,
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
    let delivered: boolean;
    try {
      delivered = await this.verificationEmailService.send(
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
      await this.recordVerificationAudit({
        userId,
        eventType: 'email_confirmation_sent',
        outcome: 'failure',
        reason: 'delivery_failed',
      });
      throw error;
    }
    await this.recordVerificationAudit({
      userId,
      eventType: 'email_confirmation_sent',
      outcome: delivered ? 'success' : 'failure',
      reason: delivered ? undefined : 'delivery_unconfigured',
    });
    return delivered;
  }

  private async createVerificationToken(
    transaction: Prisma.TransactionClient,
    userId: string,
  ) {
    const rawToken = randomBytes(32).toString('base64url');
    const tokenHash = createHash('sha256').update(rawToken).digest('hex');
    const expiresAt = new Date(Date.now() + VERIFICATION_TTL_MS);
    await transaction.emailVerificationToken.deleteMany({
      where: { userId, purpose: 'ACTIVATION', usedAt: null },
    });
    await transaction.emailVerificationToken.create({
      data: { userId, tokenHash, expiresAt, purpose: 'ACTIVATION' },
    });
    return { rawToken, tokenHash, expiresAt };
  }

  async verifyEmail(token: string, clientAddress = 'unknown') {
    const tokenHash = createHash('sha256').update(token).digest('hex');
    await this.consumeRateLimit(
      'verify-email-source',
      clientAddress,
      true,
      undefined,
      INVALID_VERIFICATION_IP_MAX_ATTEMPTS,
      undefined,
      true,
    );
    await this.consumeRateLimit('verify-email', tokenHash, true);
    const record = await this.prisma.emailVerificationToken.findUnique({
      where: { tokenHash, purpose: 'ACTIVATION' },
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
          AND "purpose" = 'ACTIVATION'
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
          status: { in: ['PENDING_VERIFICATION', 'ACTIVE'] },
        },
        data: {
          emailVerifiedAt: consumed[0].usedAt,
          status: 'ACTIVE',
        },
      });
      if (activated.count !== 1) {
        throw new BadRequestException('This verification link is invalid or expired.');
      }
      await this.writeVerificationAudit(transaction, {
        userId: consumed[0].userId,
        eventType: 'email_confirmation_confirmed',
        outcome: 'success',
      });
    });
    return { verified: true };
  }

  async resendVerification(email: string, clientAddress = 'unknown') {
    await this.consumeRateLimit(
      'resend-verification-ip',
      clientAddress,
      true,
      undefined,
      VERIFICATION_SOURCE_MAX_ATTEMPTS,
      undefined,
      true,
    );
    await this.consumeRateLimit(
      'resend-verification-email',
      email.trim().toLowerCase(),
      true,
      undefined,
      RESEND_EMAIL_MAX_ATTEMPTS,
    );
    const user = await this.prisma.user.findUnique({ where: { email: email.trim().toLowerCase() } });
    if (
      !user ||
      user.emailVerifiedAt ||
      (user.status !== 'PENDING_VERIFICATION' && user.status !== 'ACTIVE')
    ) {
      return { accepted: true };
    }
    const verification = await this.prisma.$transaction(async (transaction) => {
      const eligibleUser = await transaction.$queryRaw<{ id: string }[]>`
        SELECT "id"
        FROM "User"
        WHERE "id" = ${user.id}
          AND "emailVerifiedAt" IS NULL
          AND "status" IN ('PENDING_VERIFICATION', 'ACTIVE')
        FOR UPDATE
      `;
      if (eligibleUser.length !== 1) return null;

      const recent = await transaction.emailVerificationToken.findFirst({
        where: {
          userId: user.id,
          purpose: 'ACTIVATION',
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

  async getVerificationStatus(userId: string) {
    const now = new Date();
    return this.prisma.$transaction(async (transaction) => {
      const expiredRequests = await transaction.emailChangeRequest.findMany({
        where: { userId, status: 'PENDING', expiresAt: { lte: now } },
        select: { id: true },
      });
      if (expiredRequests.length > 0) {
        const requestIds = expiredRequests.map(({ id }) => id);
        await transaction.emailChangeRequest.updateMany({
          where: { id: { in: requestIds }, status: 'PENDING' },
          data: { status: 'EXPIRED', proposedEmail: null },
        });
        for (const requestId of requestIds) {
          await this.writeVerificationAudit(transaction, {
            userId,
            requestId,
            eventType: 'email_change_expired',
            outcome: 'success',
            reason: 'confirmation_window_elapsed',
          });
        }
      }

      const [user, pendingChange] = await Promise.all([
        transaction.user.findUnique({
          where: { id: userId },
          select: { emailVerifiedAt: true },
        }),
        transaction.emailChangeRequest.findFirst({
          where: { userId, status: 'PENDING', expiresAt: { gt: now } },
          orderBy: { requestedAt: 'desc' },
          select: {
            requestedAt: true,
            expiresAt: true,
            currentConfirmedAt: true,
            proposedConfirmedAt: true,
          },
        }),
      ]);
      return {
        email: {
          verified: user?.emailVerifiedAt !== null && user !== null,
          verifiedAt: user?.emailVerifiedAt ?? null,
        },
        emailChange: {
          pending: pendingChange !== null,
          requestedAt: pendingChange?.requestedAt ?? null,
          expiresAt: pendingChange?.expiresAt ?? null,
          currentAddressConfirmed:
            pendingChange !== null && pendingChange.currentConfirmedAt !== null,
          proposedAddressConfirmed:
            pendingChange !== null && pendingChange.proposedConfirmedAt !== null,
        },
      };
    });
  }

  async requestEmailChange(
    userId: string,
    email: string,
    clientAddress: string,
    sessionId: string,
    assertion: string | undefined,
  ) {
    const proposedEmail = email.trim().toLowerCase();
    await this.consumeRateLimit(
      'email-change-request-source',
      clientAddress,
      true,
      undefined,
      VERIFICATION_SOURCE_MAX_ATTEMPTS,
      userId,
      true,
    );
    await this.consumeRateLimit(
      'email-change-request-user',
      userId,
      true,
      undefined,
      EMAIL_CHANGE_MAX_ATTEMPTS,
      userId,
    );

    const now = new Date();
    await this.prisma.$transaction((transaction) =>
      this.mfaService.consumeStepUpInTransaction(
        transaction,
        assertion,
        userId,
        sessionId,
        'email.change.request',
        now,
      ),
    );

    const issued = await this.prisma.$transaction(async (transaction) => {
      const [lockedUser] = await transaction.$queryRaw<{
        id: string;
        email: string;
        emailVerifiedAt: Date | null;
        status: string;
      }[]>`
        SELECT "id", "email", "emailVerifiedAt", "status"
        FROM "User"
        WHERE "id" = ${userId}
        FOR UPDATE
      `;
      if (
        !lockedUser ||
        lockedUser.status !== 'ACTIVE' ||
        lockedUser.emailVerifiedAt === null
      ) {
        throw new UnauthorizedException('An active verified account is required.');
      }
      const activeSession = await transaction.authSession.findFirst({
        where: {
          id: sessionId,
          userId,
          revokedAt: null,
          idleExpiresAt: { gt: now },
          absoluteExpiresAt: { gt: now },
        },
        select: { id: true },
      });
      if (!activeSession) {
        throw new UnauthorizedException('An active session is required.');
      }
      if (lockedUser.email.toLowerCase() === proposedEmail) {
        await this.writeVerificationAudit(transaction, {
          userId,
          eventType: 'email_change_rejected',
          outcome: 'failure',
          reason: 'same_as_current',
        });
        return { rejected: true as const };
      }
      const [existingTarget] = await transaction.$queryRaw<{ id: string }[]>`
        SELECT "id"
        FROM "User"
        WHERE lower("email") = lower(${proposedEmail})
          AND "id" <> ${userId}
        LIMIT 1
      `;
      if (existingTarget) {
        await this.writeVerificationAudit(transaction, {
          userId,
          eventType: 'email_change_rejected',
          outcome: 'failure',
          reason: 'target_unavailable',
        });
        return { rejected: true as const };
      }

      const pending = await transaction.emailChangeRequest.findFirst({
        where: { userId, status: 'PENDING' },
        select: { id: true, expiresAt: true },
      });
      if (pending) {
        const status = pending.expiresAt <= now ? 'EXPIRED' : 'REPLACED';
        await transaction.emailChangeRequest.update({
          where: { id: pending.id },
          data: { status, proposedEmail: null },
        });
        await transaction.emailVerificationToken.updateMany({
          where: { emailChangeRequestId: pending.id, usedAt: null },
          data: { usedAt: now },
        });
        await this.writeVerificationAudit(transaction, {
          userId,
          requestId: pending.id,
          eventType: status === 'EXPIRED' ? 'email_change_expired' : 'email_change_rejected',
          outcome: 'success',
          reason: status === 'EXPIRED' ? 'confirmation_window_elapsed' : 'replaced',
        });
      }

      const request = await transaction.emailChangeRequest.create({
        data: {
          userId,
          proposedEmail,
          expiresAt: new Date(now.getTime() + EMAIL_CHANGE_TTL_MS),
        },
        select: { id: true, expiresAt: true },
      });
      const currentToken = this.newVerificationChallenge();
      const proposedToken = this.newVerificationChallenge();
      await transaction.emailVerificationToken.createMany({
        data: [
          {
            userId,
            tokenHash: currentToken.tokenHash,
            expiresAt: request.expiresAt,
            purpose: 'EMAIL_CHANGE',
            emailChangeRequestId: request.id,
            emailChangeSide: 'CURRENT',
          },
          {
            userId,
            tokenHash: proposedToken.tokenHash,
            expiresAt: request.expiresAt,
            purpose: 'EMAIL_CHANGE',
            emailChangeRequestId: request.id,
            emailChangeSide: 'PROPOSED',
          },
        ],
      });
      await this.writeVerificationAudit(transaction, {
        userId,
        requestId: request.id,
        eventType: 'email_change_requested',
        outcome: 'success',
        sourceHash: this.authCrypto.hashValue('rate-limit', clientAddress),
      });
      return {
        rejected: false as const,
        requestId: request.id,
        currentEmail: lockedUser.email,
        proposedEmail,
        expiresAt: request.expiresAt,
        currentToken: currentToken.rawToken,
        proposedToken: proposedToken.rawToken,
      };
    });
    if (issued.rejected) {
      throw new BadRequestException('This email address cannot be used.');
    }

    const deliveries = await Promise.allSettled([
      this.verificationEmailService.sendEmailChangeConfirmation(
        issued.currentEmail,
        issued.currentToken,
        issued.expiresAt,
        'current',
      ),
      this.verificationEmailService.sendEmailChangeConfirmation(
        issued.proposedEmail,
        issued.proposedToken,
        issued.expiresAt,
        'proposed',
      ),
    ]);
    const sent = deliveries.map(
      (result) => result.status === 'fulfilled' && result.value,
    );
    await this.prisma.$transaction(async (transaction) => {
      for (const [index, side] of ['current', 'proposed'].entries()) {
        await this.writeVerificationAudit(transaction, {
          userId,
          requestId: issued.requestId,
          eventType: 'email_change_confirmation_sent',
          outcome: sent[index] ? 'success' : 'failure',
          reason: side,
        });
      }
      if (sent.some((delivered) => !delivered)) {
        await transaction.emailChangeRequest.updateMany({
          where: { id: issued.requestId, status: 'PENDING' },
          data: {
            status: 'CANCELLED',
            proposedEmail: null,
            cancelledAt: new Date(),
          },
        });
        await transaction.emailVerificationToken.updateMany({
          where: { emailChangeRequestId: issued.requestId, usedAt: null },
          data: { usedAt: new Date() },
        });
        await this.writeVerificationAudit(transaction, {
          userId,
          requestId: issued.requestId,
          eventType: 'email_change_rejected',
          outcome: 'failure',
          reason: 'delivery_failed',
        });
      }
    });
    if (sent.some((delivered) => !delivered)) {
      throw new ServiceUnavailableException('Email change confirmation could not be delivered.');
    }
    return { requested: true, confirmationsRequired: 2 };
  }

  async cancelEmailChange(userId: string) {
    return this.prisma.$transaction(async (transaction) => {
      const pending = await transaction.emailChangeRequest.findFirst({
        where: { userId, status: 'PENDING' },
        select: { id: true, expiresAt: true },
      });
      if (!pending) return { cancelled: false };
      const now = new Date();
      const status = pending.expiresAt <= now ? 'EXPIRED' : 'CANCELLED';
      await transaction.emailChangeRequest.updateMany({
        where: { id: pending.id, status: 'PENDING' },
        data: {
          status,
          proposedEmail: null,
          ...(status === 'CANCELLED' ? { cancelledAt: now } : {}),
        },
      });
      await transaction.emailVerificationToken.updateMany({
        where: { emailChangeRequestId: pending.id, usedAt: null },
        data: { usedAt: now },
      });
      await this.writeVerificationAudit(transaction, {
        userId,
        requestId: pending.id,
        eventType: status === 'EXPIRED' ? 'email_change_expired' : 'email_change_cancelled',
        outcome: 'success',
        reason: status === 'EXPIRED' ? 'confirmation_window_elapsed' : undefined,
      });
      return { cancelled: status === 'CANCELLED' };
    });
  }

  async confirmEmailChange(token: string, clientAddress = 'unknown') {
    const tokenHash = createHash('sha256').update(token).digest('hex');
    await this.consumeRateLimit(
      'email-change-confirm-source',
      clientAddress,
      true,
      undefined,
      INVALID_VERIFICATION_IP_MAX_ATTEMPTS,
      undefined,
      true,
    );
    await this.consumeRateLimit('email-change-confirm', tokenHash, true);
    const challenge = await this.prisma.emailVerificationToken.findUnique({
      where: { tokenHash, purpose: 'EMAIL_CHANGE' },
      select: {
        id: true,
        userId: true,
        emailChangeRequestId: true,
        emailChangeSide: true,
      },
    });
    if (!challenge?.emailChangeRequestId || !challenge.emailChangeSide) {
      throw new BadRequestException('This verification link is invalid, expired, or already used.');
    }
    const emailChangeRequestId = challenge.emailChangeRequestId;
    const emailChangeSide = challenge.emailChangeSide;

    let result: {
      kind: 'pending' | 'complete' | 'invalid';
      userId: string;
      requestId: string;
      previousEmail?: string;
      proposedEmail?: string;
    };
    try {
      result = await this.prisma.$transaction(async (transaction) => {
        const [request] = await transaction.$queryRaw<{
          id: string;
          userId: string;
          proposedEmail: string | null;
          status: string;
          expiresAt: Date;
          currentConfirmedAt: Date | null;
          proposedConfirmedAt: Date | null;
        }[]>`
          SELECT "id", "userId", "proposedEmail", "status", "expiresAt",
            "currentConfirmedAt", "proposedConfirmedAt"
          FROM "EmailChangeRequest"
          WHERE "id" = ${emailChangeRequestId}
          FOR UPDATE
        `;
        if (!request || request.status !== 'PENDING') {
          return {
            kind: 'invalid' as const,
            userId: challenge.userId,
            requestId: emailChangeRequestId,
          };
        }
        if (request.expiresAt <= new Date()) {
          await transaction.emailChangeRequest.update({
            where: { id: request.id },
            data: { status: 'EXPIRED', proposedEmail: null },
          });
          await this.writeVerificationAudit(transaction, {
            userId: request.userId,
            requestId: request.id,
            eventType: 'email_change_expired',
            outcome: 'success',
            reason: 'confirmation_window_elapsed',
          });
          return { kind: 'invalid' as const, userId: request.userId, requestId: request.id };
        }

        const [consumed] = await transaction.$queryRaw<{ usedAt: Date }[]>`
          UPDATE "EmailVerificationToken"
          SET "usedAt" = clock_timestamp()
          WHERE "id" = ${challenge.id}
            AND "tokenHash" = ${tokenHash}
            AND "purpose" = 'EMAIL_CHANGE'
            AND "emailChangeRequestId" = ${request.id}
            AND "emailChangeSide" = ${emailChangeSide}::"EmailChangeSide"
            AND "usedAt" IS NULL
            AND "expiresAt" > clock_timestamp()
          RETURNING "usedAt"
        `;
        if (!consumed) {
          await this.writeVerificationAudit(transaction, {
            userId: request.userId,
            requestId: request.id,
            eventType: 'email_change_rejected',
            outcome: 'failure',
            reason: 'invalid_or_reused_challenge',
          });
          return { kind: 'invalid' as const, userId: request.userId, requestId: request.id };
        }

        const confirmationField =
          emailChangeSide === 'CURRENT'
            ? 'currentConfirmedAt'
            : 'proposedConfirmedAt';
        await transaction.emailChangeRequest.update({
          where: { id: request.id },
          data: { [confirmationField]: consumed.usedAt },
        });
        await this.writeVerificationAudit(transaction, {
          userId: request.userId,
          requestId: request.id,
          eventType: 'email_change_confirmation_confirmed',
          outcome: 'success',
          reason: emailChangeSide.toLowerCase(),
        });
        const currentConfirmed =
          request.currentConfirmedAt !== null || confirmationField === 'currentConfirmedAt';
        const proposedConfirmed =
          request.proposedConfirmedAt !== null || confirmationField === 'proposedConfirmedAt';
        if (!currentConfirmed || !proposedConfirmed) {
          return { kind: 'pending' as const, userId: request.userId, requestId: request.id };
        }

        const [user] = await transaction.$queryRaw<{
          id: string;
          email: string;
          status: string;
          emailVerifiedAt: Date | null;
        }[]>`
          SELECT "id", "email", "status", "emailVerifiedAt"
          FROM "User"
          WHERE "id" = ${request.userId}
          FOR UPDATE
        `;
        if (!request.proposedEmail) {
          await transaction.emailChangeRequest.update({
            where: { id: request.id },
            data: { status: 'REJECTED', proposedEmail: null },
          });
          await this.writeVerificationAudit(transaction, {
            userId: request.userId,
            requestId: request.id,
            eventType: 'email_change_rejected',
            outcome: 'failure',
            reason: 'missing_target',
          });
          return { kind: 'invalid' as const, userId: request.userId, requestId: request.id };
        }
        const [emailOwner] = await transaction.$queryRaw<{ id: string }[]>`
          SELECT "id"
          FROM "User"
          WHERE lower("email") = lower(${request.proposedEmail})
            AND "id" <> ${request.userId}
          LIMIT 1
        `;
        if (
          !user ||
          user.status !== 'ACTIVE' ||
          user.emailVerifiedAt === null ||
          emailOwner
        ) {
          await transaction.emailChangeRequest.update({
            where: { id: request.id },
            data: { status: 'REJECTED', proposedEmail: null },
          });
          await transaction.emailVerificationToken.updateMany({
            where: { emailChangeRequestId: request.id, usedAt: null },
            data: { usedAt: new Date() },
          });
          await this.writeVerificationAudit(transaction, {
            userId: request.userId,
            requestId: request.id,
            eventType: 'email_change_rejected',
            outcome: 'failure',
            reason: emailOwner ? 'target_unavailable' : 'account_ineligible',
          });
          return { kind: 'invalid' as const, userId: request.userId, requestId: request.id };
        }

        const now = new Date();
        const updated = await transaction.user.updateMany({
          where: {
            id: request.userId,
            email: user.email,
            status: 'ACTIVE',
            emailVerifiedAt: { not: null },
          },
          data: { email: request.proposedEmail, emailVerifiedAt: now },
        });
        if (updated.count !== 1) {
          await transaction.emailChangeRequest.update({
            where: { id: request.id },
            data: { status: 'REJECTED', proposedEmail: null },
          });
          await this.writeVerificationAudit(transaction, {
            userId: request.userId,
            requestId: request.id,
            eventType: 'email_change_rejected',
            outcome: 'failure',
            reason: 'account_changed',
          });
          return { kind: 'invalid' as const, userId: request.userId, requestId: request.id };
        }
        await transaction.emailChangeRequest.update({
          where: { id: request.id },
          data: {
            status: 'COMPLETED',
            proposedEmail: null,
            completedAt: now,
          },
        });
        await this.authSessionService.revokeUserSessionsWithinTransaction(
          transaction,
          request.userId,
          'email_changed',
          now,
        );
        await this.writeVerificationAudit(transaction, {
          userId: request.userId,
          requestId: request.id,
          eventType: 'email_change_completed',
          outcome: 'success',
        });
        return {
          kind: 'complete' as const,
          userId: request.userId,
          requestId: request.id,
          previousEmail: user.email,
          proposedEmail: request.proposedEmail,
        };
      });
    } catch (error) {
      if (
        !(error instanceof Prisma.PrismaClientKnownRequestError) ||
        error.code !== 'P2002'
      ) {
        throw error;
      }
      await this.prisma.$transaction(async (transaction) => {
        const rejected = await transaction.emailChangeRequest.updateMany({
          where: { id: challenge.emailChangeRequestId!, status: 'PENDING' },
          data: { status: 'REJECTED', proposedEmail: null },
        });
        if (rejected.count > 0) {
          await transaction.emailVerificationToken.updateMany({
            where: { emailChangeRequestId: challenge.emailChangeRequestId!, usedAt: null },
            data: { usedAt: new Date() },
          });
          await this.writeVerificationAudit(transaction, {
            userId: challenge.userId,
            requestId: challenge.emailChangeRequestId!,
            eventType: 'email_change_rejected',
            outcome: 'failure',
            reason: 'target_unavailable',
          });
        }
      });
      result = {
        kind: 'invalid',
        userId: challenge.userId,
        requestId: challenge.emailChangeRequestId,
      };
    }
    if (result.kind === 'invalid') {
      throw new BadRequestException('This verification link is invalid, expired, or already used.');
    }
    if (result.kind === 'pending') {
      return { confirmed: true, completed: false };
    }

    const notices = await Promise.allSettled([
      this.verificationEmailService.sendEmailChangeNotice(
        result.previousEmail!,
        result.proposedEmail!,
      ),
      this.verificationEmailService.sendEmailChangeNotice(
        result.proposedEmail!,
        result.proposedEmail!,
      ),
    ]);
    const notificationsSent = notices.every(
      (notice) => notice.status === 'fulfilled' && notice.value,
    );
    await this.prisma.$transaction(async (transaction) => {
      for (const notice of notices) {
        await this.writeVerificationAudit(transaction, {
          userId: result.userId,
          requestId: result.requestId,
          eventType: 'email_change_notification_sent',
          outcome: notice.status === 'fulfilled' && notice.value ? 'success' : 'failure',
        });
      }
    });
    return { confirmed: true, completed: true, notificationsSent };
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

  private async consumeRateLimit(
    operation: string,
    value: string,
    keyed = false,
    rateLimitMessage = 'Too many verification attempts. Try again later.',
    maxAttempts = RATE_LIMIT_MAX_ATTEMPTS,
    auditUserId?: string,
    includeSourceHash = false,
  ) {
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
            WHEN "VerificationRateLimit"."attempts" <= ${maxAttempts}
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
      if (rateLimit.attempts > maxAttempts) {
        await this.recordVerificationAudit({
          userId: auditUserId,
          eventType: 'verification_security_limit',
          outcome: 'blocked',
          reason: operation,
          sourceHash: includeSourceHash ? keyHash : undefined,
        });
        throw new HttpException(rateLimitMessage, HttpStatus.TOO_MANY_REQUESTS);
      }
  }

  private newVerificationChallenge() {
    const rawToken = randomBytes(32).toString('base64url');
    return {
      rawToken,
      tokenHash: createHash('sha256').update(rawToken).digest('hex'),
    };
  }

  private writeVerificationAudit(
    transaction: Prisma.TransactionClient,
    input: {
      userId?: string;
      requestId?: string;
      eventType: string;
      outcome: string;
      reason?: string;
      sourceHash?: string;
    },
  ) {
    return transaction.verificationAuditEvent.create({
      data: {
        userId: input.userId,
        requestId: input.requestId,
        eventType: input.eventType,
        outcome: input.outcome,
        reason: input.reason,
        sourceHash: input.sourceHash,
      },
    });
  }

  private recordVerificationAudit(input: {
    userId?: string;
    requestId?: string;
    eventType: string;
    outcome: string;
    reason?: string;
    sourceHash?: string;
  }) {
    return this.prisma.verificationAuditEvent.create({
      data: {
        userId: input.userId,
        requestId: input.requestId,
        eventType: input.eventType,
        outcome: input.outcome,
        reason: input.reason,
        sourceHash: input.sourceHash,
      },
    });
  }

  private async assertLoginRateLimitAvailable(operation: string, value: string) {
    const keyHash = this.authCrypto.hashValue('rate-limit', value);
    const [rateLimit] = await this.prisma.$queryRaw<{ attempts: number }[]>`
      SELECT "attempts"
      FROM "VerificationRateLimit"
      WHERE "operation" = ${operation}
        AND "keyHash" = ${keyHash}
        AND "windowStartedAt" >
          CURRENT_TIMESTAMP - (${RATE_LIMIT_WINDOW_MS} * INTERVAL '1 millisecond')
    `;
    if (rateLimit && rateLimit.attempts >= RATE_LIMIT_MAX_ATTEMPTS) {
      throw new HttpException('Too many login attempts. Try again later.', HttpStatus.TOO_MANY_REQUESTS);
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

  async login(
    dto: LoginDto,
    clientAddress = '',
    userAgent?: string,
  ) {
    const identifier = dto.identifier.trim().toLowerCase();
    const ipAddress = clientAddress || 'unknown';
    await this.assertLoginRateLimitAvailable('login-failure-ip', ipAddress);
    await this.assertLoginRateLimitAvailable('login-failure-identifier', identifier);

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
        deactivatedAt: true,
        deletionScheduledAt: true,
        recoveryRestrictedAt: true,
        createdAt: true,
        mfaFactor: { select: { status: true } },
        profile: {
          select: {
            username: true,
            displayName: true,
            bio: true,
            avatarUrl: true,
            bannerUrl: true,
            interests: true,
            visibility: true,
          },
        },
      },
    });

    const passwordHashToTest = user?.passwordHash ?? DUMMY_PASSWORD_HASH;

    const isPasswordValid = await verifyPassword(dto.password, passwordHashToTest);

    const now = new Date();
    const lifecycleStatusEligible =
      user?.status === 'ACTIVE' ||
      user?.status === 'DEACTIVATED' ||
      (user?.status === 'PENDING_DELETION' &&
        user.deletionScheduledAt !== null &&
        user.deletionScheduledAt > now);
    const validCredentials =
      user !== null &&
      lifecycleStatusEligible &&
      user.emailVerifiedAt !== null &&
      user.recoveryRestrictedAt === null &&
      isPasswordValid;

    if (!validCredentials || !user) {
      const rateLimitMessage = 'Too many login attempts. Try again later.';
      await this.consumeRateLimit('login-failure-ip', ipAddress, true, rateLimitMessage);
      await this.consumeRateLimit('login-failure-identifier', identifier, true, rateLimitMessage);
      await this.authSessionService.recordLoginFailure(user?.id ?? null, {
        ipAddress,
        identifier,
      });
      throw new UnauthorizedException('Invalid credentials');
    }

    if (user.mfaFactor?.status === 'ACTIVE') {
      return this.mfaService.createLoginChallenge(user.id, { ipAddress });
    }

    const accountLifecycle = user.status === 'ACTIVE'
      ? null
      : await this.accountLifecycleService.reactivateAfterLogin(user.id, user.status);
    const {
      passwordHash: _passwordHash,
      mfaFactor: _mfaFactor,
      recoveryRestrictedAt: _recoveryRestrictedAt,
      deactivatedAt: _deactivatedAt,
      deletionScheduledAt: _deletionScheduledAt,
      ...authenticatedUser
    } = user;
    const session = await this.authSessionService.createSession(
      {
        id: user.id,
        email: user.email,
        username: user.profile?.username,
      },
      {
        ipAddress,
        identifier,
        ...(userAgent ? { userAgent } : {}),
      },
    );

    return {
      user: { ...authenticatedUser, status: 'ACTIVE' },
      accessToken: session.accessToken,
      refreshToken: session.refreshToken,
      ...(accountLifecycle ? { accountLifecycleAction: accountLifecycle.action } : {}),
    };
  }

  async getAuthenticatedUser(userId: string) {
    const user = await this.prisma.user.findFirst({
      where: {
        id: userId,
        status: 'ACTIVE',
        emailVerifiedAt: { not: null },
        recoveryRestrictedAt: null,
      },
      select: {
        id: true,
        email: true,
        emailVerifiedAt: true,
        status: true,
        createdAt: true,
        profile: {
          select: {
            username: true,
            displayName: true,
            bio: true,
            avatarUrl: true,
            bannerUrl: true,
            interests: true,
            visibility: true,
          },
        },
      },
    });

    if (!user) {
      throw new UnauthorizedException('Invalid or expired session');
    }

    return user;
  }

  async getReviewerRoles(userId: string): Promise<RecoveryReviewerRole[]> {
    const grants = await this.prisma.recoveryReviewerGrant.findMany({
      where: {
        userId,
        revokedAt: null,
      },
      select: {
        role: true,
      },
      orderBy: {
        role: 'asc',
      },
    });

    return grants.map(({ role }) => role);
  }

  async verifyMfaLogin(
    challenge: string,
    code: string,
    clientAddress = '',
    userAgent?: string,
  ) {
    const ipAddress = clientAddress || 'unknown';
    const user = await this.mfaService.verifyLoginChallenge(
      challenge,
      code,
      {
        ipAddress,
        ...(userAgent ? { userAgent } : {}),
      },
    );
    const accountLifecycle = user.status === 'ACTIVE'
      ? null
      : await this.accountLifecycleService.reactivateAfterLogin(user.id, user.status);
    const session = await this.authSessionService.createSession(
      {
        id: user.id,
        email: user.email,
        username: user.profile?.username,
      },
      {
        ipAddress,
        ...(userAgent ? { userAgent } : {}),
      },
    );
    const {
      recoveryRestrictedAt: _recoveryRestrictedAt,
      deactivatedAt: _deactivatedAt,
      deletionScheduledAt: _deletionScheduledAt,
      ...authenticatedUser
    } = user;
    return {
      user: { ...authenticatedUser, status: 'ACTIVE' },
      accessToken: session.accessToken,
      refreshToken: session.refreshToken,
      ...(accountLifecycle ? { accountLifecycleAction: accountLifecycle.action } : {}),
    };
  }

  async changePassword(
    userId: string,
    currentPassword: string,
    newPassword: string,
    sessionId: string,
    assertion: string | undefined,
  ) {
    if (newPassword.length < 8) {
      throw new BadRequestException('Password must be at least 8 characters long.');
    }

    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: { id: true, email: true, passwordHash: true },
    });
    if (
      !user?.passwordHash ||
      !(await verifyPassword(currentPassword, user.passwordHash))
    ) {
      throw new UnauthorizedException('Invalid credentials');
    }

    const passwordHash = await hashPassword(newPassword);
    const now = new Date();
    await this.prisma.$transaction((transaction) =>
      this.mfaService.consumeStepUpInTransaction(
        transaction,
        assertion,
        userId,
        sessionId,
        'password.change',
        now,
      ),
    );
    await this.prisma.$transaction(async (transaction) => {
      const activeSession = await transaction.authSession.findFirst({
        where: {
          id: sessionId,
          userId,
          revokedAt: null,
          idleExpiresAt: { gt: now },
          absoluteExpiresAt: { gt: now },
        },
        select: { id: true },
      });
      if (!activeSession) {
        throw new UnauthorizedException('An active session is required.');
      }
      const updated = await transaction.user.updateMany({
        where: { id: user.id, passwordHash: user.passwordHash },
        data: { passwordHash },
      });
      if (updated.count !== 1) {
        throw new UnauthorizedException('Invalid credentials');
      }

      await transaction.mfaLoginChallenge.deleteMany({ where: { userId: user.id } });
      await this.authSessionService.revokeUserSessionsWithinTransaction(
        transaction,
        user.id,
        'password_changed',
        now,
      );
      await transaction.authAuditEvent.create({
        data: {
          eventType: 'password_change',
          outcome: 'success',
          reason: 'sessions_revoked',
          userId: user.id,
        },
      });
      await this.recoveryNotifications.enqueueSecurityNotice(transaction, {
        email: user.email,
        eventType: 'password-changed',
      });
    });
    return { changed: true };
  }

  async updateProfileWithStepUp(
    userId: string,
    sessionId: string,
    assertion: string | undefined,
    dto: UpdateProfileDto,
  ) {
    await this.prisma.$transaction((transaction) =>
      this.mfaService.consumeStepUpInTransaction(
        transaction,
        assertion,
        userId,
        sessionId,
        'profile.settings.access',
      ),
    );
    return this.updateProfile(userId, dto);
  }

  async updateProfile(userId: string, dto: UpdateProfileDto) {
    if (dto.representationType === 'ORGANIZATION') {
      if (!dto.organizationName?.trim()) {
        throw new BadRequestException('Organization name is required for organization profiles.');
      }
      dto.organizationName = dto.organizationName.trim();
    } else if (dto.representationType === 'INDIVIDUAL') {
      dto.organizationName = null;
    } else if (dto.organizationName !== undefined && dto.organizationName !== null) {
      throw new BadRequestException('Representation type must be organization for an organization name.');
    }

    if (
      dto.username !== undefined &&
      (typeof dto.username !== 'string' || !isValidFolkId(dto.username))
    ) {
      throw new BadRequestException('Enter a valid Folk ID.');
    }

    const requestedUsername = dto.username === undefined
      ? undefined
      : normalizeFolkId(dto.username);
    const updateData: Prisma.ProfileUncheckedUpdateInput = { ...dto };
    if (requestedUsername !== undefined) delete updateData.username;

    try {
      return await this.prisma.$transaction(async (transaction) => {
        let usernameChanged = false;
        if (requestedUsername !== undefined) {
          await transaction.$queryRaw`
            SELECT "id" FROM "Profile"
            WHERE "userId" = ${userId}
            FOR UPDATE
          `;
          const currentProfile = await transaction.profile.findUnique({
            where: { userId },
            select: { username: true, folkIdChangedAt: true },
          });
          if (!currentProfile) throw new NotFoundException('Profile not found.');

          if (currentProfile.username !== requestedUsername) {
            const now = new Date();
            const nextChangeAt =
              currentProfile.folkIdChangedAt.getTime() +
              FOLK_ID_CHANGE_INTERVAL_MS;
            if (now.getTime() < nextChangeAt) {
              throw new ConflictException(
                'Folk ID can be changed once every 30 days.',
              );
            }
            updateData.username = requestedUsername;
            updateData.folkIdChangedAt = now;
            usernameChanged = true;
          }
        }

        if (Object.keys(updateData).length > 0) {
          await transaction.profile.update({
            where: { userId },
            data: updateData,
          });
        }

        const changedFields = Object.keys(dto)
          .filter((field) => field !== 'username' || usernameChanged)
          .sort()
          .join(',');
        if (changedFields) {
          await transaction.authAuditEvent.create({
            data: {
              userId,
              eventType: 'profile_change',
              outcome: 'success',
              reason: `fields:${changedFields}`.slice(0, 64),
            },
          });
        }

        const user = await transaction.user.findUnique({
          where: { id: userId },
          select: {
            id: true,
            createdAt: true,
            profile: {
              select: {
                username: true,
                displayName: true,
                representationType: true,
                organizationName: true,
                legalName: true,
                bio: true,
                avatarUrl: true,
                bannerUrl: true,
                interests: true,
                visibility: true,
              },
            },
          },
        });
        if (!user) throw new NotFoundException('User not found');
        return user;
      });
    } catch (error) {
      if (isUniqueConstraintFor(error, 'username')) {
        throw new ConflictException('This Folk ID is already in use.');
      }
      throw error;
    }
  }
}