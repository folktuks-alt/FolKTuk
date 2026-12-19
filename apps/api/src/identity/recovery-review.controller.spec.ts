import { describe, expect, it, jest } from '@jest/globals';
import { RecoveryReviewerRole } from '@prisma/client';
import { GUARDS_METADATA } from '@nestjs/common/constants';
import { RecoveryReviewController } from './recovery-review.controller';
import { JwtAuthGuard } from './guards/jwt-auth.guard';
import { RecoveryReviewerGuard } from './guards/recovery-reviewer.guard';

describe('RecoveryReviewController authorization', () => {
  it('passes queue pagination to the recovery service for the authenticated Investigator', async () => {
    const service = {
      listReviewQueuePaginated: jest.fn<(...args: unknown[]) => Promise<unknown>>().mockResolvedValue({
        items: [],
        limit: 50,
        nextCursor: null,
      }),
    };
    const controller = new RecoveryReviewController(service as never);
    const query = { limit: 50 };
    const reviewer = { userId: 'investigator-1', sid: 'session-1', email: 'reviewer@example.test' };

    await expect(controller.listCaseQueue(reviewer as never, query as never))
      .resolves.toEqual({ items: [], limit: 50, nextCursor: null });
    expect(service.listReviewQueuePaginated).toHaveBeenCalledWith(
      query,
      'investigator-1',
    );
  });
  it('protects review routes with authentication and reviewer-grant guards', () => {
    const guards = Reflect.getMetadata(GUARDS_METADATA, RecoveryReviewController);
    expect(guards).toEqual(expect.arrayContaining([JwtAuthGuard, RecoveryReviewerGuard]));
  });

  const roleCases = [
    ['listCases', [RecoveryReviewerRole.INVESTIGATOR]],
    ['listCaseQueue', [RecoveryReviewerRole.INVESTIGATOR]],
    ['getCase', [
      RecoveryReviewerRole.INVESTIGATOR,
      RecoveryReviewerRole.EVIDENCE_REVIEWER,
      RecoveryReviewerRole.DECISION_MAKER,
      RecoveryReviewerRole.APPEAL_REVIEWER,
    ]],
    ['assignCase', [RecoveryReviewerRole.INVESTIGATOR]],
    ['restrictAccount', [RecoveryReviewerRole.INVESTIGATOR]],
    ['reviewEvidence', [
      RecoveryReviewerRole.INVESTIGATOR,
      RecoveryReviewerRole.EVIDENCE_REVIEWER,
    ]],
    ['decideCase', [RecoveryReviewerRole.DECISION_MAKER]],
    ['decideAppeal', [RecoveryReviewerRole.APPEAL_REVIEWER]],
    ['setLegalHold', [RecoveryReviewerRole.LEGAL_PRIVACY_OFFICER]],
  ] as const;
  for (const [methodName, roles] of roleCases) {
    it(`limits ${methodName} to its declared role(s)`, () => {
    const method = RecoveryReviewController.prototype[methodName];
    expect(Reflect.getMetadata('recoveryReviewerRoles', method)).toEqual(roles);
    });
  }
});
