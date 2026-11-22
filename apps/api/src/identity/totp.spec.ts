import { describe, expect, it } from '@jest/globals';
import {
  createTotpProvisioningUri,
  findAcceptedTotpCounter,
  generateTotpAtCounter,
  generateTotpSecret,
} from './totp';

describe('TOTP primitives', () => {
  it('matches an RFC 6238 SHA-1 vector', () => {
    expect(generateTotpAtCounter('GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ', 1n, 8))
      .toBe('94287082');
  });

  it('accepts only current or adjacent 30-second counters and rejects replay', () => {
    const secret = 'GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ';
    const currentCounter = 100n;
    const now = new Date(Number(currentCounter) * 30_000);

    expect(findAcceptedTotpCounter(
      secret,
      generateTotpAtCounter(secret, currentCounter - 1n),
      now,
      null,
    )).toBe(currentCounter - 1n);
    expect(findAcceptedTotpCounter(
      secret,
      generateTotpAtCounter(secret, currentCounter + 1n),
      now,
      null,
    )).toBe(currentCounter + 1n);
    expect(findAcceptedTotpCounter(
      secret,
      generateTotpAtCounter(secret, currentCounter),
      now,
      currentCounter,
    )).toBeNull();
    expect(findAcceptedTotpCounter(secret, 'invalid', now, null)).toBeNull();
  });

  it('generates a provisioning URI with the locked TOTP parameters', () => {
    const uri = createTotpProvisioningUri('person@example.com', 'JBSWY3DPEHPK3PXP');
    expect(uri).toContain('otpauth://totp/');
    expect(uri).toContain('issuer=FolkTuk');
    expect(uri).toContain('period=30');
    expect(uri).toContain('digits=6');
  });

  it('generates a high-entropy base32 secret', () => {
    const secret = generateTotpSecret();
    expect(secret).toMatch(/^[A-Z2-7]+$/);
    expect(secret).toHaveLength(32);
  });
});
