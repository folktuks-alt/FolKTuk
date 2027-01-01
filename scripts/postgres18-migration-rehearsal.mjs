import {
  appendFileSync,
  copyFileSync,
  mkdirSync,
  readFileSync,
  readdirSync,
  statSync,
  writeFileSync,
} from 'node:fs';
import { resolve, join } from 'node:path';
import { spawnSync } from 'node:child_process';
import pg from 'pg';
import {
  sha256,
  validateRehearsalDatabaseUrl,
} from './postgres18-rehearsal-utils.mjs';

const { Client } = pg;
const repositoryRoot = resolve(process.cwd());
const migrationRoot = resolve(repositoryRoot, 'apps/api/prisma/migrations');
const schemaPath = resolve(repositoryRoot, 'apps/api/prisma/schema.prisma');
const artifactRoot = resolve(
  process.env.REHEARSAL_ARTIFACT_DIR ??
    resolve(repositoryRoot, 'rehearsal-artifacts'),
);
const databaseUrl = validateRehearsalDatabaseUrl(
  process.env.REHEARSAL_DATABASE_URL ??
    'postgresql://folktuk_rehearsal:folktuk_rehearsal@127.0.0.1:5432/folktuk_rehearsal',
);

const canonicalMigrations = [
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
];

const proposedMigrations = [
  '20261211143000_add_auth_session_last_activity',
  '20261213150000_add_mfa_verification_attempts',
  '20261214010000_add_mfa_attempt_reservations',
  '20261214020000_backfill_auth_session_last_activity',
  '20261219000000_add_managed_media_foundation',
];

const expectedMigrations = [...canonicalMigrations, ...proposedMigrations];
const baselineMigrations = canonicalMigrations.slice(0, 10);

const neonHistoricalChecksums = {
  '20261030173554_init_identity':
    '1425f58f1bfcf85c73ff8cbed91e79da11c9fd942f86e75dede1783334129f6c',
  '20261101071528_add_posts':
    'bbeedff72d7f2e9972b5dd1755a214e7d97eb12edee20ff379bf20ad17f7b2dd',
  '20261101084621_add_comments':
    '9a84d565856bff3fa5c27580ef694392e15b3ee9d900b644dac72903bef207c3',
  '20261101085945_add_reactions':
    '6fd1133eeead8d435f3aee3e6ec4df329259da01fc40533e7c1fbae5e6a7ecf2',
  '20261101092329_add_communities':
    '6fe8f03f5c022721d9b7215717e249cad612657589c3cf9e8ec5171f21476836',
  '20261102074100_add_community_metadata':
    'c83a43d051c41ad45dcb7414f07ab2aec3961394c7bd87d7442bccb71f6810da',
  '20261102084900_add_notifications':
    '2695b8860a1ca263fdc0340ffa3077ba548013c5754cf28e61000d1233457a26',
  '20261102094000_add_profile_banner':
    'cf75837262caf36cb1408f749169d3d3731052551651093b98dca58c54b2d0aa',
  '20261102101800_add_follows':
    '8dff164bdcd5cdc413e8995f0e44b82f317ce1753c1e8016d912e550ce05da7e',
  '20261103093000_add_feed_indexes':
    'b9825326645f0bcfff37a3533b4f4edac3881d53cbf71ac69be5661032a0342a',
};

const canonicalMigrationChecksums = {
  '20261127110000_add_folk_id_change_tracking':
    'c0146d0b3c31899de54c3ea80cb4eba0a1a576adf05a1a7b356f68625c4f3b22',
};

const component6RepairMigration = {
  name: '20261115140000_repair_component6_security_foundations',
  committedSha256:
    '4081c428cf7b94d69fd23d3dbbd7fd117959c893395978b2ca99ee7e6a0353e8',
};
let committedComponent6RepairBytes;

const expectedComponent6PrimaryKeys = [
  { tableName: 'MfaFactor', constraintName: 'MfaFactor_pkey' },
  { tableName: 'MfaBackupCode', constraintName: 'MfaBackupCode_pkey' },
  { tableName: 'MfaLoginChallenge', constraintName: 'MfaLoginChallenge_pkey' },
  { tableName: 'StepUpAssertionUse', constraintName: 'StepUpAssertionUse_pkey' },
];

const expectedComponent6Indexes = [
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
];

const expectedMediaIndexes = [
  'MediaAsset_ownerId_state_createdAt_idx',
  'MediaAsset_category_state_idx',
  'MediaAsset_profileId_idx',
  'MediaAsset_postId_idx',
  'MediaAsset_communityId_idx',
  'MediaAsset_deletionScheduledAt_idx',
  'MediaAsset_uploadExpiresAt_idx',
  'MediaAsset_processingEventId_key',
  'MediaAsset_lastProcessingAt_idx',
  'Profile_avatarMediaId_key',
  'Profile_bannerMediaId_key',
];

const expectedMediaForeignKeys = [
  'MediaAsset_ownerId_fkey',
  'MediaAsset_profileId_fkey',
  'MediaAsset_postId_fkey',
  'MediaAsset_communityId_fkey',
  'Profile_avatarMediaId_fkey',
  'Profile_bannerMediaId_fkey',
];

const expectedMediaColumns = [
  'MediaAsset.id',
  'MediaAsset.category',
  'MediaAsset.ownerId',
  'MediaAsset.profileId',
  'MediaAsset.postId',
  'MediaAsset.communityId',
  'MediaAsset.objectKey',
  'MediaAsset.state',
  'MediaAsset.scanStatus',
  'MediaAsset.processingEventId',
  'Profile.avatarMediaId',
  'Profile.bannerMediaId',
];

const sessionActivityFixtureIds = [
  'rehearsal-session-stale',
  'rehearsal-session-recent',
  'rehearsal-session-absolute-expired',
  'rehearsal-session-revoked',
];

const expectedCheckConstraints = [
  'AuthSession_expiry_ordering_check',
  'AuthSession_revoked_reason_check',
  'AuthRefreshToken_expiry_check',
  'AuthRefreshToken_rotation_retry_state_check',
  'AuthRefreshToken_successor_encryption_fields_check',
  'EmailChangeRequest_expiry_check',
  'EmailChangeRequest_pending_email_check',
  'EmailChangeRequest_completion_check',
  'EmailChangeRequest_cancellation_check',
  'EmailVerificationToken_purpose_fields_check',
  'AccountRecoveryCase_proposed_email_cipher_check',
  'AccountRecoveryCase_contact_email_cipher_check',
  'RecoveryToken_owner_check',
  'AccountRecoveryEvidence_review_note_cipher_check',
];

