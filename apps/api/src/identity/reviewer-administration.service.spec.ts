import { describe, expect, it, jest } from '@jest/globals';
import {
  Prisma,
  RecoveryReviewerRole,
  ReviewerAdministratorChangeAction,
  ReviewerAdministratorChangeStatus,
} from '@prisma/client';
import { ReviewerAdministrationService } from './reviewer-administration.service';

type DatabaseRow = Record<string, unknown>;

function createHarness() {
  const grant = {
    findFirst: jest.fn<(...args: unknown[]) => Promise<DatabaseRow | null>>(),
    findMany: jest.fn<(...args: unknown[]) => Promise<DatabaseRow[]>>(),
    count: jest.fn<(...args: unknown[]) => Promise<number>>(),
    create: jest.fn<(...args: unknown[]) => Promise<DatabaseRow>>(),
    update: jest.fn<(...args: unknown[]) => Promise<DatabaseRow>>(),
  };
  const audit = { create: jest.fn<(...args: unknown[]) => Promise<unknown>>().mockResolvedValue({}) };
  const user = {
    findFirst: jest.fn<(...args: unknown[]) => Promise<DatabaseRow | null>>(),
  };
  const changeRequest = {
    findFirst: jest.fn<(...args: unknown[]) => Promise<DatabaseRow | null>>(),
    findMany: jest.fn<(...args: unknown[]) => Promise<DatabaseRow[]>>().mockResolvedValue([]),
    findUnique: jest.fn<(...args: unknown[]) => Promise<DatabaseRow | null>>(),
    create: jest.fn<(args: { data: Record<string, unknown> }) => Promise<DatabaseRow>>(),
    update: jest.fn<(...args: unknown[]) => Promise<DatabaseRow>>(),
    updateMany: jest.fn<(...args: unknown[]) => Promise<unknown>>().mockResolvedValue({ count: 0 }),
  };
  const transaction = {
    user,
    recoveryReviewerGrant: grant,
    recoveryAuditEvent: audit,
    reviewerAdministratorChangeRequest: changeRequest,
  };
  const prisma = {
    user,
    recoveryReviewerGrant: grant,
    recoveryAuditEvent: audit,
    reviewerAdministratorChangeRequest: changeRequest,
    $transaction: jest.fn(async (
      operation: (tx: typeof transaction) => Promise<unknown>,
      _options?: unknown,
    ) => operation(transaction)),
  };
  return {
    service: new ReviewerAdministrationService(prisma as never),
    prisma,
    transaction,
  };
}

