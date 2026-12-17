import {
  HttpException,
  HttpStatus,
  Injectable,
  ServiceUnavailableException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { createHash } from 'node:crypto';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';

const FAILURE_WINDOW_MS = 10 * 60 * 1000;
const RESERVATION_LIFETIME_MS = FAILURE_WINDOW_MS;
const RETENTION_MS = 7 * 24 * 60 * 60 * 1000;
const INITIAL_BLOCK_MS = 10 * 60 * 1000;
const MAX_BLOCK_MS = 24 * 60 * 60 * 1000;
const MAX_BLOCK_EXPONENT = 8;
const MAX_SERIALIZATION_RETRIES = 3;
const MAX_FAILURE_STREAK = 16;
const RATE_LIMIT_OPERATIONS = [
  'mfa-totp',
  'mfa-backup-code',
  'mfa-password',
];

interface RateLimitKey {
  operation: string;
  keyHash: string;
}

interface ReservedAttempt extends RateLimitKey {
  id: string;
}

export interface MfaAttemptReservation {
  startedAt: Date;
  expiresAt: Date;
  attempts: ReservedAttempt[];
}

type AttemptOutcome = 'FAILED' | 'SUCCEEDED';

export function validateMfaRateLimitConfiguration(
  config: Record<string, unknown>,
): number {
  const configured = config.MFA_RATE_LIMIT_MAX_ATTEMPTS;
  if (configured === undefined) return 5;
  const value =
    typeof configured === 'number'
      ? configured
      : typeof configured === 'string' && /^\d+$/.test(configured)
        ? Number(configured)
        : NaN;
  if (!Number.isInteger(value) || value < 1 || value > 100) {
    throw new Error('MFA_RATE_LIMIT_MAX_ATTEMPTS must be an integer from 1 to 100.');
  }
  return value;
}

export function calculateMfaBlockDuration(failureStreak: number): number {
  const exponent = Number.isFinite(failureStreak)
    ? Math.min(Math.max(Math.floor(failureStreak), 0), MAX_BLOCK_EXPONENT)
    : failureStreak > 0
      ? MAX_BLOCK_EXPONENT
      : 0;
  return Math.min(INITIAL_BLOCK_MS * 2 ** exponent, MAX_BLOCK_MS);
}

@Injectable()
export class MfaRateLimiter {
  private readonly maxAttempts: number;
  private lastCleanupAt = 0;

  constructor(
    private readonly prisma: PrismaService,
    configService: ConfigService,
  ) {
    this.maxAttempts = validateMfaRateLimitConfiguration({
      MFA_RATE_LIMIT_MAX_ATTEMPTS: configService.get<string>(
        'MFA_RATE_LIMIT_MAX_ATTEMPTS',
      ),
    });
  }

  async reserveAttempt(
    operation: string,
    userId: string | undefined,
    clientIp: string,
    now = new Date(),
  ): Promise<MfaAttemptReservation> {
    await this.cleanupExpired(now);
    const keys = this.createKeys(operation, userId, clientIp).sort(compareKeys);
    const expiresAt = new Date(now.getTime() + RESERVATION_LIFETIME_MS);
    const reservation = await this.runSerializable(async (transaction) => {
      const prepared: Array<{
        key: RateLimitKey;
        windowStart: Date;
        activeCount: number;
      }> = [];
      let blocked = false;

      for (const key of keys) {
        const state = await this.lockRateLimitKey(transaction, key, now);
        const windowStart = new Date(now.getTime() - FAILURE_WINDOW_MS);
        const completedAt = failureTimestampFilter(
          windowStart,
          state.lastSuccessAt,
        );
        const failedCount =
          await transaction.mfaVerificationAttempt.count({
            where: {
              ...key,
              status: 'FAILED',
              completedAt,
            },
          });
        const pendingCount =
          await transaction.mfaVerificationAttempt.count({
            where: {
              ...key,
              status: 'PENDING',
              reservationExpiresAt: { gt: now },
            },
          });
        const activeCount = failedCount + pendingCount;

        if (state.blockedUntil && state.blockedUntil > now) {
          blocked = true;
        } else if (activeCount >= this.maxAttempts) {
          blocked = true;
          if (failedCount >= this.maxAttempts) {
            const failureStreak = state.failureStreak;
            await transaction.verificationRateLimit.update({
              where: {
                operation_keyHash: {
                  operation: key.operation,
                  keyHash: key.keyHash,
                },
              },
              data: {
                attempts: activeCount,
                windowStartedAt: windowStart,
                blockedUntil: new Date(
                  now.getTime() + calculateMfaBlockDuration(failureStreak),
                ),
                failureStreak: Math.min(
                  failureStreak + 1,
                  MAX_FAILURE_STREAK,
                ),
              },
            });
          }
        }
        prepared.push({ key, windowStart, activeCount });
      }

      if (blocked) return null;

      const attempts: ReservedAttempt[] = [];
      for (const { key, windowStart, activeCount } of prepared) {
        await transaction.verificationRateLimit.update({
          where: {
            operation_keyHash: {
              operation: key.operation,
              keyHash: key.keyHash,
            },
          },
          data: {
            attempts: activeCount + 1,
            windowStartedAt: windowStart,
          },
        });
        const created = await transaction.mfaVerificationAttempt.create({
          data: {
            ...key,
            status: 'PENDING',
            createdAt: now,
            reservationExpiresAt: expiresAt,
          },
          select: { id: true },
        });
        attempts.push({ ...key, id: created.id });
      }

      return { startedAt: now, expiresAt, attempts };
    });

    if (!reservation) throw tooManyRequests();
    return reservation;
  }

  async recordFailure(
    reservation: MfaAttemptReservation,
    now = new Date(),
  ): Promise<void> {
    await this.completeAttempt(reservation, 'FAILED', now);
  }

  async recordSuccess(
    reservation: MfaAttemptReservation,
    now = new Date(),
  ): Promise<void> {
    await this.completeAttempt(reservation, 'SUCCEEDED', now);
  }

  private async completeAttempt(
    reservation: MfaAttemptReservation,
    outcome: AttemptOutcome,
    now: Date,
  ): Promise<void> {
    const keys = reservation.attempts
      .map(({ operation, keyHash }) => ({ operation, keyHash }))
      .sort(compareKeys);

    await this.runSerializable(async (transaction) => {
      const states = new Map<string, Awaited<ReturnType<typeof this.lockRateLimitKey>>>();
      for (const key of keys) {
        states.set(
          keyIdentifier(key),
          await this.lockRateLimitKey(transaction, key, now),
        );
      }

      for (const attempt of reservation.attempts) {
        const updated = await transaction.mfaVerificationAttempt.updateMany({
          where: {
            id: attempt.id,
            operation: attempt.operation,
            keyHash: attempt.keyHash,
            status: 'PENDING',
            reservationExpiresAt: { gt: now },
          },
          data: {
            status: outcome,
            completedAt: now,
            reservationExpiresAt: null,
          },
        });
        if (updated.count !== 1) {
          throw new ServiceUnavailableException(
            'Verification is temporarily unavailable.',
          );
        }
      }

      for (const key of keys) {
        const state = states.get(keyIdentifier(key));
        if (!state) {
          throw new ServiceUnavailableException(
            'Verification is temporarily unavailable.',
          );
        }
        const windowStart = new Date(now.getTime() - FAILURE_WINDOW_MS);
        const successBoundary = laterDate(
          state.lastSuccessAt,
          reservation.startedAt,
        );
        const lastSuccessAt =
          outcome === 'SUCCEEDED'
            ? successBoundary
            : state.lastSuccessAt;
        const completedAt = failureTimestampFilter(
          windowStart,
          lastSuccessAt,
        );
        const failedCount =
          await transaction.mfaVerificationAttempt.count({
            where: {
              ...key,
              status: 'FAILED',
              completedAt,
            },
          });
        const pendingCount =
          await transaction.mfaVerificationAttempt.count({
            where: {
              ...key,
              status: 'PENDING',
              reservationExpiresAt: { gt: now },
            },
          });
        const attempts = failedCount + pendingCount;
        let failureStreak = state.failureStreak;
        let blockedUntil = state.blockedUntil;

        if (outcome === 'SUCCEEDED') {
          const concurrentFailures =
            await transaction.mfaVerificationAttempt.count({
              where: {
                ...key,
                status: 'FAILED',
                completedAt: { gte: successBoundary },
              },
            });
          if (concurrentFailures === 0) {
            failureStreak = 0;
            blockedUntil = null;
          } else if (blockedUntil && blockedUntil <= now) {
            blockedUntil = null;
          }
        } else if (
          failedCount >= this.maxAttempts &&
          (!blockedUntil || blockedUntil <= now)
        ) {
          blockedUntil = new Date(
            now.getTime() + calculateMfaBlockDuration(failureStreak),
          );
          failureStreak = Math.min(
            failureStreak + 1,
            MAX_FAILURE_STREAK,
          );
        } else if (!blockedUntil || blockedUntil <= now) {
          blockedUntil = null;
        }

        await transaction.verificationRateLimit.update({
          where: {
            operation_keyHash: {
              operation: key.operation,
              keyHash: key.keyHash,
            },
          },
          data: {
            attempts,
            failureStreak,
            windowStartedAt: windowStart,
            blockedUntil,
            lastSuccessAt,
          },
        });
      }
    });
  }

  private createKeys(
    operation: string,
    userId: string | undefined,
    clientIp: string,
  ): Array<{ operation: string; keyHash: string }> {
    const keys: RateLimitKey[] = [
      {
        operation,
        keyHash: hashRateLimitKey('ip', clientIp || 'unknown'),
      },
    ];
    if (userId) {
      keys.push({
        operation,
        keyHash: hashRateLimitKey('account', userId),
      });
    }
    return keys.sort(compareKeys);
  }

  private async lockRateLimitKey(
    transaction: Prisma.TransactionClient,
    key: RateLimitKey,
    now: Date,
  ) {
    return transaction.verificationRateLimit.upsert({
      where: {
        operation_keyHash: {
          operation: key.operation,
          keyHash: key.keyHash,
        },
      },
      create: {
        operation: key.operation,
        keyHash: key.keyHash,
        windowStartedAt: now,
      },
      update: { updatedAt: now },
    });
  }

  private async runSerializable<T>(
    work: (transaction: Prisma.TransactionClient) => Promise<T>,
  ): Promise<T> {
    for (let attempt = 0; attempt < MAX_SERIALIZATION_RETRIES; attempt += 1) {
      try {
        return await this.prisma.$transaction(work, {
          isolationLevel: Prisma.TransactionIsolationLevel.Serializable,
        });
      } catch (error) {
        if (
          this.isRetryableTransactionError(error) &&
          attempt + 1 < MAX_SERIALIZATION_RETRIES
        ) {
          continue;
        }
        if (this.isRetryableTransactionError(error)) {
          throw new ServiceUnavailableException(
            'Verification is temporarily unavailable.',
          );
        }
        throw error;
      }
    }
    throw new ServiceUnavailableException(
      'Verification is temporarily unavailable.',
    );
  }

  private async cleanupExpired(now: Date): Promise<void> {
    if (now.getTime() - this.lastCleanupAt < 24 * 60 * 60 * 1000) return;
    const cutoff = new Date(now.getTime() - RETENTION_MS);
    await this.prisma.$transaction([
      this.prisma.mfaVerificationAttempt.deleteMany({
        where: { createdAt: { lt: cutoff } },
      }),
      this.prisma.verificationRateLimit.deleteMany({
        where: {
          operation: { in: RATE_LIMIT_OPERATIONS },
          updatedAt: { lt: cutoff },
        },
      }),
    ]);
    this.lastCleanupAt = now.getTime();
  }

  private isRetryableTransactionError(error: unknown): boolean {
    return (
      typeof error === 'object' &&
      error !== null &&
      'code' in error &&
      (error.code === 'P2034' || error.code === 'P2002')
    );
  }
}

function tooManyRequests(): HttpException {
  return new HttpException(
    'Too many verification attempts. Try again later.',
    HttpStatus.TOO_MANY_REQUESTS,
  );
}

function hashRateLimitKey(scope: 'account' | 'ip', value: string): string {
  return createHash('sha256')
    .update(`folktuk:mfa-rate-limit:v1:${scope}:${value}`, 'utf8')
    .digest('hex');
}

function compareKeys(left: RateLimitKey, right: RateLimitKey): number {
  return (
    left.operation.localeCompare(right.operation) ||
    left.keyHash.localeCompare(right.keyHash)
  );
}

function keyIdentifier(key: RateLimitKey): string {
  return `${key.operation}:${key.keyHash}`;
}

function failureTimestampFilter(
  windowStart: Date,
  lastSuccessAt: Date | null,
): { gt: Date } | { gte: Date } {
  return lastSuccessAt && lastSuccessAt >= windowStart
    ? { gte: lastSuccessAt }
    : { gt: windowStart };
}

function laterDate(first: Date, second: Date | null): Date;
function laterDate(first: Date | null, second: Date): Date;
function laterDate(first: Date | null, second: Date | null): Date;
function laterDate(
  first: Date | null,
  second: Date | null,
): Date {
  if (!first) return second ?? new Date(0);
  if (!second) return first;
  return first >= second ? first : second;
}
