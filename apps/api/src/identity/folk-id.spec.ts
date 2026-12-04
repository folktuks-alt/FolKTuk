import { describe, expect, it } from '@jest/globals';
import {
  createFolkIdCandidate,
  isValidFolkId,
  normalizeFolkId,
  normalizeNameForFolkId,
} from './folk-id';

describe('Folk ID normalization', () => {
  it('normalizes first and last names into the approved dotted format', () => {
    const firstName = normalizeNameForFolkId('  Dáv id  ');
    const lastName = normalizeNameForFolkId("O'Kafór");

    expect(createFolkIdCandidate(firstName, lastName)).toBe('f@david.okafor');
  });

  it('removes unsupported characters and leaves an empty result for unsupported-only names', () => {
    expect(normalizeNameForFolkId('Jean Luc')).toBe('jeanluc');
    expect(normalizeNameForFolkId('李')).toBe('');
    expect(createFolkIdCandidate('', 'okafor')).toBeNull();
  });

  it('adds deterministic numeric collision suffixes within the existing length bound', () => {
    expect(createFolkIdCandidate('david', 'okafor', 1)).toBe('f@david.okafor');
    expect(createFolkIdCandidate('david', 'okafor', 2)).toBe('f@david.okafor.2');

    const candidate = createFolkIdCandidate('a'.repeat(40), 'b'.repeat(40), 12);
    expect(candidate).not.toBeNull();
    expect(candidate!.slice(2).length).toBeLessThanOrEqual(30);
    expect(candidate).toMatch(/^f@[a-z0-9]+\.([a-z0-9]+)\.12$/);
  });

  it('normalizes editable IDs and validates prefix, separators, characters, and length', () => {
    expect(normalizeFolkId('  F@David.Okafor  ')).toBe('f@david.okafor');
    expect(isValidFolkId('f@david.okafor')).toBe(true);
    expect(isValidFolkId('f@ab')).toBe(false);
    expect(isValidFolkId('david.okafor')).toBe(false);
    expect(isValidFolkId('f@david..okafor')).toBe(false);
    expect(isValidFolkId(`f@${'a'.repeat(31)}`)).toBe(false);
    expect(isValidFolkId('f@david+okafor')).toBe(false);
  });
});
