import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { afterAll, beforeAll, describe, expect, it } from '@jest/globals';
import { randomBytes, randomUUID } from 'node:crypto';
import { getRuntimeDatabaseUrl } from '../prisma/database-config';
import { PrismaService } from '../prisma/prisma.service';
import { AccountLifecycleService } from './account-lifecycle.service';
import { AuthCryptoService } from './auth-crypto.service';
import { AuthSessionService } from './auth-session.service';
import { IdentityService } from './identity.service';
import { MfaCryptoService } from './mfa-crypto.service';
import { MfaService } from './mfa.service';
import { StepUpService } from './step-up.service';
import { generateTotpAtCounter } from './totp';
import { hashPassword } from './password-hasher';
import { jwtModuleOptions } from './jwt-config';
import { VerificationEmailService } from './verification-email.service';
import databaseTestGuard from '../../test/database-test-guard.cjs';

const TEST_JWT_SECRET = 'mfa-integration-test-secret-not-for-deployment';
const TEST_PASSWORD = 'mfa-integration-test-password';
const TEST_IP_ADDRESS = `mfa-integration-${randomUUID()}`;
const { verifyTestDatabaseTarget } = databaseTestGuard as {
  verifyTestDatabaseTarget: (configuration: NodeJS.ProcessEnv) => Promise<void>;
};

let prisma: PrismaService | undefined;
let authCrypto: AuthCryptoService;
let authSessionService: AuthSessionService;
let identityService: IdentityService;
let mfaService: MfaService;
let stepUpService: StepUpService;
let userId: string | undefined;
let totpSecret: string;
let backupCodes: string[] = [];

