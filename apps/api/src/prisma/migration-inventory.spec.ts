import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const sourceDirectory = dirname(fileURLToPath(import.meta.url));
const apiDirectory = resolve(sourceDirectory, '../..');
const migrationsDirectory = resolve(apiDirectory, 'prisma/migrations');

const expectedMigrations = [
  '20261030173554_init_identity',
  '20261101071528_add_posts',
  '20261101084621_add_comments',
  '20261101085945_add_reactions',
  '20261101092329_add_communities',
  '20261102074100_add_community_metadata',
  '20261102084900_add_notifications',
  '20261102094000_add_profile_banner',
  '20261102101800_add_follows',
  '20261103093000_add_feed_indexes',
  '20261103101500_add_post_reactions',
  '20261103220000_add_community_visibility',
  '20261103220100_add_registration_requirements',
  '20261103223300_complete_registration',
  '20261106125000_add_private_legal_name',
  '20261106211500_add_authentication_sessions',
  '20261108121500_add_email_change_verification',
  '20261111100000_add_account_recovery',
  '20261113152000_account_management_lifecycle',
  '20261114080500_add_component6_security_foundations',
  '20261115043000_add_mfa_rate_limit_progression',
  '20261115140000_repair_component6_security_foundations',
  '20261120130000_add_profile_interests',
  '20261120150000_add_personal_data_export',
  '20261121160000_add_optional_phone_verification',
  '20261121173500_add_profile_represented_identity',
  '20261123043000_add_reviewer_administrator_governance',
  '20261127074100_add_platform_owner_role',
  '20261127110000_add_folk_id_change_tracking',
  '20261211143000_add_auth_session_last_activity',
  '20261213150000_add_mfa_verification_attempts',
  '20261214010000_add_mfa_attempt_reservations',
  '20261214020000_backfill_auth_session_last_activity',
  '20261219000000_add_managed_media_foundation',
] as const;

