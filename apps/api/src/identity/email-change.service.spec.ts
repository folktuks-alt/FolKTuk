import { BadRequestException } from '@nestjs/common';
import { describe, expect, it, jest } from '@jest/globals';
import { IdentityService } from './identity.service';

const userId = 'user-email-change';
const requestId = 'change-request-1';
const currentEmail = 'current@example.test';
const proposedEmail = 'new@example.test';
const expiresAt = new Date(Date.now() + 60_000);

type EmailChangeRequestFixture = {
  id: string;
  userId: string;
  proposedEmail: string | null;
  status: string;
  expiresAt: Date;
  currentConfirmedAt: Date | null;
  proposedConfirmedAt: Date | null;
};

type EmailChangeTokenFixture = {
  id: string;
  userId: string;
  emailChangeRequestId: string;
  emailChangeSide: string;
};

type EmailChangeRequestResult = EmailChangeRequestFixture | {
  id: string;
  expiresAt: Date;
  status: string;
  proposedEmail: string | null;
};

function createHarness() {
  const pendingRequest: EmailChangeRequestFixture = {
    id: requestId,
    userId,
    proposedEmail,
    status: 'PENDING',
    expiresAt,
    currentConfirmedAt: null as Date | null,
    proposedConfirmedAt: null as Date | null,
  };
  const consumedChallengeIds = new Set<string>();
  const queryRaw = jest.fn<(query: TemplateStringsArray, ...values: unknown[]) => Promise<unknown[]>>()
    .mockImplementation(async (query, ...values) => {
    const sql = query.join(' ');
    if (sql.includes('FROM "EmailChangeRequest"')) return [pendingRequest];
    if (sql.includes('UPDATE "EmailVerificationToken"')) {
      const challengeId = String(values[0]);
      if (consumedChallengeIds.has(challengeId)) return [];
      consumedChallengeIds.add(challengeId);
      return [{ usedAt: new Date() }];
    }
    if (sql.includes('lower("email")')) return [];
    if (sql.includes('FROM "User"')) {
      return [{
        id: userId,
        email: currentEmail,
        emailVerifiedAt: new Date(),
        status: 'ACTIVE',
      }];
    }
    return [];
    });
  const verificationAuditEvent = {
    create: jest.fn<(args: { data: Record<string, unknown> }) => Promise<unknown>>()
      .mockResolvedValue({}),
  };
  const transaction = {
    $queryRaw: queryRaw,
    authSession: {
      findFirst: jest.fn<(...args: unknown[]) => Promise<unknown>>().mockResolvedValue({ id: 'session-1' }),
    },
    user: {
      findUnique: jest.fn<(...args: unknown[]) => Promise<unknown>>().mockResolvedValue({ emailVerifiedAt: new Date() }),
      updateMany: jest.fn<(...args: unknown[]) => Promise<unknown>>().mockResolvedValue({ count: 1 }),
    },
    emailChangeRequest: {
      findMany: jest.fn<(...args: unknown[]) => Promise<unknown>>().mockResolvedValue([]),
      findFirst: jest.fn<(...args: unknown[]) => Promise<unknown>>().mockResolvedValue(null),
      create: jest.fn<(args: {
        data: { expiresAt: Date; proposedEmail: string };
      }) => Promise<EmailChangeRequestResult>>().mockResolvedValue(pendingRequest),
      update: jest.fn<(args: {
        where: { id: string };
        data: Record<string, unknown>;
      }) => Promise<EmailChangeRequestResult | null>>().mockResolvedValue(pendingRequest),
      updateMany: jest.fn<(...args: unknown[]) => Promise<unknown>>().mockResolvedValue({ count: 1 }),
    },
    emailVerificationToken: {
      createMany: jest.fn<(...args: unknown[]) => Promise<unknown>>().mockResolvedValue({ count: 2 }),
      findUnique: jest.fn<(...args: unknown[]) => Promise<EmailChangeTokenFixture | null>>(),
      updateMany: jest.fn<(...args: unknown[]) => Promise<unknown>>().mockResolvedValue({ count: 1 }),
    },
    verificationAuditEvent,
  };
  const prisma = {
    $queryRaw: jest.fn<(...args: unknown[]) => Promise<unknown>>().mockResolvedValue([{ attempts: 1 }]),
    $transaction: jest.fn(async (operation: (tx: typeof transaction) => Promise<unknown>) =>
      operation(transaction),
    ),
    emailVerificationToken: transaction.emailVerificationToken,
    emailChangeRequest: transaction.emailChangeRequest,
    verificationAuditEvent,
  };
  const verificationEmailService = {
    send: jest.fn<(...args: unknown[]) => Promise<unknown>>().mockResolvedValue(true),
    sendEmailChangeConfirmation: jest.fn<(...args: unknown[]) => Promise<unknown>>().mockResolvedValue(true),
    sendEmailChangeNotice: jest.fn<(...args: unknown[]) => Promise<unknown>>().mockResolvedValue(true),
  };
  const authSessionService = {
    revokeUserSessionsWithinTransaction: jest.fn<(...args: unknown[]) => Promise<unknown>>().mockResolvedValue({ count: 2 }),
  };
  const accountLifecycleService = {
    reactivateAfterLogin: jest.fn(),
  };
  const service = new IdentityService(
    prisma as never,
    verificationEmailService as never,
    authSessionService as never,
    { hashValue: jest.fn().mockReturnValue('purpose-separated-hmac') } as never,
    accountLifecycleService as never,
    {
      consumeStepUpInTransaction: jest.fn<(...args: unknown[]) => Promise<unknown>>().mockResolvedValue(undefined),
    } as never,
    { enqueueSecurityNotice: jest.fn<(...args: unknown[]) => Promise<unknown>>().mockResolvedValue({ id: 'notice-1' }) } as never,
  );
  return {
    service,
    prisma,
    transaction,
    verificationEmailService,
    authSessionService,
    pendingRequest,
  };
}

