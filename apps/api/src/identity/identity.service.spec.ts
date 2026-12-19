import { describe, expect, it, jest } from '@jest/globals';
import { BadRequestException, HttpException, UnauthorizedException } from '@nestjs/common';
import { Prisma, RecoveryReviewerRole } from '@prisma/client';
import { UpdateProfileDto } from './dto/update-profile.dto';
import { IdentityService, PRIVACY_VERSION, TERMS_VERSION } from './identity.service';
import { hashPassword, verifyPassword } from './password-hasher';

type ProfileFixture = {
  id?: string;
  userId?: string;
  username?: string;
  displayName?: string;
  legalName?: string;
  representationType?: string;
  organizationName?: string | null;
  bio?: string;
  avatarUrl?: string | null;
  bannerUrl?: string | null;
  interests?: string[];
  visibility?: string;
  folkIdChangedAt?: Date | null;
};

type UserFixture = {
  id: string;
  email?: string;
  emailVerifiedAt?: Date | null;
  passwordHash?: string | null;
  status?: string;
  deactivatedAt?: Date | null;
  deletionScheduledAt?: Date | null;
  recoveryRestrictedAt?: Date | null;
  createdAt?: Date;
  profile?: ProfileFixture;
  mfaFactor?: { status: string };
};

function createService() {
  const consumeVerificationToken = jest.fn<(query: TemplateStringsArray, ...values: unknown[]) => Promise<unknown[]>>().mockResolvedValue([
    { userId: 'u1', usedAt: new Date() },
  ]);
  const updateUserMany = jest.fn<(args: { where: Record<string, unknown>; data: Record<string, unknown> }) => Promise<{ count: number }>>()
    .mockResolvedValue({ count: 1 });
  const updateUser = jest.fn();
  const transactionClient = {
    $queryRaw: consumeVerificationToken,
    user: {
      findUnique: jest.fn<(...args: unknown[]) => Promise<UserFixture | null>>(),
      findFirst: jest.fn<(...args: unknown[]) => Promise<UserFixture | null>>(),
      create: jest.fn<(input: {
        data: { email: string; profile: { create: { username: string } } };
      }) => Promise<UserFixture>>(),
      update: updateUser,
      updateMany: updateUserMany,
    },
    authSession: {
      findFirst: jest.fn<(...args: unknown[]) => Promise<unknown>>().mockResolvedValue({ id: 'session-1' }),
      updateMany: jest.fn<(...args: unknown[]) => Promise<unknown>>().mockResolvedValue({ count: 2 }),
    },
    authRefreshToken: { updateMany: jest.fn<(...args: unknown[]) => Promise<unknown>>().mockResolvedValue({ count: 3 }) },
    mfaLoginChallenge: { deleteMany: jest.fn<(...args: unknown[]) => Promise<unknown>>().mockResolvedValue({ count: 1 }) },
    authAuditEvent: { create: jest.fn<(...args: unknown[]) => Promise<unknown>>().mockResolvedValue({}) },
    accountLifecycleAuditEvent: { create: jest.fn<(...args: unknown[]) => Promise<unknown>>().mockResolvedValue({}) },
    verificationAuditEvent: { create: jest.fn<(...args: unknown[]) => Promise<unknown>>().mockResolvedValue({}) },
    profile: {
      findUnique: jest.fn<(...args: unknown[]) => Promise<ProfileFixture | null>>(),
      update: jest.fn<(...args: unknown[]) => Promise<ProfileFixture>>().mockResolvedValue({}),
    },
    policyAcceptance: {
      createMany: jest.fn<(...args: unknown[]) => Promise<unknown>>(),
      findMany: jest.fn<(...args: unknown[]) => Promise<{
        policyId: string;
        version: string;
        acceptedAt: Date;
      }[]>>(),
    },
    marketingConsentRecord: { create: jest.fn() },
    emailVerificationToken: {
      deleteMany: jest.fn(),
      create: jest.fn<(args: { data: Record<string, unknown> }) => Promise<{ id: string }>>(),
      findUnique: jest.fn<(...args: unknown[]) => Promise<{ id: string; userId?: string } | null>>(),
      findFirst: jest.fn(),
      update: jest.fn(),
      createMany: jest.fn<(...args: unknown[]) => Promise<unknown>>().mockResolvedValue({ count: 2 }),
    },
  };
  const prisma = {
    user: {
      ...transactionClient.user,
      findUnique: jest.fn<(...args: unknown[]) => Promise<UserFixture | null>>(),
    },
    profile: transactionClient.profile,
    recoveryReviewerGrant: {
      findMany: jest.fn<(...args: unknown[]) => Promise<{ role: RecoveryReviewerRole }[]>>(),
    },
    policyAcceptance: transactionClient.policyAcceptance,
    marketingConsentRecord: transactionClient.marketingConsentRecord,
    emailVerificationToken: transactionClient.emailVerificationToken,
    verificationAuditEvent: transactionClient.verificationAuditEvent,
    authAuditEvent: transactionClient.authAuditEvent,
    accountLifecycleAuditEvent: transactionClient.accountLifecycleAuditEvent,
    $queryRaw: jest.fn<(query: TemplateStringsArray, ...values: unknown[]) => Promise<unknown[]>>()
      .mockResolvedValue([{ attempts: 1 }]),
    $transaction: jest.fn(async (operation: (transaction: typeof transactionClient) => Promise<unknown>) =>
      operation(transactionClient),
    ),
  };
  const emailService = {
    send: jest.fn<(...args: unknown[]) => Promise<unknown>>().mockResolvedValue(false),
    isConfigured: jest.fn().mockReturnValue(false),
  };
  const authSessionService = {
    createSession: jest.fn<(...args: unknown[]) => Promise<unknown>>().mockResolvedValue({
      accessToken: 'access-token',
      refreshToken: 'refresh-token',
    }),
    recordLoginFailure: jest.fn<(...args: unknown[]) => Promise<unknown>>().mockResolvedValue(undefined),
    revokeUserSessionsWithinTransaction: jest.fn<(
      transaction: typeof transactionClient,
      userId: string,
      reason: string,
      now: Date,
    ) => Promise<void>>().mockImplementation(
      async (transaction: typeof transactionClient, userId: string, reason: string, now: Date) => {
        await transaction.authSession.updateMany({
          where: { userId, revokedAt: null },
          data: { revokedAt: now, revokedReason: reason },
        });
        await transaction.authRefreshToken.updateMany({
          where: { session: { userId }, revokedAt: null },
          data: { revokedAt: now },
        });
      },
    ),
  };
  const accountLifecycleService = {
    reactivateAfterLogin: jest.fn<(...args: unknown[]) => Promise<unknown>>().mockResolvedValue({
      action: 'reactivated',
      notificationSent: true,
    }),
  };
  const authCrypto = {
    hashValue: jest.fn().mockReturnValue('keyed-hash'),
  };
  const mfaService = {
    consumeStepUpInTransaction: jest
      .fn<(transaction: unknown, assertion: string | undefined, userId: string, sessionId: string, action: string) => Promise<void>>()
      .mockResolvedValue(undefined),
    createLoginChallenge: jest.fn<(...args: unknown[]) => Promise<unknown>>().mockResolvedValue({
      mfaRequired: true,
      challenge: 'mfa-challenge',
      expiresAt: new Date(),
    }),
    verifyLoginChallenge: jest.fn(),
  };
  const recoveryNotifications = {
    enqueueSecurityNotice: jest.fn<(...args: unknown[]) => Promise<unknown>>().mockResolvedValue({ id: 'notice-1' }),
  };
  const service = new IdentityService(
    prisma as never,
    emailService as never,
    authSessionService as never,
    authCrypto as never,
    accountLifecycleService as never,
    mfaService as never,
    recoveryNotifications as never,
  );
  return {
    service,
    prisma,
    emailService,
    authSessionService,
    accountLifecycleService,
    authCrypto,
    mfaService,
    recoveryNotifications,
    transactionClient,
  };
}

