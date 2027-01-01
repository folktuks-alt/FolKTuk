import { BadRequestException } from '@nestjs/common';
import { describe, expect, it, jest } from '@jest/globals';
import { createHash } from 'node:crypto';
import {
  AccountRecoveryCaseStatus,
  RecoveryReviewerRole,
} from '@prisma/client';
import { RecoveryService } from './recovery.service';

type FixtureOptions = {
  user?: { id: string; email: string; status?: string; emailVerifiedAt?: Date | null } | null;
  token?: Record<string, unknown> | null;
  tokenLock?: { id: string }[];
  userLock?: { id: string }[];
  tokenAccess?: { id: string; userId?: string | null } | null;
  caseRecord?: Record<string, unknown> | null;
  appeal?: { id: string } | null;
  pendingAppeal?: { id: string } | null;
};

function createService(options: FixtureOptions = {}) {
  const user = options.user ?? null;
  const transactionUser = {
    id: 'user-1',
    email: 'person@example.test',
    status: 'ACTIVE',
    emailVerifiedAt: new Date('2026-01-01T00:00:00.000Z'),
    recoveryRestrictedAt: null,
  };
  const caseRecord = options.caseRecord ?? null;
  const txQueryResults = [options.tokenLock ?? [], options.userLock ?? []];
  const transaction = {
    passwordRecoveryRequest: {
      create: jest.fn<(...args: unknown[]) => Promise<unknown>>().mockResolvedValue({ id: 'request-1' }),
    },
    recoveryToken: {
      updateMany: jest.fn<(...args: unknown[]) => Promise<unknown>>().mockResolvedValue({ count: 1 }),
      create: jest.fn<(...args: unknown[]) => Promise<unknown>>().mockResolvedValue({}),
      findUnique: jest.fn<(...args: unknown[]) => Promise<unknown>>().mockResolvedValue(options.token ?? null),
      findFirst: jest.fn<(...args: unknown[]) => Promise<unknown>>().mockResolvedValue(options.tokenAccess ?? null),
      update: jest.fn<(...args: unknown[]) => Promise<unknown>>().mockResolvedValue({}),
    },
    user: {
      findUnique: jest.fn<(...args: unknown[]) => Promise<unknown>>().mockResolvedValue(transactionUser),
      findFirst: jest.fn<(...args: unknown[]) => Promise<unknown>>().mockResolvedValue(null),
      update: jest.fn<(...args: unknown[]) => Promise<unknown>>().mockResolvedValue({}),
    },
    authAuditEvent: { create: jest.fn<(...args: unknown[]) => Promise<unknown>>().mockResolvedValue({}) },
    mfaLoginChallenge: { deleteMany: jest.fn<(...args: unknown[]) => Promise<unknown>>().mockResolvedValue({ count: 1 }) },
    recoveryAuditEvent: { create: jest.fn<(...args: unknown[]) => Promise<unknown>>().mockResolvedValue({}) },
    accountRecoveryCase: {
      create: jest.fn<(args: { data: Record<string, unknown> }) => Promise<unknown>>()
        .mockResolvedValue({ id: 'case-1' }),
      findUnique: jest.fn<(...args: unknown[]) => Promise<unknown>>().mockResolvedValue(caseRecord),
      update: jest.fn<(...args: unknown[]) => Promise<unknown>>().mockResolvedValue({}),
    },
    recoveryDecisionRecord: {
      create: jest.fn<(...args: unknown[]) => Promise<unknown>>().mockResolvedValue({ id: 'decision-1' }),
      findFirst: jest.fn<(...args: unknown[]) => Promise<unknown>>().mockResolvedValue(null),
    },
    accountRecoveryAppeal: {
      findFirst: jest.fn<(...args: unknown[]) => Promise<unknown>>().mockResolvedValue(options.pendingAppeal ?? null),
      create: jest.fn<(...args: unknown[]) => Promise<unknown>>().mockResolvedValue({ id: 'appeal-1' }),
    },
    recoveryNotification: { create: jest.fn<(...args: unknown[]) => Promise<unknown>>().mockResolvedValue({ id: 'notification-1' }) },
    $queryRaw: jest.fn((query: TemplateStringsArray) =>
      Promise.resolve(
        query[0].includes('"AccountRecoveryCase"')
          ? [{ id: 'case-1' }]
          : txQueryResults.shift() ?? [],
      ),
    ),
  };
  const prisma = {
    $queryRaw: jest.fn<(...args: unknown[]) => Promise<unknown>>().mockResolvedValue([{ attempts: 1 }]),
    user: { findFirst: jest.fn<(...args: unknown[]) => Promise<unknown>>().mockResolvedValue(user) },
    recoveryToken: { findFirst: jest.fn<(...args: unknown[]) => Promise<unknown>>().mockResolvedValue(options.tokenAccess ?? null) },
    accountRecoveryCase: {
      findUnique: jest.fn<(...args: unknown[]) => Promise<unknown>>().mockResolvedValue(caseRecord),
      findFirst: jest.fn<(...args: unknown[]) => Promise<unknown>>().mockResolvedValue(null),
      findMany: jest.fn<(...args: unknown[]) => Promise<unknown>>().mockResolvedValue([]),
    },
    recoveryAuditEvent: { create: jest.fn<(...args: unknown[]) => Promise<unknown>>().mockResolvedValue({}) },
    $transaction: jest.fn(async (
      operation: ((tx: typeof transaction) => Promise<unknown>) | typeof transaction,
      options?: { maxWait: number; timeout: number },
    ) => {
      if (typeof operation === 'function') return operation(transaction);
      throw new Error(`Unexpected transaction overload: ${String(options)}`);
    }),
  };
  const authCrypto = {
    hashValue: jest.fn((purpose: string, value: string) => `${purpose}:${value}`),
    encryptRecoveryPayload: jest.fn(() => ({
      ciphertext: 'encrypted-payload',
      nonce: 'nonce',
      authTag: 'tag',
      keyVersion: 'v1',
    })),
    decryptRecoveryPayload: jest.fn(
      ({ ciphertext }: { ciphertext: string }) => `decrypted:${ciphertext}`,
    ),
  };
  const notifications = {
    enqueue: jest.fn<(...args: unknown[]) => Promise<unknown>>().mockResolvedValue({ id: 'notification-1' }),
  };
  const sessions = { revokeUserSessionsWithinTransaction: jest.fn() };
  return {
    service: new RecoveryService(
      prisma as never,
      authCrypto as never,
      sessions as never,
      notifications as never,
    ),
    prisma,
    transaction,
    authCrypto,
    notifications,
    sessions,
  };
}

