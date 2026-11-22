import { ConfigService } from '@nestjs/config';
import { hkdfSync } from 'node:crypto';
import { MfaCryptoService } from './mfa-crypto.service';

const TEST_JWT_SECRET = 'j'.repeat(32);
const TEST_KEY_V1 = Buffer.alloc(32, 0x11).toString('base64url');
const TEST_KEY_V2 = Buffer.alloc(32, 0x22).toString('base64url');
const SECRET_CONTEXT = { userId: 'user-1', factorId: 'factor-1' };

describe('MfaCryptoService', () => {
  let service: MfaCryptoService;

  function createService(config: Record<string, string>) {
    return new MfaCryptoService(new ConfigService(config));
  }

  function keyConfiguration(
    keys: Record<string, string>,
    activeKeyVersion: string,
  ) {
    return {
      APP_ENV: 'test',
      JWT_SECRET: TEST_JWT_SECRET,
      MFA_TOTP_KEYRING_JSON: JSON.stringify(keys),
      MFA_TOTP_ACTIVE_KEY_VERSION: activeKeyVersion,
    };
  }

  beforeEach(() => {
    service = createService(keyConfiguration({ v1: TEST_KEY_V1 }, 'v1'));
  });

  it('encrypts and decrypts a TOTP secret with AES-256-GCM', () => {
    const secret = 'JBSWY3DPEHPK3PXP';
    const encrypted = service.encryptTotpSecret(secret, SECRET_CONTEXT);

    expect(encrypted).toMatchObject({
      keyVersion: 'v1',
      nonce: expect.any(String),
      authTag: expect.any(String),
      ciphertext: expect.any(String),
    });
    expect(encrypted.ciphertext).not.toBe(secret);
    expect(Buffer.from(encrypted.nonce, 'base64url')).toHaveLength(12);
    expect(Buffer.from(encrypted.authTag, 'base64url')).toHaveLength(16);
    expect(service.decryptTotpSecret(encrypted, SECRET_CONTEXT)).toBe(secret);
  });

  it('binds ciphertext to its user and factor identifiers', () => {
    const encrypted = service.encryptTotpSecret('JBSWY3DPEHPK3PXP', SECRET_CONTEXT);

    expect(() => service.decryptTotpSecret(encrypted, {
      ...SECRET_CONTEXT,
      userId: 'another-user',
    })).toThrow();
    expect(() => service.decryptTotpSecret(encrypted, {
      ...SECRET_CONTEXT,
      factorId: 'another-factor',
    })).toThrow();
  });

  it('rejects tampered ciphertext and unknown key versions', () => {
    const encrypted = service.encryptTotpSecret('JBSWY3DPEHPK3PXP', SECRET_CONTEXT);
    const changedTag = encrypted.authTag.endsWith('A')
      ? `${encrypted.authTag.slice(0, -1)}B`
      : `${encrypted.authTag.slice(0, -1)}A`;
    const changedCiphertext = encrypted.ciphertext.endsWith('A')
      ? `${encrypted.ciphertext.slice(0, -1)}B`
      : `${encrypted.ciphertext.slice(0, -1)}A`;
    const changedNonce = encrypted.nonce.endsWith('A')
      ? `${encrypted.nonce.slice(0, -1)}B`
      : `${encrypted.nonce.slice(0, -1)}A`;

    expect(() => service.decryptTotpSecret(
      { ...encrypted, authTag: changedTag },
      SECRET_CONTEXT,
    )).toThrow();
    expect(() => service.decryptTotpSecret(
      { ...encrypted, ciphertext: changedCiphertext },
      SECRET_CONTEXT,
    )).toThrow();
    expect(() => service.decryptTotpSecret(
      { ...encrypted, nonce: changedNonce },
      SECRET_CONTEXT,
    )).toThrow();
    expect(() => service.decryptTotpSecret(
      { ...encrypted, keyVersion: 'unknown' },
      SECRET_CONTEXT,
    )).toThrow('Unsupported TOTP secret key version.');
  });

  it('decrypts retained key versions and encrypts with the active version after rotation', () => {
    const oldService = createService(keyConfiguration({ v1: TEST_KEY_V1 }, 'v1'));
    const oldSecret = oldService.encryptTotpSecret('JBSWY3DPEHPK3PXP', SECRET_CONTEXT);
    const rotatedService = createService(
      keyConfiguration({ v1: TEST_KEY_V1, v2: TEST_KEY_V2 }, 'v2'),
    );

    expect(rotatedService.decryptTotpSecret(oldSecret, SECRET_CONTEXT))
      .toBe('JBSWY3DPEHPK3PXP');
    const newSecret = rotatedService.encryptTotpSecret('JBSWY3DPEHPK3PXP', SECRET_CONTEXT);
    expect(newSecret.keyVersion).toBe('v2');
    expect(rotatedService.decryptTotpSecret(newSecret, SECRET_CONTEXT))
      .toBe('JBSWY3DPEHPK3PXP');
  });

  it('rejects a key ring that reuses JWT signing material', () => {
    expect(() => createService(keyConfiguration({
      v1: Buffer.from(TEST_JWT_SECRET, 'utf8').toString('base64url'),
    }, 'v1'))).toThrow('independent of JWT');

    const refreshEncryptionKey = Buffer.from(
      hkdfSync(
        'sha256',
        TEST_JWT_SECRET,
        'folktuk-auth-key-derivation-v1',
        'folktuk:refresh-successor-v1',
        32,
      ),
    ).toString('base64url');
    expect(() => createService(keyConfiguration({
      v1: refreshEncryptionKey,
    }, 'v1'))).toThrow('independent of JWT');
  });

  it.each([
    ['missing active version', { v1: TEST_KEY_V1 }, 'v2'],
    ['non-256-bit key', { v1: Buffer.alloc(16, 0x11).toString('base64url') }, 'v1'],
    ['duplicate key material', { v1: TEST_KEY_V1, v2: TEST_KEY_V1 }, 'v1'],
  ])('rejects a key ring with %s', (_label, keys, activeKeyVersion) => {
    expect(() => createService(keyConfiguration(keys, activeKeyVersion)))
      .toThrow();
  });

  it('fails closed when no TOTP key ring is configured', () => {
    const unconfigured = createService({
      APP_ENV: 'test',
      JWT_SECRET: TEST_JWT_SECRET,
    });

    expect(() => unconfigured.encryptTotpSecret('JBSWY3DPEHPK3PXP', SECRET_CONTEXT))
      .toThrow('key ring is not configured');
  });
});
