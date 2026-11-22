const { spawnSync } = require('node:child_process');
const { resolve } = require('node:path');
const { randomBytes } = require('node:crypto');
const {
  readEnvTestFile,
  verifyTestDatabaseTarget,
} = require('./database-test-guard.cjs');

const apiDirectory = resolve(__dirname, '..');
const environmentPath = resolve(apiDirectory, '.env.test');

function readTestEnvironment() {
  const parsed = readEnvTestFile(environmentPath);

  if (parsed.APP_ENV !== 'test') {
    throw new Error('apps/api/.env.test must set APP_ENV=test.');
  }
  if (!parsed.TEST_DATABASE_URL) {
    throw new Error('apps/api/.env.test must configure TEST_DATABASE_URL.');
  }
  if (!parsed.TEST_DIRECT_URL) {
    throw new Error('apps/api/.env.test must configure TEST_DIRECT_URL.');
  }
  let databaseUrl;
  try {
    databaseUrl = new URL(parsed.TEST_DATABASE_URL);
  } catch {
    throw new Error('TEST_DATABASE_URL must be a valid PostgreSQL connection URL.');
  }
  if (
    !['postgres:', 'postgresql:'].includes(databaseUrl.protocol) ||
    !databaseUrl.hostname.toLowerCase().endsWith('.neon.tech') ||
    !databaseUrl.hostname.includes('-pooler.')
  ) {
    throw new Error('TEST_DATABASE_URL must use a pooled Neon PostgreSQL endpoint.');
  }

  return parsed;
}

function createTestProcessEnvironment(
  testConfiguration,
  inheritedEnvironment = process.env,
) {
  const environment = {};
  const inheritedOperatingSystemVariables = [
    'PATH',
    'PATHEXT',
    'SystemRoot',
    'WINDIR',
    'TEMP',
    'TMP',
    'USERPROFILE',
    'APPDATA',
    'LOCALAPPDATA',
    'HOME',
    'ComSpec',
  ];

  for (const name of inheritedOperatingSystemVariables) {
    if (inheritedEnvironment[name] !== undefined) {
      environment[name] = inheritedEnvironment[name];
    }
  }

  return {
    ...environment,
    APP_ENV: 'test',
    NODE_ENV: 'test',
    MFA_RATE_LIMIT_MAX_ATTEMPTS:
      testConfiguration.MFA_RATE_LIMIT_MAX_ATTEMPTS || '5',
    TEST_DATABASE_URL: testConfiguration.TEST_DATABASE_URL,
    TEST_DIRECT_URL: testConfiguration.TEST_DIRECT_URL,
    TEST_NEON_PROJECT_ID: testConfiguration.TEST_NEON_PROJECT_ID,
    TEST_NEON_BRANCH_ID: testConfiguration.TEST_NEON_BRANCH_ID,
    MFA_TOTP_ACTIVE_KEY_VERSION: 'v1',
    MFA_TOTP_KEYRING_JSON: JSON.stringify({
      v1: randomBytes(32).toString('base64url'),
    }),
  };
}

async function main() {
  try {
    const testConfiguration = readTestEnvironment();
    await verifyTestDatabaseTarget(testConfiguration);
    runVerifiedIntegrationTests(testConfiguration);
  } catch (error) {
    process.stderr.write(`${error.message}\n`);
    process.exitCode = 1;
  }
}

function runVerifiedIntegrationTests(testConfiguration) {
  const testProcessEnvironment = createTestProcessEnvironment(testConfiguration);

  if (process.argv.includes('--check')) {
    if (
      testProcessEnvironment.APP_ENV !== 'test' ||
      testProcessEnvironment.NODE_ENV !== 'test' ||
      testProcessEnvironment.TEST_DATABASE_URL !== testConfiguration.TEST_DATABASE_URL ||
      testProcessEnvironment.TEST_DIRECT_URL !== testConfiguration.TEST_DIRECT_URL ||
      testProcessEnvironment.TEST_NEON_PROJECT_ID !== testConfiguration.TEST_NEON_PROJECT_ID ||
      testProcessEnvironment.TEST_NEON_BRANCH_ID !== testConfiguration.TEST_NEON_BRANCH_ID ||
      Object.hasOwn(testProcessEnvironment, 'FOLKTUK_INTEGRATION_TARGET_VERIFIED') ||
      [
        'DATABASE_URL',
        'DIRECT_URL',
        'PRODUCTION_DATABASE_URL',
        'PRODUCTION_DIRECT_URL',
        'TEST_NEON_API_KEY',
        'NEON_API_KEY',
      ].some((name) => Object.hasOwn(testProcessEnvironment, name))
    ) {
      throw new Error('Integration test process environment is not isolated to Testing.');
    }
    process.stdout.write('Neon branch identity verified as Test folktuk; values hidden.\n');
    process.exit(0);
  }

  const jestPath = resolve(apiDirectory, '../../node_modules/jest/bin/jest.js');
  const result = spawnSync(
    process.execPath,
    [
      '--experimental-vm-modules',
      jestPath,
      '--config',
      'test/jest-integration.json',
      '--runInBand',
      ...process.argv.slice(2),
    ],
    {
      cwd: apiDirectory,
      env: testProcessEnvironment,
      stdio: 'inherit',
    },
  );

  if (result.error) {
    throw new Error('Unable to start the integration test runner.');
  }
  process.exit(result.status ?? 1);
}

if (require.main === module) {
  void main();
}

module.exports = { createTestProcessEnvironment };
