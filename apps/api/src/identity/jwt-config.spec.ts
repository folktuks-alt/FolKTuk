import { validateEnvironment } from './jwt-config';

const validStagingConfig = {
  APP_ENV: 'staging',
  NODE_ENV: 'production',
  JWT_SECRET: 'staging-only-jwt-secret-with-at-least-32-characters',
  WEB_APP_URL: 'https://staging.example.test',
  MFA_TOTP_ACTIVE_KEY_VERSION: 'staging1',
  MFA_TOTP_KEYRING_JSON: JSON.stringify({
    staging1: Buffer.alloc(32, 18).toString('base64url'),
  }),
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
});
