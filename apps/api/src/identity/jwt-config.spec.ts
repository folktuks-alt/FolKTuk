import { validateEnvironment } from './jwt-config';

const validStagingConfig = {
  APP_ENV: 'staging',
  NODE_ENV: 'production',
  JWT_SECRET: 'staging-only-jwt-secret-with-at-least-32-characters',
  WEB_APP_URL: 'https://staging.folktuk.com',
  NEXT_PUBLIC_API_URL: 'https://api-staging.folktuk.com',
  STAGING_COOKIE_SITE: 'folktuk.com',
  MFA_TOTP_ACTIVE_KEY_VERSION: 'staging1',
  MFA_TOTP_KEYRING_JSON: JSON.stringify({
    staging1: Buffer.alloc(32, 18).toString('base64url'),
  }),
  GCP_PROJECT_ID: 'test-media-project',
  GCS_QUARANTINE_BUCKET: 'test-quarantine',
  GCS_APPROVED_BUCKET: 'test-approved',
  PUBSUB_MEDIA_SUBSCRIPTION: 'test-media-subscription',
  MEDIA_SCANNER_URL: 'https://scanner.example.test',
  MEDIA_SCANNER_AUDIENCE: 'test-scanner',
};

describe('Runtime environment validation', () => {
  it('accepts valid Staging security settings', () => {
    expect(validateEnvironment(validStagingConfig)).toBe(validStagingConfig);
  });

  it('fails closed for missing JWT, TOTP keyring, or non-HTTPS web origin', () => {
    expect(() =>
      validateEnvironment({ ...validStagingConfig, JWT_SECRET: 'short' }),
    ).toThrow('JWT_SECRET must be configured');
    expect(() =>
      validateEnvironment({
        ...validStagingConfig,
        MFA_TOTP_KEYRING_JSON: undefined,
      }),
    ).toThrow('MFA_TOTP_KEYRING_JSON must contain');
    expect(() =>
      validateEnvironment({
        ...validStagingConfig,
        WEB_APP_URL: 'http://staging.example.test',
      }),
    ).toThrow('WEB_APP_URL must be an HTTPS origin');
  });

  it('pins Staging API, Web and cookie origins', () => {
    expect(() =>
      validateEnvironment({
        ...validStagingConfig,
        NEXT_PUBLIC_API_URL: 'https://other-api.example.test',
      }),
    ).toThrow('NEXT_PUBLIC_API_URL must be');
    expect(() =>
      validateEnvironment({
        ...validStagingConfig,
        WEB_APP_URL: 'https://other.folktuk.com',
      }),
    ).toThrow('WEB_APP_URL must be');
    expect(() =>
      validateEnvironment({
        ...validStagingConfig,
        STAGING_COOKIE_SITE: 'example.test',
      }),
    ).toThrow('STAGING_COOKIE_SITE must be');
  });
});