describe('RecoveryService password recovery', () => {
  it('uses the same generic acknowledgement for known and unknown emails', async () => {
    const known = createService({ user: { id: 'user-1', email: 'person@example.test' } });
    const unknown = createService({ user: null });

    const knownResult = await known.service.requestPasswordReset(
      { email: ' PERSON@example.test ' },
      '203.0.113.1',
    );
    const unknownResult = await unknown.service.requestPasswordReset(
      { email: 'unknown@example.test' },
      '203.0.113.1',
    );

    expect(knownResult).toEqual(unknownResult);
    expect(knownResult).toMatchObject({ requested: true });
    expect(known.transaction.passwordRecoveryRequest.create).toHaveBeenCalledWith({
      data: expect.objectContaining({
        userId: 'user-1',
        emailHash: 'recovery-email:person@example.test',
        sourceHash: 'recovery-source:203.0.113.1',
      }),
      select: { id: true },
    });
    expect(unknown.transaction.passwordRecoveryRequest.create).toHaveBeenCalled();
    expect(known.notifications.enqueue).toHaveBeenCalledTimes(1);
    expect(unknown.notifications.enqueue).not.toHaveBeenCalled();
  });

  it('does not consume or mutate records when the submitted reset token is unknown', async () => {
    const fixture = createService({ tokenLock: [] });

    await expect(fixture.service.completePasswordReset(
      { token: 't'.repeat(43), newPassword: 'new-password-123' },
      '203.0.113.2',
    )).rejects.toBeInstanceOf(BadRequestException);

    expect(fixture.transaction.$queryRaw).toHaveBeenCalledTimes(1);
    expect(fixture.transaction.recoveryToken.updateMany).not.toHaveBeenCalled();
    expect(fixture.sessions.revokeUserSessionsWithinTransaction).not.toHaveBeenCalled();
  });

  it('resets the password with a valid token, consumes it, and returns no secrets', async () => {
    const rawToken = 'a-valid-recovery-token';
    const tokenHash = createHash('sha256').update(rawToken).digest('hex');
    const fixture = createService({
      tokenLock: [{ id: 'token-1' }],
      userLock: [{ id: 'user-1' }],
      token: {
        id: 'token-1',
        tokenHash,
        purpose: 'PASSWORD_RESET',
        consumedAt: null,
        revokedAt: null,
        expiresAt: new Date(Date.now() + 60_000),
        userId: 'user-1',
        requestId: 'request-1',
        caseId: null,
        recoveryCase: null,
      },
    });

    await expect(fixture.service.completePasswordReset(
      { token: rawToken, newPassword: 'new-password-123' },
      '203.0.113.3',
    )).resolves.toEqual({ completed: true, signInRequired: true });

    expect(fixture.transaction.recoveryToken.updateMany).toHaveBeenNthCalledWith(
      1,
      expect.objectContaining({
        where: expect.objectContaining({ id: 'token-1', consumedAt: null }),
        data: { consumedAt: expect.any(Date) },
      }),
    );
    expect(fixture.transaction.user.update).toHaveBeenCalledWith({
      where: { id: 'user-1' },
      data: { passwordHash: expect.not.stringContaining('new-password-123') },
    });
    expect(fixture.transaction.mfaLoginChallenge.deleteMany).toHaveBeenCalledWith({
      where: { userId: 'user-1' },
    });
    expect(fixture.sessions.revokeUserSessionsWithinTransaction).toHaveBeenCalledWith(
      fixture.transaction,
      'user-1',
      'password_reset',
      expect.any(Date),
    );
    expect(fixture.transaction.authAuditEvent.create).toHaveBeenCalledWith({
      data: expect.objectContaining({
        eventType: 'password_reset',
        outcome: 'success',
        userId: 'user-1',
      }),
    });
    expect(fixture.notifications.enqueue).toHaveBeenCalledWith(
      fixture.transaction,
      expect.objectContaining({
        email: 'person@example.test',
        eventType: 'password-changed',
      }),
    );
    expect(JSON.stringify(fixture.notifications.enqueue.mock.calls)).not.toContain(rawToken);
    expect(JSON.stringify(fixture.transaction.authAuditEvent.create.mock.calls))
      .not.toContain(rawToken);
    expect(JSON.stringify(fixture.transaction.authAuditEvent.create.mock.calls))
      .not.toContain('new-password-123');
  });

  it.each([
    ['expired', { expiresAt: new Date(Date.now() - 60_000) }],
    ['reused', { consumedAt: new Date() }],
  ])('rejects a %s reset token without changing the password', async (_label, tokenState) => {
    const rawToken = 'a-reset-token-that-is-not-usable';
    const fixture = createService({
      tokenLock: [{ id: 'token-1' }],
      token: {
        id: 'token-1',
        purpose: 'PASSWORD_RESET',
        consumedAt: null,
        revokedAt: null,
        expiresAt: new Date(Date.now() + 60_000),
        userId: 'user-1',
        requestId: 'request-1',
        caseId: null,
        recoveryCase: null,
        ...tokenState,
      },
    });

    await expect(fixture.service.completePasswordReset(
      { token: rawToken, newPassword: 'new-password-123' },
      '203.0.113.4',
    )).rejects.toMatchObject({
      message: 'This recovery link is invalid, expired, or already used.',
    });

    expect(fixture.transaction.user.update).not.toHaveBeenCalled();
    expect(fixture.sessions.revokeUserSessionsWithinTransaction).not.toHaveBeenCalled();
    expect(fixture.transaction.authAuditEvent.create).not.toHaveBeenCalled();
  });
});

