import { describe, expect, it } from '@jest/globals';
import { assertMediaTransition, canTransitionMedia } from './media-lifecycle';

describe('media lifecycle', () => {
  it('accepts the approved processing sequence', () => {
    expect(canTransitionMedia('INITIATED', 'UPLOAD_PENDING')).toBe(true);
    expect(canTransitionMedia('UPLOAD_PENDING', 'QUARANTINED')).toBe(true);
    expect(canTransitionMedia('QUARANTINED', 'PROCESSING')).toBe(true);
    expect(canTransitionMedia('PROCESSING', 'SCANNING')).toBe(true);
    expect(canTransitionMedia('SCANNING', 'APPROVED')).toBe(true);
  });

  it('rejects invalid transitions and terminal-state regressions', () => {
    expect(canTransitionMedia('APPROVED', 'SCANNING')).toBe(false);
    expect(canTransitionMedia('DELETED', 'APPROVED')).toBe(false);
    expect(() => assertMediaTransition('APPROVED', 'INITIATED')).toThrow(
      'Invalid media state transition',
    );
  });

  it('allows deletion and cleanup transitions only from terminal states', () => {
    expect(canTransitionMedia('APPROVED', 'DELETION_PENDING')).toBe(true);
    expect(canTransitionMedia('DELETION_PENDING', 'DELETED')).toBe(true);
    expect(canTransitionMedia('UPLOAD_PENDING', 'DELETION_PENDING')).toBe(true);
  });
});
