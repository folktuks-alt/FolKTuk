import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it } from '@jest/globals';
import {
  RecoveryReviewerRole,
  ReviewerAdministratorChangeAction,
  ReviewerAdministratorChangeStatus,
} from '@prisma/client';
import databaseTestGuard from '../../test/database-test-guard.cjs';
import { PrismaService } from '../prisma/prisma.service';
import { ReviewerAdministrationService } from './reviewer-administration.service';

const DATABASE_TEST_TIMEOUT_MS = 30_000;
const MIGRATION_NAME =
  '20261123043000_add_reviewer_administrator_governance';

let prisma: PrismaService | undefined;
const fixtureUserIds: string[] = [];

async function createUser(label: string) {
  if (!prisma) throw new Error('Integration database is not initialized.');
  const suffix = randomUUID();
  const user = await prisma.user.create({
    data: {
      email: `${label}-${suffix}@example.test`,
      emailVerifiedAt: new Date(),
      status: 'ACTIVE',
    },
    select: { id: true },
  });
  fixtureUserIds.push(user.id);
  return user;
}

describe('reviewer administrator database consistency', () => {
  beforeAll(async () => {
    const { verifyTestDatabaseTarget } = databaseTestGuard as {
      verifyTestDatabaseTarget: (configuration: NodeJS.ProcessEnv) => Promise<void>;
    };
    await verifyTestDatabaseTarget(process.env);
    prisma = new PrismaService();
    await prisma.$connect();
  }, DATABASE_TEST_TIMEOUT_MS);

  afterAll(async () => {
    if (!prisma) return;
    if (fixtureUserIds.length > 0) {
      await prisma.reviewerAdministratorChangeRequest.deleteMany({
        where: {
          OR: [
            { recipientUserId: { in: fixtureUserIds } },
            { requesterUserId: { in: fixtureUserIds } },
            { approverUserId: { in: fixtureUserIds } },
          ],
        },
      });
      await prisma.recoveryReviewerGrant.deleteMany({
        where: {
          OR: [
            { userId: { in: fixtureUserIds } },
            { grantedById: { in: fixtureUserIds } },
            { revokedById: { in: fixtureUserIds } },
          ],
        },
      });
      await prisma.recoveryAuditEvent.deleteMany({
        where: {
          OR: [
            { actorUserId: { in: fixtureUserIds } },
            { recipientUserId: { in: fixtureUserIds } },
          ],
        },
      });
      await prisma.user.deleteMany({
        where: { id: { in: fixtureUserIds } },
      });
    }
    await prisma.$disconnect();
  });

  it('records the reviewer administrator migration as applied', async () => {
    const migrations = await prisma!.$queryRaw<
      { migration_name: string; finished_at: Date | null; rolled_back_at: Date | null }[]
    >`
      SELECT "migration_name", "finished_at", "rolled_back_at"
      FROM "_prisma_migrations"
      WHERE "migration_name" = ${MIGRATION_NAME}
    `;

    expect(migrations).toHaveLength(1);
    expect(migrations[0].migration_name).toBe(MIGRATION_NAME);
    expect(migrations[0].finished_at).toBeInstanceOf(Date);
    expect(migrations[0].rolled_back_at).toBeNull();
  }, DATABASE_TEST_TIMEOUT_MS);

  it('persists reviewer grant and administrator-change relations', async () => {
    const recipient = await createUser('ra-recipient');
    const requester = await createUser('ra-requester');
    const approver = await createUser('ra-approver');
    const expiresAt = new Date(Date.now() + 24 * 60 * 60 * 1000);

    await prisma!.recoveryReviewerGrant.create({
      data: {
        userId: recipient.id,
        role: RecoveryReviewerRole.REVIEWER_ADMINISTRATOR,
        grantedById: requester.id,
      },
    });
    const change = await prisma!.reviewerAdministratorChangeRequest.create({
      data: {
        recipientUserId: recipient.id,
        requesterUserId: requester.id,
        approverUserId: approver.id,
        action: ReviewerAdministratorChangeAction.GRANT,
        reason: 'Focused database consistency verification',
        status: ReviewerAdministratorChangeStatus.APPROVED,
        expiresAt,
        resolvedAt: new Date(),
      },
      include: {
        recipient: true,
        requester: true,
        approver: true,
      },
    });

    expect(change.recipient.id).toBe(recipient.id);
    expect(change.requester.id).toBe(requester.id);
    expect(change.approver?.id).toBe(approver.id);

    const grant = await prisma!.recoveryReviewerGrant.findFirst({
      where: {
        userId: recipient.id,
        role: RecoveryReviewerRole.REVIEWER_ADMINISTRATOR,
      },
      include: {
        user: true,
        grantedBy: true,
        revokedBy: true,
      },
    });
    expect(grant?.user.id).toBe(recipient.id);
    expect(grant?.grantedBy?.id).toBe(requester.id);

    await prisma!.recoveryReviewerGrant.update({
      where: { id: grant!.id },
      data: {
        revokedAt: new Date(),
        revokedById: approver.id,
        revokedReason: 'Focused foreign-key verification',
      },
    });
    const revokedGrant = await prisma!.recoveryReviewerGrant.findUnique({
      where: { id: grant!.id },
      include: { revokedBy: true },
    });
    expect(revokedGrant?.revokedBy?.id).toBe(approver.id);

    const audit = await prisma!.recoveryAuditEvent.create({
      data: {
        actorUserId: requester.id,
        recipientUserId: recipient.id,
        role: RecoveryReviewerRole.REVIEWER_ADMINISTRATOR,
        action: ReviewerAdministratorChangeAction.GRANT,
        eventType: 'reviewer_administrator_change_test',
        outcome: 'success',
        reason: 'Focused foreign-key verification',
      },
      include: {
        recipient: true,
        actor: true,
      },
    });
    expect(audit.recipient?.id).toBe(recipient.id);
    expect(audit.actor?.id).toBe(requester.id);

    await expect(
      prisma!.reviewerAdministratorChangeRequest.create({
        data: {
          recipientUserId: randomUUID(),
          requesterUserId: requester.id,
          action: ReviewerAdministratorChangeAction.GRANT,
          reason: 'Invalid recipient foreign key',
          expiresAt: new Date(Date.now() + 60_000),
        },
      }),
    ).rejects.toMatchObject({ code: 'P2003' });
  }, DATABASE_TEST_TIMEOUT_MS);

  it('persists service-generated privileged-operation audit records', async () => {
    const administrator = await createUser('ra-audit-administrator');
    const approver = await createUser('ra-audit-approver');
    const ordinaryReviewer = await createUser('ra-audit-reviewer');
    const newAdministrator = await createUser('ra-audit-new-administrator');
    const service = new ReviewerAdministrationService(prisma!);
    const ordinaryRole = RecoveryReviewerRole.INVESTIGATOR;

    await prisma!.recoveryReviewerGrant.createMany({
      data: [
        {
          userId: administrator.id,
          role: RecoveryReviewerRole.REVIEWER_ADMINISTRATOR,
        },
        {
          userId: approver.id,
          role: RecoveryReviewerRole.REVIEWER_ADMINISTRATOR,
        },
      ],
    });

    await service.grantOrdinaryRole(
      administrator.id,
      ordinaryReviewer.id,
      ordinaryRole,
      'M1-070 grant persistence check',
    );
    await expect(service.grantOrdinaryRole(
      administrator.id,
      ordinaryReviewer.id,
      ordinaryRole,
      'M1-070 duplicate grant persistence check',
    )).rejects.toThrow('already has');
    await service.revokeOrdinaryRole(
      administrator.id,
      ordinaryReviewer.id,
      ordinaryRole,
      'M1-070 revoke persistence check',
    );

    const administratorChange = await service.requestAdministratorChange(
      administrator.id,
      newAdministrator.id,
      ReviewerAdministratorChangeAction.GRANT,
      'M1-070 administrator request persistence check',
    );
    await service.approveAdministratorChange(approver.id, administratorChange.requestId);

    const pendingRevocation = await service.requestAdministratorChange(
      administrator.id,
      newAdministrator.id,
      ReviewerAdministratorChangeAction.REVOKE,
      'M1-070 expiration persistence check',
    );
    await prisma!.reviewerAdministratorChangeRequest.update({
      where: { id: pendingRevocation.requestId },
      data: { expiresAt: new Date(Date.now() - 1_000) },
    });
    await service.requestAdministratorChange(
      administrator.id,
      newAdministrator.id,
      ReviewerAdministratorChangeAction.REVOKE,
      'M1-070 replacement persistence check',
    );

    const events = await prisma!.recoveryAuditEvent.findMany({
      where: {
        OR: [
          { actorUserId: administrator.id },
          { actorUserId: approver.id },
          { recipientUserId: ordinaryReviewer.id },
          { recipientUserId: newAdministrator.id },
        ],
        eventType: {
          in: [
            'reviewer_role_granted',
            'reviewer_role_revoked',
            'reviewer_privilege_management',
            'reviewer_administrator_change_requested',
            'reviewer_administrator_change_approved',
            'reviewer_administrator_change_expired',
          ],
        },
      },
      select: {
        actorUserId: true,
        recipientUserId: true,
        action: true,
        eventType: true,
        outcome: true,
        reason: true,
      },
    });

    expect(events).toEqual(expect.arrayContaining([
      expect.objectContaining({
        actorUserId: administrator.id,
        recipientUserId: ordinaryReviewer.id,
        action: 'GRANT',
        eventType: 'reviewer_role_granted',
        outcome: 'success',
        reason: 'M1-070 grant persistence check',
      }),
      expect.objectContaining({
        actorUserId: administrator.id,
        recipientUserId: ordinaryReviewer.id,
        action: 'GRANT',
        eventType: 'reviewer_privilege_management',
        outcome: 'failure',
        reason: 'conflict:M1-070 duplicate grant persistence check',
      }),
      expect.objectContaining({
        actorUserId: administrator.id,
        recipientUserId: ordinaryReviewer.id,
        action: 'REVOKE',
        eventType: 'reviewer_role_revoked',
        outcome: 'success',
        reason: 'M1-070 revoke persistence check',
      }),
      expect.objectContaining({
        actorUserId: administrator.id,
        recipientUserId: newAdministrator.id,
        action: ReviewerAdministratorChangeAction.GRANT,
        eventType: 'reviewer_administrator_change_requested',
        outcome: 'success',
        reason: 'M1-070 administrator request persistence check',
      }),
      expect.objectContaining({
        actorUserId: approver.id,
        recipientUserId: newAdministrator.id,
        action: ReviewerAdministratorChangeAction.GRANT,
        eventType: 'reviewer_administrator_change_approved',
        outcome: 'success',
        reason: 'M1-070 administrator request persistence check',
      }),
      expect.objectContaining({
        actorUserId: null,
        recipientUserId: newAdministrator.id,
        action: ReviewerAdministratorChangeAction.REVOKE,
        eventType: 'reviewer_administrator_change_expired',
        outcome: 'success',
        reason: 'request_expired',
      }),
      expect.objectContaining({
        actorUserId: administrator.id,
        recipientUserId: newAdministrator.id,
        action: ReviewerAdministratorChangeAction.REVOKE,
        eventType: 'reviewer_administrator_change_requested',
        outcome: 'success',
        reason: 'M1-070 replacement persistence check',
      }),
    ]));
  }, DATABASE_TEST_TIMEOUT_MS);

  it('rejects concurrent-style duplicate pending requests and permits replacement after expiration', async () => {
    const recipient = await createUser('ra-duplicate');
    const requester = await createUser('ra-requester');

    const first = await prisma!.reviewerAdministratorChangeRequest.create({
      data: {
        recipientUserId: recipient.id,
        requesterUserId: requester.id,
        action: ReviewerAdministratorChangeAction.REVOKE,
        reason: 'First pending replacement test',
        expiresAt: new Date(Date.now() + 60_000),
      },
    });

    await expect(
      prisma!.reviewerAdministratorChangeRequest.create({
        data: {
          recipientUserId: recipient.id,
          requesterUserId: requester.id,
          action: ReviewerAdministratorChangeAction.REVOKE,
          reason: 'Duplicate pending replacement test',
          expiresAt: new Date(Date.now() + 60_000),
        },
      }),
    ).rejects.toMatchObject({ code: 'P2002' });

    await prisma!.reviewerAdministratorChangeRequest.update({
      where: { id: first.id },
      data: {
        status: ReviewerAdministratorChangeStatus.EXPIRED,
        resolvedAt: new Date(),
      },
    });

    await expect(
      prisma!.reviewerAdministratorChangeRequest.create({
        data: {
          recipientUserId: recipient.id,
          requesterUserId: requester.id,
          action: ReviewerAdministratorChangeAction.REVOKE,
          reason: 'Replacement after terminal expiration',
          expiresAt: new Date(Date.now() + 60_000),
        },
      }),
    ).resolves.toMatchObject({
      status: ReviewerAdministratorChangeStatus.PENDING,
    });
  }, DATABASE_TEST_TIMEOUT_MS);
});