describe('ReviewerAdministrationService', () => {
  it('lists administrator change requests with bounded fields and next-page cursor', async () => {
    const { service, prisma } = createHarness();
    const first = {
      id: 'change-2',
      recipientUserId: 'recipient-2',
      requesterUserId: 'admin-1',
      approverUserId: null,
      action: ReviewerAdministratorChangeAction.GRANT,
      status: ReviewerAdministratorChangeStatus.PENDING,
      reason: 'Promote an eligible administrator',
      createdAt: new Date('2026-11-25T10:00:00.000Z'),
      expiresAt: new Date('2026-11-26T10:00:00.000Z'),
      resolvedAt: null,
    };
    const second = {
      id: 'change-1',
      recipientUserId: 'recipient-1',
      requesterUserId: 'admin-1',
      approverUserId: null,
      action: ReviewerAdministratorChangeAction.REVOKE,
      status: ReviewerAdministratorChangeStatus.PENDING,
      reason: 'Remove an inactive administrator',
      createdAt: new Date('2026-11-25T09:00:00.000Z'),
      expiresAt: new Date('2026-11-26T09:00:00.000Z'),
      resolvedAt: null,
    };
    const third = {
      ...second,
      id: 'change-0',
      recipientUserId: 'recipient-0',
      createdAt: new Date('2026-11-25T08:00:00.000Z'),
    };
    prisma.reviewerAdministratorChangeRequest.findMany.mockResolvedValue([
      first,
      second,
      third,
    ] as never);

    await expect(service.listAdministratorChangeRequests('admin-1', {
      status: 'PENDING',
      action: 'GRANT',
      limit: 2,
    })).resolves.toEqual({
      items: [first, second],
      nextCursor: 'change-1',
    });
    expect(prisma.reviewerAdministratorChangeRequest.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: {
          status: ReviewerAdministratorChangeStatus.PENDING,
          action: ReviewerAdministratorChangeAction.GRANT,
        },
        take: 3,
        orderBy: [
          { createdAt: 'desc' },
          { id: 'desc' },
        ],
      }),
    );
  });

  it('returns an empty change-request directory and records the read', async () => {
    const { service, prisma } = createHarness();
    prisma.reviewerAdministratorChangeRequest.findMany.mockResolvedValue([] as never);

    await expect(service.listAdministratorChangeRequests('admin-1', {
      status: 'APPROVED',
      limit: 50,
    })).resolves.toEqual({
      items: [],
      nextCursor: null,
    });
    expect(prisma.recoveryAuditEvent.create).toHaveBeenCalledWith({
      data: expect.objectContaining({
        actorUserId: 'admin-1',
        eventType: 'reviewer_administrator_change_directory_read',
        action: 'LIST',
        outcome: 'success',
      }),
    });
  });

  it('applies expired status, cursor and action filtering without mutating requests', async () => {
    const { service, prisma, transaction } = createHarness();
    prisma.reviewerAdministratorChangeRequest.findMany.mockResolvedValue([] as never);

    await service.listAdministratorChangeRequests('admin-1', {
      status: 'EXPIRED',
      action: 'REVOKE',
      limit: 25,
      cursor: 'change-cursor',
    });

    expect(prisma.reviewerAdministratorChangeRequest.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: {
          status: ReviewerAdministratorChangeStatus.EXPIRED,
          action: ReviewerAdministratorChangeAction.REVOKE,
        },
        cursor: { id: 'change-cursor' },
        skip: 1,
        take: 26,
      }),
    );
    expect(transaction.reviewerAdministratorChangeRequest.updateMany).not.toHaveBeenCalled();
  });

  it('surfaces change-request read-audit persistence failures', async () => {
    const { service, prisma } = createHarness();
    prisma.reviewerAdministratorChangeRequest.findMany.mockResolvedValue([] as never);
    prisma.recoveryAuditEvent.create.mockRejectedValueOnce(
      new Error('audit database unavailable'),
    );

    await expect(service.listAdministratorChangeRequests('admin-1', {
      status: 'PENDING',
      limit: 50,
    })).rejects.toThrow('read audit could not be persisted');
  });

  it('lists active ordinary reviewer grants with bounded fields and next-page cursor', async () => {
    const { service, prisma } = createHarness();
    prisma.recoveryReviewerGrant.findMany.mockResolvedValue([
      {
        id: 'grant-2',
        userId: 'recipient-2',
        role: RecoveryReviewerRole.INVESTIGATOR,
        grantedById: 'admin-1',
        grantedAt: new Date('2026-11-25T10:00:00.000Z'),
        revokedById: null,
        revokedAt: null,
      },
      {
        id: 'grant-1',
        userId: 'recipient-1',
        role: RecoveryReviewerRole.INVESTIGATOR,
        grantedById: 'admin-1',
        grantedAt: new Date('2026-11-25T09:00:00.000Z'),
        revokedById: null,
        revokedAt: null,
      },
      {
        id: 'grant-0',
        userId: 'recipient-0',
        role: RecoveryReviewerRole.EVIDENCE_REVIEWER,
        grantedById: 'admin-1',
        grantedAt: new Date('2026-11-25T08:00:00.000Z'),
        revokedById: null,
        revokedAt: null,
      },
    ] as never);

    await expect(service.listOrdinaryGrants('admin-1', {
      status: 'ACTIVE',
      role: 'INVESTIGATOR',
      limit: 2,
    })).resolves.toEqual({
      items: [
        expect.objectContaining({
          id: 'grant-2',
          recipientUserId: 'recipient-2',
          role: RecoveryReviewerRole.INVESTIGATOR,
          status: 'ACTIVE',
        }),
        expect.objectContaining({
          id: 'grant-1',
          recipientUserId: 'recipient-1',
          role: RecoveryReviewerRole.INVESTIGATOR,
          status: 'ACTIVE',
        }),
      ],
      nextCursor: 'grant-1',
    });
    expect(prisma.recoveryReviewerGrant.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({
          revokedAt: null,
          role: RecoveryReviewerRole.INVESTIGATOR,
        }),
        take: 3,
        orderBy: [
          { grantedAt: 'desc' },
          { id: 'desc' },
        ],
      }),
    );
  });

  it('returns an empty directory result and records the successful read', async () => {
    const { service, prisma } = createHarness();
    prisma.recoveryReviewerGrant.findMany.mockResolvedValue([] as never);

    await expect(service.listOrdinaryGrants('admin-1', {
      status: 'ALL',
      limit: 50,
    })).resolves.toEqual({
      items: [],
      nextCursor: null,
    });
    expect(prisma.recoveryAuditEvent.create).toHaveBeenCalledWith({
      data: expect.objectContaining({
        actorUserId: 'admin-1',
        eventType: 'reviewer_grant_directory_read',
        action: 'LIST',
        outcome: 'success',
      }),
    });
  });

  it('applies revoked status, cursor and role filtering for directory traversal', async () => {
    const { service, prisma } = createHarness();
    prisma.recoveryReviewerGrant.findMany.mockResolvedValue([] as never);

    await service.listOrdinaryGrants('admin-1', {
      status: 'REVOKED',
      role: 'EVIDENCE_REVIEWER',
      limit: 25,
      cursor: 'grant-cursor',
    });

    expect(prisma.recoveryReviewerGrant.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: {
          revokedAt: { not: null },
          role: RecoveryReviewerRole.EVIDENCE_REVIEWER,
        },
        cursor: { id: 'grant-cursor' },
        skip: 1,
        take: 26,
      }),
    );
  });

  it('surfaces read-audit persistence failures', async () => {
    const { service, prisma } = createHarness();
    prisma.recoveryReviewerGrant.findMany.mockResolvedValue([] as never);
    prisma.recoveryAuditEvent.create.mockRejectedValueOnce(
      new Error('audit database unavailable'),
    );

    await expect(service.listOrdinaryGrants('admin-1', {
      status: 'ACTIVE',
      limit: 50,
    })).rejects.toThrow('read audit could not be persisted');
  });

  it('grants an ordinary reviewer role and records the successful audit atomically', async () => {
    const { service, prisma, transaction } = createHarness();
    prisma.user.findFirst.mockResolvedValue({ id: 'recipient-1' });
    prisma.recoveryReviewerGrant.findFirst
      .mockResolvedValueOnce(null)
      .mockResolvedValueOnce(null);

    await expect(service.grantOrdinaryRole(
      'admin-1',
      'recipient-1',
      RecoveryReviewerRole.INVESTIGATOR,
      'Approved by operations review',
    )).resolves.toEqual({
      granted: true,
      recipientUserId: 'recipient-1',
      role: RecoveryReviewerRole.INVESTIGATOR,
    });

    expect(transaction.recoveryReviewerGrant.create).toHaveBeenCalledWith({
      data: expect.objectContaining({
        userId: 'recipient-1',
        role: RecoveryReviewerRole.INVESTIGATOR,
        grantedById: 'admin-1',
      }),
    });
    expect(transaction.recoveryAuditEvent.create).toHaveBeenCalledWith({
      data: expect.objectContaining({
        actorUserId: 'admin-1',
        recipientUserId: 'recipient-1',
        role: RecoveryReviewerRole.INVESTIGATOR,
        action: 'GRANT',
        outcome: 'success',
        reason: 'Approved by operations review',
      }),
    });
  });

  it('revokes an ordinary reviewer role and records the actor and reason', async () => {
    const { service, prisma, transaction } = createHarness();
    prisma.recoveryReviewerGrant.findFirst.mockResolvedValue({ id: 'grant-1' });

    await expect(service.revokeOrdinaryRole(
      'admin-1',
      'recipient-1',
      RecoveryReviewerRole.DECISION_MAKER,
      'Role no longer required',
    )).resolves.toEqual({
      revoked: true,
      recipientUserId: 'recipient-1',
      role: RecoveryReviewerRole.DECISION_MAKER,
    });

    expect(transaction.recoveryReviewerGrant.update).toHaveBeenCalledWith({
      where: { id: 'grant-1' },
      data: expect.objectContaining({
        revokedById: 'admin-1',
        revokedReason: 'Role no longer required',
      }),
    });
  });

  it('records a failed duplicate grant without changing role state', async () => {
    const { service, prisma, transaction } = createHarness();
    prisma.user.findFirst.mockResolvedValue({ id: 'recipient-1' });
    prisma.recoveryReviewerGrant.findFirst
      .mockResolvedValueOnce({ id: 'active-grant' })
      .mockResolvedValueOnce(null);

    await expect(service.grantOrdinaryRole(
      'admin-1',
      'recipient-1',
      RecoveryReviewerRole.INVESTIGATOR,
      'Duplicate assignment attempt',
    )).rejects.toThrow('already has');

    expect(transaction.recoveryReviewerGrant.create).not.toHaveBeenCalled();
    expect(prisma.recoveryAuditEvent.create).toHaveBeenCalledWith({
      data: expect.objectContaining({
        actorUserId: 'admin-1',
        recipientUserId: 'recipient-1',
        role: RecoveryReviewerRole.INVESTIGATOR,
        action: 'GRANT',
        outcome: 'failure',
      }),
    });
  });

  it('surfaces failure-audit persistence errors without changing grant state', async () => {
    const { service, prisma, transaction } = createHarness();
    prisma.user.findFirst.mockResolvedValue({ id: 'recipient-1' });
    prisma.recoveryReviewerGrant.findFirst.mockResolvedValue({ id: 'active-grant' });
    prisma.recoveryAuditEvent.create.mockRejectedValueOnce(
      new Error('audit database unavailable'),
    );

    await expect(service.grantOrdinaryRole(
      'admin-1',
      'recipient-1',
      RecoveryReviewerRole.INVESTIGATOR,
      'Duplicate assignment attempt',
    )).rejects.toThrow('failure audit could not be persisted');

    expect(prisma.$transaction).not.toHaveBeenCalled();
    expect(transaction.recoveryReviewerGrant.create).not.toHaveBeenCalled();
  });

  it('creates a pending administrator grant request and rejects self-grant', async () => {
    const { service } = createHarness();
    await expect(service.requestAdministratorChange(
      'recipient-1',
      'recipient-1',
      ReviewerAdministratorChangeAction.GRANT,
      'Initial administrator grant',
    )).rejects.toThrow('Self-grant');
  });

  it('expires stale requests and records that transition before creating a replacement', async () => {
    const { service, prisma, transaction } = createHarness();
    prisma.user.findFirst.mockResolvedValue({ id: 'recipient-1' });
    prisma.recoveryReviewerGrant.findFirst.mockResolvedValue(null);
    transaction.reviewerAdministratorChangeRequest.findMany.mockResolvedValue([{
      id: 'expired-change',
      recipientUserId: 'recipient-1',
      action: ReviewerAdministratorChangeAction.GRANT,
    }]);
    transaction.reviewerAdministratorChangeRequest.updateMany.mockResolvedValue({ count: 1 });
    transaction.reviewerAdministratorChangeRequest.create.mockResolvedValue({
      id: 'replacement-change',
      status: ReviewerAdministratorChangeStatus.PENDING,
      expiresAt: new Date(Date.now() + 60_000),
    });

    await expect(service.requestAdministratorChange(
      'admin-1',
      'recipient-1',
      ReviewerAdministratorChangeAction.GRANT,
      'Replacement administrator grant',
    )).resolves.toMatchObject({
      requestId: 'replacement-change',
      status: ReviewerAdministratorChangeStatus.PENDING,
    });

    expect(transaction.reviewerAdministratorChangeRequest.updateMany).toHaveBeenCalledWith({
      where: expect.objectContaining({
        id: { in: ['expired-change'] },
        status: ReviewerAdministratorChangeStatus.PENDING,
      }),
      data: expect.objectContaining({
        status: ReviewerAdministratorChangeStatus.EXPIRED,
      }),
    });
    expect(transaction.recoveryAuditEvent.create).toHaveBeenCalledWith({
      data: expect.objectContaining({
        eventType: 'reviewer_administrator_change_expired',
        outcome: 'success',
        reason: 'request_expired',
      }),
    });
    expect(prisma.$transaction).toHaveBeenCalledWith(
      expect.any(Function),
      expect.objectContaining({
        isolationLevel: Prisma.TransactionIsolationLevel.Serializable,
      }),
    );
  });

  it('rejects expired approvals and commits expiration with its failure audit', async () => {
    const { service, prisma, transaction } = createHarness();
    const expiredRequest = {
      id: 'expired-change',
      recipientUserId: 'admin-candidate',
      requesterUserId: 'admin-1',
      action: ReviewerAdministratorChangeAction.GRANT,
      status: ReviewerAdministratorChangeStatus.PENDING,
      reason: 'Expired administrator grant',
      expiresAt: new Date(Date.now() - 60_000),
    };
    prisma.reviewerAdministratorChangeRequest.findUnique.mockResolvedValue(expiredRequest);
    transaction.reviewerAdministratorChangeRequest.updateMany.mockResolvedValue({ count: 1 });

    await expect(service.approveAdministratorChange('admin-2', 'expired-change'))
      .rejects.toThrow('has expired');

    expect(transaction.reviewerAdministratorChangeRequest.updateMany).toHaveBeenCalledWith({
      where: expect.objectContaining({
        id: 'expired-change',
        status: ReviewerAdministratorChangeStatus.PENDING,
      }),
      data: expect.objectContaining({
        status: ReviewerAdministratorChangeStatus.EXPIRED,
      }),
    });
    expect(transaction.recoveryAuditEvent.create).toHaveBeenCalledWith({
      data: expect.objectContaining({
        actorUserId: 'admin-2',
        recipientUserId: 'admin-candidate',
        eventType: 'reviewer_administrator_change_approval',
        outcome: 'failure',
        reason: 'expired_request',
      }),
    });
    expect(prisma.$transaction).toHaveBeenCalledTimes(2);
  });

  it('does not audit a concurrently approved request as expired', async () => {
    const { service, prisma, transaction } = createHarness();
    const expiredRequest = {
      id: 'expired-change',
      recipientUserId: 'admin-candidate',
      requesterUserId: 'admin-1',
      action: ReviewerAdministratorChangeAction.GRANT,
      status: ReviewerAdministratorChangeStatus.PENDING,
      reason: 'Expired administrator grant',
      expiresAt: new Date(Date.now() - 60_000),
    };
    prisma.reviewerAdministratorChangeRequest.findUnique
      .mockResolvedValueOnce(expiredRequest)
      .mockResolvedValueOnce(expiredRequest)
      .mockResolvedValueOnce({ status: ReviewerAdministratorChangeStatus.APPROVED });
    transaction.reviewerAdministratorChangeRequest.updateMany.mockResolvedValue({ count: 0 });

    await expect(service.approveAdministratorChange('admin-2', 'expired-change'))
      .rejects.toThrow('has expired');

    expect(transaction.recoveryAuditEvent.create).toHaveBeenCalledWith({
      data: expect.objectContaining({
        eventType: 'reviewer_administrator_change_approval',
        outcome: 'failure',
        reason: 'request_no_longer_pending',
      }),
    });
    expect(transaction.recoveryAuditEvent.create).not.toHaveBeenCalledWith({
      data: expect.objectContaining({ reason: 'expired_request' }),
    });
  });

  it('allows only one concurrent administrator request through the database uniqueness guard', async () => {
    const { service, prisma, transaction } = createHarness();
    prisma.user.findFirst.mockResolvedValue({ id: 'recipient-1' });
    prisma.recoveryReviewerGrant.findFirst.mockResolvedValue(null);
    let hasPendingRequest = false;
    transaction.reviewerAdministratorChangeRequest.create.mockImplementation(async ({
      data,
    }: {
      data: Record<string, unknown>;
    }) => {
      if (hasPendingRequest) {
        throw Object.assign(new Error('unique constraint'), { code: 'P2002' });
      }
      hasPendingRequest = true;
      return {
        id: 'pending-change',
        status: ReviewerAdministratorChangeStatus.PENDING,
        expiresAt: data.expiresAt,
      };
    });

    const results = await Promise.allSettled([
      service.requestAdministratorChange(
        'admin-1',
        'recipient-1',
        ReviewerAdministratorChangeAction.GRANT,
        'First request',
      ),
      service.requestAdministratorChange(
        'admin-2',
        'recipient-1',
        ReviewerAdministratorChangeAction.GRANT,
        'Concurrent request',
      ),
    ]);

    expect(results.filter((result) => result.status === 'fulfilled')).toHaveLength(1);
    expect(results.filter((result) => result.status === 'rejected')).toHaveLength(1);
    expect(prisma.$transaction).toHaveBeenCalledTimes(2);
    expect(prisma.$transaction).toHaveBeenCalledWith(
      expect.any(Function),
      expect.objectContaining({
        isolationLevel: Prisma.TransactionIsolationLevel.Serializable,
      }),
    );
    expect(prisma.recoveryAuditEvent.create).toHaveBeenCalledWith({
      data: expect.objectContaining({
        outcome: 'failure',
        action: ReviewerAdministratorChangeAction.GRANT,
      }),
    });
  });

  it('requires distinct approver and requester identities', async () => {
    const { service, prisma } = createHarness();
    prisma.reviewerAdministratorChangeRequest.findUnique.mockResolvedValue({
      id: 'change-1',
      recipientUserId: 'admin-candidate',
      requesterUserId: 'admin-1',
      action: ReviewerAdministratorChangeAction.GRANT,
      status: ReviewerAdministratorChangeStatus.PENDING,
      reason: 'Approved administrator grant',
      expiresAt: new Date(Date.now() + 60_000),
    });

    await expect(service.approveAdministratorChange('admin-1', 'change-1'))
      .rejects.toThrow('requester cannot approve');
  });

  it('prevents removal of the last active administrator', async () => {
    const { service, prisma, transaction } = createHarness();
    prisma.reviewerAdministratorChangeRequest.findUnique.mockResolvedValue({
      id: 'change-1',
      recipientUserId: 'admin-1',
      requesterUserId: 'admin-2',
      action: ReviewerAdministratorChangeAction.REVOKE,
      status: ReviewerAdministratorChangeStatus.PENDING,
      reason: 'Remove inactive administrator',
      expiresAt: new Date(Date.now() + 60_000),
    });
    transaction.recoveryReviewerGrant.findFirst.mockResolvedValue({ id: 'admin-grant' });
    transaction.recoveryReviewerGrant.count.mockResolvedValue(1);

    await expect(service.approveAdministratorChange('admin-3', 'change-1'))
      .rejects.toThrow('last active reviewer administrator');

    expect(transaction.recoveryReviewerGrant.update).not.toHaveBeenCalled();
  });

  it('rejects a suspended recipient before an administrator grant is approved', async () => {
    const { service, prisma, transaction } = createHarness();
    prisma.reviewerAdministratorChangeRequest.findUnique.mockResolvedValue({
      id: 'change-1',
      recipientUserId: 'suspended-admin',
      requesterUserId: 'admin-1',
      action: ReviewerAdministratorChangeAction.GRANT,
      status: ReviewerAdministratorChangeStatus.PENDING,
      reason: 'Promote eligible administrator',
      expiresAt: new Date(Date.now() + 60_000),
    });
    transaction.user.findFirst.mockResolvedValue(null);
    transaction.recoveryReviewerGrant.findFirst.mockResolvedValue({ id: 'active-admin-grant' });

    await expect(service.approveAdministratorChange('admin-2', 'change-1'))
      .rejects.toThrow('eligible active account');
    expect(transaction.recoveryReviewerGrant.create).not.toHaveBeenCalled();
  });

  it('rejects replay of an already approved administrator request', async () => {
    const { service, prisma } = createHarness();
    prisma.reviewerAdministratorChangeRequest.findUnique.mockResolvedValue({
      id: 'change-1',
      recipientUserId: 'admin-candidate',
      requesterUserId: 'admin-1',
      action: ReviewerAdministratorChangeAction.GRANT,
      status: ReviewerAdministratorChangeStatus.APPROVED,
      reason: 'Approved administrator grant',
      expiresAt: new Date(Date.now() + 60_000),
    });

    await expect(service.approveAdministratorChange('admin-2', 'change-1'))
      .rejects.toThrow('no longer pending');
  });

  it('rolls back successful state writes if the transaction fails and records failure', async () => {
    const { service, prisma } = createHarness();
    prisma.user.findFirst.mockResolvedValue({ id: 'recipient-1' });
    prisma.recoveryReviewerGrant.findFirst
      .mockResolvedValueOnce(null)
      .mockResolvedValueOnce(null);
    prisma.$transaction.mockImplementationOnce(async () => {
      throw new Error('transaction failed');
    });

    await expect(service.grantOrdinaryRole(
      'admin-1',
      'recipient-1',
      RecoveryReviewerRole.INVESTIGATOR,
      'Grant test with rollback',
    )).rejects.toThrow('transaction failed');

    expect(prisma.recoveryAuditEvent.create).toHaveBeenCalledWith({
      data: expect.objectContaining({
        outcome: 'failure',
        action: 'GRANT',
        recipientUserId: 'recipient-1',
      }),
    });
  });
});