mkdirSync(artifactRoot, { recursive: true });

function parseSchema() {
  const schema = readFileSync(schemaPath, 'utf8');
  const tables = [...schema.matchAll(/^model\s+(\w+)\s*\{/gm)].map(
    ([, name]) => name,
  );
  const enums = [...schema.matchAll(/^enum\s+(\w+)\s*\{([^}]+)\}/gm)].map(
    ([, name, body]) => ({
      name,
      labels: body
        .split(/\r?\n/)
        .map((line) => line.replace(/\/\/.*$/, '').trim())
        .filter((line) => /^\w+$/.test(line)),
    }),
  );
  return { tables, enums };
}

function migrationDirectories() {
  return readdirSync(migrationRoot, { withFileTypes: true })
    .filter((entry) => entry.isDirectory())
    .map((entry) => entry.name)
    .sort();
}

function getCommittedComponent6RepairBytes() {
  if (committedComponent6RepairBytes) {
    return committedComponent6RepairBytes;
  }
  const result = spawnSync(
    'git',
    [
      'show',
      `HEAD:apps/api/prisma/migrations/${component6RepairMigration.name}/migration.sql`,
    ],
    { cwd: repositoryRoot, encoding: null },
  );
  if (result.error || result.status !== 0 || !Buffer.isBuffer(result.stdout)) {
    const details =
      result.error?.message ||
      result.stderr?.toString('utf8').trim() ||
      `git show exited with status ${result.status}`;
    throw new Error(
      `Unable to read the committed Component 6 migration from Git HEAD: ${details}`,
    );
  }
  committedComponent6RepairBytes = result.stdout;
  return committedComponent6RepairBytes;
}

function verifyInventory() {
  if (canonicalMigrations.length !== 29 || proposedMigrations.length !== 5) {
    throw new Error(
      `Invalid rehearsal migration manifest: expected 29 canonical + 5 proposed migrations, found ${canonicalMigrations.length} + ${proposedMigrations.length}.`,
    );
  }
  const names = migrationDirectories();
  const missing = expectedMigrations.filter((name) => !names.includes(name));
  const unexpected = names.filter((name) => !expectedMigrations.includes(name));
  const orderedCorrectly =
    names.length === expectedMigrations.length &&
    names.every((name, index) => name === expectedMigrations[index]);
  if (!orderedCorrectly) {
    throw new Error(
      `Expected the ordered 34-migration sequence (29 canonical + 5 proposed). Missing: ${missing.join(', ') || 'none'}. Unexpected: ${unexpected.join(', ') || 'none'}.`,
    );
  }
  for (const name of names) {
    const sqlPath = join(migrationRoot, name, 'migration.sql');
    if (!statSync(sqlPath).isFile()) {
      throw new Error(`Missing migration.sql: ${name}`);
    }
  }
  return names;
}

function copyMigrationSet(names, destination) {
  mkdirSync(destination, { recursive: true });
  copyFileSync(
    join(migrationRoot, 'migration_lock.toml'),
    join(destination, 'migration_lock.toml'),
  );
  for (const name of names) {
    const sourceDirectory = join(migrationRoot, name);
    const destinationDirectory = join(destination, name);
    mkdirSync(destinationDirectory, { recursive: true });
    const destinationSqlPath = join(destinationDirectory, 'migration.sql');
    if (name === component6RepairMigration.name) {
      writeFileSync(destinationSqlPath, getCommittedComponent6RepairBytes());
    } else {
      copyFileSync(
        join(sourceDirectory, 'migration.sql'),
        destinationSqlPath,
      );
    }
  }
}

function runPrismaDeploy(migrationsPath, phase) {
  const npxCommand = process.platform === 'win32' ? 'npx.cmd' : 'npx';
  const result = spawnSync(
    npxCommand,
    [
      'prisma',
      'migrate',
      'deploy',
      '--config',
      'scripts/prisma-rehearsal.config.ts',
    ],
    {
      cwd: repositoryRoot,
      env: {
        ...process.env,
        REHEARSAL_DATABASE_URL: databaseUrl,
        REHEARSAL_MIGRATIONS_PATH: migrationsPath,
      },
      encoding: 'utf8',
    },
  );
  const processError = result.error ? `\n${result.error.message}` : '';
  const log = `${result.stdout ?? ''}${result.stderr ?? ''}${processError}`.replace(
    /postgres(?:ql):\/\/[^@\s]+@[^\s]+/gi,
    '[connection-credentials-redacted]',
  );
  appendFileSync(
    join(artifactRoot, 'migration-deploy.log'),
    `\n=== ${phase} ===\n${log}\n`,
  );
  if (result.status !== 0) {
    throw new Error(
      `Prisma migration deploy failed during ${phase}. Relevant log:\n${log.slice(-12000)}`,
    );
  }
  return log;
}

function runPrismaSchemaDiff() {
  const npxCommand = process.platform === 'win32' ? 'npx.cmd' : 'npx';
  const result = spawnSync(
    npxCommand,
    [
      'prisma',
      'migrate',
      'diff',
      '--from-config-datasource',
      '--to-schema',
      schemaPath,
      '--script',
      '--exit-code',
      '--config',
      'scripts/prisma-rehearsal.config.ts',
    ],
    {
      cwd: repositoryRoot,
      env: { ...process.env, REHEARSAL_DATABASE_URL: databaseUrl },
      encoding: 'utf8',
    },
  );
  const log = `${result.stdout ?? ''}${result.stderr ?? ''}`.replace(
    /postgres(?:ql):\/\/[^@\s]+@[^\s]+/gi,
    '[connection-credentials-redacted]',
  );
  writeFileSync(join(artifactRoot, 'schema-diff.log'), log);
  return {
    exitCode: result.status,
    processError: result.error?.message ?? null,
    log,
  };
}

async function readMigrationHistory(client) {
  const rows = await client.query(`
    SELECT migration_name, checksum, started_at, finished_at, rolled_back_at,
           applied_steps_count
    FROM "_prisma_migrations"
    ORDER BY started_at, migration_name
  `);
  return rows.rows;
}

