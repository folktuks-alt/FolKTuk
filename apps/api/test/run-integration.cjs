const { spawnSync } = require('node:child_process');
const { readFileSync } = require('node:fs');
const { resolve } = require('node:path');

const apiDirectory = resolve(__dirname, '..');
const environmentPath = resolve(apiDirectory, '.env.test');

function readTestEnvironment() {
  let contents;
  try {
    contents = readFileSync(environmentPath, 'utf8');
  } catch {
    throw new Error('Integration tests require apps/api/.env.test.');
  }

  const parsed = {};
  for (const line of contents.split(/\r?\n/)) {
    const match = line.match(/^\s*(?:export\s+)?([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*?)\s*$/);
    if (!match) continue;

    const [, name] = match;
    if (!['APP_ENV', 'TEST_DATABASE_URL'].includes(name)) continue;

    let value = match[2];
    if (
      value.length >= 2 &&
      ((value.startsWith('"') && value.endsWith('"')) ||
        (value.startsWith("'") && value.endsWith("'")))
    ) {
      value = value.slice(1, -1);
    } else {
      value = value.replace(/\s+#.*$/, '').trim();
    }
    parsed[name] = value;
  }

  if (parsed.APP_ENV !== 'test') {
    throw new Error('apps/api/.env.test must set APP_ENV=test.');
  }
  if (!parsed.TEST_DATABASE_URL) {
    throw new Error('apps/api/.env.test must configure TEST_DATABASE_URL.');
  }

  let databaseUrl;
  try {
    databaseUrl = new URL(parsed.TEST_DATABASE_URL);
  } catch {
    throw new Error('TEST_DATABASE_URL must be a valid PostgreSQL connection URL.');
  }
  if (
    !['postgres:', 'postgresql:'].includes(databaseUrl.protocol) ||
    !databaseUrl.hostname.endsWith('.neon.tech') ||
    !databaseUrl.hostname.includes('-pooler.')
  ) {
    throw new Error('TEST_DATABASE_URL must use a pooled Neon PostgreSQL endpoint.');
  }

  return parsed;
}

function createTestProcessEnvironment(testConfiguration) {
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
    if (process.env[name] !== undefined) {
      environment[name] = process.env[name];
    }
  }

  return {
    ...environment,
    APP_ENV: 'test',
    NODE_ENV: 'test',
    TEST_DATABASE_URL: testConfiguration.TEST_DATABASE_URL,
  };
}

try {
  const testConfiguration = readTestEnvironment();
  const testProcessEnvironment = createTestProcessEnvironment(testConfiguration);
  if (process.argv.includes('--check')) {
    if (
      testProcessEnvironment.APP_ENV !== 'test' ||
      testProcessEnvironment.NODE_ENV !== 'test' ||
      testProcessEnvironment.TEST_DATABASE_URL !== testConfiguration.TEST_DATABASE_URL ||
      ['DATABASE_URL', 'DIRECT_URL', 'PRODUCTION_DATABASE_URL', 'PRODUCTION_DIRECT_URL']
        .some((name) => Object.hasOwn(testProcessEnvironment, name))
    ) {
      throw new Error('Integration test process environment is not isolated to Testing.');
    }
    process.stdout.write('Integration test environment preflight passed; values hidden.\n');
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
} catch (error) {
  process.stderr.write(`${error.message}\n`);
  process.exit(1);
}
