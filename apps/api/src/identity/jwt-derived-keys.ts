import { hkdfSync } from 'node:crypto';

const BASE64URL_256_BIT_KEY_PATTERN = /^[A-Za-z0-9_-]{43}$/;

export function getJwtDerivedKeys(jwtSecret: string): Buffer[] {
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