function assertMigrationHistory(rows, expectedNames, phase) {
  const expected = expectedNames.map((migrationName) => {
    const bytes = readFileSync(
      join(migrationRoot, migrationName, 'migration.sql'),
    );
    return { migrationName, checksum: sha256(bytes) };
  });
  const actual = rows.map(
    ({
      migration_name,
      checksum,
      started_at,
      finished_at,
      rolled_back_at,
      applied_steps_count,
    }) => ({
      migrationName: migration_name,
      checksum,
      startedAt: started_at,
      finishedAt: finished_at,
      rolledBackAt: rolled_back_at,
      appliedStepsCount: applied_steps_count,
    }),
  );
  const failures = actual.filter(
    ({ startedAt, finishedAt, rolledBackAt }) =>
      !startedAt || !finishedAt || rolledBackAt,
  );
  const mismatches = [];
  if (actual.length !== expected.length) {
    mismatches.push(
      `expected ${expected.length} ledger rows, found ${actual.length}`,
    );
  }
  for (let index = 0; index < Math.max(actual.length, expected.length); index += 1) {
    const found = actual[index];
    const wanted = expected[index];
    if (
      found &&
      wanted &&
      (found.migrationName !== wanted.migrationName ||
        found.checksum !== wanted.checksum)
    ) {
      mismatches.push(
        `row ${index + 1}: expected ${wanted.migrationName} (${wanted.checksum}), found ${found.migrationName} (${found.checksum})`,
      );
    }
  }
  if (failures.length > 0) {
    mismatches.push(
      `failed, incomplete, or rolled-back rows: ${failures.map(({ migrationName, startedAt, finishedAt, rolledBackAt, appliedStepsCount }) => `${migrationName} (started=${Boolean(startedAt)}, finished=${Boolean(finishedAt)}, rolledBack=${Boolean(rolledBackAt)}, appliedSteps=${appliedStepsCount})`).join(', ')}`,
    );
  }
  if (mismatches.length > 0) {
    throw new Error(
      `${phase} migration ledger mismatch: ${mismatches.join('; ')}`,
    );
  }
  return actual;
}

async function assertMigrationHistoryForPhase(expectedNames, phase) {
  const client = new Client({ connectionString: databaseUrl });
  await client.connect();
  try {
    const rows = await readMigrationHistory(client);
    return assertMigrationHistory(rows, expectedNames, phase);
  } finally {
    await client.end();
  }
}

async function assertBaselineHistory(expectedNames) {
  return assertMigrationHistoryForPhase(expectedNames, 'Baseline');
}

async function seedBaseline() {
  const client = new Client({ connectionString: databaseUrl });
  await client.connect();
  try {
    await client.query('BEGIN');

    const users = [
      ['rehearsal-user-test-1', 'test-one@example.invalid', 'Test Account One'],
      ['rehearsal-user-test-2', 'test-two@example.invalid', 'Test Account Two'],
      ['rehearsal-user-owner', 'owner@example.invalid', 'Provisionally Owner Account'],
    ];
    for (const [id, email, label] of users) {
      await client.query(
        `INSERT INTO "User"
          ("id", "email", "status", "createdAt", "updatedAt")
         VALUES (
          $1, $2, 'ACTIVE',
          CURRENT_TIMESTAMP - INTERVAL '220 days',
          CURRENT_TIMESTAMP - INTERVAL '220 days'
         )`,
        [id, email],
      );
      await client.query(
        `INSERT INTO "Profile"
          ("id", "userId", "username", "displayName", "bio", "visibility", "createdAt", "updatedAt")
          VALUES (
           $1, $2, $3, $4, 'Synthetic rehearsal profile', 'PUBLIC',
           CURRENT_TIMESTAMP - INTERVAL '220 days',
           CURRENT_TIMESTAMP - INTERVAL '220 days'
          )`,
        [
          `rehearsal-profile-${id}`,
          id,
          `${label.toLowerCase().replaceAll(' ', '-')}`,
          label,
        ],
      );
    }

    await client.query(
      `INSERT INTO "Community"
        ("id", "name", "slug", "description", "topics", "rules", "creatorId", "createdAt", "updatedAt")
       VALUES (
        'rehearsal-community-test',
        'Synthetic Test Community',
        'synthetic-test-community',
        'Disposable PostgreSQL rehearsal community',
        ARRAY[]::TEXT[],
        ARRAY[]::TEXT[],
        'rehearsal-user-test-1',
        CURRENT_TIMESTAMP,
        CURRENT_TIMESTAMP
       )`,
    );
    await client.query(
      `INSERT INTO "CommunityMember"
        ("id", "userId", "communityId", "role", "createdAt")
       VALUES (
        'rehearsal-membership-test',
        'rehearsal-user-test-1',
        'rehearsal-community-test',
        'MEMBER',
        CURRENT_TIMESTAMP
       )`,
    );

    for (let index = 1; index <= 4; index += 1) {
      const author =
        index <= 2
          ? 'rehearsal-user-test-1'
          : index === 3
            ? 'rehearsal-user-test-2'
            : 'rehearsal-user-owner';
      await client.query(
        `INSERT INTO "Post"
          ("id", "title", "content", "authorId", "communityId", "published", "createdAt", "updatedAt")
         VALUES ($1, $2, 'Synthetic rehearsal post', $3, 'rehearsal-community-test', $4, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP)`,
        [
          `rehearsal-post-${index}`,
          `Synthetic Rehearsal Post ${index}`,
          author,
          index <= 3,
        ],
      );
    }

    for (let index = 1; index <= 3; index += 1) {
      await client.query(
        `INSERT INTO "Comment"
          ("id", "content", "postId", "authorId", "createdAt", "updatedAt")
         VALUES ($1, 'Synthetic rehearsal comment', $2, $3, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP)`,
        [
          `rehearsal-comment-${index}`,
          `rehearsal-post-${index}`,
          index === 1
            ? 'rehearsal-user-test-2'
            : index === 2
              ? 'rehearsal-user-owner'
              : 'rehearsal-user-test-1',
        ],
      );
    }

    await client.query('COMMIT');
  } catch (error) {
    await client.query('ROLLBACK').catch(() => undefined);
    throw error;
  } finally {
    await client.end();
  }
}

