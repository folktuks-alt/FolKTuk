import { parseMfaTotpKeyRing } from './mfa-totp-keyring';
import {
  decryptMfaTotpSecret,
  encryptMfaTotpSecret,
  MfaTotpSecretUnavailableError,
} from './mfa-totp-crypto';

const jwtSecret = 'a-test-only-jwt-secret-with-at-least-32-characters';
const totpSecret = 'JBSWY3DPEHPK3PXPJBSWY3DPEHPK3PXP';
const oldKey = Buffer.alloc(32, 31).toString('base64url');
const nextKey = Buffer.alloc(32, 32).toString('base64url');

function keyRing(serialized: Record<string, string>, activeVersion: string) {
  return parseMfaTotpKeyRing(
    JSON.stringify(serialized),
    activeVersion,
    jwtSecret,
  );
}

describe('MFA TOTP secret encryption', () => {
  it('encrypts using the active version and decrypts with authenticated context', () => {
    const ring = keyRing({ v1: oldKey }, 'v1');
    const encrypted = encryptMfaTotpSecret(
      totpSecret,
      'user-1',
      'factor-1',
      ring,
    );

    expect(encrypted.keyVersion).toBe('v1');
    expect(Buffer.from(encrypted.nonce, 'base64url')).toHaveLength(12);
    expect(Buffer.from(encrypted.authTag, 'base64url')).toHaveLength(16);
    expect(
      decryptMfaTotpSecret(encrypted, 'user-1', 'factor-1', ring),
    ).toBe(totpSecret);
  });

  it('rejects ciphertext, authentication-tag, nonce, and associated-data tampering', () => {
    const ring = keyRing({ v1: oldKey }, 'v1');
    const encrypted = encryptMfaTotpSecret(
      totpSecret,
      'user-1',
      'factor-1',
      ring,
    );
    const ciphertext = Buffer.from(encrypted.ciphertext, 'base64url');
    ciphertext[0] ^= 1;
    const authTag = Buffer.from(encrypted.authTag, 'base64url');
    authTag[0] ^= 1;

    for (const tampered of [
      { ...encrypted, ciphertext: ciphertext.toString('base64url') },
      { ...encrypted, authTag: authTag.toString('base64url') },
      { ...encrypted, nonce: 'AA' },
    ]) {
      expect(() =>
        decryptMfaTotpSecret(tampered, 'user-1', 'factor-1', ring),
      ).toThrow(MfaTotpSecretUnavailableError);
    }
    expect(() =>
      decryptMfaTotpSecret(encrypted, 'other-user', 'factor-1', ring),
    ).toThrow(MfaTotpSecretUnavailableError);
  });

  it('rejects unavailable logical versions and malformed encrypted records', () => {
    const ring = keyRing({ v1: oldKey }, 'v1');
    const encrypted = encryptMfaTotpSecret(
      totpSecret,
      'user-1',
      'factor-1',
      ring,
    );

    expect(() =>
      decryptMfaTotpSecret(
        { ...encrypted, keyVersion: 'missing' },
        'user-1',
        'factor-1',
        ring,
      ),
    ).toThrow(MfaTotpSecretUnavailableError);
    expect(() =>
      decryptMfaTotpSecret(
        { ...encrypted, ciphertext: 'not canonical!' },
        'user-1',
        'factor-1',
        ring,
      ),
    ).toThrow(MfaTotpSecretUnavailableError);
  });

  it('retains old-version decryption while new ciphertexts use the rotated key', () => {
    const v1Ring = keyRing({ v1: oldKey }, 'v1');
    const oldRecord = encryptMfaTotpSecret(
      totpSecret,
      'user-1',
      'factor-1',
      v1Ring,
    );
    const rotatedRing = keyRing({ v1: oldKey, v2: nextKey }, 'v2');
    const newRecord = encryptMfaTotpSecret(
      totpSecret,
      'user-1',
      'factor-2',
      rotatedRing,
    );

    expect(
      decryptMfaTotpSecret(oldRecord, 'user-1', 'factor-1', rotatedRing),
    ).toBe(totpSecret);
    expect(newRecord.keyVersion).toBe('v2');
    expect(() =>
      decryptMfaTotpSecret(
        oldRecord,
        'user-1',
        'factor-1',
        keyRing({ v2: nextKey }, 'v2'),
      ),
    ).toThrow(MfaTotpSecretUnavailableError);
  });

  it('rejects non-TOTP plaintext before encryption', () => {
    expect(() =>
      encryptMfaTotpSecret('not-a-totp-secret', 'user-1', 'factor-1', {
        activeKeyVersion: 'v1',
        keys: new Map([['v1', Buffer.alloc(32, 31)]]),
      }),
    ).toThrow(MfaTotpSecretUnavailableError);
  });
});
