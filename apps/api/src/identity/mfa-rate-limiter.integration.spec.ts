import { randomBytes, randomUUID } from 'node:crypto';
import { ConfigService } from '@nestjs/config';
import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from '@prisma/client';
import { Pool } from 'pg';
import { MfaRateLimiter } from './mfa-rate-limiter';
import type { PrismaService } from '../prisma/prisma.service';

const enabled = process.env.REHEARSAL_MFA_INTEGRATION === 'true';
const databaseUrl = process.env.REHEARSAL_DATABASE_URL;

function isRehearsalDatabaseUrl(value: string | undefined): boolean {
  if (!value) return false;
  try {
    const url = new URL(value);
    return (
      ['postgres:', 'postgresql:'].includes(url.protocol) &&
      ['127.0.0.1', 'localhost', '[::1]'].includes(url.hostname) &&
      url.port === '5432' &&
      url.search === '' &&
      url.hash === '' &&
      decodeURIComponent(url.pathname.slice(1)) === 'folktuk_rehearsal' &&
      decodeURIComponent(url.username) === 'folktuk_rehearsal'
    );
  } catch {
    return false;
  }
}

if (enabled && !isRehearsalDatabaseUrl(databaseUrl)) {
  throw new Error(
    'MFA rehearsal requires the local folktuk_rehearsal database URL.',
  );
}

const describeWhenEnabled = enabled ? describe : describe.skip;

describeWhenEnabled('MFA rate limiter PostgreSQL rehearsal', () => {
  let prisma: PrismaClient;
  let limiter: MfaRateLimiter;

  beforeAll(() => {
    const pool = new Pool({ connectionString: databaseUrl, max: 8 });
    prisma = new PrismaClient({ adapter: new PrismaPg(pool) });
    limiter = new MfaRateLimiter(
      prisma as unknown as PrismaService,
      new ConfigService({ MFA_RATE_LIMIT_MAX_ATTEMPTS: '2' }),
    );
  });

  afterAll(async () => {
    if (prisma) await prisma.$disconnect();
  });

  it('limits concurrent reservations and persists failed attempts atomically', async () => {
    const userId = `rehearsal-${randomUUID()}`;
    const clientIp = `2001:db8:${randomBytes(12)
      .toString('hex')
      .replace(/(.{4})/g, '$1:')
      .slice(0, -1)}`;
    const requests = await Promise.allSettled(
      Array.from({ length: 8 }, async () => {
        for (let retry = 0; retry < 5; retry += 1) {
          try {
            return await limiter.reserveAttempt('mfa-totp', userId, clientIp);
          } catch (error) {
            if (
              error instanceof Error &&
              'getStatus' in error &&
              typeof error.getStatus === 'function' &&
              error.getStatus() === 503 &&
              retry < 4
            ) {
              await new Promise((resolve) => setTimeout(resolve, 10 + retry * 10));
              continue;
            }
            throw error;
          }
        }
        throw new Error('MFA reservation retry limit reached.');
      }),
    );

    const reservations = requests
      .filter(
        (result): result is PromiseFulfilledResult<
          Awaited<ReturnType<MfaRateLimiter['reserveAttempt']>>
        > => result.status === 'fulfilled',
      )
      .map((result) => result.value);
    expect(reservations).toHaveLength(2);
    expect(
      requests
        .filter(
          (result): result is PromiseRejectedResult =>
            result.status === 'rejected',
        )
        .every(
          ({ reason }) =>
            reason instanceof Error &&
            'getStatus' in reason &&
            typeof reason.getStatus === 'function' &&
            reason.getStatus() === 429,
        ),
    ).toBe(true);

    const keyHashes = reservations.flatMap(({ attempts }) =>
      attempts.map(({ keyHash }) => keyHash),
    );
    expect(
      await prisma.mfaVerificationAttempt.count({
        where: {
          operation: 'mfa-totp',
          status: 'PENDING',
          keyHash: { in: keyHashes },
        },
      }),
    ).toBe(4);

    await Promise.all(
      reservations.map((reservation) => limiter.recordFailure(reservation)),
    );
    expect(
      await prisma.mfaVerificationAttempt.count({
        where: {
          operation: 'mfa-totp',
          status: 'FAILED',
          keyHash: { in: keyHashes },
        },
      }),
    ).toBe(4);
    const blockedAttempt = await limiter
      .reserveAttempt('mfa-totp', userId, clientIp)
      .then(
        () => null,
        (error: unknown) => error,
      );
    expect(
      blockedAttempt instanceof Error &&
        'getStatus' in blockedAttempt &&
        typeof blockedAttempt.getStatus === 'function' &&
        blockedAttempt.getStatus(),
    ).toBe(429);
  });
});
