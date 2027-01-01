export const MEDIA_STATES = [
  'INITIATED',
  'UPLOAD_PENDING',
  'QUARANTINED',
  'PROCESSING',
  'SCANNING',
  'APPROVED',
  'REJECTED',
  'FAILED',
  'DELETION_PENDING',
  'DELETED',
] as const;

export type MediaState = (typeof MEDIA_STATES)[number];

export const MEDIA_TRANSITIONS: Readonly<Record<MediaState, readonly MediaState[]>> = {
  INITIATED: ['UPLOAD_PENDING', 'FAILED', 'DELETED'],
  UPLOAD_PENDING: ['QUARANTINED', 'FAILED', 'DELETION_PENDING', 'DELETED'],
  QUARANTINED: ['PROCESSING', 'REJECTED', 'FAILED', 'DELETION_PENDING', 'DELETED'],
  PROCESSING: ['SCANNING', 'REJECTED', 'FAILED', 'DELETION_PENDING', 'DELETED'],
  SCANNING: ['APPROVED', 'REJECTED', 'FAILED', 'DELETION_PENDING', 'DELETED'],
  APPROVED: ['DELETION_PENDING', 'DELETED'],
  REJECTED: ['DELETION_PENDING', 'DELETED'],
  FAILED: ['DELETION_PENDING', 'DELETED'],
  DELETION_PENDING: ['DELETED', 'FAILED'],
  DELETED: [],
};

export function canTransitionMedia(
  from: MediaState,
  to: MediaState,
): boolean {
  return MEDIA_TRANSITIONS[from].includes(to);
}

export function assertMediaTransition(
  from: MediaState,
  to: MediaState,
): void {
  if (!canTransitionMedia(from, to)) {
    throw new Error(`Invalid media state transition: ${from} -> ${to}`);
  }
}
