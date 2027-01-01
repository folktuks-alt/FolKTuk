import { createHash } from 'node:crypto';

// Callers must generate backup codes with a cryptographically secure, high-entropy source.
export function hashBackupCode(code: string) {
  const normalizedCode = code.trim().toUpperCase();
  if (!normalizedCode) throw new Error('A backup code is required.');
  return createHash('sha256').update(normalizedCode, 'utf8').digest('hex');
}