describe('RecoveryService Investigator queue pagination', () => {
  it('returns the first page and a next cursor with database-level stable ordering', async () => {
    const fixture = createService();
    const first = {
      id: 'case-a',
      type: 'LOST_EMAIL',
      status: 'SUBMITTED',
      createdAt: new Date('2026-11-25T09:00:00.000Z'),
      evidence: [],
    };
    const second = {
      id: 'case-b',
      type: 'LOST_EMAIL',
      status: 'SUBMITTED',
      createdAt: new Date('2026-11-25T09:00:00.000Z'),
      evidence: [],
    };
    fixture.prisma.accountRecoveryCase.findMany.mockResolvedValue([
      first,
      second,
      { id: 'case-c', type: 'LOST_EMAIL', status: 'SUBMITTED' },
    ] as never);

    await expect(fixture.service.listReviewQueuePaginated({
      limit: 2,
    }, 'investigator-1')).resolves.toEqual({
      items: [first, second],
      limit: 2,
      nextCursor: expect.any(String),
    });
    expect(fixture.prisma.accountRecoveryCase.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { status: { not: 'CLOSED' } },
        orderBy: [
          { createdAt: 'asc' },
          { id: 'asc' },
        ],
        take: 3,
      }),
    );
  });

  it('traverses a next page without duplicate or skipped unchanged records', async () => {
    const fixture = createService();
    const cursorCreatedAt = new Date('2026-11-25T09:00:00.000Z');
    const cursor = Buffer.from(JSON.stringify({
      createdAt: cursorCreatedAt.toISOString(),
      id: 'case-b',
    }), 'utf8').toString('base64url');
    fixture.prisma.accountRecoveryCase.findFirst.mockResolvedValue({ id: 'case-b' } as never);
    fixture.prisma.accountRecoveryCase.findMany.mockResolvedValue([
      { id: 'case-c', status: 'SUBMITTED', createdAt: cursorCreatedAt },
      { id: 'case-d', status: 'SUBMITTED', createdAt: cursorCreatedAt },
    ] as never);

    await expect(fixture.service.listReviewQueuePaginated({
      limit: 2,
      cursor,
    }, 'investigator-1')).resolves.toEqual({
      items: [
        { id: 'case-c', status: 'SUBMITTED', createdAt: cursorCreatedAt },
        { id: 'case-d', status: 'SUBMITTED', createdAt: cursorCreatedAt },
      ],
      limit: 2,
      nextCursor: null,
    });
    expect(fixture.prisma.accountRecoveryCase.findFirst).toHaveBeenCalledWith(
      expect.objectContaining({
        where: {
          id: 'case-b',
          createdAt: cursorCreatedAt,
          status: { not: 'CLOSED' },
        },
      }),
    );
    expect(fixture.prisma.accountRecoveryCase.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        take: 3,
        where: expect.objectContaining({
          OR: [
            { createdAt: { gt: cursorCreatedAt } },
            { createdAt: cursorCreatedAt, id: { gt: 'case-b' } },
          ],
        }),
      }),
    );
  });

  it('traverses tied createdAt records without duplicates or omissions', async () => {
    const fixture = createService();
    const tiedAt = new Date('2026-11-25T09:00:00.000Z');
    const records = [
      { id: 'case-a', status: 'SUBMITTED', createdAt: tiedAt },
      { id: 'case-b', status: 'SUBMITTED', createdAt: tiedAt },
      { id: 'case-c', status: 'SUBMITTED', createdAt: tiedAt },
    ];

    fixture.prisma.accountRecoveryCase.findMany
      .mockResolvedValueOnce([records[0], records[1], records[2]] as never)
      .mockResolvedValueOnce([records[2]] as never);

    const first = await fixture.service.listReviewQueuePaginated({
      limit: 2,
    }, 'investigator-1');
    expect(first.items.map((item: { id: string }) => item.id)).toEqual([
      'case-a',
      'case-b',
    ]);
    expect(first.nextCursor).not.toBeNull();

    fixture.prisma.accountRecoveryCase.findFirst.mockResolvedValue({
      id: 'case-b',
    } as never);
    const second = await fixture.service.listReviewQueuePaginated({
      limit: 2,
      cursor: first.nextCursor!,
    }, 'investigator-1');

    expect(second.items.map((item: { id: string }) => item.id)).toEqual([
      'case-c',
    ]);

    const traversed = [
      ...first.items.map((item: { id: string }) => item.id),
      ...second.items.map((item: { id: string }) => item.id),
    ];
    expect(traversed).toEqual(['case-a', 'case-b', 'case-c']);
    expect(new Set(traversed).size).toBe(traversed.length);
    expect(fixture.prisma.accountRecoveryCase.findMany).toHaveBeenNthCalledWith(
      2,
      expect.objectContaining({
        where: expect.objectContaining({
          OR: [
            { createdAt: { gt: tiedAt } },
            { createdAt: tiedAt, id: { gt: 'case-b' } },
          ],
        }),
        take: 3,
        orderBy: [
          { createdAt: 'asc' },
          { id: 'asc' },
        ],
      }),
    );
  });

  it('returns an empty queue with no next cursor', async () => {
    const fixture = createService();
    fixture.prisma.accountRecoveryCase.findMany.mockResolvedValue([] as never);

    await expect(fixture.service.listReviewQueuePaginated({
      limit: 50,
    }, 'investigator-1')).resolves.toEqual({
      items: [],
      limit: 50,
      nextCursor: null,
    });
  });

  it('returns a final short page with no next cursor', async () => {
    const fixture = createService();
    fixture.prisma.accountRecoveryCase.findMany.mockResolvedValue([
      { id: 'case-a', status: 'SUBMITTED' },
    ] as never);

    await expect(fixture.service.listReviewQueuePaginated({
      limit: 2,
    }, 'investigator-1')).resolves.toMatchObject({
      limit: 2,
      nextCursor: null,
      items: [{ id: 'case-a', status: 'SUBMITTED' }],
    });
  });

  it('rejects a cursor that is absent or outside the active status filter', async () => {
    const fixture = createService();
    fixture.prisma.accountRecoveryCase.findFirst.mockResolvedValue(null as never);

    await expect(fixture.service.listReviewQueuePaginated({
      status: AccountRecoveryCaseStatus.SUBMITTED,
      limit: 50,
      cursor: 'missing-case',
    }, 'investigator-1')).rejects.toThrow('Invalid recovery queue cursor');
  });

  it('preserves the explicit status filter across database traversal', async () => {
    const fixture = createService();
    fixture.prisma.accountRecoveryCase.findMany.mockResolvedValue([] as never);

    await fixture.service.listReviewQueuePaginated({
      status: AccountRecoveryCaseStatus.UNDER_REVIEW,
      limit: 100,
    }, 'investigator-1');

    expect(fixture.prisma.accountRecoveryCase.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { status: AccountRecoveryCaseStatus.UNDER_REVIEW },
        take: 101,
      }),
    );
  });
});

