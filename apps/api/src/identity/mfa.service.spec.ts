import { ConfigService } from '@nestjs/config';
import { describe, expect, it, jest } from '@jest/globals';
import { createHash } from 'node:crypto';
import { hashPassword } from './password-hasher';
import { getMfaRateLimitBlockDuration } from './mfa-rate-limit-policy';
import { MfaService } from './mfa.service';
import { hashBackupCode } from './backup-code-hasher';
import { generateTotpAtCounter } from './totp';

const SECRET = 'GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ';

type MfaFactorFixture = {
  id: string;
  userId?: string;
  status: string;
  secretCiphertext?: string;
  secretNonce?: string;
  secretAuthTag?: string;
  secretKeyVersion?: string;
  enrollmentExpiresAt?: Date | null;
  lastAcceptedCounter?: bigint | null;
};

type MfaUserFixture = {
  id?: string;
  email?: string;
  passwordHash?: string | null;
  status?: string;
  recoveryRestrictedAt?: Date | null;
  deletionScheduledAt?: Date | null;
  emailVerifiedAt?: Date | null;
  profile?: { username?: string };
};

function createHarness() {
  const transaction = {
    $queryRaw: jest.fn<(query: TemplateStringsArray, ...values: unknown[]) => Promise<unknown[]>>()
      .mockResolvedValue([{ id: 'challenge-1', userId: 'user-1' }]),
    user: {
      findUnique: jest.fn<(...args: unknown[]) => Promise<unknown>>().mockResolvedValue({
        id: 'user-1',
        email: 'person@example.test',
        emailVerifiedAt: new Date(),
        status: 'ACTIVE',
        recoveryRestrictedAt: null,
        deletionScheduledAt: null,
        profile: { username: 'person' },
      }),
    },
    mfaFactor: {
      create: jest.fn<(...args: unknown[]) => Promise<unknown>>().mockResolvedValue({}),
      delete: jest.fn<(...args: unknown[]) => Promise<unknown>>().mockResolvedValue({}),
      findUnique: jest.fn<(...args: unknown[]) => Promise<MfaFactorFixture | null>>(),
      updateMany: jest.fn<(args: { where: Record<string, unknown>; data: Record<string, unknown> }) => Promise<{ count: number }>>()
        .mockResolvedValue({ count: 1 }),
    },
    mfaBackupCode: {
      createMany: jest.fn<(...args: unknown[]) => Promise<unknown>>().mockResolvedValue({ count: 8 }),
      updateMany: jest.fn<(args: { where: Record<string, unknown>; data: Record<string, unknown> }) => Promise<{ count: number }>>()
        .mockResolvedValue({ count: 1 }),
      deleteMany: jest.fn<(...args: unknown[]) => Promise<unknown>>().mockResolvedValue({ count: 0 }),
    },
    mfaLoginChallenge: {
      updateMany: jest.fn<(args: { where: Record<string, unknown>; data: Record<string, unknown> }) => Promise<{ count: number }>>()
        .mockResolvedValue({ count: 1 }),
    },
    verificationRateLimit: {
      updateMany: jest.fn<(args: {
        where: Record<string, unknown>;
        data: Record<string, unknown>;
      }) => Promise<{ count: number }>>().mockResolvedValue({ count: 1 }),
    },
    authAuditEvent: {
      create: jest.fn<(args: { data: Record<string, unknown> }) => Promise<{ id: string }>>()
        .mockResolvedValue({ id: 'audit-1' }),
    },
  };
  const prisma = {
    $queryRaw: jest.fn<(query: TemplateStringsArray, ...values: unknown[]) => Promise<unknown[]>>().mockResolvedValue([]),
    $transaction: jest.fn(async (operation: (tx: typeof transaction) => Promise<unknown>) =>
      operation(transaction),
    ),
    mfaLoginChallenge: {
      create: jest.fn<(...args: unknown[]) => Promise<unknown>>().mockResolvedValue({}),
      findUnique: jest.fn<(...args: unknown[]) => Promise<unknown>>().mockResolvedValue({
        userId: 'user-1',
        expiresAt: new Date(Date.now() + 60_000),
        consumedAt: null,
      }),
    },
    user: {
      findUnique: jest.fn<(...args: unknown[]) => Promise<MfaUserFixture | null>>(),
    },
  };
  const authCrypto = {
    hashValue: jest.fn((purpose: string, value: string) => `${purpose}:${value}`),
  };
  const mfaCrypto = {
    encryptTotpSecret: jest.fn().mockReturnValue({
      ciphertext: 'encrypted-secret',
      nonce: 'secret-nonce',
      authTag: 'secret-tag',
      keyVersion: 'v1',
    }),
    decryptTotpSecret: jest.fn().mockReturnValue(SECRET),
  };
  const authSessionService = {
    revokeUserSessionsWithinTransaction: jest.fn<(...args: unknown[]) => Promise<unknown>>().mockResolvedValue({ count: 1 }),
  };
  const stepUpService = {
    consumeInTransaction: jest.fn<(...args: unknown[]) => Promise<unknown>>().mockResolvedValue(undefined),
    createInTransaction: jest.fn<(...args: unknown[]) => Promise<unknown>>().mockResolvedValue({ assertion: 'assertion' }),
  };
  const recoveryNotifications = {
    enqueueSecurityNotice: jest.fn<(...args: unknown[]) => Promise<unknown>>().mockResolvedValue({ id: 'notice-1' }),
  };
  const service = new MfaService(
    prisma as never,
    new ConfigService({ MFA_RATE_LIMIT_MAX_ATTEMPTS: '5' }),
    mfaCrypto as never,
    authCrypto as never,
    authSessionService as never,
    stepUpService as never,
    recoveryNotifications as never,
  );
  return {
    service,
    prisma,
    transaction,
    authCrypto,
    mfaCrypto,
    authSessionService,
    stepUpService,
    recoveryNotifications,
  };
}

