import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const sourceDirectory = dirname(fileURLToPath(import.meta.url));
const migrationPath = resolve(
  sourceDirectory,
  '../../prisma/migrations/20261213150000_add_mfa_verification_attempts/migration.sql',
);
const migrationSql = readFileSync(migrationPath, 'utf8');
const reservationMigrationSql = readFileSync(
  resolve(
    sourceDirectory,
    '../../prisma/migrations/20261214010000_add_mfa_attempt_reservations/migration.sql',
  ),
  'utf8',
);
const sessionActivityMigrationSql = readFileSync(
  resolve(
    sourceDirectory,
    '../../prisma/migrations/20261211143000_add_auth_session_last_activity/migration.sql',
  ),
  'utf8',
);
const sessionActivityForwardMigrationSql = readFileSync(
  resolve(
    sourceDirectory,
    '../../prisma/migrations/20261214020000_backfill_auth_session_last_activity/migration.sql',
  ),
  'utf8',
);
const schema = readFileSync(
  resolve(sourceDirectory, '../../prisma/schema.prisma'),
  'utf8',
);
const rehearsal = readFileSync(
  resolve(sourceDirectory, '../../../../scripts/postgres18-migration-rehearsal.mjs'),
  'utf8',
);

describe('Prisma migration consistency', () => {
  it('creates only the additive event table and indexes atomically', () => {
    expect(migrationSql).toMatch(
      /^\s*BEGIN;\s*CREATE TABLE "MfaVerificationAttempt"/,
    );
    expect(migrationSql).toMatch(/\bCOMMIT;\s*$/);
    expect(migrationSql.match(/\bCREATE TABLE\b/g)).toHaveLength(1);
    expect(migrationSql.match(/\bCREATE INDEX\b/g)).toHaveLength(2);
    expect(migrationSql).not.toMatch(/\b(?:ALTER|DROP|TRUNCATE|UPDATE|DELETE)\b/i);
  });

  it('matches the Prisma event model columns and lookup indexes', () => {
    const model = schema.match(
      /model MfaVerificationAttempt \{([\s\S]*?)\n\}/,
    )?.[1];
    if (!model) throw new Error('Expected the Prisma MFA attempt model.');
    expect(migrationSql).toContain('"id" TEXT NOT NULL');
    expect(migrationSql).toContain('"operation" VARCHAR(32) NOT NULL');
    expect(migrationSql).toContain('"keyHash" VARCHAR(64) NOT NULL');
    expect(migrationSql).toContain(
      '"createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP',
    );
    expect(migrationSql).toContain(
      'ON "MfaVerificationAttempt"("operation", "keyHash", "createdAt")',
    );
    expect(migrationSql).toContain(
      'ON "MfaVerificationAttempt"("createdAt")',
    );
    expect(model).toMatch(/^\s*id\s+String\s+@id\s+@default\(cuid\(\)\)/m);
    expect(model).toMatch(/^\s*operation\s+String\s+@db\.VarChar\(32\)/m);
    expect(model).toMatch(/^\s*keyHash\s+String\s+@db\.VarChar\(64\)/m);
    expect(model).toMatch(/^\s*createdAt\s+DateTime\s+@default\(now\(\)\)/m);
    expect(model).toMatch(
      /@@index\(\[operation, keyHash, createdAt\]\)/,
    );
    expect(model).toMatch(/@@index\(\[createdAt\]\)/);
    expect(model).not.toMatch(/@unique|@relation/);
  });

  it('adds reservation outcomes and success boundaries without rewriting factors', () => {
    expect(reservationMigrationSql).toMatch(
      /^\s*BEGIN;\s*CREATE TYPE "MfaVerificationAttemptStatus"/,
    );
    expect(reservationMigrationSql).toMatch(/\bCOMMIT;\s*$/);
    expect(reservationMigrationSql).toContain(
      'ADD COLUMN "status" "MfaVerificationAttemptStatus" NOT NULL DEFAULT \'FAILED\'',
    );
    expect(reservationMigrationSql).toContain(
      'SET "completedAt" = "createdAt"',
    );
    expect(reservationMigrationSql).toContain(
      'ALTER COLUMN "status" SET DEFAULT \'PENDING\'',
    );
    expect(reservationMigrationSql).toContain(
      'ADD COLUMN "lastSuccessAt" TIMESTAMP(3)',
    );
    expect(reservationMigrationSql).toContain(
      '"MfaVerificationAttempt_scope_status_completed_idx"',
    );
    expect(reservationMigrationSql).toContain(
      '"MfaVerificationAttempt_scope_status_reservation_idx"',
    );
    expect(reservationMigrationSql).not.toMatch(
      /\b(?:DROP|TRUNCATE|DELETE)\b/i,
    );
    expect(schema).toMatch(
      /status\s+MfaVerificationAttemptStatus\s+@default\(PENDING\)/,
    );
    expect(schema).toMatch(/completedAt\s+DateTime\?/);
    expect(schema).toMatch(/reservationExpiresAt\s+DateTime\?/);
    expect(schema).toMatch(/lastSuccessAt\s+DateTime\?/);
  });

  it('preserves the original session-activity migration content', () => {
    expect(sessionActivityMigrationSql.replace(/\r\n/g, '\n')).toBe(
      'ALTER TABLE "AuthSession"\n' +
        'ADD COLUMN "lastActivityAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP;\n',
    );
  });

  it('preserves the proposed session-activity SQL for explicit rehearsal', () => {
    expect(sessionActivityForwardMigrationSql).toMatch(
      /^\s*BEGIN;\s*UPDATE "AuthSession"\s+SET "lastActivityAt" = "lastRefreshedAt";\s*COMMIT;\s*$/,
    );
    expect(sessionActivityForwardMigrationSql).not.toMatch(/\bWHERE\b/i);
    expect(sessionActivityForwardMigrationSql).not.toContain(
      'IS DISTINCT FROM',
    );
    expect(sessionActivityForwardMigrationSql).not.toMatch(
      /"(?:idleExpiresAt|absoluteExpiresAt|revokedAt)"/,
    );
    expect(schema).toMatch(
      /lastActivityAt\s+DateTime\s+@default\(now\(\)\)/,
    );
    expect(schema).toMatch(
      /lastRefreshedAt\s+DateTime\s+@default\(now\(\)\)/,
    );
  });

  it('tests existing old and recent sessions across the default and backfill migrations', () => {
    const seedIndex = rehearsal.indexOf(
      'const sessionActivityFixtures = await seedSessionActivityFixtures();',
    );
    const columnMigrationIndex = rehearsal.indexOf(
      "const activityLog = runPrismaDeploy(",
    );
    const defaultObservationIndex = rehearsal.indexOf(
      'await readSessionActivityDefaultObservation();',
    );
    const backfillMigrationIndex = rehearsal.indexOf(
      "const backfillLog = runPrismaDeploy(",
    );

    expect(seedIndex).toBeGreaterThanOrEqual(0);
    expect(columnMigrationIndex).toBeGreaterThan(seedIndex);
    expect(defaultObservationIndex).toBeGreaterThan(columnMigrationIndex);
    expect(backfillMigrationIndex).toBeGreaterThan(defaultObservationIndex);
    expect(rehearsal).toContain(
      'const rows = await readSessionState(client, false);',
    );
    expect(rehearsal).toContain(
      'const sessionRows = await readSessionState(client, true);',
    );
    expect(rehearsal).toContain("CURRENT_TIMESTAMP - INTERVAL '180 days'");
    expect(rehearsal).toContain("CURRENT_TIMESTAMP - INTERVAL '1 hour'");
    expect(rehearsal).toContain('rehearsal-session-absolute-expired');
    expect(rehearsal).toContain('rehearsal-session-revoked');
    expect(rehearsal).toContain('default_near_migration_time');
    expect(rehearsal).toContain('activity_matches_last_refresh');
    expect(rehearsal).toContain('existingActivityAgeAdvancedByDefault');
    expect(rehearsal).toContain('idleExpiresAt');
    expect(rehearsal).toContain('absoluteExpiresAt');
    expect(rehearsal).toContain('revokedAt');
    expect(rehearsal).toContain('eligibleForContinuedUse');
    expect(rehearsal).toContain('sessionEligibilityStatePreserved');
    expect(rehearsal).toContain(
      'previouslyIneligibleSessionsRemainIneligible',
    );
    expect(rehearsal).toMatch(
      /results\.sessionActivityResult\s*=\s*defaultWasObserved\s*&&\s*existingRowsBackfilled\s*&&[\s\S]*previouslyIneligibleSessionsRemainIneligible/,
    );
    expect(rehearsal).toMatch(
      /results\.overallResult\s*=[\s\S]*?results\.sessionActivityResult;/,
    );
  });
});
