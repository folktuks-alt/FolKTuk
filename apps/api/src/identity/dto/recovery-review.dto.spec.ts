import { describe, expect, it } from '@jest/globals';
import { validate } from 'class-validator';
import { RecoveryEvidenceReviewDto } from './recovery-evidence-review.dto';
import { RecoveryReviewDecisionDto } from './recovery-review-decision.dto';

describe('Recovery review DTO validation', () => {
  it.each(['too short', '            '])(
    'rejects invalid decision reasons: %j',
    async (reason) => {
      const dto = Object.assign(new RecoveryReviewDecisionDto(), {
        decision: 'approve',
        reason,
        checks: ['independent account check'],
      });

      const errors = await validate(dto);

      expect(errors.find(({ property }) => property === 'reason')?.constraints)
        .toBeDefined();
    },
  );

  it.each([
    ['unsupported outcome', { outcome: 'approved', note: 'Reviewed evidence.' }],
    ['short note', { outcome: 'supports', note: 'short' }],
    ['blank note', { outcome: 'supports', note: '        ' }],
  ])('rejects invalid evidence-review input: %s', async (_label, input) => {
    const dto = Object.assign(new RecoveryEvidenceReviewDto(), input);

    const errors = await validate(dto);

    expect(errors.length).toBeGreaterThan(0);
  });
});
