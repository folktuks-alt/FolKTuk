import {
  createCipheriv,
  createDecipheriv,
  createHash,
  randomBytes,
} from 'node:crypto';
import { getJwtDerivedKeys } from './jwt-derived-keys';
import { parseMfaTotpKeyRing } from './mfa-totp-keyring';

export interface AuthRefreshRetryKeyRing {
  activeKeyVersion: string;
  keys: ReadonlyMap<string, Buffer>;
}

export interface EncryptedSuccessor {
  ciphertext: string;
  nonce: string;
  authTag: string;
  keyVersion: string;
}

export function generateRefreshToken(): string {
  return randomBytes(32).toString('base64url');
}

export function hashRefreshToken(token: string): string {
  return createHash('sha256').update(token, 'utf8').digest('hex');
}

export function hashIdempotencyKey(key: string): string {
  return createHash('sha256').update(key, 'utf8').digest('hex');
}

export function parseAuthRefreshRetryKeyRing(
  serialized: string,
  activeKeyVersion: string,
  jwtSecret: string,
  mfaKeyRingJson?: string,
  mfaActiveKeyVersion?: string,
): AuthRefreshRetryKeyRing {
  let parsed: unknown;
  try {
    parsed = JSON.parse(serialized);
  } catch {
    throw new Error('AUTH_REFRESH_RETRY_KEYRING_JSON must be valid JSON.');
  }

  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    throw new Error(
      'AUTH_REFRESH_RETRY_KEYRING_JSON must be a version-to-key object.',
    );
  }

  const keys = new Map<string, Buffer>();
  const distinctKeyValues = new Set<string>();
  for (const [version, encodedKey] of Object.entries(parsed)) {
    if (!/^[A-Za-z0-9][A-Za-z0-9._-]{0,31}$/.test(version)) {
      throw new Error('Auth refresh retry key versions must be valid identifiers.');
    }
    if (typeof encodedKey !== 'string') {
      throw new Error('Auth refresh retry keys must be base64url strings.');
    }

    const key = Buffer.from(encodedKey, 'base64url');
    if (
      key.length !== 32 ||
      key.toString('base64url') !== encodedKey ||
      distinctKeyValues.has(key.toString('hex'))
    ) {
      throw new Error(
        'Auth refresh retry keys must be distinct canonical 256-bit base64url values.',
      );
    }
    distinctKeyValues.add(key.toString('hex'));
    keys.set(version, key);
  }

  if (!keys.has(activeKeyVersion)) {
    throw new Error(
      'AUTH_REFRESH_RETRY_ACTIVE_KEY_VERSION must exist in AUTH_REFRESH_RETRY_KEYRING_JSON.',
    );
  }

  const jwtDerivedKeys = getJwtDerivedKeys(jwtSecret);
  let mfaKeyRing: ReturnType<typeof parseMfaTotpKeyRing> | undefined;
  if (mfaKeyRingJson && mfaActiveKeyVersion) {
    mfaKeyRing = parseMfaTotpKeyRing(
      mfaKeyRingJson,
      mfaActiveKeyVersion,
      jwtSecret,
    );
  }
  for (const key of keys.values()) {
    if (
      jwtDerivedKeys.some((derivedKey) => key.equals(derivedKey)) ||
      (mfaKeyRing &&
        Array.from(mfaKeyRing.keys.values()).some((mfaKey) =>
          key.equals(mfaKey),
        ))
    ) {
      throw new Error(
        'Auth refresh retry keys must be independent of JWT and MFA keys.',
      );
    }
  }

  return { activeKeyVersion, keys };
}

export function encryptSuccessorToken(
  successorToken: string,
  previousTokenHash: string,
  idempotencyKeyHash: string,
  sessionId: string,
  keyRing: AuthRefreshRetryKeyRing,
): EncryptedSuccessor {
  const key = keyRing.keys.get(keyRing.activeKeyVersion);
  if (!key) {
    throw new Error('The active auth refresh retry key is unavailable.');
  }

  const nonce = randomBytes(12);
  const cipher = createCipheriv('aes-256-gcm', key, nonce);
  cipher.setAAD(
    Buffer.from(`${sessionId}:${previousTokenHash}:${idempotencyKeyHash}`),
  );
  const ciphertext = Buffer.concat([
    cipher.update(successorToken, 'utf8'),
    cipher.final(),
  ]);
  return {
    ciphertext: ciphertext.toString('base64url'),
    nonce: nonce.toString('base64url'),
    authTag: cipher.getAuthTag().toString('base64url'),
    keyVersion: keyRing.activeKeyVersion,
  };
}

export function decryptSuccessorToken(
  encrypted: EncryptedSuccessor,
  previousTokenHash: string,
  idempotencyKeyHash: string,
  sessionId: string,
  keyRing: AuthRefreshRetryKeyRing,
): string {
  const key = keyRing.keys.get(encrypted.keyVersion);
  if (!key) {
    throw new Error('The auth refresh retry key version is unavailable.');
  }

  const decipher = createDecipheriv(
    'aes-256-gcm',
    key,
    Buffer.from(encrypted.nonce, 'base64url'),
  );
  decipher.setAAD(
    Buffer.from(`${sessionId}:${previousTokenHash}:${idempotencyKeyHash}`),
  );
  decipher.setAuthTag(Buffer.from(encrypted.authTag, 'base64url'));
  return Buffer.concat([
    decipher.update(Buffer.from(encrypted.ciphertext, 'base64url')),
    decipher.final(),
  ]).toString('utf8');
}
