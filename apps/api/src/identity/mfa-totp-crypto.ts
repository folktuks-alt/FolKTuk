import { createCipheriv, createDecipheriv, randomBytes } from 'node:crypto';
import type { MfaTotpKeyRing } from './mfa-totp-keyring';

const NONCE_BYTES = 12;
const AUTH_TAG_BYTES = 16;
const TOTP_SECRET_PATTERN = /^[A-Z2-7]{32}$/;
const BASE64URL_PATTERN = /^[A-Za-z0-9_-]+$/;
const ASSOCIATED_DATA_PURPOSE = 'folktuk:mfa-totp-secret:v1';

export interface EncryptedMfaTotpSecret {
  ciphertext: string;
  nonce: string;
  authTag: string;
  keyVersion: string;
}

export class MfaTotpSecretUnavailableError extends Error {
  constructor() {
    super('MFA factor is unavailable.');
    this.name = 'MfaTotpSecretUnavailableError';
  }
}

export function encryptMfaTotpSecret(
  secret: string,
  userId: string,
  factorId: string,
  keyRing: MfaTotpKeyRing,
): EncryptedMfaTotpSecret {
  const key = keyRing.keys.get(keyRing.activeKeyVersion);
  if (
    !key ||
    key.length !== 32 ||
    !TOTP_SECRET_PATTERN.test(secret) ||
    !userId ||
    !factorId
  ) {
    throw new MfaTotpSecretUnavailableError();
  }

  const nonce = randomBytes(NONCE_BYTES);
  const cipher = createCipheriv('aes-256-gcm', key, nonce);
  cipher.setAAD(
    createAssociatedData(userId, factorId, keyRing.activeKeyVersion),
  );
  const ciphertext = Buffer.concat([
    cipher.update(secret, 'utf8'),
    cipher.final(),
  ]);

  return {
    ciphertext: ciphertext.toString('base64url'),
    nonce: nonce.toString('base64url'),
    authTag: cipher.getAuthTag().toString('base64url'),
    keyVersion: keyRing.activeKeyVersion,
  };
}

export function decryptMfaTotpSecret(
  encrypted: EncryptedMfaTotpSecret,
  userId: string,
  factorId: string,
  keyRing: MfaTotpKeyRing,
): string {
  if (
    !encrypted ||
    typeof encrypted.keyVersion !== 'string' ||
    !encrypted.keyVersion ||
    !userId ||
    !factorId
  ) {
    throw new MfaTotpSecretUnavailableError();
  }

  const key = keyRing.keys.get(encrypted.keyVersion);
  const ciphertext = decodeCanonicalBase64Url(encrypted.ciphertext);
  const nonce = decodeCanonicalBase64Url(encrypted.nonce, NONCE_BYTES);
  const authTag = decodeCanonicalBase64Url(encrypted.authTag, AUTH_TAG_BYTES);
  if (
    !key ||
    key.length !== 32 ||
    !ciphertext ||
    !nonce ||
    !authTag ||
    ciphertext.length !== 32
  ) {
    throw new MfaTotpSecretUnavailableError();
  }

  try {
    const decipher = createDecipheriv('aes-256-gcm', key, nonce);
    decipher.setAAD(
      createAssociatedData(userId, factorId, encrypted.keyVersion),
    );
    decipher.setAuthTag(authTag);
    const plaintext = Buffer.concat([
      decipher.update(ciphertext),
      decipher.final(),
    ]).toString('utf8');
    if (!TOTP_SECRET_PATTERN.test(plaintext)) {
      throw new MfaTotpSecretUnavailableError();
    }
    return plaintext;
  } catch {
    throw new MfaTotpSecretUnavailableError();
  }
}

function createAssociatedData(
  userId: string,
  factorId: string,
  keyVersion: string,
): Buffer {
  return Buffer.from(
    JSON.stringify([ASSOCIATED_DATA_PURPOSE, userId, factorId, keyVersion]),
    'utf8',
  );
}

function decodeCanonicalBase64Url(
  value: unknown,
  expectedLength?: number,
): Buffer | undefined {
  if (typeof value !== 'string' || !BASE64URL_PATTERN.test(value)) {
    return undefined;
  }
  const decoded = Buffer.from(value, 'base64url');
  if (
    decoded.length === 0 ||
    (expectedLength !== undefined && decoded.length !== expectedLength) ||
    decoded.toString('base64url') !== value
  ) {
    return undefined;
  }
  return decoded;
}
