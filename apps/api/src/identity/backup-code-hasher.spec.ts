import { hashBackupCode } from './backup-code-hasher';

describe('hashBackupCode', () => {
  it('returns a one-way SHA-256 digest of a normalized code', () => {
    const hash = hashBackupCode('  abcd-1234  ');

    expect(hash).toMatch(/^[a-f0-9]{64}$/);
    expect(hashBackupCode('ABCD-1234')).toBe(hash);
    expect(hash).not.toContain('ABCD-1234');
  });

  it('rejects an empty code', () => {
    expect(() => hashBackupCode('   ')).toThrow('A backup code is required.');
  });
});
