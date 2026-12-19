import { createHmac } from 'node:crypto';
import {
  buildTotpProvisioningUri,
  encodeTotpSecret,
  findMatchingTotpCounter,
  getTotpCounter,
} from './mfa-totp';

const secret = encodeTotpSecret(Buffer.alloc(20, 7));

function codeAt(counter: bigint): string {
  const counterBytes = Buffer.alloc(8);
  counterBytes.writeBigUInt64BE(counter);
  const digest = createHmac('sha1', Buffer.alloc(20, 7))
    .update(counterBytes)
    .digest();
  const offset = digest[digest.length - 1] & 15;
  const binary =
    (((digest[offset] & 127) << 24) |
      ((digest[offset + 1] & 255) << 16) |
      ((digest[offset + 2] & 255) << 8) |
      (digest[offset + 3] & 255)) >>>
    0;
  return String(binary % 1_000_000).padStart(6, '0');
}

describe('RFC 6238 TOTP', () => {
  it('uses UTC 30-second counters and accepts the current or adjacent step', () => {
    const currentTime = new Date(1_700_000_000_000);
    const counter = getTotpCounter(currentTime);

    expect(
      findMatchingTotpCounter(secret, codeAt(counter), currentTime),
    ).toBe(counter);
    expect(
      findMatchingTotpCounter(secret, codeAt(counter - 1n), currentTime),
    ).toBe(counter - 1n);
    expect(
      findMatchingTotpCounter(secret, codeAt(counter + 1n), currentTime),
    ).toBe(counter + 1n);
    expect(
      findMatchingTotpCounter(secret, codeAt(counter + 2n), currentTime),
    ).toBeUndefined();
  });

  it('rejects malformed or non-six-digit codes', () => {
    const now = new Date(1_700_000_000_000);
    expect(findMatchingTotpCounter(secret, '12345', now)).toBeUndefined();
    expect(findMatchingTotpCounter(secret, 'abcdef', now)).toBeUndefined();
    expect(findMatchingTotpCounter('invalid', '123456', now)).toBeUndefined();
  });

  it('builds a provisioning URI with the documented RFC defaults', () => {
    const uri = new URL(buildTotpProvisioningUri(secret, 'user@example.test', 'FolkTuk'));

    expect(uri.protocol).toBe('otpauth:');
    expect(uri.hostname).toBe('totp');
    expect(uri.searchParams.get('secret')).toBe(secret);
    expect(uri.searchParams.get('issuer')).toBe('FolkTuk');
    expect(uri.searchParams.get('algorithm')).toBe('SHA1');
    expect(uri.searchParams.get('digits')).toBe('6');
    expect(uri.searchParams.get('period')).toBe('30');
  });
});