describe('MFA database integration', () => {
  beforeAll(async () => {
    await verifyTestDatabaseTarget(process.env);
    getRuntimeDatabaseUrl();
    prisma = new PrismaService();
    await prisma.$connect().catch((cause: unknown) => {
      throw Object.assign(
        new Error('MFA integration tests require the dedicated TEST_DATABASE_URL database.'),
        { cause },
      );
    });

    const config = new ConfigService({
      JWT_SECRET: TEST_JWT_SECRET,
      MFA_TOTP_ACTIVE_KEY_VERSION: 'integration-v1',
      MFA_TOTP_KEYRING_JSON: JSON.stringify({
        'integration-v1': randomBytes(32).toString('base64url'),
      }),
      MFA_RATE_LIMIT_MAX_ATTEMPTS: '5',
    });
    const jwtService = new JwtService(jwtModuleOptions(TEST_JWT_SECRET));
    authCrypto = new AuthCryptoService(config);
    const mfaCrypto = new MfaCryptoService(config);
    authSessionService = new AuthSessionService(
      prisma,
      jwtService,
      authCrypto,
      { enqueueSecurityNotice: async () => ({ id: 'notice-1' }) } as never,
    );
    stepUpService = new StepUpService(jwtService, authCrypto);
    mfaService = new MfaService(
      prisma,
      config,
      mfaCrypto,
      authCrypto,
      authSessionService,
      stepUpService,
      { enqueueSecurityNotice: async () => ({ id: 'notice-1' }) } as never,
    );
    const lifecycleService = new AccountLifecycleService(
      prisma,
      authSessionService,
      {} as VerificationEmailService,
    );
    identityService = new IdentityService(
      prisma,
      {} as VerificationEmailService,
      authSessionService,
      authCrypto,
      lifecycleService,
      mfaService,
      { enqueueSecurityNotice: async () => ({ id: 'notice-1' }) } as never,
    );

    const user = await prisma.user.create({
      data: {
        email: `mfa-${randomUUID()}@example.test`,
        emailVerifiedAt: new Date(),
        passwordHash: await hashPassword(TEST_PASSWORD),
        status: 'ACTIVE',
      },
      select: { id: true, email: true },
    });
    userId = user.id;

    await authSessionService.createSession(user, {});
    const activeSession = await prisma.authSession.findFirstOrThrow({
      where: { userId: user.id, revokedAt: null },
      select: { id: true },
    });
    const startStepUp = await mfaService.issueStepUp(
      user.id,
      activeSession.id,
      'mfa.enrollment.start',
      TEST_PASSWORD,
      undefined,
      { ipAddress: TEST_IP_ADDRESS },
    );
    const enrollment = await mfaService.startEnrollment(
      user.id,
      activeSession.id,
      startStepUp.assertion,
      user.email,
      { ipAddress: TEST_IP_ADDRESS },
    );
    totpSecret = new URLSearchParams(new URL(enrollment.provisioningUri).search)
      .get('secret')!;

    const confirmStepUp = await mfaService.issueStepUp(
      user.id,
      activeSession.id,
      'mfa.enrollment.confirm',
      TEST_PASSWORD,
      undefined,
      { ipAddress: TEST_IP_ADDRESS },
    );
    const counter = BigInt(Math.floor(Date.now() / 30_000));
    const confirmation = await mfaService.confirmEnrollment(
      user.id,
      activeSession.id,
      confirmStepUp.assertion,
      generateTotpAtCounter(totpSecret, counter),
      { ipAddress: TEST_IP_ADDRESS },
    );
    backupCodes = confirmation.backupCodes;
    const storedFactor = await prisma.mfaFactor.findUniqueOrThrow({
      where: { userId: user.id },
    });
    expect(storedFactor.status).toBe('ACTIVE');
    expect(storedFactor.secretCiphertext).not.toContain(totpSecret);
    const storedBackupCodes = await prisma.mfaBackupCode.findMany({
      where: { userId: user.id },
      select: { codeHash: true },
    });
    expect(storedBackupCodes).toHaveLength(backupCodes.length);
    expect(storedBackupCodes.map(({ codeHash }) => codeHash))
      .not.toContain(backupCodes[0]);
  }, 30_000);

  afterAll(async () => {
    if (!prisma) return;
    if (userId) {
      const events = await prisma.authAuditEvent.findMany({
        where: { userId },
        select: { id: true },
      });
      if (events.length > 0) {
        await prisma.authAuditEvent.deleteMany({
          where: { id: { in: events.map(({ id }) => id) } },
        });
      }
      const keyHash = authCrypto.hashValue('rate-limit', userId);
      const ipHash = authCrypto.hashValue('rate-limit', TEST_IP_ADDRESS);
      await prisma.verificationRateLimit.deleteMany({
        where: {
          OR: [
            { operation: 'mfa-account', keyHash },
            { operation: 'mfa-ip', keyHash: ipHash },
            { operation: 'backup-code-account', keyHash },
            { operation: 'backup-code-ip', keyHash: ipHash },
          ],
        },
      });
      await prisma.user.deleteMany({ where: { id: userId } });
    }
    await prisma.$disconnect();
  });

  it('requires a second factor before creating a session and accepts one backup code', async () => {
    if (!prisma || !userId) throw new Error('MFA integration fixture was not initialized.');
    const before = await prisma.authSession.count({ where: { userId } });
    const passwordResult = await identityService.login(
      { identifier: (await prisma.user.findUniqueOrThrow({ where: { id: userId } })).email, password: TEST_PASSWORD },
      TEST_IP_ADDRESS,
    );
    if (!('mfaRequired' in passwordResult) || !passwordResult.mfaRequired) {
      throw new Error('Password-only login incorrectly bypassed MFA.');
    }
    expect(passwordResult).toMatchObject({ mfaRequired: true });
    expect(passwordResult).not.toHaveProperty('accessToken');
    expect(passwordResult).not.toHaveProperty('refreshToken');
    expect(await prisma.authSession.count({ where: { userId } })).toBe(before);

    const authenticated = await identityService.verifyMfaLogin(
      passwordResult.challenge,
      backupCodes[0],
      TEST_IP_ADDRESS,
      'Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/142.0.0.0',
    );
    expect(authenticated).toHaveProperty('accessToken');
    expect(authenticated).toHaveProperty('refreshToken');
    await expect(prisma.authSession.findFirst({
      where: { userId, revokedAt: null },
      select: {
        browserDescription: true,
        operatingSystemDescription: true,
        clientIpHash: true,
      },
    })).resolves.toEqual({
      browserDescription: 'Chrome 142',
      operatingSystemDescription: 'Windows',
      clientIpHash: authCrypto.hashValue('session-ip', TEST_IP_ADDRESS),
    });
    expect(await prisma.authSession.count({
      where: { userId, revokedAt: null },
    })).toBe(1);
    expect(await prisma.mfaBackupCode.count({
      where: { userId, consumedAt: { not: null } },
    })).toBe(1);

    const auditEvents = await prisma.authAuditEvent.findMany({
      where: {
        userId,
        eventType: {
          in: [
            'step_up',
            'mfa_enrollment',
            'mfa_activation',
            'mfa_backup_codes',
            'mfa_verification',
          ],
        },
      },
      select: { eventType: true, outcome: true, reason: true },
    });
    expect(auditEvents).toEqual(expect.arrayContaining([
      expect.objectContaining({
        eventType: 'step_up',
        outcome: 'success',
      }),
      expect.objectContaining({
        eventType: 'mfa_enrollment',
        outcome: 'pending',
      }),
      expect.objectContaining({
        eventType: 'mfa_activation',
        outcome: 'success',
      }),
      expect.objectContaining({
        eventType: 'mfa_backup_codes',
        outcome: 'success',
        reason: 'generated',
      }),
      expect.objectContaining({
        eventType: 'mfa_verification',
        outcome: 'success',
        reason: 'backup_code',
      }),
    ]));
  }, 30_000);

  it('persists the audit event for a rejected MFA proof', async () => {
    if (!prisma || !userId) throw new Error('MFA integration fixture was not initialized.');
    const user = await prisma.user.findUniqueOrThrow({
      where: { id: userId },
      select: { email: true },
    });
    const login = await identityService.login(
      { identifier: user.email, password: TEST_PASSWORD },
      TEST_IP_ADDRESS,
    );
    if (!('mfaRequired' in login) || !login.mfaRequired) {
      throw new Error('Password-only login incorrectly bypassed MFA.');
    }

    await expect(identityService.verifyMfaLogin(
      login.challenge,
      'invalid-proof',
      TEST_IP_ADDRESS,
    )).rejects.toMatchObject({ status: 401 });

    await expect(prisma.authAuditEvent.findFirst({
      where: {
        userId,
        eventType: 'mfa_verification',
        outcome: 'failure',
        reason: 'login_proof_invalid',
      },
      select: { id: true, ipHash: true },
    })).resolves.toEqual({
      id: expect.any(String),
      ipHash: authCrypto.hashValue('audit-ip', TEST_IP_ADDRESS),
    });
  }, 30_000);

  it('persists progressive MFA and backup-code limits independently by account and IP', async () => {
    if (!prisma || !userId) throw new Error('MFA integration fixture was not initialized.');
    const user = await prisma.user.findUniqueOrThrow({
      where: { id: userId },
      select: { email: true },
    });
    const accountKeyHash = authCrypto.hashValue('rate-limit', userId);
    const ipKeyHash = authCrypto.hashValue('rate-limit', TEST_IP_ADDRESS);
    const windowStartedAt = new Date();
    const initialLimits = [
      { operation: 'mfa-account', keyHash: accountKeyHash },
      { operation: 'mfa-ip', keyHash: ipKeyHash },
      { operation: 'backup-code-account', keyHash: accountKeyHash },
      { operation: 'backup-code-ip', keyHash: ipKeyHash },
    ];

    for (const { operation, keyHash } of initialLimits) {
      await prisma.verificationRateLimit.upsert({
        where: { operation_keyHash: { operation, keyHash } },
        create: {
          operation,
          keyHash,
          attempts: 4,
          failureStreak: 4,
          windowStartedAt,
          blockedUntil: null,
        },
        update: {
          attempts: 4,
          failureStreak: 4,
          windowStartedAt,
          blockedUntil: null,
        },
      });
    }

    const readLimitRows = (accountOperation: string, ipOperation: string) =>
      prisma!.verificationRateLimit.findMany({
        where: {
          operation: { in: [accountOperation, ipOperation] },
          keyHash: { in: [accountKeyHash, ipKeyHash] },
        },
        orderBy: { operation: 'asc' },
        select: {
          operation: true,
          keyHash: true,
          attempts: true,
          failureStreak: true,
          blockedUntil: true,
        },
      });
    const assertThresholdBlock = async (
      accountOperation: string,
      ipOperation: string,
    ) => {
      const rows = await readLimitRows(accountOperation, ipOperation);
      expect(rows).toHaveLength(2);
      expect(rows).toEqual(expect.arrayContaining([
        expect.objectContaining({
          operation: accountOperation,
          keyHash: accountKeyHash,
          attempts: 5,
          failureStreak: 5,
          blockedUntil: expect.any(Date),
        }),
        expect.objectContaining({
          operation: ipOperation,
          keyHash: ipKeyHash,
          attempts: 5,
          failureStreak: 5,
          blockedUntil: expect.any(Date),
        }),
      ]));
      const [databaseClock] = await prisma!.$queryRaw<{ now: Date }[]>`
        SELECT CURRENT_TIMESTAMP AS "now"
      `;
      for (const row of rows) {
        const remainingBlockMs = row.blockedUntil!.getTime() -
          databaseClock.now.getTime();
        expect(remainingBlockMs).toBeGreaterThan(14 * 60 * 1000);
        expect(remainingBlockMs).toBeLessThan(16 * 60 * 1000);
      }
      return rows;
    };

    const mfaLogin = await identityService.login(
      { identifier: user.email, password: TEST_PASSWORD },
      TEST_IP_ADDRESS,
    );
    const backupCodeLogin = await identityService.login(
      { identifier: user.email, password: TEST_PASSWORD },
      TEST_IP_ADDRESS,
    );
    if (!('challenge' in mfaLogin) || !('challenge' in backupCodeLogin)) {
      throw new Error('Password-only login incorrectly bypassed MFA.');
    }

    const currentCounter = BigInt(Math.floor(Date.now() / 30_000));
    const allowedCodes = new Set(
      [-2n, -1n, 0n, 1n, 2n].map((offset) =>
        generateTotpAtCounter(totpSecret, currentCounter + offset),
      ),
    );
    let invalidTotpCode = '000000';
    while (allowedCodes.has(invalidTotpCode)) {
      invalidTotpCode = String((Number(invalidTotpCode) + 1) % 1_000_000)
        .padStart(6, '0');
    }

    await expect(identityService.verifyMfaLogin(
      mfaLogin.challenge,
      invalidTotpCode,
      TEST_IP_ADDRESS,
    )).rejects.toMatchObject({ status: 401 });

    const mfaLimits = await assertThresholdBlock('mfa-account', 'mfa-ip');

    await expect(identityService.verifyMfaLogin(
      backupCodeLogin.challenge,
      randomBytes(16).toString('hex').toUpperCase(),
      TEST_IP_ADDRESS,
    )).rejects.toMatchObject({ status: 401 });

    await assertThresholdBlock('backup-code-account', 'backup-code-ip');
    const mfaLimitsAfterBackupAttempt = await readLimitRows('mfa-account', 'mfa-ip');
    expect(mfaLimitsAfterBackupAttempt).toEqual(mfaLimits);
  }, 60_000);

  it('permits at most one concurrent login using the same TOTP counter', async () => {
    if (!prisma || !userId) throw new Error('MFA integration fixture was not initialized.');
    const email = (await prisma.user.findUniqueOrThrow({ where: { id: userId } })).email;
    const [firstLogin, secondLogin] = await Promise.all([
      identityService.login({ identifier: email, password: TEST_PASSWORD }, TEST_IP_ADDRESS),
      identityService.login({ identifier: email, password: TEST_PASSWORD }, TEST_IP_ADDRESS),
    ]);
    if (
      !('mfaRequired' in firstLogin) ||
      !firstLogin.mfaRequired ||
      !('mfaRequired' in secondLogin) ||
      !secondLogin.mfaRequired
    ) {
      throw new Error('MFA login did not return pre-authentication challenges.');
    }

    const factor = await prisma.mfaFactor.findUniqueOrThrow({ where: { userId } });
    const currentCounter = BigInt(Math.floor(Date.now() / 30_000));
    const counter = factor.lastAcceptedCounter !== null &&
      currentCounter <= factor.lastAcceptedCounter
      ? factor.lastAcceptedCounter + 1n
      : currentCounter;
    const code = generateTotpAtCounter(totpSecret, counter);
    const activeSessionsBefore = await prisma.authSession.count({
      where: { userId, revokedAt: null },
    });
    const results = await Promise.allSettled([
      identityService.verifyMfaLogin(firstLogin.challenge, code, TEST_IP_ADDRESS),
      identityService.verifyMfaLogin(secondLogin.challenge, code, TEST_IP_ADDRESS),
    ]);

    expect(results.filter((result) => result.status === 'fulfilled')).toHaveLength(1);
    expect(results.filter((result) => result.status === 'rejected')).toHaveLength(1);
    expect(await prisma.authSession.count({
      where: { userId, revokedAt: null },
    })).toBe(activeSessionsBefore + 1);
  }, 30_000);

  it('rejects every MFA mutation without a single-use step-up assertion', async () => {
    if (!prisma || !userId) throw new Error('MFA integration fixture was not initialized.');
    const user = await prisma.user.findUniqueOrThrow({
      where: { id: userId },
      select: { id: true, email: true },
    });
    await authSessionService.createSession(user, {});
    const session = await prisma.authSession.findFirstOrThrow({
      where: { userId, revokedAt: null },
      select: { id: true },
    });
    const backupCodeCount = await prisma.mfaBackupCode.count({
      where: { userId, invalidatedAt: null },
    });

    await expect(mfaService.startEnrollment(
      userId,
      session.id,
      undefined,
      user.email,
      { ipAddress: TEST_IP_ADDRESS },
    )).rejects.toThrow('Fresh authentication is required.');
    await expect(mfaService.confirmEnrollment(
      userId,
      session.id,
      undefined,
      '000000',
      { ipAddress: TEST_IP_ADDRESS },
    )).rejects.toThrow('Fresh authentication is required.');
    await expect(mfaService.disable(
      userId,
      session.id,
      undefined,
      { ipAddress: TEST_IP_ADDRESS },
    )).rejects.toThrow('Fresh authentication is required.');
    await expect(mfaService.regenerateBackupCodes(
      userId,
      session.id,
      undefined,
      { ipAddress: TEST_IP_ADDRESS },
    )).rejects.toThrow('Fresh authentication is required.');

    await expect(prisma.mfaFactor.findUnique({
      where: { userId },
      select: { status: true },
    })).resolves.toEqual({ status: 'ACTIVE' });
    await expect(prisma.mfaBackupCode.count({
      where: { userId, invalidatedAt: null },
    })).resolves.toBe(backupCodeCount);
  }, 30_000);

  it('scopes step-up authorization to an active session and consumes it once under concurrency', async () => {
    if (!prisma || !userId) throw new Error('MFA integration fixture was not initialized.');
    const verifiedUserId = userId;
    const user = await prisma.user.findUniqueOrThrow({
      where: { id: verifiedUserId },
      select: { id: true, email: true },
    });
    await authSessionService.createSession(user, {});
    const sessionId = await prisma.authSession.findFirstOrThrow({
      where: { userId: verifiedUserId, revokedAt: null },
      select: { id: true },
    });
    if (typeof sessionId.id !== 'string') {
      throw new Error('MFA integration session did not include its identifier.');
    }
    const factor = await prisma.mfaFactor.findUniqueOrThrow({ where: { userId } });
    const currentCounter = BigInt(Math.floor(Date.now() / 30_000));
    const counter = factor.lastAcceptedCounter !== null &&
      currentCounter <= factor.lastAcceptedCounter
      ? factor.lastAcceptedCounter + 1n
      : currentCounter;
    const stepUp = await mfaService.issueStepUp(
      verifiedUserId,
      sessionId.id,
      'password.change',
      TEST_PASSWORD,
      generateTotpAtCounter(totpSecret, counter),
      { ipAddress: TEST_IP_ADDRESS },
    );

    await expect(prisma.$transaction((transaction) =>
      stepUpService.consumeInTransaction(
        transaction,
        stepUp.assertion!,
        verifiedUserId,
        sessionId.id,
        'email.change.request',
      ),
    )).rejects.toThrow('Fresh authentication is required.');

    const results = await Promise.allSettled([
      prisma.$transaction((transaction) =>
        stepUpService.consumeInTransaction(
          transaction,
          stepUp.assertion,
          userId!,
          sessionId.id,
          'password.change',
        ),
      ),
      prisma.$transaction((transaction) =>
        stepUpService.consumeInTransaction(
          transaction,
          stepUp.assertion,
          userId!,
          sessionId.id,
          'password.change',
        ),
      ),
    ]);
    expect(results.filter((result) => result.status === 'fulfilled')).toHaveLength(1);
    expect(results.filter((result) => result.status === 'rejected')).toHaveLength(1);
    await expect(prisma.stepUpAssertionUse.count({
      where: { userId, sessionId: sessionId.id, consumedAt: { not: null } },
    })).resolves.toBe(1);
  }, 30_000);
});