describe('Prisma migration inventory', () => {
  it('contains exactly the source-controlled migration sequence', () => {
    const inventory = readdirSync(migrationsDirectory, { withFileTypes: true })
      .filter((entry) => entry.isDirectory())
      .map((entry) => entry.name)
      .sort();

    expect(inventory).toEqual([...expectedMigrations]);
    expect(expectedMigrations).toHaveLength(34);
    expect(expectedMigrations.slice(0, 29)).toHaveLength(29);
    expect(expectedMigrations.slice(29)).toEqual([
      '20261211143000_add_auth_session_last_activity',
      '20261213150000_add_mfa_verification_attempts',
      '20261214010000_add_mfa_attempt_reservations',
      '20261214020000_backfill_auth_session_last_activity',
      '20261219000000_add_managed_media_foundation',
    ]);

    for (const migration of expectedMigrations) {
      expect(
        existsSync(resolve(migrationsDirectory, migration, 'migration.sql')),
      ).toBe(true);
    }
  });

  it('pins the missing Folk ID migration to the canonical committed SQL', () => {
    const folkIdBytes = readFileSync(
      resolve(
        migrationsDirectory,
        '20261127110000_add_folk_id_change_tracking/migration.sql',
      ),
    );
    expect(createHash('sha256').update(folkIdBytes).digest('hex')).toBe(
      'c0146d0b3c31899de54c3ea80cb4eba0a1a576adf05a1a7b356f68625c4f3b22',
    );
  });

  it('keeps the Folk ID timestamp migration consistent with Prisma schema', () => {
    const schema = readFileSync(
      resolve(apiDirectory, 'prisma/schema.prisma'),
      'utf8',
    );
    expect(schema).toMatch(
      /folkIdChangedAt\s+DateTime\s+@default\(now\(\)\)/,
    );
  });

  it('contains no duplicate migration timestamps or migration directories', () => {
    const names = readdirSync(migrationsDirectory, { withFileTypes: true })
      .filter((entry) => entry.isDirectory())
      .map((entry) => entry.name);
    const timestamps = names.map((name) => name.slice(0, 14));

    expect(new Set(names).size).toBe(names.length);
    expect(new Set(timestamps).size).toBe(timestamps.length);
  });

  it('preserves the committed historical Component 6 repair migration bytes', () => {
    const repositoryRoot = resolve(apiDirectory, '../..');
    const repairBytes = execFileSync(
      'git',
      [
        'show',
        'HEAD:apps/api/prisma/migrations/20261115140000_repair_component6_security_foundations/migration.sql',
      ],
      { cwd: repositoryRoot },
    );
    expect(createHash('sha256').update(repairBytes).digest('hex')).toBe(
      '4081c428cf7b94d69fd23d3dbbd7fd117959c893395978b2ca99ee7e6a0353e8',
    );
  });

  it('records LF migration SQL line endings as repository policy', () => {
    const gitAttributes = readFileSync(
      resolve(apiDirectory, '../../.gitattributes'),
      'utf8',
    );
    expect(gitAttributes).toContain(
      'apps/api/prisma/migrations/**/*.sql text eol=lf',
    );
  });

  it('defines an isolated workflow_dispatch-only PostgreSQL rehearsal', () => {
    const workflow = readFileSync(
      resolve(apiDirectory, '../../.github/workflows/postgres18-migration-rehearsal.yml'),
      'utf8',
    );
    expect(workflow).toMatch(/workflow_dispatch:/);
    expect(workflow).not.toMatch(/^\s*(?:push|pull_request|schedule):/m);
    expect(
      workflow.match(/^on:\s*\r?\n([\s\S]*?)(?=^permissions:)/m)?.[1].trim(),
    ).toBe('workflow_dispatch:');
    expect(workflow).toContain('runs-on: ubuntu-latest');
    expect(workflow).toContain(
      'image: postgres:18-alpine@sha256:5a7b763f3942d5a6fb42d1d966db8b86de69dfb6ebe7a95670231bc110622a9d',
    );
    expect(workflow).toContain('node-version: 24.22.2');
    expect(workflow).toContain('test "$(npm --version)" = "11.19.1"');
    expect(workflow).toContain('folktuk_rehearsal');
    expect(workflow).toMatch(/permissions:\s*contents:\s*read/);
    expect(workflow).toMatch(/uses: actions\/checkout@[0-9a-f]{40} # v4/);
    expect(workflow).toMatch(/uses: actions\/setup-node@[0-9a-f]{40} # v4/);
    expect(workflow).not.toMatch(/neon|google cloud|staging|production/i);
  });

  it('replays the baseline and pending migrations from the correct source trees', () => {
    const rehearsal = readFileSync(
      resolve(apiDirectory, '../../scripts/postgres18-migration-rehearsal.mjs'),
      'utf8',
    );
    expect(rehearsal).toMatch(/runPrismaDeploy\(\s*baselineDir,/);
    expect(rehearsal).toMatch(/runPrismaDeploy\(\s*canonicalDir,/);
    expect(rehearsal).toMatch(/runPrismaDeploy\(\s*activityDir,/);
    expect(rehearsal).toMatch(/runPrismaDeploy\(\s*mfaDir,/);
    expect(rehearsal).toMatch(/runPrismaDeploy\(\s*completeDir,/);
    expect(rehearsal).toContain('assertBaselineHistory(baselineMigrations)');
    expect(rehearsal).toMatch(
      /assertMigrationHistoryForPhase\(\s*canonicalMigrations,/,
    );
    expect(rehearsal).toContain('const expectedMigrations =');
    expect(rehearsal).toContain('29 canonical + 5 proposed');
    expect(rehearsal).toContain('validateRehearsalDatabaseUrl(');
    expect(rehearsal).toContain(
      'HEAD:apps/api/prisma/migrations/${component6RepairMigration.name}/migration.sql',
    );
    expect(rehearsal).toContain(
      'writeFileSync(destinationSqlPath, getCommittedComponent6RepairBytes())',
    );
  });

  it('asserts Component 6 primary keys and indexes in the rehearsal', () => {
    const rehearsal = readFileSync(
      resolve(apiDirectory, '../../scripts/postgres18-migration-rehearsal.mjs'),
      'utf8',
    );
    for (const expected of [
      'MfaFactor_pkey',
      'MfaBackupCode_pkey',
      'MfaLoginChallenge_pkey',
      'StepUpAssertionUse_pkey',
      'MfaFactor_userId_key',
      'MfaFactor_status_enrollmentExpiresAt_idx',
      'MfaBackupCode_userId_codeHash_key',
      'MfaBackupCode_userId_consumedAt_invalidatedAt_idx',
      'MfaLoginChallenge_challengeHash_key',
      'MfaLoginChallenge_userId_expiresAt_idx',
      'MfaLoginChallenge_expiresAt_consumedAt_idx',
      'StepUpAssertionUse_tokenIdHash_key',
      'StepUpAssertionUse_userId_expiresAt_idx',
      'StepUpAssertionUse_sessionId_expiresAt_idx',
      'StepUpAssertionUse_expiresAt_consumedAt_idx',
    ]) {
      expect(rehearsal).toContain(expected);
    }
    expect(rehearsal).toContain('missingComponent6PrimaryKeys');
    expect(rehearsal).toContain('missingComponent6Indexes');
    expect(rehearsal).toContain('applied_steps_count');
  });

  it('asserts managed-media migration columns, indexes and foreign keys in the rehearsal', () => {
    const rehearsal = readFileSync(
      resolve(apiDirectory, '../../scripts/postgres18-migration-rehearsal.mjs'),
      'utf8',
    );
    for (const expected of [
      'expectedMediaIndexes',
      'expectedMediaForeignKeys',
      'expectedMediaColumns',
      'MediaAsset_ownerId_state_createdAt_idx',
      'MediaAsset_processingEventId_key',
      'MediaAsset_ownerId_fkey',
      'MediaAsset_postId_fkey',
      'Profile_avatarMediaId_key',
      'Profile_avatarMediaId_fkey',
      'missingMediaColumns',
      'missingMediaIndexes',
      'missingMediaForeignKeys',
    ]) {
      expect(rehearsal).toContain(expected);
    }
  });

  it('retains failed workflow evidence and reports non-success outcomes', () => {
    const workflow = readFileSync(
      resolve(apiDirectory, '../../.github/workflows/postgres18-migration-rehearsal.yml'),
      'utf8',
    );
    expect(workflow).toContain('Initialize rehearsal evidence');
    expect(workflow).toContain('focused-api-tests.log');
    expect(workflow).toContain('rehearsal-runner-console.log');
    expect(workflow).toContain('if: always()');
    expect(workflow).toContain('Overall status: FAIL');
    expect(workflow).toContain('retention-days: 14');
    expect(workflow).toMatch(/uses: actions\/upload-artifact@[0-9a-f]{40} # v4/);
    expect(workflow).toContain('persist-credentials: false');
  });

  it('runs the actual MFA reservation integration test only against rehearsal DB', () => {
    const workflow = readFileSync(
      resolve(apiDirectory, '../../.github/workflows/postgres18-migration-rehearsal.yml'),
      'utf8',
    );
    const integrationTest = readFileSync(
      resolve(apiDirectory, 'src/identity/mfa-rate-limiter.integration.spec.ts'),
      'utf8',
    );
    expect(workflow).toContain('REHEARSAL_MFA_INTEGRATION');
    expect(workflow).toContain('mfa-rate-limiter.integration.spec.ts');
    expect(integrationTest).toContain("limiter.reserveAttempt('mfa-totp'");
    expect(integrationTest).toContain('limiter.recordFailure(reservation)');
    expect(integrationTest).toContain('isRehearsalDatabaseUrl(databaseUrl)');
    expect(integrationTest).not.toMatch(/INSERT\s+INTO/i);
  });
});
