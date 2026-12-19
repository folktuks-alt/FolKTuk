import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { RecoveryReviewerRole } from '@prisma/client';
import { afterAll, beforeAll, describe, expect, it, jest } from '@jest/globals';
import { createHash, randomUUID } from 'node:crypto';
import { getRuntimeDatabaseUrl } from '../prisma/database-config';
import { PrismaService } from '../prisma/prisma.service';
import { AuthCryptoService } from './auth-crypto.service';
import { AuthSessionService } from './auth-session.service';
import { RecoveryNotificationService } from './recovery-notification.service';
import { RecoveryService } from './recovery.service';
import { hashPassword, verifyPassword } from './password-hasher';
import { jwtModuleOptions } from './jwt-config';
import { VerificationEmailService } from './verification-email.service';
import { RecoveryReviewerGuard } from './guards/recovery-reviewer.guard';
import databaseTestGuard from '../../test/database-test-guard.cjs';

const DATABASE_TEST_TIMEOUT_MS = 30_000;
const TEST_JWT_SECRET = 'account-recovery-integration-test-secret-not-for-deployment';
const { verifyTestDatabaseTarget } = databaseTestGuard as {
  verifyTestDatabaseTarget: (configuration: NodeJS.ProcessEnv) => Promise<void>;
};

let prisma: PrismaService | undefined;
let crypto: AuthCryptoService;
let sessions: AuthSessionService;
let recovery: RecoveryService;
let jwtService: JwtService;
const fixtureUserIds: string[] = [];
const fixtureRequestIds: string[] = [];
const fixtureCaseIds: string[] = [];
const fixtureRateLimits: Array<{ operation: string; keyHash: string }> = [];
const fixtureRecoveryAuditIds: string[] = [];

function uniqueAddress() {
  return `192.0.2.${Math.floor(Math.random() * 200) + 1}-${randomUUID()}`;
}

function trackLimit(operation: string, value: string) {
  const keyHash = crypto.hashValue('recovery-rate-limit', value);
  fixtureRateLimits.push({ operation, keyHash });
  return keyHash;
}

function tokenDigest(token: string) {
  return createHash('sha256').update(token).digest('hex');
}

async function createActiveUser(email?: string) {
  const user = await prisma!.user.create({
    data: {
      email: email ?? `recovery-${randomUUID()}@example.test`,
      emailVerifiedAt: new Date(),
      status: 'ACTIVE',
      passwordHash: await hashPassword('initial-password-123'),
    },
    select: { id: true, email: true },
  });
  fixtureUserIds.push(user.id);
  return user;
}

async function createMfaState(userId: string, sessionId: string) {
  const now = new Date();
  const backupCodeHash = tokenDigest(`backup-code-${randomUUID()}`);
  const challengeHash = tokenDigest(`mfa-challenge-${randomUUID()}`);
  await prisma!.mfaFactor.create({
    data: {
      userId,
      status: 'ACTIVE',
      secretCiphertext: 'encrypted-test-secret',
      secretNonce: 'test-nonce',
      secretAuthTag: 'test-auth-tag',
      secretKeyVersion: 'v1',
      activatedAt: now,
    },
  });
  await prisma!.mfaBackupCode.create({ data: { userId, codeHash: backupCodeHash } });
  await prisma!.mfaLoginChallenge.create({
    data: {
      userId,
      challengeHash,
      expiresAt: new Date(now.getTime() + 60_000),
    },
  });
  await prisma!.stepUpAssertionUse.create({
    data: {
      userId,
      sessionId,
      tokenIdHash: crypto.hashValue('step-up-assertion', randomUUID()),
      action: 'mfa.disable',
      resourceHash: crypto.hashValue('step-up-resource', userId),
      expiresAt: new Date(now.getTime() + 60_000),
    },
  });
  return { backupCodeHash, challengeHash };
}

async function requestPasswordReset(user: { email: string }, sourceAddress = uniqueAddress()) {
  trackLimit('password-reset-source', sourceAddress);
  trackLimit('password-reset-email', user.email.toLowerCase());
  const response = await recovery.requestPasswordReset({ email: user.email }, sourceAddress);
  const requestRecord = await prisma!.passwordRecoveryRequest.findFirstOrThrow({
    where: { emailHash: crypto.hashValue('recovery-email', user.email.toLowerCase()) },
    orderBy: { createdAt: 'desc' },
    select: { id: true },
  });
  fixtureRequestIds.push(requestRecord.id);
  const notification = await prisma!.recoveryNotification.findFirstOrThrow({
    where: { requestId: requestRecord.id, eventType: 'password-reset' },
    select: { ciphertext: true, nonce: true, authTag: true },
  });
  const payload = JSON.parse(crypto.decryptRecoveryPayload({
    ...notification,
    keyVersion: 'v1',
  })) as { token: string };
  return { response, requestId: requestRecord.id, token: payload.token };
}

