import { ConfigService } from '@nestjs/config';
import { jest } from '@jest/globals';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import {
  calculateMfaBlockDuration,
  MfaRateLimiter,
  validateMfaRateLimitConfiguration,
} from './mfa-rate-limiter';

interface AttemptRow {
  id: string;
  operation: string;
  keyHash: string;
  status: 'PENDING' | 'FAILED' | 'SUCCEEDED';
  createdAt: Date;
  completedAt: Date | null;
  reservationExpiresAt: Date | null;
}

interface RateLimitRow {
  id: string;
  operation: string;
  keyHash: string;
  attempts: number;
  failureStreak: number;
  windowStartedAt: Date;
  blockedUntil: Date | null;
  lastSuccessAt: Date | null;
  updatedAt: Date;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

function matches(row: object, where: Record<string, unknown>) {
  return Object.entries(where).every(([field, expected]) => {
    const actual = Object.entries(row).find(([key]) => key === field)?.[1];
    if (!isRecord(expected)) return actual === expected;
    if ('in' in expected && Array.isArray(expected.in)) {
      return expected.in.includes(actual);
    }
    const actualTime = actual instanceof Date ? actual.getTime() : Number(actual);
    if ('lt' in expected) {
      const expectedTime =
        expected.lt instanceof Date
          ? expected.lt.getTime()
          : Number(expected.lt);
      return actualTime < expectedTime;
    }
    if ('lte' in expected) {
      const expectedTime =
        expected.lte instanceof Date
          ? expected.lte.getTime()
          : Number(expected.lte);
      return actualTime <= expectedTime;
    }
    if ('gt' in expected) {
      const expectedTime =
        expected.gt instanceof Date
          ? expected.gt.getTime()
          : Number(expected.gt);
      return actualTime > expectedTime;
    }
    if ('gte' in expected) {
      const expectedTime =
        expected.gte instanceof Date
          ? expected.gte.getTime()
          : Number(expected.gte);
      return actualTime >= expectedTime;
    }
    return false;
  });
}

function createHarness(maxAttempts = '5') {
  const attempts: AttemptRow[] = [];
  const rateLimits: RateLimitRow[] = [];
  let nextId = 0;
  let transactionTail: Promise<void> = Promise.resolve();

  const findRateLimit = (operation: string, keyHash: string) =>
    rateLimits.find(
      (row) => row.operation === operation && row.keyHash === keyHash,
    );

  const deleteAttempts = async (input: {
    where: Record<string, unknown>;
  }) => {
    const before = attempts.length;
    for (let index = attempts.length - 1; index >= 0; index -= 1) {
      if (matches(attempts[index], input.where)) attempts.splice(index, 1);
    }
    return { count: before - attempts.length };
  };
  const deleteRateLimits = async (input: {
    where: Record<string, unknown>;
  }) => {
    const before = rateLimits.length;
    for (let index = rateLimits.length - 1; index >= 0; index -= 1) {
      if (matches(rateLimits[index], input.where)) rateLimits.splice(index, 1);
    }
    return { count: before - rateLimits.length };
  };

  const transaction = {
    verificationRateLimit: {
      upsert: jest.fn(async (input: {
        where: { operation_keyHash: { operation: string; keyHash: string } };
        create: Partial<RateLimitRow> & {
          operation: string;
          keyHash: string;
          windowStartedAt: Date;
        };
        update: Partial<RateLimitRow>;
      }) => {
        const { operation, keyHash } = input.where.operation_keyHash;
        let row = findRateLimit(operation, keyHash);
        if (!row) {
          row = {
            id: `limit-${++nextId}`,
            attempts: 0,
            failureStreak: 0,
            blockedUntil: null,
            lastSuccessAt: null,
            updatedAt: new Date(),
            ...input.create,
          };
          rateLimits.push(row);
        } else {
          Object.assign(row, input.update);
        }
        return row;
      }),
      update: jest.fn(async (input: {
        where: { operation_keyHash: { operation: string; keyHash: string } };
        data: Partial<RateLimitRow>;
      }) => {
        const row = findRateLimit(
          input.where.operation_keyHash.operation,
          input.where.operation_keyHash.keyHash,
        );
        if (!row) throw new Error('Rate-limit state was not found.');
        Object.assign(row, input.data);
        return row;
      }),
    },
    mfaVerificationAttempt: {
      count: jest.fn(async (input: { where: Record<string, unknown> }) =>
        attempts.filter((row) => matches(row, input.where)).length,
      ),
      create: jest.fn(async (input: {
        data: Omit<AttemptRow, 'id' | 'completedAt'>;
        select: { id: true };
      }) => {
        const row: AttemptRow = {
          id: `attempt-${++nextId}`,
          completedAt: null,
          ...input.data,
        };
        attempts.push(row);
        return { id: row.id };
      }),
      updateMany: jest.fn(async (input: {
        where: Record<string, unknown>;
        data: Partial<AttemptRow>;
      }) => {
        const rows = attempts.filter((row) => matches(row, input.where));
        rows.forEach((row) => Object.assign(row, input.data));
        return { count: rows.length };
      }),
      deleteMany: jest.fn(deleteAttempts),
    },
  };

  const prisma = {
    verificationRateLimit: { deleteMany: jest.fn(deleteRateLimits) },
    mfaVerificationAttempt: { deleteMany: jest.fn(deleteAttempts) },
    $transaction: jest.fn(async (work: unknown, options?: unknown) => {
      if (Array.isArray(work)) return Promise.all(work);
      const previous = transactionTail;
      let release!: () => void;
      transactionTail = new Promise<void>((resolve) => {
        release = resolve;
      });
      await previous;
      const attemptSnapshot = attempts.map((row) => ({ ...row }));
      const rateLimitSnapshot = rateLimits.map((row) => ({ ...row }));
      try {
        return await (
          work as (tx: typeof transaction) => Promise<unknown>
        )(transaction);
      } catch (error) {
        attempts.splice(0, attempts.length, ...attemptSnapshot);
        rateLimits.splice(0, rateLimits.length, ...rateLimitSnapshot);
        throw error;
      } finally {
        release();
      }
    }),
  };
  const limiter = new MfaRateLimiter(
    prisma as unknown as PrismaService,
    { get: jest.fn().mockReturnValue(maxAttempts) } as unknown as ConfigService,
  );
  return { limiter, prisma, transaction, attempts, rateLimits };
}

describe('MFA verification rate limiting', () => {
  const baseTime = new Date('2026-12-13T12:00:00.000Z');

  it('defaults to five attempts and rejects out-of-range configuration', () => {
    expect(validateMfaRateLimitConfiguration({})).toBe(5);
    expect(
      validateMfaRateLimitConfiguration({
        MFA_RATE_LIMIT_MAX_ATTEMPTS: '100',
      }),
    ).toBe(100);
    for (const value of ['0', '101', '1.2', 'invalid']) {
      expect(() =>
        validateMfaRateLimitConfiguration({
          MFA_RATE_LIMIT_MAX_ATTEMPTS: value,
        }),
      ).toThrow('MFA_RATE_LIMIT_MAX_ATTEMPTS');
    }
  });

  it('reserves attempts atomically across concurrent requests for the same scopes', async () => {
    const harness = createHarness('3');
    const results = await Promise.allSettled(
      Array.from({ length: 8 }, () =>
        harness.limiter.reserveAttempt(
          'mfa-totp',
          'user-42',
          '192.0.2.10',
          baseTime,
        ),
      ),
    );

    expect(results.filter((result) => result.status === 'fulfilled')).toHaveLength(3);
    expect(results.filter((result) => result.status === 'rejected')).toHaveLength(5);
    expect(harness.attempts).toHaveLength(6);
    expect(
      harness.prisma.$transaction.mock.calls
        .filter(([work]) => !Array.isArray(work))
        .every(([, options]) =>
          isRecord(options) &&
          options.isolationLevel === Prisma.TransactionIsolationLevel.Serializable,
        ),
    ).toBe(true);
  });

  it('keeps concurrent failures and reservations when another attempt succeeds', async () => {
    const harness = createHarness('2');
    const failedAttempt = await harness.limiter.reserveAttempt(
      'mfa-totp',
      'user-42',
      '192.0.2.10',
      baseTime,
    );
    const successfulAttempt = await harness.limiter.reserveAttempt(
      'mfa-totp',
      'user-42',
      '192.0.2.10',
      new Date(baseTime.getTime() + 1),
    );
    await harness.limiter.recordFailure(
      failedAttempt,
      new Date(baseTime.getTime() + 1),
    );
    await harness.limiter.recordSuccess(
      successfulAttempt,
      new Date(baseTime.getTime() + 3),
    );

    expect(harness.attempts.filter((attempt) => attempt.status === 'FAILED')).toHaveLength(2);
    expect(harness.attempts.filter((attempt) => attempt.status === 'SUCCEEDED')).toHaveLength(2);
    expect(harness.attempts).toHaveLength(4);
    expect(
      harness.rateLimits.every(
        (state) => state.lastSuccessAt?.getTime() === baseTime.getTime() + 1,
      ),
    ).toBe(true);

    const anotherReservation = await harness.limiter.reserveAttempt(
      'mfa-totp',
      'user-42',
      '192.0.2.10',
      new Date(baseTime.getTime() + 4),
    );
    await expect(
      harness.limiter.reserveAttempt(
        'mfa-totp',
        'user-42',
        '192.0.2.10',
        new Date(baseTime.getTime() + 5),
      ),
    ).rejects.toThrow('Too many verification attempts.');
    expect(
      harness.attempts.filter((attempt) => attempt.status === 'PENDING'),
    ).toHaveLength(2);
    await harness.limiter.recordSuccess(
      anotherReservation,
      new Date(baseTime.getTime() + 6),
    );
  });

  it('fails closed when a reservation expires before it is finalized', async () => {
    const harness = createHarness();
    const reservation = await harness.limiter.reserveAttempt(
      'mfa-totp',
      'user-42',
      '192.0.2.10',
      baseTime,
    );

    await expect(
      harness.limiter.recordFailure(
        reservation,
        new Date(reservation.expiresAt.getTime()),
      ),
    ).rejects.toThrow('Verification is temporarily unavailable.');
  });

  it('fails closed when the database cannot reserve an attempt', async () => {
    const harness = createHarness();
    await harness.limiter.reserveAttempt(
      'mfa-totp',
      'user-42',
      '192.0.2.10',
      baseTime,
    );
    harness.prisma.$transaction.mockRejectedValueOnce(
      new Error('database unavailable'),
    );

    await expect(
      harness.limiter.reserveAttempt(
        'mfa-totp',
        'user-42',
        '192.0.2.10',
        new Date(baseTime.getTime() + 1),
      ),
    ).rejects.toThrow('database unavailable');
    expect(harness.attempts).toHaveLength(2);
  });

  it('applies increasing blocks only after new failures reach the threshold', async () => {
    const harness = createHarness('2');
    const first = await harness.limiter.reserveAttempt(
      'mfa-totp',
      'user-42',
      '192.0.2.10',
      baseTime,
    );
    const second = await harness.limiter.reserveAttempt(
      'mfa-totp',
      'user-42',
      '192.0.2.10',
      new Date(baseTime.getTime() + 1),
    );
    await harness.limiter.recordFailure(
      first,
      new Date(baseTime.getTime() + 2),
    );
    await harness.limiter.recordFailure(
      second,
      new Date(baseTime.getTime() + 3),
    );

    const firstBlockExpiresAt = new Date(
      baseTime.getTime() + 3 + 10 * 60 * 1000,
    );
    expect(harness.rateLimits[0].blockedUntil).toEqual(firstBlockExpiresAt);
    await expect(
      harness.limiter.reserveAttempt(
        'mfa-totp',
        'user-42',
        '192.0.2.10',
        new Date(firstBlockExpiresAt.getTime() - 1),
      ),
    ).rejects.toThrow('Too many verification attempts.');

    const nextStart = new Date(firstBlockExpiresAt.getTime() + 1);
    const third = await harness.limiter.reserveAttempt(
      'mfa-totp',
      'user-42',
      '192.0.2.10',
      nextStart,
    );
    const fourth = await harness.limiter.reserveAttempt(
      'mfa-totp',
      'user-42',
      '192.0.2.10',
      new Date(nextStart.getTime() + 1),
    );
    await harness.limiter.recordFailure(
      third,
      new Date(nextStart.getTime() + 2),
    );
    await harness.limiter.recordFailure(
      fourth,
      new Date(nextStart.getTime() + 3),
    );

    expect(harness.rateLimits[0].blockedUntil).toEqual(
      new Date(nextStart.getTime() + 3 + 20 * 60 * 1000),
    );
  });

  it('preserves doubling progression and reaches the exact 24-hour cap', () => {
    const minute = 60 * 1000;
    expect(
      Array.from({ length: 10 }, (_, streak) =>
        calculateMfaBlockDuration(streak),
      ),
    ).toEqual([
      10 * minute,
      20 * minute,
      40 * minute,
      80 * minute,
      160 * minute,
      320 * minute,
      640 * minute,
      1280 * minute,
      24 * 60 * minute,
      24 * 60 * minute,
    ]);
    expect(calculateMfaBlockDuration(8)).toBe(24 * 60 * minute);
    expect(calculateMfaBlockDuration(Number.MAX_SAFE_INTEGER)).toBe(
      24 * 60 * minute,
    );
  });

  it('stores only scoped hashes for separate account and IP keys', async () => {
    const harness = createHarness();
    const reservation = await harness.limiter.reserveAttempt(
      'mfa-totp',
      'user-42',
      '192.0.2.10',
      baseTime,
    );

    expect(reservation.attempts).toHaveLength(2);
    expect(
      reservation.attempts.every(({ keyHash }) => /^[a-f0-9]{64}$/.test(keyHash)),
    ).toBe(true);
    expect(JSON.stringify(reservation)).not.toContain('user-42');
    expect(JSON.stringify(reservation)).not.toContain('192.0.2.10');
  });
});
