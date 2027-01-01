import { describe, expect, it } from '@jest/globals';
import { validateMediaEnvironment } from './media-config';

describe('validateMediaEnvironment', () => {
  it('allows test/development without production media configuration', () => {
    expect(validateMediaEnvironment({ APP_ENV: 'test' })).toEqual({ APP_ENV: 'test' });
  });

  it('requires complete staging media configuration', () => {
    expect(() => validateMediaEnvironment({ APP_ENV: 'staging' }))
      .toThrow('GCP_PROJECT_ID');
  });

  it('rejects unsafe scanner URLs and excessive signed URL expiry', () => {
    const base = {
      APP_ENV: 'production',
      GCP_PROJECT_ID: 'project',
      GCS_QUARANTINE_BUCKET: 'quarantine',
      GCS_APPROVED_BUCKET: 'approved',
      PUBSUB_MEDIA_SUBSCRIPTION: 'subscription',
      MEDIA_SCANNER_URL: 'http://scanner.example.test',
      MEDIA_SCANNER_AUDIENCE: 'scanner',
      GCS_SIGNED_URL_EXPIRY_SECONDS: '901',
    };
    expect(() => validateMediaEnvironment(base)).toThrow('MEDIA_SCANNER_URL');
  });

  it('rejects excessive scanner timeout', () => {
    expect(() => validateMediaEnvironment({
      APP_ENV: 'production',
      GCP_PROJECT_ID: 'project',
      GCS_QUARANTINE_BUCKET: 'quarantine',
      GCS_APPROVED_BUCKET: 'approved',
      PUBSUB_MEDIA_SUBSCRIPTION: 'subscription',
      MEDIA_SCANNER_URL: 'https://scanner.example.test',
      MEDIA_SCANNER_AUDIENCE: 'scanner',
      MEDIA_SCANNER_TIMEOUT_MS: '120001',
    })).toThrow('MEDIA_SCANNER_TIMEOUT_MS');
  });
});
