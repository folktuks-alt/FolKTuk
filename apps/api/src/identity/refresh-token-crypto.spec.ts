import {
  decryptSuccessorToken,
  encryptSuccessorToken,
  generateRefreshToken,
  hashRefreshToken,
  parseAuthRefreshRetryKeyRing,
} from './refresh-token-crypto';

const jwtSecret = 'a-development-secret-that-is-at-least-32-characters';
const refreshKey = Buffer.alloc(32, 29).toString('base64url');
const keyRingJson = JSON.stringify({ refresh1: refreshKey });

describe('refresh token cryptography', () => {
  it('generates opaque high-entropy tokens and hashes them before storage', () => {
    const token = generateRefreshToken();

    expect(token).toMatch(/^[A-Za-z0-9_-]{43}$/);
    expect(hashRefreshToken(token)).toHaveLength(64);
    expect(hashRefreshToken(token)).not.toBe(token);
  });

  it('encrypts successors with session- and request-bound authenticated data', () => {
    const keyRing = parseAuthRefreshRetryKeyRing(
      keyRingJson,
      'refresh1',
      jwtSecret,
    );
    const successor = generateRefreshToken();
    const encrypted = encryptSuccessorToken(
      successor,
      'a'.repeat(64),
      'b'.repeat(64),
      'session-1',
      keyRing,
    );

    expect(
      decryptSuccessorToken(
        encrypted,
        'a'.repeat(64),
        'b'.repeat(64),
        'session-1',
        keyRing,
      ),
    ).toBe(successor);
    expect(() =>
      decryptSuccessorToken(
        encrypted,
        'a'.repeat(64),
        'b'.repeat(64),
        'session-2',
        keyRing,
      ),
    ).toThrow();
  });

  it('rejects invalid keyring JSON and an active version missing from the keyring', () => {
    expect(() =>
      parseAuthRefreshRetryKeyRing('{', 'refresh1', jwtSecret),
    ).toThrow('must be valid JSON');
    expect(() =>
      parseAuthRefreshRetryKeyRing(keyRingJson, 'missing-version', jwtSecret),
    ).toThrow('must exist in AUTH_REFRESH_RETRY_KEYRING_JSON');
  });

  it('retains previous key versions for decrypting retry successors after rotation', () => {
    const previousKeyRing = parseAuthRefreshRetryKeyRing(
      keyRingJson,
      'refresh1',
      jwtSecret,
    );
    const encrypted = encryptSuccessorToken(
      'successor-token',
      'a'.repeat(64),
      'b'.repeat(64),
      'session-1',
      previousKeyRing,
    );
    const rotatedKeyRing = parseAuthRefreshRetryKeyRing(
      JSON.stringify({
        refresh1: refreshKey,
        refresh2: Buffer.alloc(32, 30).toString('base64url'),
      }),
      'refresh2',
      jwtSecret,
    );

    expect(
      decryptSuccessorToken(
        encrypted,
        'a'.repeat(64),
        'b'.repeat(64),
        'session-1',
        rotatedKeyRing,
      ),
    ).toBe('successor-token');
  });

  it('rejects duplicate or MFA-reused key material', () => {
    expect(() =>
      parseAuthRefreshRetryKeyRing(
        JSON.stringify({ first: refreshKey, second: refreshKey }),
        'first',
        jwtSecret,
      ),
    ).toThrow('distinct canonical 256-bit');

    const mfaKey = Buffer.alloc(32, 41).toString('base64url');
    expect(() =>
      parseAuthRefreshRetryKeyRing(
        JSON.stringify({ refresh1: mfaKey }),
        'refresh1',
        jwtSecret,
        JSON.stringify({ mfa1: mfaKey }),
        'mfa1',
      ),
    ).toThrow('independent of JWT and MFA keys');

    const encodedJwtKey = Buffer.alloc(32, 73).toString('base64url');
    expect(() =>
      parseAuthRefreshRetryKeyRing(
        JSON.stringify({ refresh1: encodedJwtKey }),
        'refresh1',
        encodedJwtKey,
      ),
    ).toThrow('independent of JWT and MFA keys');
  });
});
