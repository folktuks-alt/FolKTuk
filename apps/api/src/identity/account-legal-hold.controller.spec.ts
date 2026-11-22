import { describe, expect, it } from '@jest/globals';
import { RecoveryReviewerRole } from '@prisma/client';
import { AccountLegalHoldController } from './account-legal-hold.controller';

describe('AccountLegalHoldController authorization', () => {
  it('requires the legal/privacy reviewer role to apply and release holds', () => {
    expect(
      Reflect.getMetadata(
        'recoveryReviewerRoles',
        AccountLegalHoldController.prototype.applyLegalHold,
      ),
    ).toEqual([RecoveryReviewerRole.LEGAL_PRIVACY_OFFICER]);
    expect(
      Reflect.getMetadata(
        'recoveryReviewerRoles',
        AccountLegalHoldController.prototype.releaseLegalHold,
      ),
    ).toEqual([RecoveryReviewerRole.LEGAL_PRIVACY_OFFICER]);
  });
});