async function readSessionState(client, includeActivity) {
  const activityColumns = includeActivity
    ? `,
           s."lastActivityAt",
           s."lastActivityAt" > s."lastRefreshedAt"
             AS activity_newer_than_last_refresh,
           s."lastActivityAt" = s."lastRefreshedAt"
             AS activity_matches_last_refresh,
           s."lastActivityAt" >= CURRENT_TIMESTAMP - INTERVAL '30 minutes'
             AND s."lastActivityAt" <= CURRENT_TIMESTAMP + INTERVAL '1 minute'
             AS default_near_migration_time`
    : '';
  const rows = await client.query(
    `
      SELECT s.id, s."userId", s."createdAt", s."lastRefreshedAt",
             s."idleExpiresAt", s."absoluteExpiresAt", s."revokedAt",
             s."revokedReason", u."status" AS "userStatus",
             (
               s."userId" = u.id
               AND s."revokedAt" IS NULL
               AND s."idleExpiresAt" > CURRENT_TIMESTAMP
               AND s."absoluteExpiresAt" > CURRENT_TIMESTAMP
               AND u."status" = 'ACTIVE'
             ) AS "eligibleForContinuedUse"${activityColumns}
      FROM "AuthSession" s
      JOIN "User" u ON u.id = s."userId"
      WHERE s.id = ANY($1::text[])
      ORDER BY s.id
    `,
    [sessionActivityFixtureIds],
  );
  return rows.rows;
}

async function seedSessionActivityFixtures() {
  const client = new Client({ connectionString: databaseUrl });
  await client.connect();
  try {
    await client.query('BEGIN');
    await client.query(`
      INSERT INTO "AuthSession"
        ("id", "userId", "createdAt", "lastRefreshedAt",
         "idleExpiresAt", "absoluteExpiresAt", "revokedAt", "revokedReason")
      VALUES
        (
          'rehearsal-session-stale',
          'rehearsal-user-test-1',
          CURRENT_TIMESTAMP - INTERVAL '200 days',
          CURRENT_TIMESTAMP - INTERVAL '180 days',
          CURRENT_TIMESTAMP - INTERVAL '1 day',
          CURRENT_TIMESTAMP + INTERVAL '30 days',
          NULL,
          NULL
        ),
        (
          'rehearsal-session-recent',
          'rehearsal-user-test-2',
          CURRENT_TIMESTAMP - INTERVAL '2 days',
          CURRENT_TIMESTAMP - INTERVAL '1 hour',
          CURRENT_TIMESTAMP + INTERVAL '5 days',
          CURRENT_TIMESTAMP + INTERVAL '30 days',
          NULL,
          NULL
        ),
        (
          'rehearsal-session-absolute-expired',
          'rehearsal-user-test-2',
          CURRENT_TIMESTAMP - INTERVAL '200 days',
          CURRENT_TIMESTAMP - INTERVAL '180 days',
          CURRENT_TIMESTAMP - INTERVAL '2 days',
          CURRENT_TIMESTAMP - INTERVAL '1 day',
          NULL,
          NULL
        ),
        (
          'rehearsal-session-revoked',
          'rehearsal-user-test-1',
          CURRENT_TIMESTAMP - INTERVAL '2 days',
          CURRENT_TIMESTAMP - INTERVAL '1 hour',
          CURRENT_TIMESTAMP + INTERVAL '5 days',
          CURRENT_TIMESTAMP + INTERVAL '30 days',
          CURRENT_TIMESTAMP - INTERVAL '1 day',
          'LOGOUT'
        )
    `);
    const rows = await readSessionState(client, false);
    await client.query('COMMIT');
    return rows;
  } catch (error) {
    await client.query('ROLLBACK').catch(() => undefined);
    throw error;
  } finally {
    await client.end();
  }
}

async function readSessionActivityDefaultObservation() {
  const client = new Client({ connectionString: databaseUrl });
  await client.connect();
  try {
    return await readSessionState(client, true);
  } finally {
    await client.end();
  }
}

