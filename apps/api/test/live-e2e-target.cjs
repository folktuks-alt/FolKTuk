const { readFileSync } = require('node:fs');
const { resolve } = require('node:path');
const {
  PINNED_NEON_PROJECT_ID,
  readEnvTestFile,
  verifyTestDatabaseTarget,
} = require('./database-test-guard.cjs');

const APPROVED_TEST_BRANCH_ID = 'br-holy-bird-zahrjdja';
const APPROVED_TEST_DATABASE = 'neondb';
const FORBIDDEN_DATABASE_VARIABLES = [
  'DATABASE_URL',
  'DIRECT_URL',
  'STAGING_DATABASE_URL',
  'STAGING_DIRECT_URL',
  'PRODUCTION_DATABASE_URL',
  'PRODUCTION_DIRECT_URL',
  'NEON_API_KEY',
];

function isConfigured(value) {
  if (typeof value !== 'string') return false;
  const normalized = value.trim().replace(/^(['"])(.*)\1$/, '$2');
  return normalized !== '';
}

function assertNoForeignDatabaseEnvironment(environment, contents) {
  for (const name of FORBIDDEN_DATABASE_VARIABLES) {
    if (isConfigured(environment[name])) {
      throw new Error(`Live browser verification rejects ${name} in the runner environment.`);
    }
  }

  for (const line of contents.split(/\r?\n/)) {
    const match = line.match(/^\s*(?:export\s+)?([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*?)\s*$/);
    if (
      match &&
      FORBIDDEN_DATABASE_VARIABLES.includes(match[1]) &&
      isConfigured(match[2].replace(/\s+#.*$/, '').trim())
    ) {
      throw new Error(`Live browser verification rejects ${match[1]} in apps/api/.env.test.`);
    }
  }
}

function assertNoForeignDatabaseConfiguration(envFilePath) {
  let contents;
  try {
    contents = readFileSync(envFilePath, 'utf8');
  } catch {
    throw new Error('Live browser verification could not inspect apps/api/.env.test.');
  }
  assertNoForeignDatabaseEnvironment(process.env, contents);
}

function assertApprovedTestTarget(configuration) {
  if (
    configuration.APP_ENV !== 'test' ||
    configuration.TEST_NEON_PROJECT_ID !== PINNED_NEON_PROJECT_ID ||
    configuration.TEST_NEON_BRANCH_ID !== APPROVED_TEST_BRANCH_ID
  ) {
    throw new Error('Live browser verification requires the approved Neon Test project and branch.');
  }

  for (const name of ['TEST_DATABASE_URL', 'TEST_DIRECT_URL']) {
    let url;
    try {
      url = new URL(configuration[name]);
    } catch {
      throw new Error(`${name} must be a valid Neon Test PostgreSQL URL.`);
    }

    if (
      !['postgres:', 'postgresql:'].includes(url.protocol) ||
      !url.hostname.toLowerCase().endsWith('.neon.tech') ||
      url.pathname !== `/${APPROVED_TEST_DATABASE}` ||
      !['require', 'verify-full'].includes(url.searchParams.get('sslmode')) ||
      (url.port !== '' && url.port !== '5432') ||
      url.searchParams.has('host') ||
      url.searchParams.has('port')
    ) {
      throw new Error(`${name} does not match the approved Neon Test database identity.`);
    }
  }
}

async function loadAndVerifyTestTarget() {
  const envFilePath = resolve(__dirname, '..', '.env.test');
  assertNoForeignDatabaseConfiguration(envFilePath);
  const configuration = readEnvTestFile(envFilePath);
  assertApprovedTestTarget(configuration);
  await verifyTestDatabaseTarget(configuration);
  return configuration;
}

module.exports = {
  APPROVED_TEST_BRANCH_ID,
  APPROVED_TEST_DATABASE,
  assertApprovedTestTarget,
  assertNoForeignDatabaseConfiguration,
  assertNoForeignDatabaseEnvironment,
  loadAndVerifyTestTarget,
};