function expectAuditCallsExcludeSecrets(calls: unknown, secrets: string[]) {
  const serialized = JSON.stringify(calls);
  for (const secret of secrets) {
    expect(serialized).not.toContain(secret);
  }
}

describe('MfaService', () => {
  it('escalates progressive MFA blocks at the configured failure-streak thresholds', () => {
    const maxAttempts = 5;

    expect(getMfaRateLimitBlockDuration(4, maxAttempts)).toBeNull();
    expect(getMfaRateLimitBlockDuration(5, maxAttempts)).toBe(15 * 60 * 1000);
    expect(getMfaRateLimitBlockDuration(9, maxAttempts)).toBe(15 * 60 * 1000);
    expect(getMfaRateLimitBlockDuration(10, maxAttempts)).toBe(60 * 60 * 1000);
    expect(getMfaRateLimitBlockDuration(19, maxAttempts)).toBe(60 * 60 * 1000);
    expect(getMfaRateLimitBlockDuration(20, maxAttempts)).toBe(24 * 60 * 60 * 1000);
    expect(getMfaRateLimitBlockDuration(21, maxAttempts)).toBe(24 * 60 * 60 * 1000);
  });

  it('stores only a hash of the pre-authentication challenge', async () => {
    const { service, prisma, authCrypto } = createHarness();

    const result = await service.createLoginChallenge('user-1', {
      ipAddress: '203.0.113.10',
    });

    expect(result).toMatchObject({ mfaRequired: true });
    expect(result.challenge).toHaveLength(43);
    expect(prisma.mfaLoginChallenge.create).toHaveBeenCalledWith({
      data: expect.objectContaining({
        userId: 'user-1',
        challengeHash: createHash('sha256').update(result.challenge).digest('hex'),
      }),
    });
  });

  it('audits MFA enrollment without recording the provisioning secret or assertion', async () => {
    const { service, transaction } = createHarness();

    const result = await service.startEnrollment(
      'user-1',
      'session-1',
      'enrollment-assertion-secret',
      'person@example.test',
      { ipAddress: '203.0.113.10' },
    );

    expect(transaction.authAuditEvent.create).toHaveBeenCalledWith({
      data: expect.objectContaining({
        eventType: 'mfa_enrollment',
        outcome: 'pending',
        userId: 'user-1',
        sessionId: 'session-1',
      }),
    });
    const provisionedSecret = new URL(result.provisioningUri).searchParams.get('secret');
    expect(provisionedSecret).toBeTruthy();
    expectAuditCallsExcludeSecrets(
      transaction.authAuditEvent.create.mock.calls,
      ['enrollment-assertion-secret', provisionedSecret!],
    );
  });

  it('activates only a valid pending factor and returns one-time high-entropy backup codes', async () => {
    jest.useFakeTimers();
    jest.setSystemTime(new Date('2026-11-15T00:00:00.000Z'));
    try {
      const {
        service,
        prisma,
        transaction,
        authSessionService,
        stepUpService,
        recoveryNotifications,
      } = createHarness();
      const factor = {
        id: 'factor-1',
        userId: 'user-1',
        status: 'PENDING',
        secretCiphertext: 'ciphertext',
        secretNonce: 'nonce',
        secretAuthTag: 'tag',
        secretKeyVersion: 'v1',
        enrollmentExpiresAt: new Date(Date.now() + 60_000),
        lastAcceptedCounter: null,
      };
      transaction.mfaFactor.findUnique.mockResolvedValue(factor);
      const currentCounter = BigInt(Math.floor(Date.now() / 30_000));
      const code = generateTotpAtCounter(SECRET, currentCounter);

      const result = await service.confirmEnrollment(
        'user-1',
        'session-1',
        'step-up-assertion',
        code,
        { ipAddress: '203.0.113.10' },
      );

      expect(result.enabled).toBe(true);
      expect(result.backupCodes).toHaveLength(8);
      expect(new Set(result.backupCodes).size).toBe(8);
      expect(result.backupCodes.every((item) => /^[A-F0-9]{32}$/.test(item))).toBe(true);
      expect(transaction.mfaBackupCode.createMany).toHaveBeenCalledWith({
        data: result.backupCodes.map((backupCode) => ({
          userId: 'user-1',
          codeHash: hashBackupCode(backupCode),
        })),
      });
      expect(JSON.stringify(transaction.mfaBackupCode.createMany.mock.calls[0]))
        .not.toContain(result.backupCodes[0]);
      expect(stepUpService.consumeInTransaction).toHaveBeenCalledWith(
        transaction,
        'step-up-assertion',
        'user-1',
        'session-1',
        'mfa.enrollment.confirm',
        expect.any(Date),
      );
      expect(authSessionService.revokeUserSessionsWithinTransaction).toHaveBeenCalledWith(
        transaction,
        'user-1',
        'mfa_material_changed',
        expect.any(Date),
      );
      expect(recoveryNotifications.enqueueSecurityNotice).toHaveBeenCalledWith(
        transaction,
        { email: 'person@example.test', eventType: 'mfa-enabled' },
      );
      expect(transaction.authAuditEvent.create).toHaveBeenCalledWith({
        data: expect.objectContaining({
          eventType: 'mfa_activation',
          outcome: 'success',
          userId: 'user-1',
          sessionId: 'session-1',
        }),
      });
      expect(transaction.authAuditEvent.create).toHaveBeenCalledWith({
        data: expect.objectContaining({
          eventType: 'mfa_backup_codes',
          outcome: 'success',
          reason: 'generated',
        }),
      });
      const rateLimitOperations = prisma.$queryRaw.mock.calls.flatMap((call) => call.slice(1));
      expect(rateLimitOperations).toContain('mfa-account');
      expect(rateLimitOperations).toContain('mfa-ip');
      expect(rateLimitOperations).not.toContain('backup-code-account');
      expect(rateLimitOperations).not.toContain('backup-code-ip');
      expect(transaction.verificationRateLimit.updateMany.mock.calls.map(
        ([call]) => call.where.operation,
      )).toEqual(['mfa-account', 'mfa-ip']);
      expectAuditCallsExcludeSecrets(
        transaction.authAuditEvent.create.mock.calls,
        ['step-up-assertion', SECRET, ...result.backupCodes],
      );
    } finally {
      jest.useRealTimers();
    }
  });

  it('atomically consumes a backup code during MFA login verification', async () => {
    const { service, transaction, prisma, recoveryNotifications } = createHarness();
    const backupCode = 'A1B2C3D4E5F60718293A4B5C6D7E8F90';
    transaction.mfaFactor.findUnique.mockResolvedValue({
      id: 'factor-1',
      status: 'ACTIVE',
      secretCiphertext: 'ciphertext',
      secretNonce: 'nonce',
      secretAuthTag: 'tag',
      secretKeyVersion: 'v1',
      lastAcceptedCounter: 1n,
    });

    await expect(service.verifyLoginChallenge(
      'a'.repeat(43),
      backupCode,
      { ipAddress: '203.0.113.10' },
    )).resolves.toMatchObject({
      id: 'user-1',
      status: 'ACTIVE',
    });

    expect(transaction.mfaBackupCode.updateMany).toHaveBeenCalledWith({
      where: {
        userId: 'user-1',
        codeHash: hashBackupCode(backupCode),
        consumedAt: null,
        invalidatedAt: null,
      },
      data: { consumedAt: expect.any(Date) },
    });
    expect(transaction.mfaLoginChallenge.updateMany).toHaveBeenCalledWith({
      where: {
        id: 'challenge-1',
        consumedAt: null,
        expiresAt: { gt: expect.any(Date) },
      },
      data: { consumedAt: expect.any(Date) },
    });
    expect(recoveryNotifications.enqueueSecurityNotice).toHaveBeenCalledWith(
      transaction,
      { email: 'person@example.test', eventType: 'mfa-backup-code-used' },
    );
    expect(transaction.authAuditEvent.create).toHaveBeenCalledWith({
      data: expect.objectContaining({
        eventType: 'mfa_verification',
        outcome: 'success',
        reason: 'backup_code',
        userId: 'user-1',
      }),
    });
    const rateLimitOperations = prisma.$queryRaw.mock.calls.flatMap((call) => call.slice(1));
    expect(rateLimitOperations).toContain('backup-code-ip');
    expect(rateLimitOperations).toContain('backup-code-account');
    expect(rateLimitOperations).not.toContain('mfa-ip');
    expect(rateLimitOperations).not.toContain('mfa-account');
    expect(transaction.verificationRateLimit.updateMany.mock.calls.map(
      ([call]) => call.where.operation,
    )).toEqual(['backup-code-account', 'backup-code-ip']);
    expect(transaction.verificationRateLimit.updateMany.mock.calls.every(
      ([call]) => call.data.attempts === 0 &&
        call.data.failureStreak === 0 &&
        call.data.blockedUntil === null,
    )).toBe(true);
    expectAuditCallsExcludeSecrets(
      transaction.authAuditEvent.create.mock.calls,
      [backupCode, 'a'.repeat(43), SECRET],
    );
    expect(prisma.$transaction).toHaveBeenCalledTimes(1);
  });

  it('advances the accepted TOTP counter conditionally during MFA login', async () => {
    jest.useFakeTimers();
    jest.setSystemTime(new Date('2026-11-15T00:00:00.000Z'));
    try {
      const { service, transaction } = createHarness();
      const currentCounter = BigInt(Math.floor(Date.now() / 30_000));
      transaction.mfaFactor.findUnique.mockResolvedValue({
        id: 'factor-1',
        status: 'ACTIVE',
        secretCiphertext: 'ciphertext',
        secretNonce: 'nonce',
        secretAuthTag: 'tag',
        secretKeyVersion: 'v1',
        lastAcceptedCounter: currentCounter - 1n,
      });

      await service.verifyLoginChallenge(
        'a'.repeat(43),
        generateTotpAtCounter(SECRET, currentCounter),
        { ipAddress: '203.0.113.10' },
      );

      expect(transaction.mfaFactor.updateMany).toHaveBeenCalledWith({
        where: {
          id: 'factor-1',
          status: 'ACTIVE',
          lastAcceptedCounter: currentCounter - 1n,
        },
        data: { lastAcceptedCounter: currentCounter },
      });
      expect(transaction.mfaBackupCode.updateMany).not.toHaveBeenCalled();
      expect(transaction.authAuditEvent.create).toHaveBeenCalledWith({
        data: expect.objectContaining({
          eventType: 'mfa_verification',
          outcome: 'success',
          reason: 'totp',
          userId: 'user-1',
        }),
      });
      expect(transaction.verificationRateLimit.updateMany.mock.calls.map(
        ([call]) => call.where.operation,
      )).toEqual(['mfa-account', 'mfa-ip']);
      expect(transaction.verificationRateLimit.updateMany.mock.calls.every(
        ([call]) => call.data.attempts === 0 &&
          call.data.failureStreak === 0 &&
          call.data.blockedUntil === null,
      )).toBe(true);
      expectAuditCallsExcludeSecrets(
        transaction.authAuditEvent.create.mock.calls,
        [SECRET, 'a'.repeat(43)],
      );
    } finally {
      jest.useRealTimers();
    }
  });

  it('audits successful step-up and only resets the verified factor category', async () => {
    jest.useFakeTimers();
    jest.setSystemTime(new Date('2026-11-15T00:00:00.000Z'));
    try {
      const { service, prisma, transaction, stepUpService } = createHarness();
      const password = 'step-up-password-secret';
      prisma.user.findUnique.mockResolvedValue({
        passwordHash: await hashPassword(password),
        status: 'ACTIVE',
        recoveryRestrictedAt: null,
      });
      transaction.mfaFactor.findUnique.mockResolvedValue({
        id: 'factor-1',
        status: 'ACTIVE',
        secretCiphertext: 'ciphertext',
        secretNonce: 'nonce',
        secretAuthTag: 'tag',
        secretKeyVersion: 'v1',
        lastAcceptedCounter: 1n,
      });
      const counter = BigInt(Math.floor(Date.now() / 30_000));
      const code = generateTotpAtCounter(SECRET, counter);

      await expect(service.issueStepUp(
        'user-1',
        'session-1',
        'password.change',
        password,
        code,
        { ipAddress: '203.0.113.10' },
      )).resolves.toEqual({ assertion: 'assertion' });

      expect(stepUpService.createInTransaction).toHaveBeenCalled();
      expect(transaction.authAuditEvent.create).toHaveBeenCalledWith({
        data: expect.objectContaining({
          eventType: 'step_up',
          outcome: 'success',
          reason: 'password.change',
          userId: 'user-1',
          sessionId: 'session-1',
        }),
      });
      expect(transaction.verificationRateLimit.updateMany.mock.calls.map(
        ([call]) => call.where.operation,
      )).toEqual(['mfa-account', 'mfa-ip']);
      expectAuditCallsExcludeSecrets(
        transaction.authAuditEvent.create.mock.calls,
        [password, code, SECRET, 'assertion'],
      );
    } finally {
      jest.useRealTimers();
    }
  });

  it('audits MFA disablement and backup-code regeneration without logging factor material', async () => {
    const { service, transaction, recoveryNotifications } = createHarness();
    transaction.mfaFactor.findUnique.mockResolvedValue({
      id: 'factor-1',
      status: 'ACTIVE',
    });

    await service.disable(
      'user-1',
      'session-1',
      'disable-assertion',
      { ipAddress: '203.0.113.10' },
    );
    expect(transaction.authAuditEvent.create).toHaveBeenCalledWith({
      data: expect.objectContaining({
        eventType: 'mfa_disable',
        outcome: 'success',
        userId: 'user-1',
      }),
    });
    expect(recoveryNotifications.enqueueSecurityNotice).toHaveBeenCalledWith(
      transaction,
      { email: 'person@example.test', eventType: 'mfa-disabled' },
    );

    transaction.authAuditEvent.create.mockClear();
    const regenerated = await service.regenerateBackupCodes(
      'user-1',
      'session-1',
      'regenerate-assertion',
      { ipAddress: '203.0.113.10' },
    );
    expect(transaction.authAuditEvent.create).toHaveBeenCalledWith({
      data: expect.objectContaining({
        eventType: 'mfa_backup_codes',
        outcome: 'success',
        reason: 'regenerated',
      }),
    });
    expect(recoveryNotifications.enqueueSecurityNotice).toHaveBeenCalledWith(
      transaction,
      { email: 'person@example.test', eventType: 'mfa-backup-codes-regenerated' },
    );
    expectAuditCallsExcludeSecrets(
      transaction.authAuditEvent.create.mock.calls,
      ['disable-assertion', 'regenerate-assertion', SECRET, ...regenerated.backupCodes],
    );
  });

  it('audits account and IP blocks and permits attempts after the block expires', async () => {
    const accountBlocked = createHarness();
    const blockedUntil = new Date(Date.now() + 60_000);
    accountBlocked.prisma.$queryRaw.mockResolvedValueOnce([{ blockedUntil }]);

    await expect(accountBlocked.service.createLoginChallenge(
      'user-1',
      { ipAddress: '203.0.113.10' },
    )).rejects.toMatchObject({ status: 429 });
    expect(accountBlocked.transaction.authAuditEvent.create).toHaveBeenCalledWith({
      data: expect.objectContaining({
        eventType: 'mfa_rate_limit',
        outcome: 'blocked',
        reason: 'mfa-account',
        userId: 'user-1',
      }),
    });

    const ipBlocked = createHarness();
    ipBlocked.prisma.$queryRaw.mockResolvedValueOnce([{ blockedUntil }]);
    await expect(ipBlocked.service.verifyLoginChallenge(
      'a'.repeat(43),
      '123456',
      { ipAddress: '203.0.113.10' },
    )).rejects.toMatchObject({ status: 429 });
    expect(ipBlocked.transaction.authAuditEvent.create).toHaveBeenCalledWith({
      data: {
        eventType: 'mfa_rate_limit',
        outcome: 'blocked',
        reason: 'mfa-ip',
        ipHash: 'audit-ip:203.0.113.10',
      },
    });

    const backupCodeAccountBlocked = createHarness();
    backupCodeAccountBlocked.prisma.$queryRaw
      .mockResolvedValueOnce([])
      .mockResolvedValueOnce([{ blockedUntil }]);
    await expect(backupCodeAccountBlocked.service.verifyLoginChallenge(
      'b'.repeat(43),
      'A1B2C3D4E5F60718293A4B5C6D7E8F90',
      { ipAddress: '203.0.113.11' },
    )).rejects.toMatchObject({ status: 429 });
    expect(backupCodeAccountBlocked.transaction.authAuditEvent.create)
      .toHaveBeenCalledWith({
        data: expect.objectContaining({
          eventType: 'mfa_rate_limit',
          outcome: 'blocked',
          reason: 'backup-code-account',
          userId: 'user-1',
        }),
      });

    const expired = createHarness();
    expired.prisma.$queryRaw
      .mockResolvedValueOnce([{ blockedUntil: new Date(Date.now() - 1) }])
      .mockResolvedValueOnce([{ blockedUntil: new Date(Date.now() - 1) }]);
    await expect(expired.service.createLoginChallenge(
      'user-1',
      { ipAddress: '203.0.113.10' },
    )).resolves.toMatchObject({ mfaRequired: true });
    expect(expired.prisma.mfaLoginChallenge.create).toHaveBeenCalled();
    expect(expired.transaction.authAuditEvent.create).not.toHaveBeenCalled();
  });

  it('applies progressive MFA limits in a separate window from ordinary login throttling', async () => {
    const { service, transaction } = createHarness();
    transaction.mfaBackupCode.updateMany.mockResolvedValue({ count: 0 });
    transaction.mfaFactor.findUnique.mockResolvedValue({
      id: 'factor-1',
      status: 'ACTIVE',
      secretCiphertext: 'ciphertext',
      secretNonce: 'nonce',
      secretAuthTag: 'tag',
      secretKeyVersion: 'v1',
      lastAcceptedCounter: 1n,
    });

    await expect(service.verifyLoginChallenge(
      'a'.repeat(43),
      '000000',
      { ipAddress: '203.0.113.10' },
    )).rejects.toThrow('Invalid or expired MFA challenge.');

    const limitQueries = transaction.$queryRaw.mock.calls.filter(
      ([query]) => query.join(' ').includes('"failureStreak"'),
    );
    expect(limitQueries).toHaveLength(2);
    expect(limitQueries[0][0].join(' ')).toContain('windowStartedAt');
    expect(limitQueries[0][0].join(' ')).toContain('THEN 1');
    expect(limitQueries[0][0].join(' ')).toContain('blockedUntil');
    const operations = limitQueries.flatMap((call) => call.slice(1));
    expect(operations).toEqual(expect.arrayContaining([
      20,
      10,
      5,
      24 * 60 * 60 * 1000,
      60 * 60 * 1000,
      15 * 60 * 1000,
    ]));
    expect(operations).toContain('mfa-account');
    expect(operations).toContain('mfa-ip');
    expect(operations).not.toContain('login-failure-ip');
    expect(operations).not.toContain('login-failure-identifier');
    expect(transaction.authAuditEvent.create).toHaveBeenCalledWith({
      data: expect.objectContaining({
        eventType: 'mfa_verification',
        outcome: 'failure',
        reason: 'login_proof_invalid',
      }),
    });
    expectAuditCallsExcludeSecrets(
      transaction.authAuditEvent.create.mock.calls,
      ['000000', SECRET, 'a'.repeat(43)],
    );
  });
});
