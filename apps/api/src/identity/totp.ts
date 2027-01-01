import { createHmac, randomBytes, timingSafeEqual } from 'node:crypto';

export const TOTP_STEP_SECONDS = 30;
export const TOTP_DIGITS = 6;

export function generateTotpSecret() {
  return encodeBase32(randomBytes(20));
}

export function createTotpProvisioningUri(email: string, secret: string) {
  const issuer = 'FolkTuk';
  const accountLabel = `${issuer}:${email}`;
  const query = new URLSearchParams({
    secret,
    issuer,
    algorithm: 'SHA1',
    digits: String(TOTP_DIGITS),
    period: String(TOTP_STEP_SECONDS),
  });
  return `otpauth://totp/${encodeURIComponent(accountLabel)}?${query.toString()}`;
}

export function findAcceptedTotpCounter(
  secret: string,
  token: string,
  now: Date,
  lastAcceptedCounter: bigint | null,
) {
  if (!/^\d{6}$/.test(token)) return null;

  const currentCounter = BigInt(Math.floor(now.getTime() / (TOTP_STEP_SECONDS * 1000)));
  const candidates = [currentCounter, currentCounter - 1n, currentCounter + 1n];
  for (const candidate of candidates) {
    if (candidate < 0n || (lastAcceptedCounter !== null && candidate <= lastAcceptedCounter)) {
      continue;
    }
    const expected = generateTotpAtCounter(secret, candidate);
    if (timingSafeEqual(Buffer.from(expected), Buffer.from(token))) return candidate;
  }
  return null;
}

export function generateTotpAtCounter(
  secret: string,
  counter: bigint,
  digits = TOTP_DIGITS,
) {
  const key = decodeBase32(secret);
  const counterBytes = Buffer.alloc(8);
  counterBytes.writeBigUInt64BE(counter);
  const digest = createHmac('sha1', key).update(counterBytes).digest();
  const offset = digest[digest.length - 1] & 0x0f;
  const binary =
    ((digest[offset] & 0x7f) << 24) |
    ((digest[offset + 1] & 0xff) << 16) |
    ((digest[offset + 2] & 0xff) << 8) |
    (digest[offset + 3] & 0xff);
  return String(binary % (10 ** digits)).padStart(digits, '0');
}

function encodeBase32(value: Buffer) {
  const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
  let bits = 0;
  let accumulator = 0;
  let encoded = '';
  for (const byte of value) {
    accumulator = (accumulator << 8) | byte;
    bits += 8;
    while (bits >= 5) {
      encoded += alphabet[(accumulator >>> (bits - 5)) & 0x1f];
      bits -= 5;
    }
  }
  if (bits > 0) encoded += alphabet[(accumulator << (5 - bits)) & 0x1f];
  return encoded;
}

function decodeBase32(value: string) {
  if (!/^[A-Z2-7]+$/.test(value)) {
    throw new Error('TOTP secret is not valid unpadded base32.');
  }
  const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
  let bits = 0;
  let accumulator = 0;
  const decoded: number[] = [];
  for (const character of value) {
    accumulator = (accumulator << 5) | alphabet.indexOf(character);
    bits += 5;
    if (bits >= 8) {
      decoded.push((accumulator >>> (bits - 8)) & 0xff);
      bits -= 8;
    }
  }
  return Buffer.from(decoded);
}
