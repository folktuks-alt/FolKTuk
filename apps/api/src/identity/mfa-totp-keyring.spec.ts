import {
  parseMfaTotpKeyRing,
  validateMfaTotpKeyConfiguration,
} from './mfa-totp-keyring';

const jwtSecret = 'a-development-secret-that-is-at-least-32-characters';
const encodedKey = Buffer.alloc(32, 17).toString('base64url');

describe('MFA TOTP keyring configuration', () => {
  it('parses a distinct 256-bit active key', () => {
    const keyRing = parseMfaTotpKeyRing(
      JSON.stringify({ staging1: encodedKey }),
      'staging1',
      jwtSecret,
    );

    expect(keyRing.activeKeyVersion).toBe('staging1');
    expect(keyRing.keys.get('staging1')).toHaveLength(32);
  });

  it('rejects missing or inactive Staging key versions', () => {
    expect(() =>
      validateMfaTotpKeyConfiguration(
        { APP_ENV: 'staging' },
        jwtSecret,
      ),
    ).toThrow('MFA_TOTP_KEYRING_JSON must contain');

    expect(() =>
      parseMfaTotpKeyRing(
        JSON.stringify({ old: encodedKey }),
        'active',
        jwtSecret,
      ),
    ).toThrow('must exist in MFA_TOTP_KEYRING_JSON');
  });

  it('rejects duplicated key material', () => {
    expect(() =>
      parseMfaTotpKeyRing(
        JSON.stringify({ first: encodedKey, second: encodedKey }),
        'first',
        jwtSecret,
      ),
    ).toThrow('keys must be distinct');
  });

  it('rejects TOTP material derived from the JWT secret', () => {
    const encodedJwtKey = Buffer.alloc(32, 23).toString('base64url');
    expect(() =>
      parseMfaTotpKeyRing(
        JSON.stringify({ staging1: encodedJwtKey }),
        'staging1',
        encodedJwtKey,
      ),
    ).toThrow('independent of JWT');
  });
});