const validInput = {
  email: 'person@example.com',
  firstName: 'Alex',
  lastName: 'Person',
  folkId: 'f@person',
  displayName: 'Person',
  dateOfBirth: '2000-01-01',
  password: 'secure-password',
  termsAccepted: true,
  privacyAccepted: true,
  marketingConsent: false,
};
const testClientAddress = '203.0.113.10';

describe('IdentityService authenticated current user', () => {
  it('returns only active reviewer roles for the requested authenticated user', async () => {
    const { service, prisma } = createService();
    prisma.recoveryReviewerGrant.findMany.mockResolvedValue([
      { role: RecoveryReviewerRole.INVESTIGATOR },
      { role: RecoveryReviewerRole.REVIEWER_ADMINISTRATOR },
      { role: RecoveryReviewerRole.PLATFORM_OWNER },
    ] as never);

    await expect(service.getReviewerRoles('u1')).resolves.toEqual([
      RecoveryReviewerRole.INVESTIGATOR,
      RecoveryReviewerRole.REVIEWER_ADMINISTRATOR,
      RecoveryReviewerRole.PLATFORM_OWNER,
    ]);
    expect(prisma.recoveryReviewerGrant.findMany).toHaveBeenCalledWith({
      where: {
        userId: 'u1',
        revokedAt: null,
      },
      select: {
        role: true,
      },
      orderBy: {
        role: 'asc',
      },
    });
  });

  it('returns an empty role list instead of another account role set', async () => {
    const { service, prisma } = createService();
    prisma.recoveryReviewerGrant.findMany.mockResolvedValue([] as never);

    await expect(service.getReviewerRoles('ordinary-user')).resolves.toEqual([]);
    expect(prisma.recoveryReviewerGrant.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({
          userId: 'ordinary-user',
          revokedAt: null,
        }),
      }),
    );
  });

  it('returns the current active user with the profile fields used by the web client', async () => {
    const { service, prisma } = createService();
    const currentUser = {
      id: 'u1',
      email: validInput.email,
      emailVerifiedAt: new Date(),
      status: 'ACTIVE',
      createdAt: new Date(),
      profile: {
        username: validInput.folkId,
        displayName: validInput.displayName,
        bio: 'A profile bio',
        avatarUrl: null,
        bannerUrl: null,
        interests: ['music'],
        visibility: 'PUBLIC',
      },
    };
    prisma.user.findFirst.mockResolvedValue(currentUser as never);

    await expect(service.getAuthenticatedUser('u1')).resolves.toEqual(currentUser);
    expect(prisma.user.findFirst).toHaveBeenCalledWith({
      where: {
        id: 'u1',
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
  });

  it('rejects if the user is no longer active when identity is loaded', async () => {
    const { service, prisma } = createService();
    prisma.user.findFirst.mockResolvedValue(null as never);

    await expect(service.getAuthenticatedUser('u1')).rejects.toBeInstanceOf(
      UnauthorizedException,
    );
  });
});

describe('IdentityService registration', () => {
  it('rejects login before email verification activates the account', async () => {
    const { service, prisma } = createService();
    prisma.user.findFirst = jest.fn<(...args: unknown[]) => Promise<UserFixture | null>>().mockResolvedValue({
      id: 'u1',
      email: validInput.email,
      emailVerifiedAt: null,
      passwordHash: 'stored-hash',
      status: 'PENDING_VERIFICATION',
      createdAt: new Date(),
      profile: { username: validInput.folkId },
    });

    await expect(service.login({ identifier: ' PERSON@EXAMPLE.COM ', password: validInput.password }))
      .rejects.toThrow('Invalid credentials');
    expect(prisma.user.findFirst).toHaveBeenCalledWith(expect.objectContaining({
      where: {
        OR: [
          { email: validInput.email },
          { profile: { username: validInput.email } },
        ],
      },
    }));
  });

  it('reactivates a deactivated account only after valid sign-in credentials', async () => {
    const { service, prisma, accountLifecycleService, authSessionService } = createService();
    const passwordHash = await hashPassword(validInput.password);
    prisma.user.findFirst.mockResolvedValue({
      id: 'u1',
      email: validInput.email,
      emailVerifiedAt: new Date(),
      passwordHash,
      status: 'DEACTIVATED',
      deactivatedAt: new Date(),
      deletionScheduledAt: null,
      recoveryRestrictedAt: null,
      createdAt: new Date(),
      profile: { username: validInput.folkId },
    });

    await expect(service.login({
      identifier: validInput.email,
      password: validInput.password,
    })).resolves.toMatchObject({
      user: { status: 'ACTIVE' },
      accountLifecycleAction: 'reactivated',
    });
    expect(accountLifecycleService.reactivateAfterLogin).toHaveBeenCalledWith(
      'u1',
      'DEACTIVATED',
    );
    expect(authSessionService.createSession).toHaveBeenCalled();
  });

  it('does not allow sign-in to cancel deletion after the grace period', async () => {
    const { service, prisma, accountLifecycleService, authSessionService } = createService();
    const passwordHash = await hashPassword(validInput.password);
    prisma.user.findFirst.mockResolvedValue({
      id: 'u1',
      email: validInput.email,
      emailVerifiedAt: new Date(),
      passwordHash,
      status: 'PENDING_DELETION',
      deactivatedAt: null,
      deletionScheduledAt: new Date(Date.now() - 1),
      recoveryRestrictedAt: null,
      createdAt: new Date(),
      profile: { username: validInput.folkId },
    });

    await expect(service.login({
      identifier: validInput.email,
      password: validInput.password,
    })).rejects.toThrow('Invalid credentials');
    expect(accountLifecycleService.reactivateAfterLogin).not.toHaveBeenCalled();
    expect(authSessionService.createSession).not.toHaveBeenCalled();
  });

  it('performs password verification for an unknown login identifier', async () => {
    const { service, prisma, authSessionService } = createService();
    prisma.user.findFirst.mockResolvedValue(null);

    await expect(
      service.login({ identifier: 'unknown@example.com', password: validInput.password }),
    ).rejects.toThrow('Invalid credentials');

    expect(authSessionService.recordLoginFailure).toHaveBeenCalledWith(
      null,
      expect.objectContaining({ identifier: 'unknown@example.com' }),
    );
  });

  it('rejects accounts without a password hash using the generic login error', async () => {
    const { service, prisma, authSessionService } = createService();
    prisma.user.findFirst.mockResolvedValue({
      id: 'u1',
      email: validInput.email,
      emailVerifiedAt: new Date(),
      passwordHash: null,
      status: 'ACTIVE',
      createdAt: new Date(),
      profile: { username: validInput.folkId },
    });

    await expect(
      service.login({ identifier: validInput.email, password: validInput.password }),
    ).rejects.toThrow('Invalid credentials');

    expect(authSessionService.recordLoginFailure).toHaveBeenCalledWith(
      'u1',
      expect.objectContaining({ identifier: validInput.email }),
    );
  });

  it('rate limits repeated failed logins by IP and normalized identifier', async () => {
    const { service, prisma, authSessionService } = createService();
    const attempts = new Map<string, number>();
    prisma.$queryRaw.mockImplementation(async (
      query: TemplateStringsArray,
      ...values: unknown[]
    ) => {
      const sql = query.join(' ');
      if (sql.includes('SELECT "attempts"')) {
        const key = `${String(values[0])}:${String(values[1])}`;
        const count = attempts.get(key) ?? 0;
        return count > 0 ? [{ attempts: count }] : [];
      }

      const key = `${String(values[1])}:${String(values[2])}`;
      const count = Math.min((attempts.get(key) ?? 0) + 1, 6);
      attempts.set(key, count);
      return [{ attempts: count }];
    });
    prisma.user.findFirst.mockResolvedValue(null);

    for (let attempt = 0; attempt < 5; attempt += 1) {
      await expect(
        service.login(
          { identifier: ' PERSON@EXAMPLE.COM ', password: 'wrong-password' },
          testClientAddress,
        ),
      ).rejects.toMatchObject({
        status: 401,
        message: 'Invalid credentials',
      });
    }

    expect(authSessionService.recordLoginFailure).toHaveBeenCalledTimes(5);
    await expect(
      service.login(
        { identifier: 'person@example.com', password: 'wrong-password' },
        testClientAddress,
      ),
    ).rejects.toMatchObject({
      status: 429,
      message: 'Too many login attempts. Try again later.',
    });
    expect(prisma.user.findFirst).toHaveBeenCalledTimes(5);
    expect(authSessionService.recordLoginFailure).toHaveBeenCalledTimes(5);
  });

  it('returns the same generic invalid-credentials message for an unknown identifier and wrong password', async () => {
    const { service, prisma } = createService();
    const passwordHash = await hashPassword('actual-password');
    prisma.user.findFirst
      .mockResolvedValueOnce(null)
      .mockResolvedValueOnce({
        id: 'u1',
        email: validInput.email,
        emailVerifiedAt: new Date(),
        passwordHash,
        status: 'ACTIVE',
        recoveryRestrictedAt: null,
        createdAt: new Date(),
        profile: { username: validInput.folkId },
      });

    const results = await Promise.all([
      service.login({ identifier: 'missing@example.com', password: 'wrong-password' })
        .then(() => null, (error: Error) => error.message),
      service.login({ identifier: validInput.email, password: 'wrong-password' })
        .then(() => null, (error: Error) => error.message),
    ]);

    expect(results).toEqual(['Invalid credentials', 'Invalid credentials']);
  });

  it('does not expose the private legal name in login responses', async () => {
    const { service, prisma } = createService();
    const passwordHash = await hashPassword(validInput.password);
    prisma.user.findFirst.mockResolvedValue({
      id: 'u1',
      email: validInput.email,
      emailVerifiedAt: new Date(),
      passwordHash,
      status: 'ACTIVE',
      recoveryRestrictedAt: null,
      createdAt: new Date(),
      profile: {
        username: validInput.folkId,
        displayName: 'Person',
      },
    });

    const result = await service.login({
      identifier: validInput.email,
      password: validInput.password,
    });

    if (!('user' in result)) throw new Error('Login unexpectedly required MFA.');
    expect(result.user.profile).not.toHaveProperty('legalName');
    expect(prisma.user.findFirst).toHaveBeenCalledWith(expect.objectContaining({
      select: expect.objectContaining({
        profile: {
          select: expect.not.objectContaining({ legalName: true }),
        },
      }),
    }));
  });

  it('blocks restricted accounts from creating new sessions', async () => {
    const { service, prisma, authSessionService } = createService();
    prisma.user.findFirst.mockResolvedValue({
      id: 'u1',
      email: validInput.email,
      emailVerifiedAt: new Date(),
      passwordHash: await hashPassword(validInput.password),
      status: 'ACTIVE',
      recoveryRestrictedAt: new Date(),
      createdAt: new Date(),
      profile: { username: validInput.folkId },
    });

    await expect(service.login({
      identifier: validInput.email,
      password: validInput.password,
    })).rejects.toThrow('Invalid credentials');
    expect(authSessionService.createSession).not.toHaveBeenCalled();
  });

  it('creates a pre-authentication challenge without a session for MFA-enabled accounts', async () => {
    const {
      service,
      prisma,
      authSessionService,
      accountLifecycleService,
      mfaService,
    } = createService();
    prisma.user.findFirst.mockResolvedValue({
      id: 'u1',
      email: validInput.email,
      emailVerifiedAt: new Date(),
      passwordHash: await hashPassword(validInput.password),
      status: 'ACTIVE',
      recoveryRestrictedAt: null,
      createdAt: new Date(),
      mfaFactor: { status: 'ACTIVE' },
      profile: { username: validInput.folkId },
    });

    await expect(service.login({
      identifier: validInput.email,
      password: validInput.password,
    }, testClientAddress)).resolves.toMatchObject({
      mfaRequired: true,
      challenge: 'mfa-challenge',
    });
    expect(mfaService.createLoginChallenge).toHaveBeenCalledWith(
      'u1',
      { ipAddress: testClientAddress },
    );
    expect(authSessionService.createSession).not.toHaveBeenCalled();
    expect(accountLifecycleService.reactivateAfterLogin).not.toHaveBeenCalled();
  });

  it('changes the password and invalidates sessions, refresh tokens, and audits atomically', async () => {
    const {
      service,
      prisma,
      transactionClient,
      authSessionService,
      mfaService,
      recoveryNotifications,
    } = createService();
    const currentPassword = 'current-password';
    const currentHash = await hashPassword(currentPassword);
    prisma.user.findUnique.mockResolvedValue({
      id: 'u1',
      email: 'person@example.test',
      passwordHash: currentHash,
    });
    transactionClient.user.updateMany.mockResolvedValue({ count: 1 });

    await expect(
      service.changePassword('u1', currentPassword, 'new-password', 'session-1', 'assertion'),
    ).resolves.toEqual({ changed: true });

    expect(prisma.user.findUnique).toHaveBeenCalledWith({
      where: { id: 'u1' },
      select: { id: true, email: true, passwordHash: true },
    });
    const updateCall = transactionClient.user.updateMany.mock.calls[0][0];
    expect(updateCall.where).toEqual({ id: 'u1', passwordHash: currentHash });
    expect(updateCall.data.passwordHash).not.toBe('new-password');
    expect(updateCall.data.passwordHash).not.toBe(currentHash);
    const updatedPasswordHash = updateCall.data.passwordHash;
    if (typeof updatedPasswordHash !== 'string') {
      throw new Error('Password update did not persist a string hash.');
    }
    await expect(verifyPassword('new-password', updatedPasswordHash)).resolves.toBe(true);
    expect(transactionClient.mfaLoginChallenge.deleteMany).toHaveBeenCalledWith({
      where: { userId: 'u1' },
    });
    expect(authSessionService.revokeUserSessionsWithinTransaction).toHaveBeenCalledWith(
      transactionClient,
      'u1',
      'password_changed',
      expect.any(Date),
    );
    expect(transactionClient.authSession.updateMany).toHaveBeenCalledWith({
      where: { userId: 'u1', revokedAt: null },
      data: { revokedAt: expect.any(Date), revokedReason: 'password_changed' },
    });
    expect(transactionClient.authRefreshToken.updateMany).toHaveBeenCalledWith({
      where: { session: { userId: 'u1' }, revokedAt: null },
      data: { revokedAt: expect.any(Date) },
    });
    expect(transactionClient.authAuditEvent.create).toHaveBeenCalledWith({
      data: {
        eventType: 'password_change',
        outcome: 'success',
        reason: 'sessions_revoked',
        userId: 'u1',
      },
    });
    expect(recoveryNotifications.enqueueSecurityNotice).toHaveBeenCalledWith(
      transactionClient,
      { email: 'person@example.test', eventType: 'password-changed' },
    );
    expect(prisma.$transaction).toHaveBeenCalledTimes(2);
    expect(mfaService.consumeStepUpInTransaction).toHaveBeenCalledWith(
      transactionClient,
      'assertion',
      'u1',
      'session-1',
      'password.change',
      expect.any(Date),
    );
    expect(transactionClient.user.updateMany.mock.invocationCallOrder[0])
      .toBeLessThan(transactionClient.mfaLoginChallenge.deleteMany.mock.invocationCallOrder[0]);
    expect(transactionClient.mfaLoginChallenge.deleteMany.mock.invocationCallOrder[0])
      .toBeLessThan(transactionClient.authSession.updateMany.mock.invocationCallOrder[0]);
    expect(transactionClient.authSession.updateMany.mock.invocationCallOrder[0])
      .toBeLessThan(transactionClient.authRefreshToken.updateMany.mock.invocationCallOrder[0]);
    expect(transactionClient.authRefreshToken.updateMany.mock.invocationCallOrder[0])
      .toBeLessThan(transactionClient.authAuditEvent.create.mock.invocationCallOrder[0]);
    expect(JSON.stringify(transactionClient.authAuditEvent.create.mock.calls))
      .not.toContain('current-password');
    expect(JSON.stringify(transactionClient.authAuditEvent.create.mock.calls))
      .not.toContain('new-password');
    expect(JSON.stringify(transactionClient.authAuditEvent.create.mock.calls))
      .not.toContain(currentHash);
  });

  it('rejects an incorrect current password without starting a transaction', async () => {
    const { service, prisma, transactionClient } = createService();
    prisma.user.findUnique.mockResolvedValue({
      id: 'u1',
      passwordHash: await hashPassword('actual-password'),
    });

    await expect(service.changePassword(
      'u1',
      'incorrect-password',
      'new-password',
      'session-1',
      'assertion',
    ))
      .rejects.toBeInstanceOf(UnauthorizedException);

    expect(prisma.$transaction).not.toHaveBeenCalled();
    expect(transactionClient.user.updateMany).not.toHaveBeenCalled();
    expect(transactionClient.authSession.updateMany).not.toHaveBeenCalled();
    expect(transactionClient.authRefreshToken.updateMany).not.toHaveBeenCalled();
    expect(transactionClient.mfaLoginChallenge.deleteMany).not.toHaveBeenCalled();
    expect(transactionClient.authAuditEvent.create).not.toHaveBeenCalled();
  });

  it('rejects a nonexistent user without changing data', async () => {
    const { service, prisma, transactionClient } = createService();
    prisma.user.findUnique.mockResolvedValue(null);

    await expect(service.changePassword(
      'missing-user',
      'current-password',
      'new-password',
      'session-1',
      'assertion',
    ))
      .rejects.toBeInstanceOf(UnauthorizedException);

    expect(prisma.$transaction).not.toHaveBeenCalled();
    expect(transactionClient.user.updateMany).not.toHaveBeenCalled();
    expect(transactionClient.authSession.updateMany).not.toHaveBeenCalled();
    expect(transactionClient.authRefreshToken.updateMany).not.toHaveBeenCalled();
    expect(transactionClient.mfaLoginChallenge.deleteMany).not.toHaveBeenCalled();
    expect(transactionClient.authAuditEvent.create).not.toHaveBeenCalled();
  });

  it('rolls back the password change and invalidations if the audit write fails', async () => {
    const { service, prisma, transactionClient } = createService();
    const currentHash = await hashPassword('current-password');
    const state = {
      passwordHash: currentHash,
      sessionsRevokedAt: null as Date | null,
      tokensRevokedAt: null as Date | null,
      mfaChallengesInvalidated: false,
      auditCreated: false,
    };
    prisma.user.findUnique.mockResolvedValue({ id: 'u1', passwordHash: currentHash });
    transactionClient.user.updateMany.mockImplementation(async () => {
      state.passwordHash = 'updated-hash';
      return { count: 1 };
    });
    transactionClient.authSession.updateMany.mockImplementation(async () => {
      state.sessionsRevokedAt = new Date();
      return { count: 2 };
    });
    transactionClient.authRefreshToken.updateMany.mockImplementation(async () => {
      state.tokensRevokedAt = new Date();
      return { count: 3 };
    });
    transactionClient.mfaLoginChallenge.deleteMany.mockImplementation(async () => {
      state.mfaChallengesInvalidated = true;
      return { count: 1 };
    });
    transactionClient.authAuditEvent.create.mockRejectedValue(new Error('Audit write failed'));
    prisma.$transaction.mockImplementation(async (
      operation: (transaction: typeof transactionClient) => Promise<unknown>,
    ) => {
      const before = { ...state };
      try {
        return await operation(transactionClient);
      } catch (error) {
        Object.assign(state, before);
        throw error;
      }
    });

    await expect(service.changePassword(
      'u1',
      'current-password',
      'new-password',
      'session-1',
      'assertion',
    ))
      .rejects.toThrow('Audit write failed');

    expect(prisma.$transaction).toHaveBeenCalledTimes(2);
    expect(state).toEqual({
      passwordHash: currentHash,
      sessionsRevokedAt: null,
      tokensRevokedAt: null,
      mfaChallengesInvalidated: false,
      auditCreated: false,
    });
    expect(transactionClient.authAuditEvent.create).toHaveBeenCalled();
  });

  it('rejects underage registration on the backend', async () => {
    const { service } = createService();
    await expect(service.createUser({ ...validInput, dateOfBirth: '2015-12-31' }, testClientAddress))
      .rejects.toBeInstanceOf(BadRequestException);
  });

  it('rejects a whitespace-only display name', async () => {
    const { service, prisma } = createService();
    await expect(service.createUser({ ...validInput, displayName: '   ' }, testClientAddress))
      .rejects.toThrow('Display name is required.');
    expect(prisma.user.create).not.toHaveBeenCalled();
  });

  it('rejects names that normalize to an empty Folk ID part', async () => {
    const { service, prisma } = createService();
    await expect(service.createUser({
      ...validInput,
      firstName: '李',
    }, testClientAddress)).rejects.toThrow(
      'First and last names must contain supported letters or numbers.',
    );
    expect(prisma.user.create).not.toHaveBeenCalled();
  });

  it('requires both mandatory policy acceptances', async () => {
    const { service } = createService();
    await expect(service.createUser({ ...validInput, termsAccepted: false }, testClientAddress))
      .rejects.toThrow('Terms of Service acceptance is required.');
    await expect(service.createUser({ ...validInput, privacyAccepted: false }, testClientAddress))
      .rejects.toThrow('Privacy Policy acceptance is required.');
  });

  it('generates the Folk ID from names and records policy consent separately from marketing', async () => {
    const { service, prisma } = createService();
    prisma.user.findFirst.mockResolvedValue(null);
    prisma.profile.findUnique.mockResolvedValue(null);
    prisma.user.create.mockResolvedValue({ id: 'u1' });

    const response = await service.createUser({
      ...validInput,
      displayName: '  Person  ',
      marketingConsent: true,
    }, testClientAddress);

    expect(response).toMatchObject({ folkId: 'f@alex.person' });
    expect(prisma.profile.findUnique).toHaveBeenCalledWith({
      where: { username: 'f@alex.person' },
      select: { id: true },
    });
    expect(prisma.user.create).toHaveBeenCalledWith(expect.objectContaining({
      data: expect.objectContaining({
        profile: {
          create: expect.objectContaining({
            username: 'f@alex.person',
            folkIdChangedAt: expect.any(Date),
            displayName: 'Person',
          }),
        },
        dateOfBirth: expect.any(Date),
        termsAcceptedAt: expect.any(Date),
        termsVersion: expect.any(String),
        privacyAcceptedAt: expect.any(Date),
        privacyVersion: expect.any(String),
        marketingConsent: true,
        marketingConsentAt: expect.any(Date),
      }),
    }));
  });

  it('allocates unique IDs for concurrent same-name registrations after a database conflict', async () => {
    const { service, prisma } = createService();
    prisma.user.findFirst.mockResolvedValue(null);
    prisma.profile.findUnique.mockResolvedValue(null);
    let baseClaimed = false;
    let createdCount = 0;
    prisma.user.create.mockImplementation(async (input) => {
      const username = input.data.profile.create.username;
      if (username === 'f@alex.person') {
        if (baseClaimed) {
          throw new Prisma.PrismaClientKnownRequestError(
            'Unique constraint failed',
            {
              code: 'P2002',
              clientVersion: 'test',
              meta: { target: ['Profile_username_key'] },
            },
          );
        }
        baseClaimed = true;
      }
      createdCount += 1;
      return { id: `u${createdCount}`, email: input.data.email };
    });

    const results = await Promise.all([
      service.createUser({ ...validInput, email: 'first@example.com' }, testClientAddress),
      service.createUser({ ...validInput, email: 'second@example.com' }, testClientAddress),
    ]);

    const folkIds = results.map((result) => {
      if (!('folkId' in result)) {
        throw new Error('Registration result did not include its Folk ID.');
      }
      return result.folkId;
    });
    expect(folkIds.sort()).toEqual([
      'f@alex.person',
      'f@alex.person.2',
    ]);
    expect(prisma.profile.findUnique).toHaveBeenCalledWith({
      where: { username: 'f@alex.person' },
      select: { id: true },
    });
    expect(prisma.profile.findUnique).toHaveBeenCalledWith({
      where: { username: 'f@alex.person.2' },
      select: { id: true },
    });
  });

  it('creates the account, acceptance history, consent, and token in one transaction', async () => {
    const { service, prisma, transactionClient, emailService } = createService();
    prisma.user.findFirst.mockResolvedValue(null);
    prisma.profile.findUnique.mockResolvedValue(null);
    prisma.user.create.mockResolvedValue({
      id: 'u1',
      email: validInput.email,
      status: 'PENDING_VERIFICATION',
      createdAt: new Date(),
      profile: {},
    });

    await service.createUser(validInput, testClientAddress);

    expect(prisma.$transaction).toHaveBeenCalledTimes(1);
    expect(transactionClient.policyAcceptance.createMany).toHaveBeenCalled();
    expect(transactionClient.marketingConsentRecord.create).toHaveBeenCalled();
    expect(transactionClient.emailVerificationToken.create).toHaveBeenCalled();
    expect(emailService.send).toHaveBeenCalledTimes(1);
  });

  it('does not send verification email when registration persistence fails', async () => {
    const { service, prisma, transactionClient, emailService } = createService();
    prisma.user.findFirst.mockResolvedValue(null);
    prisma.profile.findUnique.mockResolvedValue(null);
    prisma.user.create.mockResolvedValue({
      id: 'u1',
      email: validInput.email,
      status: 'PENDING_VERIFICATION',
      createdAt: new Date(),
      profile: {},
    });
    transactionClient.policyAcceptance.createMany.mockRejectedValue(
      new Error('Acceptance persistence failed'),
    );

    await expect(service.createUser(validInput, testClientAddress))
      .rejects.toThrow('Acceptance persistence failed');

    expect(transactionClient.emailVerificationToken.create).not.toHaveBeenCalled();
    expect(emailService.send).not.toHaveBeenCalled();
  });

  it('removes an unsent verification token so delivery can be retried', async () => {
    const { service, prisma, transactionClient, emailService } = createService();
    prisma.user.findFirst.mockResolvedValue(null);
    prisma.profile.findUnique.mockResolvedValue(null);
    prisma.user.create.mockResolvedValue({
      id: 'u1',
      email: validInput.email,
      status: 'PENDING_VERIFICATION',
      createdAt: new Date(),
      profile: {},
    });
    emailService.send.mockRejectedValue(new Error('Provider unavailable'));

    await expect(service.createUser(validInput, testClientAddress))
      .rejects.toThrow('Provider unavailable');

    expect(transactionClient.emailVerificationToken.deleteMany).toHaveBeenLastCalledWith({
      where: expect.objectContaining({ userId: 'u1', usedAt: null }),
    });
  });

  it('normalizes email before checking uniqueness and creating an account', async () => {
    const { service, prisma } = createService();
    prisma.user.findFirst.mockResolvedValue(null);
    prisma.profile.findUnique.mockResolvedValue(null);
    prisma.user.create.mockResolvedValue({ id: 'u1', email: 'person@example.com' });

    await service.createUser(
      { ...validInput, email: '  PERSON@Example.COM  ' },
      testClientAddress,
    );

    expect(prisma.user.findFirst).toHaveBeenCalledWith({
      where: { email: { equals: 'person@example.com', mode: 'insensitive' } },
    });
    expect(prisma.user.create).toHaveBeenCalledWith(expect.objectContaining({
      data: expect.objectContaining({ email: 'person@example.com' }),
    }));
  });

  it('acknowledges duplicate email without account enumeration and suffixes a Folk ID collision', async () => {
    const { service, prisma } = createService();
    prisma.user.findFirst.mockResolvedValue({ id: 'existing' });
    await expect(service.createUser(validInput, testClientAddress)).resolves.toEqual({
      verificationRequired: true,
      verificationDelivery: 'unconfigured',
    });
    expect(prisma.user.create).not.toHaveBeenCalled();

    prisma.user.findFirst.mockResolvedValue(null);
    prisma.profile.findUnique
      .mockResolvedValueOnce({ id: 'existing-profile' })
      .mockResolvedValueOnce(null);
    prisma.user.create.mockResolvedValue({ id: 'u2', email: validInput.email });
    await expect(service.createUser(validInput, testClientAddress)).resolves.toEqual({
      verificationRequired: true,
      verificationDelivery: 'unconfigured',
      folkId: 'f@alex.person.2',
    });
    expect(prisma.user.create).toHaveBeenCalledTimes(1);
  });

  it('stores only a token hash and activates an account after valid verification', async () => {
    const { service, prisma, emailService, transactionClient } = createService();
    prisma.user.findUnique.mockResolvedValue(null);
    prisma.profile.findUnique.mockResolvedValue(null);
    prisma.user.create.mockResolvedValue({ id: 'u1', email: validInput.email });
    const registrationResponse = await service.createUser(validInput, testClientAddress);
    const token = emailService.send.mock.calls[0][1] as string;
    const tokenRecord = prisma.emailVerificationToken.create.mock.calls[0][0].data;
    expect(tokenRecord.tokenHash).not.toBe(token);
    expect(tokenRecord.tokenHash).toHaveLength(64);
    expect(JSON.stringify(registrationResponse)).not.toContain(token);
    expect(JSON.stringify(registrationResponse)).not.toContain(tokenRecord.tokenHash);
    expect(registrationResponse).toEqual({
      verificationRequired: true,
      verificationDelivery: 'unconfigured',
      folkId: 'f@alex.person',
    });

    prisma.emailVerificationToken.findUnique.mockResolvedValue({ id: 'token-1', userId: 'u1' });
    const verificationResponse = await service.verifyEmail(token);
    expect(verificationResponse).toEqual({ verified: true });
    expect(JSON.stringify(verificationResponse)).not.toContain(token);
    expect(JSON.stringify(verificationResponse)).not.toContain(tokenRecord.tokenHash);
    expect(prisma.$transaction).toHaveBeenCalled();
    expect(prisma.user.updateMany).toHaveBeenCalledWith(expect.objectContaining({
      where: {
        id: 'u1',
        emailVerifiedAt: null,
        status: { in: ['PENDING_VERIFICATION', 'ACTIVE'] },
      },
      data: expect.objectContaining({ emailVerifiedAt: expect.any(Date), status: 'ACTIVE' }),
    }));
    expect(transactionClient.$queryRaw.mock.calls[0][0]).toEqual(expect.arrayContaining([
      expect.stringContaining('"usedAt" IS NULL'),
      expect.stringContaining('"expiresAt" > clock_timestamp()'),
    ]));
    expect(transactionClient.$queryRaw.mock.invocationCallOrder[0])
      .toBeLessThan(prisma.user.updateMany.mock.invocationCallOrder[0]);
  });

  it('verifies an active unverified account without changing its status', async () => {
    const { service, prisma } = createService();
    prisma.emailVerificationToken.findUnique.mockResolvedValue({ id: 'token-1' });

    await expect(service.verifyEmail('activation-token')).resolves.toEqual({
      verified: true,
    });

    expect(prisma.user.updateMany).toHaveBeenCalledWith({
      where: {
        id: 'u1',
        emailVerifiedAt: null,
        status: { in: ['PENDING_VERIFICATION', 'ACTIVE'] },
      },
      data: {
        emailVerifiedAt: expect.any(Date),
        status: 'ACTIVE',
      },
    });
  });

  it('rejects expired verification tokens atomically without activating the account', async () => {
    const { service, prisma, transactionClient } = createService();
    prisma.emailVerificationToken.findUnique.mockResolvedValue({ id: 'token-1', userId: 'u1' });
    transactionClient.$queryRaw.mockResolvedValue([]);

    await expect(service.verifyEmail('a'.repeat(43))).rejects.toThrow('invalid or expired');
    expect(prisma.user.updateMany).not.toHaveBeenCalled();
  });

  it('rejects a previously consumed verification token without activating the account', async () => {
    const { service, prisma, transactionClient } = createService();
    prisma.emailVerificationToken.findUnique.mockResolvedValue({ id: 'token-1', userId: 'u1' });
    transactionClient.$queryRaw.mockResolvedValue([]);

    await expect(service.verifyEmail('a'.repeat(43))).rejects.toThrow('invalid or expired');
    await expect(service.verifyEmail('a'.repeat(43))).rejects.toThrow('invalid or expired');

    expect(transactionClient.$queryRaw).toHaveBeenCalledTimes(2);
    expect(prisma.user.updateMany).not.toHaveBeenCalled();
  });

  it('allows only one of two simultaneous requests to consume a verification token', async () => {
    const { service, prisma, transactionClient } = createService();
    prisma.emailVerificationToken.findUnique.mockResolvedValue({ id: 'token-1', userId: 'u1' });
    let consumed = false;
    transactionClient.$queryRaw.mockImplementation(async () => {
      if (consumed) return [];
      consumed = true;
      return [{ userId: 'u1', usedAt: new Date() }];
    });

    const results = await Promise.allSettled([
      service.verifyEmail('a'.repeat(43)),
      service.verifyEmail('a'.repeat(43)),
    ]);

    expect(results.filter((result) => result.status === 'fulfilled')).toHaveLength(1);
    expect(results.filter((result) => result.status === 'rejected')).toHaveLength(1);
    expect(transactionClient.$queryRaw).toHaveBeenCalledTimes(2);
    expect(prisma.user.updateMany).toHaveBeenCalledTimes(1);
    const rejected = results.find((result) => result.status === 'rejected');
    expect(rejected).toMatchObject({
      status: 'rejected',
      reason: expect.objectContaining({
        message: 'This verification link is invalid or expired.',
      }),
    });
  });

  it('reports missing current policies and preserves historical acceptances', async () => {
    const { service, prisma } = createService();
    prisma.policyAcceptance.findMany
      .mockResolvedValueOnce([
        { policyId: 'terms-of-use', version: '0.9', acceptedAt: new Date('2026-01-01') },
        { policyId: 'privacy-policy', version: PRIVACY_VERSION, acceptedAt: new Date('2026-01-01') },
      ])
      .mockResolvedValueOnce([
        { policyId: 'terms-of-use', version: '0.9', acceptedAt: new Date('2026-01-01') },
        { policyId: 'privacy-policy', version: PRIVACY_VERSION, acceptedAt: new Date() },
      ])
      .mockResolvedValueOnce([
        { policyId: 'terms-of-use', version: TERMS_VERSION, acceptedAt: new Date() },
        { policyId: 'privacy-policy', version: PRIVACY_VERSION, acceptedAt: new Date() },
      ]);

    await expect(service.getPolicyStatus('u1')).resolves.toMatchObject({
      allAccepted: false,
      missingPolicies: [{ policyId: 'terms-of-use', version: TERMS_VERSION }],
    });

    await expect(service.acceptPolicies('u1', { termsAccepted: true, privacyAccepted: true }))
      .resolves.toMatchObject({ allAccepted: true });
    expect(prisma.policyAcceptance.createMany).toHaveBeenCalledWith({
      data: [{
        userId: 'u1',
        policyId: 'terms-of-use',
        version: TERMS_VERSION,
        acceptedAt: expect.any(Date),
      }],
    });
  });

  it('uses the shared rate-limit record for resend requests', async () => {
    const { service, prisma } = createService();
    prisma.$queryRaw.mockResolvedValue([{ attempts: 6 }]);

    await expect(service.resendVerification('person@example.com'))
      .rejects.toBeInstanceOf(HttpException);
    expect(prisma.user.findUnique).not.toHaveBeenCalled();
  });

  it('resends activation verification to an active account whose email is still unverified', async () => {
    const { service, prisma, emailService, transactionClient } = createService();
    prisma.user.findUnique.mockResolvedValue({
      id: 'u1',
      email: 'person@example.com',
      emailVerifiedAt: null,
      status: 'ACTIVE',
    });
    transactionClient.$queryRaw.mockResolvedValue([{ id: 'u1' }]);

    await expect(service.resendVerification('person@example.com')).resolves.toEqual({
      accepted: true,
    });

    expect(transactionClient.emailVerificationToken.deleteMany).toHaveBeenCalledWith({
      where: { userId: 'u1', purpose: 'ACTIVATION', usedAt: null },
    });
    expect(transactionClient.emailVerificationToken.create).toHaveBeenCalledWith({
      data: expect.objectContaining({
        userId: 'u1',
        purpose: 'ACTIVATION',
        tokenHash: expect.any(String),
        expiresAt: expect.any(Date),
      }),
    });
    expect(emailService.send).toHaveBeenCalledWith(
      'person@example.com',
      expect.any(String),
      expect.any(Date),
    );
    expect(transactionClient.$queryRaw.mock.calls[0][0].join(' '))
      .toContain(`"status" IN ('PENDING_VERIFICATION', 'ACTIVE')`);
  });

  it('does not send activation verification to an active account that is already verified', async () => {
    const { service, prisma, emailService } = createService();
    prisma.user.findUnique.mockResolvedValue({
      id: 'u1',
      email: 'person@example.com',
      emailVerifiedAt: new Date(),
      status: 'ACTIVE',
    });

    await expect(service.resendVerification('person@example.com')).resolves.toEqual({
      accepted: true,
    });
    expect(prisma.$transaction).not.toHaveBeenCalled();
    expect(emailService.send).not.toHaveBeenCalled();
  });

  it('rate limits registration attempts by the client address', async () => {
    const { service, prisma } = createService();
    prisma.$queryRaw.mockResolvedValue([{ attempts: 6 }]);

    await expect(service.createUser(validInput, testClientAddress))
      .rejects.toBeInstanceOf(HttpException);
    expect(prisma.$queryRaw).toHaveBeenCalled();
    expect(prisma.user.findUnique).not.toHaveBeenCalled();
  });

  it('applies the aggregate activation source-address limit before looking up a token', async () => {
    const { service, prisma } = createService();
    prisma.$queryRaw.mockResolvedValue([{ attempts: 61 }]);

    await expect(service.verifyEmail('activation-token'.padEnd(43, 'x'), '203.0.113.20'))
      .rejects.toMatchObject({ status: 429 });

    expect(prisma.$queryRaw).toHaveBeenCalledTimes(1);
    expect(prisma.emailVerificationToken.findUnique).not.toHaveBeenCalled();
    expect(prisma.verificationAuditEvent.create).toHaveBeenCalledWith({
      data: expect.objectContaining({
        eventType: 'verification_security_limit',
        reason: 'verify-email-source',
        sourceHash: 'keyed-hash',
      }),
    });
  });

  it('consumes a profile-settings step-up assertion before compatibility profile updates', async () => {
    const { service, mfaService, transactionClient } = createService();
    transactionClient.profile.update.mockResolvedValue({ userId: 'u1' });
    transactionClient.user.findUnique.mockResolvedValue({
      id: 'u1',
      createdAt: new Date(),
      profile: {
        username: 'f@alex',
        displayName: 'Old name',
        legalName: 'Alex Example',
        bio: '',
        avatarUrl: null,
        bannerUrl: null,
        interests: [],
        visibility: 'PUBLIC',
      },
    });

    await service.updateProfileWithStepUp(
      'u1',
      'session-1',
      'profile-step-up',
      Object.assign(new UpdateProfileDto(), { displayName: 'New name' }),
    );

    expect(mfaService.consumeStepUpInTransaction).toHaveBeenCalledWith(
      transactionClient,
      'profile-step-up',
      'u1',
      'session-1',
      'profile.settings.access',
    );
  });

  it('records profile field changes for later recovery review without storing values', async () => {
    const { service, transactionClient } = createService();
    transactionClient.profile.update.mockResolvedValue({ userId: 'u1' });
    transactionClient.user.findUnique.mockResolvedValue({
      id: 'u1',
      createdAt: new Date(),
      profile: {
        username: 'alex',
        displayName: 'New name',
        legalName: 'Alex Example',
        bio: 'Updated bio',
        avatarUrl: null,
        bannerUrl: null,
        interests: [],
        visibility: 'PUBLIC',
      },
    });

    await service.updateProfile(
      'u1',
      Object.assign(new UpdateProfileDto(), {
        displayName: 'New name',
        bio: 'Updated bio',
      }),
    );

    expect(transactionClient.profile.update).toHaveBeenCalledWith({
      where: { userId: 'u1' },
      data: { displayName: 'New name', bio: 'Updated bio' },
    });
    expect(transactionClient.authAuditEvent.create).toHaveBeenCalledWith({
      data: {
        userId: 'u1',
        eventType: 'profile_change',
        outcome: 'success',
        reason: 'fields:bio,displayName',
      },
    });
  });

  it('preserves existing profiles as individuals and clears organization identity for individual profiles', async () => {
    const { service, transactionClient } = createService();
    transactionClient.profile.update.mockResolvedValue({ userId: 'u1' });
    transactionClient.user.findUnique.mockResolvedValue({
      id: 'u1',
      createdAt: new Date(),
      profile: {
        username: 'alex',
        displayName: 'Alex',
        representationType: 'INDIVIDUAL',
        organizationName: null,
      },
    });

    await service.updateProfile('u1', {
      legalName: 'Alex Example',
      representationType: 'INDIVIDUAL',
      organizationName: 'Stale Organization',
    });

    expect(transactionClient.profile.update).toHaveBeenCalledWith({
      where: { userId: 'u1' },
      data: {
        legalName: 'Alex Example',
        representationType: 'INDIVIDUAL',
        organizationName: null,
      },
    });
  });

  it('requires organizationName for organization profiles and prevents anonymous organization identity', async () => {
    const { service } = createService();

    await expect(service.updateProfile('u1', {
      legalName: 'Alex Example',
      representationType: 'ORGANIZATION',
    })).rejects.toBeInstanceOf(BadRequestException);

    await expect(service.updateProfile('u1', {
      legalName: 'Alex Example',
      representationType: 'ORGANIZATION',
      organizationName: '   ',
    })).rejects.toBeInstanceOf(BadRequestException);
  });

  it('changes the authenticated user Folk ID after the persisted 30-day interval', async () => {
    const { service, transactionClient } = createService();
    transactionClient.profile.findUnique.mockResolvedValue({
      username: 'f@old.id',
      folkIdChangedAt: new Date(Date.now() - 31 * 24 * 60 * 60 * 1000),
    });
    transactionClient.profile.update.mockResolvedValue({ userId: 'u1' });
    transactionClient.user.findUnique.mockResolvedValue({
      id: 'u1',
      createdAt: new Date(),
      profile: { username: 'f@new.id' },
    });

    await service.updateProfile('u1', {
      legalName: 'Alex Example',
      username: 'F@New.Id',
    });

    expect(transactionClient.profile.update).toHaveBeenCalledWith({
      where: { userId: 'u1' },
      data: expect.objectContaining({
        legalName: 'Alex Example',
        username: 'f@new.id',
        folkIdChangedAt: expect.any(Date),
      }),
    });
    expect(transactionClient.$queryRaw).toHaveBeenCalled();
    expect(transactionClient.authAuditEvent.create).toHaveBeenCalledWith({
      data: expect.objectContaining({
        userId: 'u1',
        reason: 'fields:legalName,username',
      }),
    });
  });

  it('rejects Folk ID changes within 30 days without writing profile or audit changes', async () => {
    const { service, transactionClient } = createService();
    transactionClient.profile.findUnique.mockResolvedValue({
      username: 'f@old.id',
      folkIdChangedAt: new Date(Date.now() - 29 * 24 * 60 * 60 * 1000),
    });

    await expect(service.updateProfile('u1', {
      legalName: 'Alex Example',
      username: 'f@new.id',
    })).rejects.toThrow('Folk ID can be changed once every 30 days.');

    expect(transactionClient.profile.update).not.toHaveBeenCalled();
    expect(transactionClient.authAuditEvent.create).not.toHaveBeenCalled();
  });

  it('maps a duplicate Folk ID constraint to a useful conflict without recording success', async () => {
    const { service, transactionClient } = createService();
    const lastChangedAt = new Date(Date.now() - 31 * 24 * 60 * 60 * 1000);
    const existingProfile = {
      username: 'f@old.id',
      folkIdChangedAt: lastChangedAt,
    };
    transactionClient.profile.findUnique.mockResolvedValue(existingProfile);
    transactionClient.profile.update.mockRejectedValue(
      new Prisma.PrismaClientKnownRequestError('Unique constraint failed', {
        code: 'P2002',
        clientVersion: 'test',
        meta: { target: ['Profile_username_key'] },
      }),
    );

    await expect(service.updateProfile('u1', {
      legalName: 'Alex Example',
      username: 'f@duplicate.id',
    })).rejects.toThrow('This Folk ID is already in use.');

    expect(existingProfile).toEqual({
      username: 'f@old.id',
      folkIdChangedAt: lastChangedAt,
    });
    expect(transactionClient.authAuditEvent.create).not.toHaveBeenCalled();
  });

  it('does not consume the cooldown when the submitted Folk ID is unchanged', async () => {
    const { service, transactionClient } = createService();
    transactionClient.profile.findUnique.mockResolvedValue({
      username: 'f@same.id',
      folkIdChangedAt: new Date(),
    });
    transactionClient.user.findUnique.mockResolvedValue({
      id: 'u1',
      createdAt: new Date(),
      profile: { username: 'f@same.id' },
    });

    await service.updateProfile('u1', {
      legalName: 'Alex Example',
      username: 'F@Same.Id',
    });

    expect(transactionClient.profile.update).toHaveBeenCalledWith({
      where: { userId: 'u1' },
      data: { legalName: 'Alex Example' },
    });
    expect(transactionClient.authAuditEvent.create).toHaveBeenCalledWith({
      data: expect.objectContaining({
        reason: 'fields:legalName',
      }),
    });
  });
});
