import { describe, expect, it } from '@jest/globals';
import { RecoveryReviewerRole } from '@prisma/client';
import { GUARDS_METADATA } from '@nestjs/common/constants';
import { RecoveryReviewController } from './recovery-review.controller';
import { JwtAuthGuard } from './guards/jwt-auth.guard';
import { RecoveryReviewerGuard } from './guards/recovery-reviewer.guard';

describe('RecoveryReviewController authorization', () => {
  it('protects review routes with authentication and reviewer-grant guards', () => {
    const guards = Reflect.getMetadata(GUARDS_METADATA, RecoveryReviewController);
    expect(guards).toEqual(expect.arrayContaining([JwtAuthGuard, RecoveryReviewerGuard]));
  });

  it.each([
    ['listCases', [RecoveryReviewerRole.INVESTIGATOR]],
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
  ] as const)('limits %s to its declared role(s)', (methodName, roles) => {
    const method = RecoveryReviewController.prototype[methodName];
    expect(Reflect.getMetadata('recoveryReviewerRoles', method)).toEqual(roles);
  });
});