describe('RecoveryService case recovery', () => {
  it.each([
    ['one check', ['verified one independent account check']],
    ['duplicate checks', ['reviewed account history', ' reviewed account history ']],
    ['blank checks', ['  ', '']],
  ])('rejects a recovery decision with %s before starting a transaction', async (_label, checks) => {
    const fixture = createService();

    await expect(fixture.service.decideCase('case-1', 'reviewer-1', {
      decision: 'approve',
      reason: 'Ownership evidence has been independently reviewed.',
      checks,
    })).rejects.toBeInstanceOf(BadRequestException);

    expect(fixture.prisma.$transaction).not.toHaveBeenCalled();
  });

  it('only accepts an explicit MFA reset as part of an approved case decision', async () => {
    const fixture = createService();
    await expect(fixture.service.decideCase('case-1', 'reviewer-1', {
      decision: 'deny',
      resetMfa: true,
      reason: 'The reset was not authorized.',
      checks: ['checked submitted evidence', 'verified decision authority'],
    })).rejects.toBeInstanceOf(BadRequestException);
    await expect(fixture.service.decideAppeal(
      'case-1',
      'appeal-1',
      'appeal-reviewer-1',
      {
        decision: 'approve',
        resetMfa: true,
        reason: 'Appeal reviewers cannot reset factors.',
        checks: ['checked reviewer independence', 'reviewed appeal evidence'],
      },
    )).rejects.toBeInstanceOf(BadRequestException);
    expect(fixture.prisma.$transaction).not.toHaveBeenCalled();
  });

  it('uses bounded recovery transaction options for case decisions', async () => {
    const fixture = createService({
      caseRecord: {
        id: 'case-1',
        type: 'COMPROMISE_REPORT',
        status: 'SUBMITTED',
        targetUser: null,
        evidence: [],
      },
    });

    await fixture.service.decideCase('case-1', 'reviewer-1', {
      decision: 'deny',
      reason: 'Evidence did not justify an account restriction.',
      checks: ['checked submitted evidence', 'verified decision authority'],
    });

    expect(fixture.prisma.$transaction).toHaveBeenCalledWith(
      expect.any(Function),
      { maxWait: 10_000, timeout: 20_000 },
    );
  });

  it('submits lost-email recovery without changing the registered account', async () => {
    const fixture = createService({
      user: { id: 'user-1', email: 'person@example.test' },
    });

    await expect(fixture.service.submitCase({
      type: 'LOST_EMAIL',
      identifier: 'person@example.test',
      contactEmail: 'contact@example.test',
      replacementEmail: 'replacement@example.test',
      ownershipStatement: 'Private account ownership details.',
    }, '203.0.113.5')).resolves.toEqual({ submitted: true, caseReference: 'case-1' });

    const createData = fixture.transaction.accountRecoveryCase.create.mock.calls[0][0].data;
    expect(createData.type).toBe('LOST_EMAIL');
    expect(createData.targetUserId).toBe('user-1');
    expect(createData).not.toHaveProperty('status', 'APPROVED');
    expect(fixture.transaction.recoveryToken.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          caseId: 'case-1',
          purpose: 'LOST_EMAIL_CONFIRMATION',
        }),
      }),
    );
    expect(fixture.transaction.user.update).not.toHaveBeenCalled();
    expect(fixture.sessions.revokeUserSessionsWithinTransaction).not.toHaveBeenCalled();
  });

  it('confirms the replacement address but leaves the case awaiting review', async () => {
    const rawToken = 'replacement-email-confirmation-token';
    const fixture = createService({
      tokenLock: [{ id: 'confirmation-1' }],
      token: {
        id: 'confirmation-1',
        caseId: 'case-1',
        purpose: 'LOST_EMAIL_CONFIRMATION',
        expiresAt: new Date(Date.now() + 60_000),
        consumedAt: null,
        revokedAt: null,
      },
      caseRecord: { id: 'case-1', type: 'LOST_EMAIL', status: 'SUBMITTED' },
    });

    await expect(fixture.service.confirmLostEmail('case-1', rawToken, '203.0.113.6'))
      .resolves.toEqual({ confirmed: true, reviewRequired: true });

    expect(fixture.transaction.recoveryToken.update).toHaveBeenCalledWith({
      where: { id: 'confirmation-1' },
      data: { consumedAt: expect.any(Date) },
    });
    expect(fixture.transaction.accountRecoveryCase.update).toHaveBeenCalledWith({
      where: { id: 'case-1' },
      data: { proposedEmailVerifiedAt: expect.any(Date) },
    });
    expect(fixture.transaction.user.update).not.toHaveBeenCalled();
  });

  it('records suspected compromise without approving changes or restricting the account', async () => {
    const fixture = createService({
      user: { id: 'user-1', email: 'person@example.test' },
    });

    await fixture.service.submitCase({
      type: 'COMPROMISED_ACCOUNT',
      identifier: 'person@example.test',
      contactEmail: 'contact@example.test',
      ownershipStatement: 'I noticed unrecognized account activity.',
    }, '203.0.113.7');

    const createData = fixture.transaction.accountRecoveryCase.create.mock.calls[0][0].data;
    expect(createData.type).toBe('COMPROMISED_ACCOUNT');
    expect(createData).not.toHaveProperty('proposedEmailCiphertext');
    expect(createData).not.toHaveProperty('status', 'APPROVED');
    expect(fixture.transaction.user.update).not.toHaveBeenCalled();
    expect(fixture.sessions.revokeUserSessionsWithinTransaction).not.toHaveBeenCalled();
  });

  it('scopes case status to the case-access token and returns a safe invalid-link error', async () => {
    const fixture = createService({ tokenAccess: null });

    await expect(fixture.service.getCaseStatus(
      'case-other',
      'case-access-token',
      '203.0.113.8',
    )).rejects.toBeInstanceOf(BadRequestException);

    expect(fixture.prisma.recoveryToken.findFirst).toHaveBeenCalledWith({
      where: expect.objectContaining({
        caseId: 'case-other',
        purpose: 'CASE_ACCESS',
        tokenHash: createHash('sha256').update('case-access-token').digest('hex'),
      }),
      select: { id: true, userId: true },
    });
    expect(fixture.prisma.accountRecoveryCase.findUnique).not.toHaveBeenCalled();
  });

  it('returns only private case status fields after validating the case-scoped token', async () => {
    const fixture = createService({
      tokenAccess: { id: 'access-1', userId: 'user-1' },
      caseRecord: {
        id: 'case-1',
        type: 'LOST_EMAIL',
        status: 'DENIED',
        targetUserId: 'user-1',
        createdAt: new Date('2026-01-01T00:00:00.000Z'),
        decisions: [],
      },
    });

    await expect(fixture.service.getCaseStatus(
      'case-1',
      'case-access-token',
      '203.0.113.10',
    )).resolves.toEqual({
      caseReference: 'case-1',
      type: 'LOST_EMAIL',
      status: 'DENIED',
      createdAt: new Date('2026-01-01T00:00:00.000Z'),
      denialReason: null,
      appealAvailable: true,
    });

    expect(fixture.prisma.accountRecoveryCase.findUnique).toHaveBeenCalledWith(
      expect.objectContaining({ where: { id: 'case-1' } }),
    );
    expect(fixture.prisma.recoveryAuditEvent.create).toHaveBeenCalled();
  });

  it('rejects a case-access token bound to a different case owner', async () => {
    const fixture = createService({
      tokenAccess: { id: 'access-1', userId: 'other-user' },
      caseRecord: {
        id: 'case-1',
        type: 'COMPROMISED_ACCOUNT',
        status: 'DENIED',
        targetUserId: 'user-1',
      },
    });

    await expect(fixture.service.getCaseStatus(
      'case-1',
      'case-access-token',
      '203.0.113.12',
    )).rejects.toBeInstanceOf(BadRequestException);
    expect(fixture.prisma.recoveryAuditEvent.create).not.toHaveBeenCalled();
  });

  it('rejects an appeal without a valid case-scoped access token', async () => {
    const fixture = createService({
      tokenAccess: null,
      caseRecord: { id: 'case-1', status: 'DENIED', targetUserId: 'user-1' },
    });

    await expect(fixture.service.submitAppeal('case-1', {
      token: 'invalid-case-access-token',
      statement: 'Please reconsider my recovery request.',
    }, '203.0.113.9')).rejects.toBeInstanceOf(BadRequestException);

    expect(fixture.transaction.accountRecoveryAppeal.create).not.toHaveBeenCalled();
    expect(fixture.transaction.accountRecoveryCase.update).not.toHaveBeenCalled();
  });

  it('accepts an appeal only for the token-authorized denied case', async () => {
    const fixture = createService({
      tokenAccess: { id: 'access-1', userId: 'user-1' },
      caseRecord: {
        id: 'case-1',
        status: 'DENIED',
        targetUserId: 'user-1',
        contactEmailCiphertext: null,
        contactEmailNonce: null,
        contactEmailAuthTag: null,
      },
    });

    await expect(fixture.service.submitAppeal('case-1', {
      token: 'valid-case-access-token',
      statement: 'Please reconsider my recovery request.',
    }, '203.0.113.11')).resolves.toEqual({ submitted: true });

    expect(fixture.transaction.recoveryToken.findFirst).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({ caseId: 'case-1', purpose: 'CASE_ACCESS' }),
      }),
    );
    expect(fixture.transaction.accountRecoveryAppeal.create).toHaveBeenCalledWith({
      data: expect.objectContaining({
        caseId: 'case-1',
        submittedByUserId: 'user-1',
      }),
    });
    expect(fixture.transaction.accountRecoveryCase.update).toHaveBeenCalledWith({
      where: { id: 'case-1' },
      data: { status: 'APPEALED' },
    });
  });

  it('rejects an appeal token bound to a different case owner', async () => {
    const fixture = createService({
      tokenAccess: { id: 'access-1', userId: 'other-user' },
      caseRecord: {
        id: 'case-1',
        status: 'DENIED',
        targetUserId: 'user-1',
      },
    });

    await expect(fixture.service.submitAppeal('case-1', {
      token: 'misbound-case-access-token',
      statement: 'Please reconsider my recovery request.',
    }, '203.0.113.13')).rejects.toBeInstanceOf(BadRequestException);
    expect(fixture.transaction.accountRecoveryAppeal.create).not.toHaveBeenCalled();
  });

  it('limits evidence reviewers to evidence fields and denies reviewer roles without case access', async () => {
    const fixture = createService({
      caseRecord: {
        id: 'case-1',
        type: 'LOST_EMAIL',
        status: 'UNDER_REVIEW',
        targetUserId: 'target-user',
        targetIdentifierHash: 'identifier-hash',
        contactEmailCiphertext: 'contact-ciphertext',
        contactEmailNonce: 'nonce',
        contactEmailAuthTag: 'tag',
        proposedEmailCiphertext: 'replacement-ciphertext',
        proposedEmailNonce: 'nonce',
        proposedEmailAuthTag: 'tag',
        proposedEmailVerifiedAt: new Date('2026-01-02T00:00:00.000Z'),
        assignedReviewerId: 'reviewer-1',
        decisionReviewerId: null,
        createdAt: new Date('2026-01-01T00:00:00.000Z'),
        updatedAt: new Date('2026-01-02T00:00:00.000Z'),
        legalHold: false,
        evidence: [{
          id: 'evidence-1',
          evidenceType: 'ownership_statement',
          ciphertext: 'evidence-ciphertext',
          nonce: 'nonce',
          authTag: 'tag',
          createdAt: new Date('2026-01-01T00:00:00.000Z'),
          reviewedAt: null,
          reviewedByUserId: null,
          reviewOutcome: null,
          reviewNoteCiphertext: null,
          reviewNoteNonce: null,
          reviewNoteAuthTag: null,
        }],
        appeals: [],
        decisions: [],
        targetUser: null,
      },
    });

    const result = await fixture.service.getReviewCase(
      'case-1',
      'reviewer-1',
      [RecoveryReviewerRole.EVIDENCE_REVIEWER],
    );
    expect(result).toMatchObject({
      id: 'case-1',
      evidence: [{ statement: 'decrypted:evidence-ciphertext' }],
    });
    expect(result).not.toHaveProperty('contactEmail');
    expect(result).not.toHaveProperty('replacementEmail');
    expect(result).not.toHaveProperty('accountHistory');
    expect(result).not.toHaveProperty('decisions');

    const investigatorView = await fixture.service.getReviewCase(
      'case-1',
      'investigator-1',
      [RecoveryReviewerRole.INVESTIGATOR],
    );
    expect(investigatorView).toHaveProperty('contactEmail', 'decrypted:contact-ciphertext');
    expect(investigatorView).toHaveProperty('evidence');
    expect(investigatorView).not.toHaveProperty('appeals');
    expect(investigatorView).not.toHaveProperty('decisions');

    const denied = createService();
    await expect(denied.service.getReviewCase('case-1', 'user-1', []))
      .rejects.toMatchObject({ status: 404 });
    expect(denied.prisma.accountRecoveryCase.findUnique).not.toHaveBeenCalled();
  });
});
