import { hkdfSync } from 'node:crypto';

const KEY_VERSION_PATTERN = /^[A-Za-z0-9][A-Za-z0-9._-]{0,31}$/;
const BASE64URL_256_BIT_KEY_PATTERN = /^[A-Za-z0-9_-]{43}$/;

export type MfaTotpKeyRing = {
  activeKeyVersion: string;
  keys: ReadonlyMap<string, Buffer>;
};

export function parseMfaTotpKeyRing(
  serializedKeyRing: unknown,
  activeKeyVersion: unknown,
  jwtSecret: string,
): MfaTotpKeyRing {
  if (typeof serializedKeyRing !== 'string' || serializedKeyRing.trim() === '') {
    throw new Error('MFA_TOTP_KEYRING_JSON must contain the versioned TOTP encryption keys.');
  }
  if (
    typeof activeKeyVersion !== 'string' ||
    !KEY_VERSION_PATTERN.test(activeKeyVersion)
  ) {
    throw new Error('MFA_TOTP_ACTIVE_KEY_VERSION must identify a configured key version.');
  }

  let serializedKeys: unknown;
  try {
    serializedKeys = JSON.parse(serializedKeyRing);
  } catch {
    throw new Error('MFA_TOTP_KEYRING_JSON must be valid JSON.');
  }
  if (
    typeof serializedKeys !== 'object' ||
    serializedKeys === null ||
    Array.isArray(serializedKeys)
  ) {
    throw new Error('MFA_TOTP_KEYRING_JSON must be a version-to-key object.');
  }

  const forbiddenKeys = getJwtDerivedKeys(jwtSecret);
  const keys = new Map<string, Buffer>();
  const uniqueKeyMaterial = new Set<string>();

  for (const [version, encodedKey] of Object.entries(serializedKeys)) {
    if (!KEY_VERSION_PATTERN.test(version)) {
      throw new Error('MFA_TOTP_KEYRING_JSON contains an invalid key version.');
    }
    if (
      typeof encodedKey !== 'string' ||
      !BASE64URL_256_BIT_KEY_PATTERN.test(encodedKey)
    ) {
      throw new Error('Each TOTP encryption key must be a 32-byte base64url value.');
    }

    const key = Buffer.from(encodedKey, 'base64url');
    const keyFingerprint = key.toString('hex');
    if (
      key.length !== 32 ||
      key.toString('base64url') !== encodedKey ||
      uniqueKeyMaterial.has(keyFingerprint)
    ) {
      throw new Error('TOTP encryption keys must be distinct canonical 32-byte values.');
    }
    if (forbiddenKeys.some((forbiddenKey) => key.equals(forbiddenKey))) {
      throw new Error('TOTP encryption keys must be independent of JWT and derived authentication keys.');
    }

    uniqueKeyMaterial.add(keyFingerprint);
    keys.set(version, key);
  }

  if (!keys.has(activeKeyVersion)) {
    throw new Error('MFA_TOTP_ACTIVE_KEY_VERSION must exist in MFA_TOTP_KEYRING_JSON.');
  }

  return { activeKeyVersion, keys };
}

export function validateMfaTotpKeyConfiguration(
  config: Record<string, unknown>,
  jwtSecret: string,
): void {
  const keyRing = config.MFA_TOTP_KEYRING_JSON;
  const activeKeyVersion = config.MFA_TOTP_ACTIVE_KEY_VERSION;
  const requiresKeyRing =
    config.APP_ENV === 'production' ||
    config.APP_ENV === 'staging' ||
    config.NODE_ENV === 'production';
  const isPartiallyConfigured =
    keyRing !== undefined || activeKeyVersion !== undefined;

  if (!requiresKeyRing && !isPartiallyConfigured) return;
  parseMfaTotpKeyRing(keyRing, activeKeyVersion, jwtSecret);
}

function getJwtDerivedKeys(jwtSecret: string) {
  const secretBytes = Buffer.from(jwtSecret, 'utf8');
  const derivedKeys = [
    secretBytes,
    Buffer.from(
      hkdfSync(
        'sha256',
        secretBytes,
        'folktuk-auth-key-derivation-v1',
        'folktuk:refresh-successor-v1',
        32,
      ),
    ),
    Buffer.from(
      hkdfSync(
        'sha256',
        secretBytes,
        'folktuk-auth-key-derivation-v1',
        'folktuk:recovery-payload-v1',
        32,
      ),
    ),
  ];

  if (BASE64URL_256_BIT_KEY_PATTERN.test(jwtSecret)) {
    derivedKeys.push(Buffer.from(jwtSecret, 'base64url'));
  }

  return derivedKeys;
}
