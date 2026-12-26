import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { resolve } from 'node:path';
import {
  sha256,
  validateRehearsalDatabaseUrl,
} from './postgres18-rehearsal-utils.mjs';

const root = resolve(import.meta.dirname, '..');

test('accepts only the dedicated local rehearsal database', () => {
  assert.equal(
    validateRehearsalDatabaseUrl(
      'postgresql://folktuk_rehearsal:placeholder@127.0.0.1:5432/folktuk_rehearsal',
    ),
    'postgresql://folktuk_rehearsal:placeholder@127.0.0.1:5432/folktuk_rehearsal',
  );
  for (const url of [
    'postgresql://user:pass@remote.example:5432/folktuk_rehearsal',
    'postgresql://user:pass@ep-test.neon.tech:5432/folktuk_rehearsal',
    'postgresql://user:pass@127.0.0.1:5432/other',
    'postgresql://other:pass@127.0.0.1:5432/folktuk_rehearsal',
    'postgresql://folktuk_rehearsal:pass@127.0.0.1:5432/folktuk_rehearsal?host=remote.example',
    'https://127.0.0.1/folktuk_rehearsal',
  ]) {
    assert.throws(() => validateRehearsalDatabaseUrl(url));
  }
});

test('reports SHA-256 values of migration bytes as 64 hexadecimal characters', () => {
  const migrations = resolve(root, 'apps/api/prisma/migrations');
  const bytes = readFileSync(
    resolve(
      migrations,
      '20261102094000_add_profile_banner/migration.sql',
    ),
  );
  const digest = sha256(bytes);
  assert.match(digest, /^[a-f0-9]{64}$/);
  assert.equal(digest, sha256(Buffer.from(bytes)));
});

test('matches the corrected profile-banner historical checksum to its raw bytes', () => {
  const migration = '20261102094000_add_profile_banner';
  const bytes = readFileSync(
    resolve(
      root,
      'apps/api/prisma/migrations',
      migration,
      'migration.sql',
    ),
  );
  const source = readFileSync(
    resolve(root, 'scripts/postgres18-migration-rehearsal.mjs'),
    'utf8',
  );
  const historyBlock = source.match(
    /const neonHistoricalChecksums = \{([\s\S]*?)\n\};/,
  );
  assert.ok(historyBlock);
  const checksums = [...historyBlock[1].matchAll(/'([^']+)':\s*'([a-f0-9]+)'/g)];
  assert.equal(checksums.length, 10);
  assert.ok(checksums.every(([, , checksum]) => /^[a-f0-9]{64}$/.test(checksum)));
  const banner = checksums.find(([, name]) => name === migration);
  assert.ok(banner);
  const lfBytes = Buffer.from(
    bytes.toString('utf8').replace(/\r\n/g, '\n'),
  );
  assert.ok(
    [sha256(bytes), sha256(lfBytes)].includes(banner[2]),
  );
});

test('matches every recorded historical checksum to raw or LF-normalized SQL', () => {
  const migrations = resolve(root, 'apps/api/prisma/migrations');
  const source = readFileSync(
    resolve(root, 'scripts/postgres18-migration-rehearsal.mjs'),
    'utf8',
  );
  const historyBlock = source.match(
    /const neonHistoricalChecksums = \{([\s\S]*?)\n\};/,
  );
  assert.ok(historyBlock);
  const checksums = [
    ...historyBlock[1].matchAll(/'([^']+)':\s*'([a-f0-9]+)'/g),
  ];
  assert.equal(checksums.length, 10);

  for (const [, migration, expected] of checksums) {
    const bytes = readFileSync(
      resolve(migrations, migration, 'migration.sql'),
    );
    const lfBytes = Buffer.from(
      bytes.toString('utf8').replace(/\r\n/g, '\n'),
    );
    assert.ok(
      [sha256(bytes), sha256(lfBytes)].includes(expected),
      `Historical checksum mismatch for ${migration}`,
    );
  }
});