async function verifyDatabase(
  names,
  baselineLog,
  pendingLog,
  checksumReport,
  sessionActivityFixtures,
  sessionActivityDefaultRows,
) {
  const client = new Client({ connectionString: databaseUrl });
  await client.connect();
  const results = {};
  try {
    const serverVersion = await client.query('SELECT version() AS version');
    results.serverVersion = serverVersion.rows[0].version;

    const counts = await client.query(`
      SELECT
        (SELECT count(*) FROM "User") AS users,
        (SELECT count(*) FROM "Profile") AS profiles,
        (SELECT count(*) FROM "Community") AS communities,
        (SELECT count(*) FROM "CommunityMember") AS memberships,
        (SELECT count(*) FROM "Post") AS posts,
        (SELECT count(*) FROM "Post" WHERE published = true) AS published_posts,
        (SELECT count(*) FROM "Post" WHERE published = false) AS unpublished_posts,
        (SELECT count(*) FROM "Comment") AS comments,
        (SELECT count(*) FROM "Follow") AS follows,
        (SELECT count(*) FROM "AuthSession") AS auth_sessions
    `);
    results.syntheticData = counts.rows[0];

    const migrationRows = await readMigrationHistory(client);
    results.migrationHistory = assertMigrationHistory(
      migrationRows,
      names,
      'Final',
    );

    const tableRows = await client.query(`
      SELECT table_name
      FROM information_schema.tables
      WHERE table_schema = 'public' AND table_type = 'BASE TABLE'
      ORDER BY table_name
    `);
    results.tables = tableRows.rows.map((row) => row.table_name);
    const schema = parseSchema();
    results.expectedTables = schema.tables;
    results.missingTables = schema.tables.filter(
      (tableName) => !results.tables.includes(tableName),
    );
    results.unexpectedTables = results.tables.filter(
      (tableName) =>
        !schema.tables.includes(tableName) &&
        tableName !== '_prisma_migrations',
    );

    const enumRows = await client.query(`
      SELECT t.typname AS name,
             array_to_json(array_agg(e.enumlabel ORDER BY e.enumsortorder)) AS labels
      FROM pg_type t
      JOIN pg_namespace n ON n.oid = t.typnamespace
      LEFT JOIN pg_enum e ON e.enumtypid = t.oid
      WHERE n.nspname = 'public' AND t.typtype = 'e'
      GROUP BY t.typname
      ORDER BY t.typname
    `);
    results.enums = enumRows.rows.map((row) => ({
      name: row.name,
      labels: row.labels,
    }));
    const actualEnums = new Map(
      results.enums.map(({ name, labels }) => [name, labels]),
    );
    results.enumDifferences = schema.enums
      .filter(
        ({ name, labels }) =>
          JSON.stringify(actualEnums.get(name)) !== JSON.stringify(labels),
      )
      .map(({ name, labels }) => ({
        name,
        expectedLabels: labels,
        actualLabels: actualEnums.get(name) ?? null,
      }));
    results.unexpectedEnums = results.enums
      .filter(({ name }) => !schema.enums.some((expected) => expected.name === name))
      .map(({ name }) => name);

    const requiredColumns = await client.query(`
      SELECT table_name, column_name, data_type, udt_name, is_nullable, column_default
      FROM information_schema.columns
      WHERE table_schema = 'public'
      ORDER BY table_name, ordinal_position
    `);
    results.columns = requiredColumns.rows;
    const checkConstraints = await client.query(`
      SELECT conname AS name, relation.relname AS table_name,
             contype AS type, convalidated AS validated,
             pg_get_constraintdef(pg_constraint.oid, true) AS definition
      FROM pg_constraint
      JOIN pg_class relation ON relation.oid = conrelid
      WHERE connamespace = 'public'::regnamespace
      ORDER BY relation.relname, conname
    `);
    results.constraints = checkConstraints.rows;
    results.missingCheckConstraints = expectedCheckConstraints.filter(
      (name) =>
        !checkConstraints.rows.some(
          (constraint) =>
            constraint.name === name &&
            constraint.type === 'c' &&
            constraint.validated,
        ),
    );
    results.unvalidatedConstraints = checkConstraints.rows.filter(
      ({ validated }) => !validated,
    );

    const invalidIndexes = await client.query(`
      SELECT index_class.relname AS name,
             table_class.relname AS table_name,
             indisunique AS is_unique,
             indisprimary AS is_primary,
             indisvalid AS valid,
             pg_get_indexdef(indexrelid) AS definition,
             pg_get_expr(indpred, indrelid, true) AS predicate
      FROM pg_index
      JOIN pg_class table_class ON table_class.oid = indrelid
      JOIN pg_class index_class ON index_class.oid = indexrelid
      JOIN pg_namespace table_schema ON table_schema.oid = table_class.relnamespace
      WHERE table_schema.nspname = 'public'
      ORDER BY indrelid::regclass::text, indexrelid::regclass::text
    `);
    results.indexes = invalidIndexes.rows;
    results.invalidIndexes = invalidIndexes.rows.filter(({ valid }) => !valid);
    results.component6PrimaryKeys = checkConstraints.rows.filter(
      ({ table_name, type }) =>
        type === 'p' &&
        expectedComponent6PrimaryKeys.some(
          ({ tableName }) => tableName === table_name,
        ),
    );
    results.missingComponent6PrimaryKeys =
      expectedComponent6PrimaryKeys.filter(
        ({ tableName, constraintName }) =>
          !checkConstraints.rows.some(
            (constraint) =>
              constraint.table_name === tableName &&
              constraint.name === constraintName &&
              constraint.type === 'p' &&
              constraint.validated &&
              constraint.definition.toLowerCase() === 'primary key (id)',
          ),
      );
    results.component6Indexes = invalidIndexes.rows.filter(({ name }) =>
      expectedComponent6Indexes.includes(name),
    );
    results.missingComponent6Indexes = expectedComponent6Indexes.filter(
      (name) =>
        !invalidIndexes.rows.some(
          (index) => index.name === name && index.valid,
        ),
    );
    results.component6MediaIndexes = invalidIndexes.rows.filter(({ name }) =>
      expectedMediaIndexes.includes(name),
    );
    results.missingMediaIndexes = expectedMediaIndexes.filter(
      (name) =>
        !invalidIndexes.rows.some(
          (index) => index.name === name && index.valid,
        ),
    );
    results.missingMediaForeignKeys = expectedMediaForeignKeys.filter(
      (name) =>
        !checkConstraints.rows.some(
          (constraint) =>
            constraint.name === name &&
            constraint.type === 'f' &&
            constraint.validated,
        ),
    );
    results.mediaColumnNames = requiredColumns.rows
      .filter(({ table_name, column_name }) =>
        table_name === 'MediaAsset' ||
        (table_name === 'Profile' &&
          ['avatarMediaId', 'bannerMediaId'].includes(column_name)),
      )
      .map(({ table_name, column_name }) =>
        `${table_name}.${column_name}`,
      );
    results.missingMediaColumns = expectedMediaColumns.filter(
      (name) => !results.mediaColumnNames.includes(name),
    );

    results.preserveData =
      String(results.syntheticData.users) === '3' &&
      String(results.syntheticData.profiles) === '3' &&
      String(results.syntheticData.communities) === '1' &&
      String(results.syntheticData.memberships) === '1' &&
      String(results.syntheticData.posts) === '4' &&
      String(results.syntheticData.published_posts) === '3' &&
      String(results.syntheticData.unpublished_posts) === '1' &&
      String(results.syntheticData.comments) === '3' &&
      String(results.syntheticData.follows) === '0' &&
      String(results.syntheticData.auth_sessions) ===
        String(sessionActivityFixtureIds.length);

    const userRows = await client.query(`
      SELECT id, email FROM "User"
      WHERE id LIKE 'rehearsal-user-%'
      ORDER BY id
    `);
    const profileRows = await client.query(`
      SELECT id, "userId" FROM "Profile"
      WHERE id LIKE 'rehearsal-profile-rehearsal-user-%'
      ORDER BY id
    `);
    const communityRows = await client.query(`
      SELECT id, "creatorId" FROM "Community"
      WHERE id = 'rehearsal-community-test'
    `);
    const membershipRows = await client.query(`
      SELECT id, "userId", "communityId" FROM "CommunityMember"
      WHERE id = 'rehearsal-membership-test'
    `);
    const postRows = await client.query(`
      SELECT id, "authorId", "communityId", published FROM "Post"
      WHERE id LIKE 'rehearsal-post-%'
      ORDER BY id
    `);
    const commentRows = await client.query(`
      SELECT id, "postId", "authorId" FROM "Comment"
      WHERE id LIKE 'rehearsal-comment-%'
      ORDER BY id
    `);
    const sessionRows = await readSessionState(client, true);
    results.syntheticRecords = {
      users: userRows.rows,
      profiles: profileRows.rows,
      communities: communityRows.rows,
      memberships: membershipRows.rows,
      posts: postRows.rows,
      comments: commentRows.rows,
      authSessions: sessionRows,
    };
    const defaultWasObserved =
      sessionActivityDefaultRows.length === sessionActivityFixtureIds.length &&
      sessionActivityDefaultRows.every(
        (row) =>
          row.default_near_migration_time &&
          row.activity_newer_than_last_refresh,
      );
    const existingRowsBackfilled =
      sessionRows.length === sessionActivityFixtureIds.length &&
      sessionRows.every(
        (row) => row.activity_matches_last_refresh,
      );
    const sessionRowsById = new Map(
      sessionRows.map((row) => [row.id, row]),
    );
    const expectedEligibleSessionId = 'rehearsal-session-recent';
    const baselineEligibilityCorrect =
      sessionActivityFixtures.length === sessionActivityFixtureIds.length &&
      sessionActivityFixtures.every(
        (row) =>
          row.eligibleForContinuedUse ===
          (row.id === expectedEligibleSessionId),
      );
    const sessionStateFields = [
      'userId',
      'createdAt',
      'lastRefreshedAt',
      'idleExpiresAt',
      'absoluteExpiresAt',
      'revokedAt',
      'revokedReason',
      'userStatus',
      'eligibleForContinuedUse',
    ];
    const sameValue = (left, right) =>
      left instanceof Date && right instanceof Date
        ? left.getTime() === right.getTime()
        : left === right;
    const sessionEligibilityStatePreserved =
      sessionActivityFixtures.length === sessionActivityFixtureIds.length &&
      sessionRows.length === sessionActivityFixtureIds.length &&
      sessionActivityFixtures.every((before) => {
        const after = sessionRowsById.get(before.id);
        return (
          after &&
          sessionStateFields.every((field) =>
            sameValue(before[field], after[field]),
          )
        );
      });
    const initiallyIneligibleSessions = sessionActivityFixtures.filter(
      (row) => !row.eligibleForContinuedUse,
    );
    const previouslyIneligibleSessionsRemainIneligible =
      initiallyIneligibleSessions.length ===
        sessionActivityFixtureIds.length - 1 &&
      initiallyIneligibleSessions.every(
        ({ id }) =>
          sessionRowsById.get(id)?.eligibleForContinuedUse === false,
      );
    results.sessionActivity = {
      fixturesBeforeColumnMigration: sessionActivityFixtures,
      afterDefaultMigration: sessionActivityDefaultRows,
      afterBackfillMigration: sessionRows,
      currentTimestampDefaultObserved: defaultWasObserved,
      existingActivityAgeAdvancedByDefault: defaultWasObserved,
      existingRowsBackfilledToLastRefresh: existingRowsBackfilled,
      baselineEligibilityCorrect,
      eligibilityStatePreserved: sessionEligibilityStatePreserved,
      previouslyIneligibleSessionsRemainIneligible,
    };
    results.sessionActivityResult =
      defaultWasObserved &&
      existingRowsBackfilled &&
      baselineEligibilityCorrect &&
      sessionEligibilityStatePreserved &&
      previouslyIneligibleSessionsRemainIneligible;
    results.relationshipsPreserved =
      userRows.rows.length === 3 &&
      userRows.rows.every((row) =>
        ({
          'rehearsal-user-test-1': 'test-one@example.invalid',
          'rehearsal-user-test-2': 'test-two@example.invalid',
          'rehearsal-user-owner': 'owner@example.invalid',
        })[row.id] === row.email,
      ) &&
      profileRows.rows.length === 3 &&
      profileRows.rows.every((row) =>
        userRows.rows.some((user) => user.id === row.userId) &&
        row.id === `rehearsal-profile-${row.userId}`,
      ) &&
      communityRows.rows.length === 1 &&
      communityRows.rows[0].creatorId === 'rehearsal-user-test-1' &&
      communityRows.rows[0].id === 'rehearsal-community-test' &&
      membershipRows.rows.length === 1 &&
      membershipRows.rows[0].id === 'rehearsal-membership-test' &&
      membershipRows.rows[0].userId === 'rehearsal-user-test-1' &&
      membershipRows.rows[0].communityId === 'rehearsal-community-test' &&
      postRows.rows.length === 4 &&
      postRows.rows.filter((row) => row.published).length === 3 &&
      postRows.rows.filter((row) => !row.published).length === 1 &&
      postRows.rows.every((row) => {
        const expectedPost = {
          'rehearsal-post-1': {
            authorId: 'rehearsal-user-test-1',
            published: true,
          },
          'rehearsal-post-2': {
            authorId: 'rehearsal-user-test-1',
            published: true,
          },
          'rehearsal-post-3': {
            authorId: 'rehearsal-user-test-2',
            published: true,
          },
          'rehearsal-post-4': {
            authorId: 'rehearsal-user-owner',
            published: false,
          },
        }[row.id];
        return (
          expectedPost?.authorId === row.authorId &&
          expectedPost.published === row.published &&
          row.communityId === 'rehearsal-community-test'
        );
      }) &&
      commentRows.rows.length === 3 &&
      commentRows.rows.every((row) => {
        const expectedComment = {
          'rehearsal-comment-1': {
            postId: 'rehearsal-post-1',
            authorId: 'rehearsal-user-test-2',
          },
          'rehearsal-comment-2': {
            postId: 'rehearsal-post-2',
            authorId: 'rehearsal-user-owner',
          },
          'rehearsal-comment-3': {
            postId: 'rehearsal-post-3',
            authorId: 'rehearsal-user-test-1',
          },
        }[row.id];
        return (
          expectedComment?.postId === row.postId &&
          expectedComment.authorId === row.authorId
        );
      });

    results.checksumReport = checksumReport;
    results.migrationHistoryResult = migrationRows.length === names.length;
    results.schemaResult = false;
    results.baselineLog = baselineLog;
    results.pendingLog = pendingLog;
  } finally {
    await client.end();
  }
  return results;
}

