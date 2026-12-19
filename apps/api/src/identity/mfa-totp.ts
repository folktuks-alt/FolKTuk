import { createHmac, randomBytes, timingSafeEqual } from 'node:crypto';

export const TOTP_PERIOD_SECONDS = 30;
export const TOTP_CODE_DIGITS = 6;

const BASE32_ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
const TOTP_SECRET_PATTERN = /^[A-Z2-7]{32}$/;
const TOTP_CODE_PATTERN = /^\d{6}$/;

export function generateTotpSecret(): string {
  return encodeTotpSecret(randomBytes(20));
}

export function buildTotpProvisioningUri(
  secret: string,
  accountName: string,
  issuer: string,
): string {
  if (!TOTP_SECRET_PATTERN.test(secret) || !accountName || !issuer) {
    throw new Error('Invalid TOTP provisioning data.');
  }
  const label = `${encodeURIComponent(issuer)}:${encodeURIComponent(accountName)}`;
  const parameters = new URLSearchParams({
    secret,
    issuer,
    algorithm: 'SHA1',
    digits: String(TOTP_CODE_DIGITS),
    period: String(TOTP_PERIOD_SECONDS),
  });
  return `otpauth://totp/${label}?${parameters.toString()}`;
}

export function getTotpCounter(at: Date): bigint {
  return BigInt(Math.floor(at.getTime() / 1000 / TOTP_PERIOD_SECONDS));
}

export function findMatchingTotpCounter(
  secret: string,
  code: string,
  at: Date,
): bigint | undefined {
  if (!TOTP_SECRET_PATTERN.test(secret) || !TOTP_CODE_PATTERN.test(code)) {
    return undefined;
  }

  const currentCounter = getTotpCounter(at);
  let matchedCounter: bigint | undefined;
  for (const offset of [-1n, 0n, 1n]) {
    const counter = currentCounter + offset;
    if (counter < 0n || !codeMatches(secret, counter, code)) continue;
    if (matchedCounter === undefined || counter > matchedCounter) {
      matchedCounter = counter;
    }
  }
  return matchedCounter;
}

export function encodeTotpSecret(bytes: Uint8Array): string {
  let bits = 0;
  let value = 0;
  let encoded = '';
  for (const byte of bytes) {
    value = (value << 8) | byte;
    bits += 8;
    while (bits >= 5) {
      encoded += BASE32_ALPHABET[(value >>> (bits - 5)) & 31];
      bits -= 5;
    }
  }
  if (bits > 0) {
    encoded += BASE32_ALPHABET[(value << (5 - bits)) & 31];
  }
  return encoded;
}

function decodeTotpSecret(secret: string): Buffer {
  if (!TOTP_SECRET_PATTERN.test(secret)) {
    throw new Error('Invalid TOTP secret.');
  }
  let bits = 0;
  let value = 0;
  const decoded: number[] = [];
  for (const character of secret) {
    value = (value << 5) | BASE32_ALPHABET.indexOf(character);
    bits += 5;
    if (bits >= 8) {
      decoded.push((value >>> (bits - 8)) & 255);
      bits -= 8;
    }
  }
  return Buffer.from(decoded);
}

function codeMatches(secret: string, counter: bigint, code: string): boolean {
  const counterBytes = Buffer.alloc(8);
  counterBytes.writeBigUInt64BE(counter);
  const digest = createHmac('sha1', decodeTotpSecret(secret))
    .update(counterBytes)
    .digest();
  const offset = digest[digest.length - 1] & 15;
  const binary =
    (((digest[offset] & 127) << 24) |
      ((digest[offset + 1] & 255) << 16) |
      ((digest[offset + 2] & 255) << 8) |
      (digest[offset + 3] & 255)) >>>
    0;
  const expected = String(binary % 10 ** TOTP_CODE_DIGITS).padStart(
    TOTP_CODE_DIGITS,
    '0',
  );
  return timingSafeEqual(Buffer.from(expected), Buffer.from(code));
}