async function requestCase(input: {
  type: 'LOST_EMAIL' | 'COMPROMISED_ACCOUNT';
  identifier: string;
  contactEmail: string;
  replacementEmail?: string;
  ownershipStatement: string;
}) {
  const sourceAddress = uniqueAddress();
  trackLimit('recovery-case-source', sourceAddress);
  trackLimit('recovery-case-identifier', input.identifier.toLowerCase());
  const result = await recovery.submitCase(input, sourceAddress);
  fixtureCaseIds.push(result.caseReference);
  return result.caseReference;
}

async function tokenForCase(caseId: string, eventType: string) {
  const notification = await prisma!.recoveryNotification.findFirstOrThrow({
    where: { caseId, eventType },
    select: { ciphertext: true, nonce: true, authTag: true },
  });
  return JSON.parse(crypto.decryptRecoveryPayload({
    ...notification,
    keyVersion: 'v1',
  })) as { token: string };
}

describe('account recovery database integration', () => {
  beforeAll(async () => {
    await verifyTestDatabaseTarget(process.env);
    getRuntimeDatabaseUrl();
    prisma = new PrismaService();
    await prisma.$connect().catch((cause: unknown) => {
      throw Object.assign(
        new Error('Account recovery integration tests require the dedicated TEST_DATABASE_URL database.'),
        { cause },
      );
    });

    const config = new ConfigService({ JWT_SECRET: TEST_JWT_SECRET, APP_ENV: 'test' });
    crypto = new AuthCryptoService(config);
    jwtService = new JwtService(jwtModuleOptions(TEST_JWT_SECRET));
    sessions = new AuthSessionService(
      prisma,
      jwtService,
      crypto,
      { enqueueSecurityNotice: jest.fn<(...args: unknown[]) => Promise<unknown>>().mockResolvedValue({ id: 'notice-1' }) } as never,
    );
    const notificationService = new RecoveryNotificationService(
      prisma,
      crypto,
      { sendRecoveryNotice: jest.fn<(...args: unknown[]) => Promise<unknown>>().mockResolvedValue(true) } as never,
    );
    recovery = new RecoveryService(prisma, crypto, sessions, notificationService);
  }, DATABASE_TEST_TIMEOUT_MS);

  afterAll(async () => {
    if (!prisma) return;
    const auditScopes = [
      ...(fixtureCaseIds.length > 0 ? [{ caseId: { in: fixtureCaseIds } }] : []),
      ...(fixtureRateLimits.length > 0
        ? [{ sourceHash: { in: fixtureRateLimits.map(({ keyHash }) => keyHash) } }]
        : []),
    ];
    if (auditScopes.length > 0) {
      const recoveryAudit = await prisma.recoveryAuditEvent.findMany({
        where: { OR: auditScopes },
        select: { id: true },
      });
      fixtureRecoveryAuditIds.push(...recoveryAudit.map(({ id }) => id));
      if (fixtureRecoveryAuditIds.length > 0) {
        await prisma.recoveryAuditEvent.deleteMany({
          where: { id: { in: fixtureRecoveryAuditIds } },
        });
      }
    }
    if (fixtureCaseIds.length > 0) {
      await prisma.accountRecoveryCase.deleteMany({
        where: { id: { in: fixtureCaseIds } },
      });
    }
    if (fixtureRequestIds.length > 0) {
      await prisma.passwordRecoveryRequest.deleteMany({
        where: { id: { in: fixtureRequestIds } },
      });
    }
    if (fixtureRateLimits.length > 0) {
      await prisma.verificationRateLimit.deleteMany({
        where: { OR: fixtureRateLimits },
      });
    }
    if (fixtureUserIds.length > 0) {
      await prisma.authAuditEvent.deleteMany({
        where: { userId: { in: fixtureUserIds } },
      });
      await prisma.user.deleteMany({ where: { id: { in: fixtureUserIds } } });
    }
    await prisma.$disconnect();
  });

  it('stores generic requests and independently throttles source, identifier, and token candidates', async () => {
    const user = await createActiveUser();
    const sourceAddress = uniqueAddress();
    trackLimit('password-reset-source', sourceAddress);
    trackLimit('password-reset-email', user.email.toLowerCase());
    const known = await recovery.requestPasswordReset({ email: user.email }, sourceAddress);
    const unknownEmail = `unknown-${randomUUID()}@example.test`;
    const unknownAddress = uniqueAddress();
    trackLimit('password-reset-source', unknownAddress);
    trackLimit('password-reset-email', unknownEmail);
    const unknown = await recovery.requestPasswordReset(
      { email: unknownEmail },
      unknownAddress,
    );
    expect(known).toEqual(unknown);
    expect(JSON.stringify(known)).not.toContain(user.email);

    const requestRecord = await prisma!.passwordRecoveryRequest.findFirstOrThrow({
      where: { userId: user.id },
      orderBy: { createdAt: 'desc' },
      select: { id: true, emailHash: true, sourceHash: true },
    });
    fixtureRequestIds.push(requestRecord.id);
    const unknownRecord = await prisma!.passwordRecoveryRequest.findFirstOrThrow({
      where: { emailHash: crypto.hashValue('recovery-email', unknownEmail) },
      orderBy: { createdAt: 'desc' },
      select: { id: true },
    });
    fixtureRequestIds.push(unknownRecord.id);
    expect(requestRecord.emailHash).not.toContain(user.email);
    expect(requestRecord.sourceHash).not.toContain(sourceAddress);

    const tokenCandidate = `unknown-${randomUUID()}`;
    const candidateHash = tokenDigest(tokenCandidate);
    const confirmAddress = uniqueAddress();
    trackLimit('password-reset-confirm-source', confirmAddress);
    trackLimit('password-reset-confirm-token', candidateHash);
    await expect(recovery.completePasswordReset({
      token: tokenCandidate,
      newPassword: 'new-password-123',
    }, confirmAddress)).rejects.toThrow('invalid, expired, or already used');

    const sourceRow = await prisma!.verificationRateLimit.findUniqueOrThrow({
      where: {
        operation_keyHash: {
          operation: 'password-reset-confirm-source',
          keyHash: crypto.hashValue('recovery-rate-limit', confirmAddress),
        },
      },
    });
    const candidateRow = await prisma!.verificationRateLimit.findUniqueOrThrow({
      where: {
        operation_keyHash: {
          operation: 'password-reset-confirm-token',
          keyHash: crypto.hashValue('recovery-rate-limit', candidateHash),
        },
      },
    });
    expect(sourceRow.attempts).toBe(1);
    expect(candidateRow.attempts).toBe(1);
  }, DATABASE_TEST_TIMEOUT_MS);

  it('blocks source-address and candidate-token floods independently', async () => {
    const user = await createActiveUser();
    const blockedSource = uniqueAddress();
    const sourceKeyHash = trackLimit('password-reset-source', blockedSource);
    await prisma!.verificationRateLimit.upsert({
      where: {
        operation_keyHash: {
          operation: 'password-reset-source',
          keyHash: sourceKeyHash,
        },
      },
      create: {
        operation: 'password-reset-source',
        keyHash: sourceKeyHash,
        attempts: 20,
        windowStartedAt: new Date(),
        updatedAt: new Date(),
      },
      update: { attempts: 20, windowStartedAt: new Date(), updatedAt: new Date() },
    });
    await expect(recovery.requestPasswordReset({ email: user.email }, blockedSource))
      .rejects.toMatchObject({ status: 429 });

    const { token } = await requestPasswordReset(user);
    const tokenHash = tokenDigest(token);
    const tokenKeyHash = trackLimit('password-reset-confirm-token', tokenHash);
    await prisma!.verificationRateLimit.upsert({
      where: {
        operation_keyHash: {
          operation: 'password-reset-confirm-token',
          keyHash: tokenKeyHash,
        },
      },
      create: {
        operation: 'password-reset-confirm-token',
        keyHash: tokenKeyHash,
        attempts: 10,
        windowStartedAt: new Date(),
        updatedAt: new Date(),
      },
      update: { attempts: 10, windowStartedAt: new Date(), updatedAt: new Date() },
    });
    const confirmationAddress = uniqueAddress();
    trackLimit('password-reset-confirm-source', confirmationAddress);
    await expect(recovery.completePasswordReset({
      token,
      newPassword: 'new-password-123',
    }, confirmationAddress)).rejects.toMatchObject({ status: 429 });

    await expect(prisma!.recoveryToken.findUniqueOrThrow({
      where: { tokenHash },
      select: { consumedAt: true },
    })).resolves.toEqual({ consumedAt: null });
    await expect(prisma!.recoveryAuditEvent.findMany({
      where: { sourceHash: { in: [sourceKeyHash, tokenKeyHash] } },
      select: { eventType: true, outcome: true },
    })).resolves.toHaveLength(2);
  }, DATABASE_TEST_TIMEOUT_MS);

  it('atomically resets a password, consumes the token, revokes sessions, and persists the audit', async () => {
    const user = await createActiveUser();
    const session = await sessions.createSession(user, {});
    const { requestId, token } = await requestPasswordReset(user);
    const tokenHash = tokenDigest(token);
    const sourceAddress = uniqueAddress();
    trackLimit('password-reset-confirm-source', sourceAddress);
    trackLimit('password-reset-confirm-token', tokenHash);

    await expect(recovery.completePasswordReset({
      token,
      newPassword: 'replacement-password-456',
    }, sourceAddress)).resolves.toEqual({ completed: true, signInRequired: true });

    const updatedUser = await prisma!.user.findUniqueOrThrow({
      where: { id: user.id },
      select: { passwordHash: true },
    });
    await expect(verifyPassword('replacement-password-456', updatedUser.passwordHash!))
      .resolves.toBe(true);
    await expect(prisma!.recoveryToken.findUniqueOrThrow({
      where: { tokenHash },
      select: { consumedAt: true },
    })).resolves.toMatchObject({ consumedAt: expect.any(Date) });
    await expect(prisma!.authSession.findUniqueOrThrow({
      where: {
        id: (await jwtService.verifyAsync<{ sid: string }>(session.accessToken)).sid,
      },
      select: { revokedAt: true },
    })).resolves.toMatchObject({ revokedAt: expect.any(Date) });
    await expect(prisma!.authRefreshToken.findUniqueOrThrow({
      where: { tokenHash: crypto.hashRefreshToken(session.refreshToken) },
      select: { revokedAt: true },
    })).resolves.toMatchObject({ revokedAt: expect.any(Date) });
    await expect(prisma!.authAuditEvent.findFirst({
      where: { userId: user.id, eventType: 'password_reset', outcome: 'success' },
      select: { id: true },
    })).resolves.toMatchObject({ id: expect.any(String) });
    expect(requestId).toBeTruthy();

    const replayAddress = uniqueAddress();
    trackLimit('password-reset-confirm-source', replayAddress);
    trackLimit('password-reset-confirm-token', tokenDigest(token));
    await expect(recovery.completePasswordReset({
      token,
      newPassword: 'replay-password-789',
    }, replayAddress)).rejects.toThrow('invalid, expired, or already used');
  }, DATABASE_TEST_TIMEOUT_MS);

  it('rejects expired and concurrent replayed challenges without a second password change', async () => {
    const expiredUser = await createActiveUser();
    const expired = await requestPasswordReset(expiredUser);
    const expiredHash = tokenDigest(expired.token);
    const expiredOriginal = await prisma!.user.findUniqueOrThrow({
      where: { id: expiredUser.id },
      select: { passwordHash: true },
    });
    await prisma!.recoveryToken.update({
      where: { tokenHash: expiredHash },
      data: { expiresAt: new Date(Date.now() - 1_000) },
    });
    const expiredAddress = uniqueAddress();
    trackLimit('password-reset-confirm-source', expiredAddress);
    trackLimit('password-reset-confirm-token', expiredHash);
    await expect(recovery.completePasswordReset({
      token: expired.token,
      newPassword: 'expired-password-123',
    }, expiredAddress)).rejects.toThrow('invalid, expired, or already used');
    await expect(prisma!.user.findUniqueOrThrow({
      where: { id: expiredUser.id },
      select: { passwordHash: true },
    })).resolves.toEqual(expiredOriginal);

    const concurrentUser = await createActiveUser();
    const requestStartedAt = new Date(Date.now() - 1_000);
    const addresses = [uniqueAddress(), uniqueAddress()];
    addresses.forEach((address) => {
      trackLimit('password-reset-source', address);
      trackLimit('password-reset-email', concurrentUser.email.toLowerCase());
    });
    await Promise.all(addresses.map((address) =>
      recovery.requestPasswordReset({ email: concurrentUser.email }, address),
    ));
    const concurrentRequests = await prisma!.passwordRecoveryRequest.findMany({
      where: {
        userId: concurrentUser.id,
        createdAt: { gte: requestStartedAt },
      },
      select: { id: true },
    });
    fixtureRequestIds.push(...concurrentRequests.map(({ id }) => id));
    const activeTokens = await prisma!.recoveryToken.findMany({
      where: {
        userId: concurrentUser.id,
        purpose: 'PASSWORD_RESET',
        consumedAt: null,
        revokedAt: null,
        expiresAt: { gt: new Date() },
      },
      select: { tokenHash: true },
    });
    expect(activeTokens).toHaveLength(1);
    const notifications = await prisma!.recoveryNotification.findMany({
      where: {
        requestId: { in: concurrentRequests.map(({ id }) => id) },
        eventType: 'password-reset',
      },
      select: { ciphertext: true, nonce: true, authTag: true },
    });
    const activePayload = notifications
      .map((notification) => JSON.parse(crypto.decryptRecoveryPayload({
        ...notification,
        keyVersion: 'v1',
      })) as { token: string })
      .find((payload) => tokenDigest(payload.token) === activeTokens[0].tokenHash);
    expect(activePayload).toBeDefined();
    const concurrentToken = activePayload!.token;
    const tokenHash = activeTokens[0].tokenHash;
    addresses.forEach((address) => {
      trackLimit('password-reset-confirm-source', address);
      trackLimit('password-reset-confirm-token', tokenHash);
    });
    const results = await Promise.allSettled(addresses.map((address, index) =>
      recovery.completePasswordReset({
        token: concurrentToken,
        newPassword: `concurrent-password-${index}-123`,
      }, address),
    ));
    expect(results.filter((result) => result.status === 'fulfilled')).toHaveLength(1);
    expect(results.filter((result) => result.status === 'rejected')).toHaveLength(1);
    await expect(prisma!.recoveryToken.findUniqueOrThrow({
      where: { tokenHash },
      select: { consumedAt: true },
    })).resolves.toMatchObject({ consumedAt: expect.any(Date) });
  }, DATABASE_TEST_TIMEOUT_MS);

  it('requires confirmed replacement email and independent human review before atomically restoring a lost-email account', async () => {
    const user = await createActiveUser();
    const oldSession = await sessions.createSession(user, {});
    const oldSessionId = (await jwtService.verifyAsync<{ sid: string }>(
      oldSession.accessToken,
    )).sid;
    const mfaState = await createMfaState(user.id, oldSessionId);
    const evidenceReviewer = await createActiveUser();
    const decisionMaker = await createActiveUser();
    const replacementEmail = `replacement-${randomUUID()}@example.test`;
    const caseId = await requestCase({
      type: 'LOST_EMAIL',
      identifier: user.email,
      contactEmail: `contact-${randomUUID()}@example.test`,
      replacementEmail,
      ownershipStatement: 'I can provide additional private history for a reviewer to assess.',
    });

    await expect(prisma!.user.findUniqueOrThrow({
      where: { id: user.id },
      select: { email: true, recoveryRestrictedAt: true },
    })).resolves.toEqual({ email: user.email, recoveryRestrictedAt: null });
    const confirmation = await tokenForCase(caseId, 'lost-email-confirmation');
    const confirmationAddress = uniqueAddress();
    trackLimit('lost-email-confirm-source', confirmationAddress);
    trackLimit('lost-email-confirm-token', tokenDigest(confirmation.token));
    await recovery.confirmLostEmail(caseId, confirmation.token, confirmationAddress);

    const review = await recovery.getReviewCase(
      caseId,
      evidenceReviewer.id,
      [RecoveryReviewerRole.EVIDENCE_REVIEWER],
    );
    const statementEvidence = review.evidence.find((item) => 'statement' in item);
    expect(statementEvidence && 'statement' in statementEvidence
      ? statementEvidence.statement
      : '').toContain('additional private history');
    await expect(prisma!.recoveryAuditEvent.findFirstOrThrow({
      where: {
        caseId,
        actorUserId: evidenceReviewer.id,
        eventType: 'case_reviewed',
      },
      select: { outcome: true },
    })).resolves.toEqual({ outcome: 'accessed' });
    const evidenceId = review.evidence[0].id as string;
    await recovery.reviewEvidence(caseId, evidenceId, evidenceReviewer.id, {
      outcome: 'supports',
      note: 'Independently reviewed account evidence.',
    });
    await recovery.decideCase(caseId, decisionMaker.id, {
      decision: 'approve',
      reason: 'Ownership was independently verified.',
      checks: ['non-public account history reviewed', 'independent evidence corroborated'],
    });
    await expect(prisma!.user.findUniqueOrThrow({
      where: { id: user.id },
      select: { email: true, recoveryRestrictedAt: true },
    })).resolves.toMatchObject({
      email: user.email,
      recoveryRestrictedAt: expect.any(Date),
    });
    await expect(prisma!.authSession.findFirstOrThrow({
      where: { userId: user.id },
      select: { revokedAt: true },
    })).resolves.toMatchObject({ revokedAt: expect.any(Date) });

    const reset = await tokenForCase(caseId, 'password-reset');
    const resetAddress = uniqueAddress();
    trackLimit('password-reset-confirm-source', resetAddress);
    trackLimit('password-reset-confirm-token', tokenDigest(reset.token));
    await recovery.completePasswordReset({
      token: reset.token,
      newPassword: 'restored-account-password',
    }, resetAddress);
    await expect(prisma!.user.findUniqueOrThrow({
      where: { id: user.id },
      select: { email: true, recoveryRestrictedAt: true },
    })).resolves.toEqual({ email: replacementEmail, recoveryRestrictedAt: null });
    await expect(prisma!.accountRecoveryCase.findUniqueOrThrow({
      where: { id: caseId },
      select: { status: true },
    })).resolves.toEqual({ status: 'RESTORED' });
    await expect(prisma!.authSession.findUniqueOrThrow({
      where: { id: oldSessionId },
      select: { revokedAt: true },
    })).resolves.toMatchObject({ revokedAt: expect.any(Date) });
    await expect(prisma!.mfaFactor.findUnique({
      where: { userId: user.id },
      select: { status: true },
    })).resolves.toEqual({ status: 'ACTIVE' });
    await expect(prisma!.mfaBackupCode.findUnique({
      where: { userId_codeHash: { userId: user.id, codeHash: mfaState.backupCodeHash } },
      select: { invalidatedAt: true, consumedAt: true },
    })).resolves.toEqual({ invalidatedAt: null, consumedAt: null });
  }, DATABASE_TEST_TIMEOUT_MS);

  it('resets MFA only when an independently reviewed recovery decision explicitly authorizes it', async () => {
    const user = await createActiveUser();
    const activeSession = await sessions.createSession(user, {});
    const sessionId = (await jwtService.verifyAsync<{ sid: string }>(
      activeSession.accessToken,
    )).sid;
    const mfaState = await createMfaState(user.id, sessionId);
    const evidenceReviewer = await createActiveUser();
    const decisionMaker = await createActiveUser();
    const caseId = await requestCase({
      type: 'COMPROMISED_ACCOUNT',
      identifier: user.email,
      contactEmail: `contact-${randomUUID()}@example.test`,
      ownershipStatement: 'I can prove account ownership through private historical details.',
    });
    const review = await recovery.getReviewCase(
      caseId,
      evidenceReviewer.id,
      [RecoveryReviewerRole.EVIDENCE_REVIEWER],
    );
    await recovery.reviewEvidence(caseId, review.evidence[0].id, evidenceReviewer.id, {
      outcome: 'supports',
      note: 'Independent ownership evidence was corroborated.',
    });
    await recovery.decideCase(caseId, decisionMaker.id, {
      decision: 'approve',
      resetMfa: true,
      reason: 'Independent evidence supports the account owner and factor reset.',
      checks: ['reviewed non-public account history', 'corroborated independent evidence'],
    });

    await expect(prisma!.mfaFactor.findUnique({ where: { userId: user.id } }))
      .resolves.toMatchObject({ status: 'ACTIVE' });
    await expect(prisma!.stepUpAssertionUse.findFirst({
      where: { userId: user.id },
      select: { consumedAt: true },
    })).resolves.toMatchObject({ consumedAt: expect.any(Date) });

    const reset = await tokenForCase(caseId, 'password-reset');
    const resetAddress = uniqueAddress();
    trackLimit('password-reset-confirm-source', resetAddress);
    trackLimit('password-reset-confirm-token', tokenDigest(reset.token));
    await expect(recovery.completePasswordReset({
      token: reset.token,
      newPassword: 'recovered-account-password',
    }, resetAddress)).resolves.toEqual({ completed: true, signInRequired: true });

    await expect(prisma!.mfaFactor.findUnique({ where: { userId: user.id } }))
      .resolves.toBeNull();
    await expect(prisma!.mfaBackupCode.count({ where: { userId: user.id } }))
      .resolves.toBe(0);
    await expect(prisma!.mfaLoginChallenge.count({ where: { userId: user.id } }))
      .resolves.toBe(0);
    await expect(prisma!.stepUpAssertionUse.count({
      where: { userId: user.id, consumedAt: null },
    })).resolves.toBe(0);
    await expect(prisma!.recoveryAuditEvent.findFirst({
      where: {
        caseId,
        actorUserId: decisionMaker.id,
        eventType: 'mfa_factor_reset',
        outcome: 'success',
      },
      select: { reason: true },
    })).resolves.toEqual({ reason: 'approved_recovery_case' });
    await expect(prisma!.authAuditEvent.count({
      where: { userId: user.id, eventType: 'mfa_factor_reset', outcome: 'success' },
    })).resolves.toBe(1);
    await expect(prisma!.recoveryNotification.findMany({
      where: {
        caseId,
        eventType: { in: ['mfa-factor-reset', 'password-changed'] },
      },
      select: { eventType: true },
    })).resolves.toEqual(expect.arrayContaining([
      { eventType: 'mfa-factor-reset' },
      { eventType: 'password-changed' },
    ]));
    expect(await prisma!.mfaBackupCode.findUnique({
      where: { userId_codeHash: { userId: user.id, codeHash: mfaState.backupCodeHash } },
    })).toBeNull();
  }, 60_000);

  it('does not restrict an account on compromise report alone and records denial, appeal, and review outcomes', async () => {
    const user = await createActiveUser();
    const investigator = await createActiveUser();
    const decisionMaker = await createActiveUser();
    const appealReviewer = await createActiveUser();
    const caseId = await requestCase({
      type: 'COMPROMISED_ACCOUNT',
      identifier: user.email,
      contactEmail: `contact-${randomUUID()}@example.test`,
      ownershipStatement: 'I noticed account activity I do not recognize and can provide private details.',
    });
    await expect(prisma!.user.findUniqueOrThrow({
      where: { id: user.id },
      select: { recoveryRestrictedAt: true },
    })).resolves.toEqual({ recoveryRestrictedAt: null });

    await recovery.restrictAccount(caseId, investigator.id, {
      reason: 'Suspicious activity was reviewed and restriction is necessary.',
    });
    await recovery.decideCase(caseId, decisionMaker.id, {
      decision: 'deny',
      reason: 'Ownership could not be verified using the available evidence.',
      checks: ['reviewed submitted ownership statement', 'compared available account events'],
    });
    const access = await tokenForCase(caseId, 'case-access');
    const accessAddress = uniqueAddress();
    trackLimit('case-status-source', accessAddress);
    trackLimit('case-status-token', tokenDigest(access.token));
    const unrelatedOwner = await createActiveUser();
    const misboundAccessToken = randomUUID();
    await prisma!.recoveryToken.create({
      data: {
        userId: unrelatedOwner.id,
        caseId,
        purpose: 'CASE_ACCESS',
        tokenHash: tokenDigest(misboundAccessToken),
        expiresAt: new Date(Date.now() + 60_000),
      },
    });
    const misboundStatusAddress = uniqueAddress();
    trackLimit('case-status-source', misboundStatusAddress);
    trackLimit('case-status-token', tokenDigest(misboundAccessToken));
    await expect(recovery.getCaseStatus(caseId, misboundAccessToken, misboundStatusAddress))
      .rejects.toMatchObject({ status: 400 });
    const wrongCaseAddress = uniqueAddress();
    trackLimit('case-status-source', wrongCaseAddress);
    trackLimit('case-status-token', tokenDigest(access.token));
    await expect(recovery.getCaseStatus(`${caseId}-other`, access.token, wrongCaseAddress))
      .rejects.toMatchObject({ status: 400 });
    await expect(recovery.getCaseStatus(caseId, access.token, accessAddress))
      .resolves.toMatchObject({
        status: 'DENIED',
        denialReason: 'Ownership could not be verified using the available evidence.',
        appealAvailable: true,
      });
    const appealAddress = uniqueAddress();
    trackLimit('recovery-appeal-source', appealAddress);
    trackLimit('recovery-appeal-token', tokenDigest(access.token));
    const misboundAppealAddress = uniqueAddress();
    trackLimit('recovery-appeal-source', misboundAppealAddress);
    trackLimit('recovery-appeal-token', tokenDigest(misboundAccessToken));
    await expect(recovery.submitAppeal(caseId, {
      token: misboundAccessToken,
      statement: 'A different account must not appeal this case.',
    }, misboundAppealAddress)).rejects.toMatchObject({ status: 400 });
    const wrongCaseAppealAddress = uniqueAddress();
    trackLimit('recovery-appeal-source', wrongCaseAppealAddress);
    trackLimit('recovery-appeal-token', tokenDigest(access.token));
    await expect(recovery.submitAppeal(`${caseId}-other`, {
      token: access.token,
      statement: 'This token must not access another case.',
    }, wrongCaseAppealAddress)).rejects.toMatchObject({ status: 400 });
    await recovery.submitAppeal(caseId, {
      token: access.token,
      statement: 'I can provide further information for an independent reviewer.',
    }, appealAddress);
    await expect(recovery.decideCase(caseId, decisionMaker.id, {
      decision: 'deny',
      reason: 'A pending appeal must be decided by an appeal reviewer.',
      checks: ['confirmed an appeal is pending', 'checked independent review status'],
    })).rejects.toMatchObject({ status: 400 });
    const appeal = await prisma!.accountRecoveryAppeal.findFirstOrThrow({
      where: { caseId },
      select: { id: true },
    });
    await expect(recovery.decideAppeal(caseId, appeal.id, appealReviewer.id, {
      decision: 'approve',
      resetMfa: true,
      reason: 'An appeal decision cannot authorize factor reset.',
      checks: ['confirmed reviewer independence', 'reviewed appeal evidence'],
    })).rejects.toMatchObject({ status: 400 });
    await recovery.decideAppeal(caseId, appeal.id, appealReviewer.id, {
      decision: 'approve',
      reason: 'The appeal warrants an independent review of the evidence.',
      checks: ['reviewed appeal statement', 'confirmed separate reviewer'],
    });

    await expect(prisma!.accountRecoveryCase.findUniqueOrThrow({
      where: { id: caseId },
      select: { status: true },
    })).resolves.toEqual({ status: 'UNDER_REVIEW' });
    await expect(prisma!.recoveryDecisionRecord.count({
      where: { caseId },
    })).resolves.toBe(3);
    await expect(prisma!.recoveryDecisionRecord.findMany({
      where: { caseId },
      select: { reviewerUserId: true, decision: true },
    })).resolves.toEqual(expect.arrayContaining([
      { reviewerUserId: decisionMaker.id, decision: 'deny' },
      { reviewerUserId: appealReviewer.id, decision: 'appeal_approved' },
    ]));
    await expect(prisma!.recoveryAuditEvent.findMany({
      where: { caseId, actorUserId: { in: [investigator.id, decisionMaker.id, appealReviewer.id] } },
      select: { actorUserId: true, eventType: true },
    })).resolves.toEqual(expect.arrayContaining([
      { actorUserId: investigator.id, eventType: 'account_restricted' },
      { actorUserId: decisionMaker.id, eventType: 'case_denied' },
      { actorUserId: appealReviewer.id, eventType: 'appeal_approved' },
    ]));
  }, 60_000);

  it('authorizes only active reviewer grants with the required route role', async () => {
    const investigator = await createActiveUser();
    await prisma!.recoveryReviewerGrant.create({
      data: { userId: investigator.id, role: 'INVESTIGATOR' },
    });

    const guard = new RecoveryReviewerGuard({
      getAllAndOverride: (_key: string, _targets: unknown[]) => [
        RecoveryReviewerRole.INVESTIGATOR,
      ],
    } as never, prisma!);
    const request: {
      user: { userId: string; email: string; sid: string };
      recoveryReviewerRoles?: RecoveryReviewerRole[];
    } = {
      user: { userId: investigator.id, email: investigator.email, sid: 'integration-session' },
    };
    const context = {
      getHandler: () => function handler() {},
      getClass: () => class Controller {},
      switchToHttp: () => ({ getRequest: () => request }),
    };

    await expect(guard.canActivate(context as never)).resolves.toBe(true);
    expect(request).toHaveProperty('recoveryReviewerRoles', ['INVESTIGATOR']);

    const decisionGuard = new RecoveryReviewerGuard({
      getAllAndOverride: () => [RecoveryReviewerRole.DECISION_MAKER],
    } as never, prisma!);
    await expect(decisionGuard.canActivate(context as never))
      .rejects.toMatchObject({ status: 403 });

    await prisma!.recoveryReviewerGrant.updateMany({
      where: { userId: investigator.id, role: RecoveryReviewerRole.INVESTIGATOR },
      data: { revokedAt: new Date() },
    });
    await expect(guard.canActivate(context as never))
      .rejects.toMatchObject({ status: 403 });
  }, DATABASE_TEST_TIMEOUT_MS);
});