function buildChecksumReport(names) {
  return names.map((name) => {
    const bytes =
      name === component6RepairMigration.name
        ? getCommittedComponent6RepairBytes()
        : readFileSync(join(migrationRoot, name, 'migration.sql'));
    const rawSha256 = sha256(bytes);
    const lfSha256 = sha256(
      Buffer.from(bytes.toString('utf8').replaceAll('\r\n', '\n')),
    );
    const neonSha256 = neonHistoricalChecksums[name];
    const canonicalSha256 = canonicalMigrationChecksums[name];
    if (
      !/^[a-f0-9]{64}$/.test(rawSha256) ||
      !/^[a-f0-9]{64}$/.test(lfSha256) ||
      (neonSha256 && !/^[a-f0-9]{64}$/.test(neonSha256)) ||
      (canonicalSha256 && !/^[a-f0-9]{64}$/.test(canonicalSha256))
    ) {
      throw new Error(`Invalid SHA-256 value for migration ${name}.`);
    }
    if (
      (neonSha256 && ![rawSha256, lfSha256].includes(neonSha256)) ||
      (canonicalSha256 && ![rawSha256, lfSha256].includes(canonicalSha256))
    ) {
      throw new Error(
        `Historical checksum mismatch for ${name}: raw=${rawSha256}, LF-normalized=${lfSha256}, expected=${canonicalSha256 ?? neonSha256}.`,
      );
    }
    return {
      migration: name,
      bytesFrom: name === component6RepairMigration.name ? 'git HEAD' : 'working tree',
      rawSha256,
      lfSha256,
      neonSha256: neonSha256 ?? null,
      neonRawMatch: neonSha256 ? neonSha256 === rawSha256 : null,
      neonLfMatch: neonSha256 ? neonSha256 === lfSha256 : null,
      canonicalSha256: canonicalSha256 ?? null,
    };
  });
}