describe('IdentityService email changes', () => {
  it('sends separate high-entropy confirmation challenges to both normalized addresses', async () => {
    const { service, transaction, verificationEmailService } = createHarness();

    await expect(
      service.requestEmailChange(
        userId,
        ' NEW@EXAMPLE.TEST ',
        '203.0.113.1',
        'session-1',
        'assertion',
      ),
    ).resolves.toEqual({ requested: true, confirmationsRequired: 2 });

    expect(transaction.$queryRaw.mock.calls[0][0].join(' '))
      .toContain('FOR UPDATE');
    expect(transaction.emailVerificationToken.createMany).toHaveBeenCalledWith({
      data: expect.arrayContaining([
        expect.objectContaining({
          purpose: 'EMAIL_CHANGE',
          emailChangeSide: 'CURRENT',
          tokenHash: expect.stringMatching(/^[a-f0-9]{64}$/),
        }),
        expect.objectContaining({
          purpose: 'EMAIL_CHANGE',
          emailChangeSide: 'PROPOSED',
          tokenHash: expect.stringMatching(/^[a-f0-9]{64}$/),
        }),
      ]),
    });
    expect(verificationEmailService.sendEmailChangeConfirmation).toHaveBeenCalledTimes(2);
    expect(verificationEmailService.sendEmailChangeConfirmation).toHaveBeenCalledWith(
      currentEmail,
      expect.any(String),
      expiresAt,
      'current',
    );
    expect(verificationEmailService.sendEmailChangeConfirmation).toHaveBeenCalledWith(
      proposedEmail,
      expect.any(String),
      expiresAt,
      'proposed',
    );
  });

  it('rejects duplicate target emails without sending messages', async () => {
    const { service, transaction, verificationEmailService } = createHarness();
    transaction.$queryRaw.mockImplementation(async (query: TemplateStringsArray) => {
      if (query.join(' ').includes('lower("email")')) return [{ id: 'other-user' }];
      return [{
        id: userId,
        email: currentEmail,
        emailVerifiedAt: new Date(),
        status: 'ACTIVE',
      }];
    });

    await expect(service.requestEmailChange(
      userId,
      proposedEmail,
      '203.0.113.1',
      'session-1',
      'assertion',
    ))
      .rejects.toBeInstanceOf(BadRequestException);
    expect(verificationEmailService.sendEmailChangeConfirmation).not.toHaveBeenCalled();
    expect(transaction.verificationAuditEvent.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          eventType: 'email_change_rejected',
          reason: 'target_unavailable',
        }),
      }),
    );
  });

  it('serializes competing change requests and replaces the older challenge pair', async () => {
    const {
      service,
      prisma,
      transaction,
      verificationEmailService,
    } = createHarness();
    let activeRequest: {
      id: string;
      expiresAt: Date;
      status: string;
      proposedEmail: string | null;
    } | null = null;
    let requestNumber = 0;
    transaction.emailChangeRequest.findFirst.mockImplementation(async () =>
      activeRequest?.status === 'PENDING' ? activeRequest : null,
    );
    transaction.emailChangeRequest.create.mockImplementation(async ({ data }: {
      data: { expiresAt: Date; proposedEmail: string };
    }) => {
      activeRequest = {
        id: `change-request-${++requestNumber}`,
        expiresAt: data.expiresAt,
        status: 'PENDING',
        proposedEmail: data.proposedEmail,
      };
      return activeRequest;
    });
    transaction.emailChangeRequest.update.mockImplementation(async ({
      where,
      data,
    }: {
      where: { id: string };
      data: Record<string, unknown>;
    }) => {
      if (activeRequest?.id === where.id) {
        activeRequest = { ...activeRequest, ...data };
      }
      return activeRequest;
    });

    let transactionQueue = Promise.resolve();
    prisma.$transaction.mockImplementation(async (operation: (tx: typeof transaction) => Promise<unknown>) => {
      const previous = transactionQueue;
      let release!: () => void;
      transactionQueue = new Promise<void>((resolve) => { release = resolve; });
      await previous;
      try {
        return await operation(transaction);
      } finally {
        release();
      }
    });

    await Promise.all([
      service.requestEmailChange(
        userId,
        'first@example.test',
        '203.0.113.10',
        'session-1',
        'assertion-1',
      ),
      service.requestEmailChange(
        userId,
        'second@example.test',
        '203.0.113.10',
        'session-1',
        'assertion-2',
      ),
    ]);

    expect(requestNumber).toBe(2);
    expect(activeRequest).toMatchObject({
      status: 'PENDING',
      proposedEmail: 'second@example.test',
    });
    expect(transaction.emailVerificationToken.updateMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { emailChangeRequestId: 'change-request-1', usedAt: null },
        data: { usedAt: expect.any(Date) },
      }),
    );
    expect(verificationEmailService.sendEmailChangeConfirmation).toHaveBeenCalledTimes(4);
  });

  it('keeps the registered email and sessions unchanged after only one confirmation', async () => {
    const { service, transaction, authSessionService } = createHarness();
    transaction.emailVerificationToken.findUnique.mockResolvedValue({
      id: 'challenge-current',
      userId,
      emailChangeRequestId: requestId,
      emailChangeSide: 'CURRENT',
    });

    await expect(service.confirmEmailChange('current-side-token', '203.0.113.2'))
      .resolves.toEqual({ confirmed: true, completed: false });

    expect(transaction.emailChangeRequest.update).toHaveBeenCalledWith({
      where: { id: requestId },
      data: { currentConfirmedAt: expect.any(Date) },
    });
    expect(transaction.user.updateMany).not.toHaveBeenCalled();
    expect(authSessionService.revokeUserSessionsWithinTransaction).not.toHaveBeenCalled();
  });

  it('finalizes only after both confirmations and atomically revokes every user session', async () => {
    const { service, transaction, authSessionService, verificationEmailService, pendingRequest } =
      createHarness();
    pendingRequest.currentConfirmedAt = new Date();
    transaction.emailVerificationToken.findUnique.mockResolvedValue({
      id: 'challenge-proposed',
      userId,
      emailChangeRequestId: requestId,
      emailChangeSide: 'PROPOSED',
    });

    await expect(service.confirmEmailChange('proposed-side-token', '203.0.113.3'))
      .resolves.toEqual({ confirmed: true, completed: true, notificationsSent: true });

    expect(transaction.user.updateMany).toHaveBeenCalledWith({
      where: {
        id: userId,
        email: currentEmail,
        status: 'ACTIVE',
        emailVerifiedAt: { not: null },
      },
      data: { email: proposedEmail, emailVerifiedAt: expect.any(Date) },
    });
    expect(transaction.emailChangeRequest.update).toHaveBeenCalledWith({
      where: { id: requestId },
      data: {
        status: 'COMPLETED',
        proposedEmail: null,
        completedAt: expect.any(Date),
      },
    });
    expect(authSessionService.revokeUserSessionsWithinTransaction).toHaveBeenCalledWith(
      transaction,
      userId,
      'email_changed',
      expect.any(Date),
    );
    expect(verificationEmailService.sendEmailChangeNotice).toHaveBeenCalledTimes(2);
    const deliveryAuditCalls = transaction.verificationAuditEvent.create.mock.calls
      .filter(([{ data }]) => data.eventType === 'email_change_notification_sent');
    expect(deliveryAuditCalls).toHaveLength(2);
    expect(deliveryAuditCalls.map(([{ data }]) => data.outcome))
      .toEqual(['success', 'success']);
  });

  it('audits a failed email-change notice while preserving the successful delivery outcome', async () => {
    const {
      service,
      transaction,
      pendingRequest,
      verificationEmailService,
    } = createHarness();
    pendingRequest.currentConfirmedAt = new Date();
    transaction.emailVerificationToken.findUnique.mockResolvedValue({
      id: 'challenge-proposed',
      userId,
      emailChangeRequestId: requestId,
      emailChangeSide: 'PROPOSED',
    });
    verificationEmailService.sendEmailChangeNotice
      .mockResolvedValueOnce(false)
      .mockResolvedValueOnce(true);

    await expect(service.confirmEmailChange('proposed-side-token', '203.0.113.3'))
      .resolves.toEqual({ confirmed: true, completed: true, notificationsSent: false });

    const deliveryAuditCalls = transaction.verificationAuditEvent.create.mock.calls
      .filter(([{ data }]) => data.eventType === 'email_change_notification_sent');
    expect(deliveryAuditCalls).toHaveLength(2);
    expect(deliveryAuditCalls.map(([{ data }]) => data.outcome))
      .toEqual(['failure', 'success']);
  });

  it.each([
    ['expired', new Date(Date.now() - 1), 'PENDING'],
    ['replaced', expiresAt, 'REPLACED'],
  ])('rejects an %s challenge without changing the registered email', async (
    _name,
    requestExpiry,
    requestStatus,
  ) => {
    const { service, transaction, pendingRequest, authSessionService } = createHarness();
    pendingRequest.expiresAt = requestExpiry as Date;
    pendingRequest.status = requestStatus as string;
    transaction.emailVerificationToken.findUnique.mockResolvedValue({
      id: 'challenge',
      userId,
      emailChangeRequestId: requestId,
      emailChangeSide: 'CURRENT',
    });

    await expect(service.confirmEmailChange('challenge-token', '203.0.113.4'))
      .rejects.toBeInstanceOf(BadRequestException);
    expect(transaction.user.updateMany).not.toHaveBeenCalled();
    expect(authSessionService.revokeUserSessionsWithinTransaction).not.toHaveBeenCalled();
  });

  it('rejects invalid and already-consumed confirmation tokens generically', async () => {
    const invalid = createHarness();
    invalid.transaction.emailVerificationToken.findUnique.mockResolvedValue(null);
    await expect(invalid.service.confirmEmailChange('unknown-token', '203.0.113.6'))
      .rejects.toMatchObject({
        message: 'This verification link is invalid, expired, or already used.',
      });

    const reused = createHarness();
    reused.transaction.emailVerificationToken.findUnique.mockResolvedValue({
      id: 'already-consumed',
      userId,
      emailChangeRequestId: requestId,
      emailChangeSide: 'CURRENT',
    });
    reused.transaction.$queryRaw.mockImplementation(async (query: TemplateStringsArray) => {
      if (query.join(' ').includes('FROM "EmailChangeRequest"')) {
        return [reused.pendingRequest];
      }
      if (query.join(' ').includes('UPDATE "EmailVerificationToken"')) return [];
      return [];
    });
    await expect(reused.service.confirmEmailChange('used-token', '203.0.113.7'))
      .rejects.toMatchObject({
        message: 'This verification link is invalid, expired, or already used.',
      });
    expect(reused.transaction.user.updateMany).not.toHaveBeenCalled();
  });

  it('allows only one concurrent request to consume a challenge', async () => {
    const { service, transaction } = createHarness();
    transaction.emailVerificationToken.findUnique.mockResolvedValue({
      id: 'one-time-challenge',
      userId,
      emailChangeRequestId: requestId,
      emailChangeSide: 'CURRENT',
    });

    const results = await Promise.allSettled([
      service.confirmEmailChange('one-time-token', '203.0.113.8'),
      service.confirmEmailChange('one-time-token', '203.0.113.8'),
    ]);

    expect(results.filter((result) => result.status === 'fulfilled')).toHaveLength(1);
    expect(results.filter((result) => result.status === 'rejected')).toHaveLength(1);
    expect(transaction.user.updateMany).not.toHaveBeenCalled();
  });

  it('rejects a target that becomes unavailable before finalization', async () => {
    const {
      service,
      transaction,
      pendingRequest,
      authSessionService,
      verificationEmailService,
    } = createHarness();
    pendingRequest.currentConfirmedAt = new Date();
    transaction.emailVerificationToken.findUnique.mockResolvedValue({
      id: 'challenge-proposed',
      userId,
      emailChangeRequestId: requestId,
      emailChangeSide: 'PROPOSED',
    });
    transaction.$queryRaw.mockImplementation(async (query: TemplateStringsArray) => {
      const sql = query.join(' ');
      if (sql.includes('FROM "EmailChangeRequest"')) return [pendingRequest];
      if (sql.includes('UPDATE "EmailVerificationToken"')) return [{ usedAt: new Date() }];
      if (sql.includes('lower("email")')) return [{ id: 'other-user' }];
      return [{
        id: userId,
        email: currentEmail,
        emailVerifiedAt: new Date(),
        status: 'ACTIVE',
      }];
    });

    await expect(service.confirmEmailChange('proposed-token', '203.0.113.9'))
      .rejects.toBeInstanceOf(BadRequestException);
    expect(transaction.user.updateMany).not.toHaveBeenCalled();
    expect(authSessionService.revokeUserSessionsWithinTransaction).not.toHaveBeenCalled();
    expect(verificationEmailService.sendEmailChangeNotice).not.toHaveBeenCalled();
  });

  it('exposes an authenticated-safe email-only status without contact addresses or tokens', async () => {
    const { service } = createHarness();

    await expect(service.getVerificationStatus(userId)).resolves.toEqual({
      email: {
        verified: true,
        verifiedAt: expect.any(Date),
      },
      emailChange: {
        pending: false,
        requestedAt: null,
        expiresAt: null,
        currentAddressConfirmed: false,
        proposedAddressConfirmed: false,
      },
    });
  });

  it('cancels a pending change, invalidates its challenges, and records the event', async () => {
    const { service, transaction } = createHarness();
    transaction.emailChangeRequest.findFirst.mockResolvedValue({
      id: requestId,
      expiresAt,
    });

    await expect(service.cancelEmailChange(userId)).resolves.toEqual({ cancelled: true });

    expect(transaction.emailChangeRequest.updateMany).toHaveBeenCalledWith({
      where: { id: requestId, status: 'PENDING' },
      data: {
        status: 'CANCELLED',
        proposedEmail: null,
        cancelledAt: expect.any(Date),
      },
    });
    expect(transaction.emailVerificationToken.updateMany).toHaveBeenCalledWith({
      where: { emailChangeRequestId: requestId, usedAt: null },
      data: { usedAt: expect.any(Date) },
    });
  });

  it('applies independent source and per-token throttles and stores no token-derived audit hash', async () => {
    const { service, prisma, transaction } = createHarness();
    prisma.$queryRaw.mockResolvedValueOnce([{ attempts: 61 }]);

    await expect(service.confirmEmailChange('bad-token', '203.0.113.5'))
      .rejects.toMatchObject({ status: 429 });
    expect(prisma.$queryRaw).toHaveBeenCalledTimes(1);
    expect(prisma.verificationAuditEvent.create).toHaveBeenCalledWith({
      data: expect.objectContaining({
        eventType: 'verification_security_limit',
        reason: 'email-change-confirm-source',
        sourceHash: 'purpose-separated-hmac',
      }),
    });
    expect(transaction.emailVerificationToken.findUnique).not.toHaveBeenCalled();
  });

  it('applies the email-change candidate-token limit after the source limit independently passes', async () => {
    const { service, prisma, transaction } = createHarness();
    prisma.$queryRaw
      .mockResolvedValueOnce([{ attempts: 1 }])
      .mockResolvedValueOnce([{ attempts: 6 }]);

    await expect(service.confirmEmailChange('one-time-candidate-token', '203.0.113.21'))
      .rejects.toMatchObject({ status: 429 });

    expect(prisma.$queryRaw).toHaveBeenCalledTimes(2);
    expect(prisma.verificationAuditEvent.create).toHaveBeenCalledWith({
      data: expect.objectContaining({
        eventType: 'verification_security_limit',
        reason: 'email-change-confirm',
        sourceHash: undefined,
      }),
    });
    expect(transaction.emailVerificationToken.findUnique).not.toHaveBeenCalled();
  });
});