async function main() {
  writeFileSync(
    join(artifactRoot, 'migration-deploy.log'),
    '# Migration deployment output (credentials redacted)\n',
  );
  const component6RepairBytes = getCommittedComponent6RepairBytes();
  const component6RepairSha256 = sha256(component6RepairBytes);
  if (component6RepairSha256 !== component6RepairMigration.committedSha256) {
    throw new Error(
      `Historical migration integrity gate blocked rehearsal: Git HEAD version of ${component6RepairMigration.name} has SHA-256 ${component6RepairSha256}, expected committed original ${component6RepairMigration.committedSha256}. No database connection or migration was attempted.`,
    );
  }

  const names = verifyInventory();
  const checksumReport = buildChecksumReport(names);
  const baselineDir = resolve(artifactRoot, 'baseline-migrations');
  const canonicalDir = resolve(artifactRoot, 'canonical-migrations');
  const activityDir = resolve(artifactRoot, 'activity-migration');
  const mfaDir = resolve(artifactRoot, 'mfa-migrations');
  const completeDir = resolve(artifactRoot, 'complete-migrations');

  copyMigrationSet(baselineMigrations, baselineDir);
  const baselineLog = runPrismaDeploy(
    baselineDir,
    `canonical baseline (${baselineMigrations.length} migrations)`,
  );
  const baselineHistory = await assertBaselineHistory(baselineMigrations);
  await seedBaseline();

  copyMigrationSet(canonicalMigrations, canonicalDir);
  const canonicalLog = runPrismaDeploy(
    canonicalDir,
    `remaining canonical migrations (${canonicalMigrations.length - baselineMigrations.length} migrations)`,
  );
  const canonicalHistory = await assertMigrationHistoryForPhase(
    canonicalMigrations,
    'Canonical',
  );
  const sessionActivityFixtures = await seedSessionActivityFixtures();

  copyMigrationSet(
    [...canonicalMigrations, proposedMigrations[0]],
    activityDir,
  );
  const activityLog = runPrismaDeploy(
    activityDir,
    'session activity column migration',
  );
  const sessionActivityDefaultRows =
    await readSessionActivityDefaultObservation();

  copyMigrationSet(
    [...canonicalMigrations, ...proposedMigrations.slice(0, 3)],
    mfaDir,
  );
  const mfaLog = runPrismaDeploy(
    mfaDir,
    'MFA verification and reservation migrations',
  );

  copyMigrationSet(expectedMigrations, completeDir);
  const backfillLog = runPrismaDeploy(
    completeDir,
    'session activity backfill migration',
  );
  const pendingLog = [canonicalLog, activityLog, mfaLog, backfillLog].join(
    '\n',
  );
  const results = await verifyDatabase(
    names,
    baselineLog,
    pendingLog,
    checksumReport,
    sessionActivityFixtures,
    sessionActivityDefaultRows,
  );
  results.nodeVersion = process.version;
  results.baselineMigrationHistory = baselineHistory;
  results.canonicalMigrationHistory = canonicalHistory;
  results.pendingMigrationCount = proposedMigrations.length;
  const appliedMigrationNames = new Set(
    results.migrationHistory.map(({ migrationName }) => migrationName),
  );
  results.migrationCoverage = {
    canonicalCount: canonicalMigrations.length,
    proposedCount: proposedMigrations.length,
    platformOwnerMigrationApplied: appliedMigrationNames.has(
      '20261127074100_add_platform_owner_role',
    ),
    folkIdChangeTrackingMigrationApplied: appliedMigrationNames.has(
      '20261127110000_add_folk_id_change_tracking',
    ),
    proposedMigrations: proposedMigrations.map((name) => ({
      name,
      applied: appliedMigrationNames.has(name),
    })),
  };
  results.migrationCoverageResult =
    results.migrationCoverage.platformOwnerMigrationApplied &&
    results.migrationCoverage.folkIdChangeTrackingMigrationApplied &&
    results.migrationCoverage.proposedMigrations.every(
      ({ applied }) => applied,
    );
  results.schemaDiff = runPrismaSchemaDiff();
  results.schemaResult =
    results.schemaDiff.exitCode === 0 &&
    results.missingTables.length === 0 &&
    results.unexpectedTables.length === 0 &&
    results.enumDifferences.length === 0 &&
    results.unexpectedEnums.length === 0 &&
    results.missingCheckConstraints.length === 0 &&
    results.unvalidatedConstraints.length === 0 &&
    results.invalidIndexes.length === 0 &&
    results.missingComponent6PrimaryKeys.length === 0 &&
    results.missingComponent6Indexes.length === 0 &&
    results.missingMediaColumns.length === 0 &&
    results.missingMediaIndexes.length === 0 &&
    results.missingMediaForeignKeys.length === 0;
  results.overallResult =
    results.migrationHistoryResult &&
    results.migrationCoverageResult &&
    results.schemaResult &&
    results.preserveData &&
    results.relationshipsPreserved &&
    results.sessionActivityResult;

  writeFileSync(
    join(artifactRoot, 'rehearsal-results.json'),
    `${JSON.stringify(results, null, 2)}\n`,
  );
  const summary = [
    '# PostgreSQL 18 Migration Rehearsal',
    '',
    `- Overall result: ${results.overallResult ? 'PASS' : 'FAIL'}`,
    `- Node.js: ${results.nodeVersion}`,
    `- PostgreSQL: ${results.serverVersion}`,
    `- Migration directories discovered: ${names.length} (expected ${canonicalMigrations.length} canonical + ${proposedMigrations.length} proposed)`,
    `- Baseline migrations executed: ${baselineMigrations.length}`,
    `- Baseline migration history: ${results.baselineMigrationHistory.length === baselineMigrations.length ? 'PASS' : 'FAIL'}`,
    `- Canonical migrations applied: ${results.canonicalMigrationHistory.length}/${canonicalMigrations.length}`,
    `- Proposed migrations applied: ${results.pendingMigrationCount}/${proposedMigrations.length}`,
    `- Platform Owner migration applied: ${results.migrationCoverage.platformOwnerMigrationApplied ? 'PASS' : 'FAIL'}`,
    `- Folk ID change-tracking migration applied: ${results.migrationCoverage.folkIdChangeTrackingMigrationApplied ? 'PASS' : 'FAIL'}`,
    `- Proposed migration coverage: ${results.migrationCoverageResult ? 'PASS' : 'FAIL'}`,
    `- Migration history result: ${results.migrationHistoryResult ? 'PASS' : 'FAIL'}`,
    `- Schema verification result: ${results.schemaResult ? 'PASS' : 'FAIL'}`,
    `- Managed-media columns: ${results.missingMediaColumns.length === 0 ? 'PASS' : 'FAIL'}`,
    `- Managed-media indexes: ${results.missingMediaIndexes.length === 0 ? 'PASS' : 'FAIL'}`,
    `- Managed-media foreign keys: ${results.missingMediaForeignKeys.length === 0 ? 'PASS' : 'FAIL'}`,
    `- Synthetic data preservation: ${results.preserveData ? 'PASS' : 'FAIL'}`,
    `- Synthetic relationships preserved: ${results.relationshipsPreserved ? 'PASS' : 'FAIL'}`,
    `- Existing-session activity behavior: ${results.sessionActivityResult ? 'PASS' : 'FAIL'}`,
    `- Current-timestamp default observed on existing rows: ${results.sessionActivity.currentTimestampDefaultObserved ? 'yes' : 'no'}`,
    `- Existing activity age advanced by default: ${results.sessionActivity.existingActivityAgeAdvancedByDefault ? 'yes' : 'no'}`,
    `- Existing rows backfilled to lastRefreshedAt: ${results.sessionActivity.existingRowsBackfilledToLastRefresh ? 'yes' : 'no'}`,
    `- Session expiry/revocation eligibility state preserved: ${results.sessionActivity.eligibilityStatePreserved ? 'yes' : 'no'}`,
    `- Previously ineligible sessions remain ineligible: ${results.sessionActivity.previouslyIneligibleSessionsRemainIneligible ? 'yes' : 'no'}`,
    `- Missing Prisma model tables: ${results.missingTables.length}`,
    `- Unexpected public tables: ${results.unexpectedTables.length}`,
    `- Enum name/label differences: ${results.enumDifferences.length}`,
    `- Unexpected public enums: ${results.unexpectedEnums.length}`,
    `- Missing named CHECK constraints: ${results.missingCheckConstraints.length}`,
    `- Unvalidated constraints: ${results.unvalidatedConstraints.length}`,
    `- Missing Component 6 primary keys: ${results.missingComponent6PrimaryKeys.length}`,
    `- Missing or invalid Component 6 indexes: ${results.missingComponent6Indexes.length}`,
    `- Invalid indexes: ${results.invalidIndexes.length}`,
    `- Indexes catalogued with definitions: ${results.indexes.length}`,
    `- Constraints catalogued with definitions: ${results.constraints.length}`,
    `- Columns catalogued: ${results.columns.length}`,
    `- Prisma schema diff: ${results.schemaResult ? 'PASS' : 'FAIL'}`,
    `- Prisma schema diff exit code: ${results.schemaDiff.exitCode}`,
    `- Historical Neon checksums available: ${Object.keys(neonHistoricalChecksums).length}/10`,
    `- Historical checksum comparisons: enforced for available Neon records and the pinned Folk ID migration`,
    `- Local migration SHA-256 values: ${results.checksumReport.length} raw and ${results.checksumReport.length} LF-normalized`,
    ...(results.schemaDiff.processError
      ? [`- Prisma schema diff process error: ${results.schemaDiff.processError}`]
      : []),
    '',
    'This rehearsal does not modify Neon and does not resolve the historical Neon checksum discrepancy.',
  ].join('\n');
  writeFileSync(join(artifactRoot, 'rehearsal-summary.md'), `${summary}\n`);
  console.log(summary);

  if (!results.overallResult) {
    process.exitCode = 1;
  }
}

main().catch((error) => {
  const message = error instanceof Error ? error.stack ?? error.message : String(error);
  writeFileSync(join(artifactRoot, 'rehearsal-error.log'), `${message}\n`);
  writeFileSync(
    join(artifactRoot, 'rehearsal-results.json'),
    `${JSON.stringify({ status: 'FAIL', error: message }, null, 2)}\n`,
  );
  writeFileSync(
    join(artifactRoot, 'rehearsal-summary.md'),
    `# PostgreSQL 18 Migration Rehearsal\n\n- Overall result: FAIL\n\n## Failure details\n\n\`\`\`text\n${message}\n\`\`\`\n`,
  );
  console.error(message);
  process.exitCode = 1;
});
