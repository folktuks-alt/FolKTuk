const { spawn } = require('node:child_process');
const { createServer } = require('node:net');
const { randomBytes, randomUUID } = require('node:crypto');
const { existsSync } = require('node:fs');
const { mkdtemp, mkdir, rm } = require('node:fs/promises');
const { tmpdir } = require('node:os');
const { join, resolve } = require('node:path');
const { loadAndVerifyTestTarget } = require('./live-e2e-target.cjs');
const {
  cleanupLiveE2eFixtures,
  createLiveE2eFixtures,
  verifyPrivateProfile,
} = require('./live-e2e-fixtures.cjs');

const repositoryRoot = resolve(__dirname, '../../..');
const apiDirectory = resolve(repositoryRoot, 'apps/api');
const webDirectory = resolve(repositoryRoot, 'apps/web');
const webEnvironmentFiles = [
  '.env',
  '.env.local',
  '.env.development',
  '.env.development.local',
  '.env.test',
  '.env.test.local',
  '.env.production',
  '.env.production.local',
];
const apiOrigin = 'http://127.0.0.1:3000';
const webOrigin = 'http://127.0.0.1:3001';
const operatingSystemVariables = [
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
let activeCommandProcess;
let runningApiProcess;
let receivedSignal;
const sensitiveValues = [];

function registerSensitiveValues(values) {
  for (const value of values) {
    if (typeof value === 'string' && value !== '' && !sensitiveValues.includes(value)) {
      sensitiveValues.push(value);
    }
  }
}

function redactText(value) {
  return sensitiveValues.reduce(
    (result, secret) => result.split(secret).join('[redacted]'),
    value,
  );
}

function formatFailure(error) {
  if (error instanceof AggregateError) {
    return [
      redactText(error.message),
      ...Array.from(error.errors, formatFailure),
    ].join('\n');
  }
  return redactText(error instanceof Error ? error.message : String(error));
}

function handleSignal(signal) {
  if (receivedSignal) return;
  receivedSignal = signal;
  if (activeCommandProcess && activeCommandProcess.exitCode === null) {
    activeCommandProcess.kill();
  }
  if (runningApiProcess && runningApiProcess.exitCode === null) {
    runningApiProcess.kill();
  }
}

process.once('SIGINT', () => handleSignal('SIGINT'));
process.once('SIGTERM', () => handleSignal('SIGTERM'));

function assertNotInterrupted() {
  if (receivedSignal) {
    throw new Error(`Live E2E was interrupted by ${receivedSignal}; fixture cleanup will run.`);
  }
}

function minimalEnvironment(extra = {}) {
  const environment = {};
  for (const name of operatingSystemVariables) {
    if (process.env[name] !== undefined) environment[name] = process.env[name];
  }
  return { ...environment, ...extra };
}

function assertPortAvailable(port) {
  return new Promise((resolvePromise, reject) => {
    const server = createServer();
    server.once('error', () => {
      reject(new Error(`Required local port ${port} is already in use.`));
    });
    server.listen(port, '127.0.0.1', () => {
      server.close((error) => {
        if (error) reject(new Error(`Unable to release local port ${port}.`));
        else resolvePromise();
      });
    });
  });
}

function assertNoWebEnvironmentFiles() {
  const unexpectedFiles = webEnvironmentFiles.filter((fileName) =>
    existsSync(resolve(webDirectory, fileName)),
  );
  if (unexpectedFiles.length > 0) {
    throw new Error(
      'Live browser verification refuses Next.js environment files that could add unapproved variables.',
    );
  }
}

function redactOutput(stream, destination, secrets) {
  let pending = '';
  const redact = (value) => secrets.reduce(
    (result, secret) => secret ? result.split(secret).join('[redacted]') : result,
    value,
  );
  stream.setEncoding('utf8');
  stream.on('data', (chunk) => {
    pending += chunk;
    const lastNewline = pending.lastIndexOf('\n');
    if (lastNewline >= 0) {
      destination.write(redact(pending.slice(0, lastNewline + 1)));
      pending = pending.slice(lastNewline + 1);
    }
    if (pending.length > 65_536) {
      destination.write(redact(pending.slice(0, 60_000)));
      pending = pending.slice(60_000);
    }
  });
  stream.on('end', () => {
    if (pending) destination.write(redact(pending));
  });
}

function runCommand(command, args, options, label, secrets = []) {
  return new Promise((resolvePromise, reject) => {
    const child = spawn(command, args, {
      ...options,
      stdio: ['ignore', 'pipe', 'pipe'],
      windowsHide: true,
    });
    activeCommandProcess = child;
    redactOutput(child.stdout, process.stdout, secrets);
    redactOutput(child.stderr, process.stderr, secrets);
    child.once('error', () => reject(new Error(`Unable to start ${label}.`)));
    child.once('close', (code) => {
      if (activeCommandProcess === child) activeCommandProcess = undefined;
      if (code === 0) resolvePromise();
      else reject(new Error(`${label} exited with status ${code ?? 'unknown'}.`));
    });
  });
}

function startApiServer(environment, secrets) {
  const entryPoint = resolve(apiDirectory, 'dist/src/main.js');
  if (!existsSync(entryPoint)) {
    throw new Error('API build output is missing; the guarded runner builds it before startup.');
  }
  const child = spawn(process.execPath, [entryPoint], {
    cwd: repositoryRoot,
    env: environment,
    stdio: ['ignore', 'pipe', 'pipe'],
    windowsHide: true,
  });
  runningApiProcess = child;
  child.once('error', () => {
    child.spawnFailed = true;
  });
  redactOutput(child.stdout, process.stdout, secrets);
  redactOutput(child.stderr, process.stderr, secrets);
  return child;
}

async function waitForApiReady(apiProcess) {
  const deadline = Date.now() + 120_000;
  while (Date.now() < deadline) {
    if (
      apiProcess.spawnFailed ||
      apiProcess.exitCode !== null ||
      apiProcess.signalCode !== null
    ) {
      throw new Error('The isolated Test API exited before becoming ready.');
    }
    try {
      const response = await fetch(`${apiOrigin}/health/ready`, {
        signal: AbortSignal.timeout(2_000),
      });
      if (response.ok) return;
    } catch {
      // The API is still starting or connecting to the guarded Test database.
    }
    await new Promise((resolvePromise) => setTimeout(resolvePromise, 1_000));
  }
  throw new Error('The isolated Test API did not become ready within 120 seconds.');
}

async function stopApiServer(apiProcess) {
  const hasTerminated = () =>
    apiProcess.exitCode !== null || apiProcess.signalCode !== null;
  if (hasTerminated()) {
    if (runningApiProcess === apiProcess) runningApiProcess = undefined;
    return;
  }
  const closePromise = new Promise((resolvePromise) => {
    if (hasTerminated()) resolvePromise();
    else apiProcess.once('close', resolvePromise);
  });
  if (!apiProcess.killed) apiProcess.kill();
  await Promise.race([
    closePromise,
    new Promise((resolvePromise) => setTimeout(resolvePromise, 10_000)),
  ]);
  if (!hasTerminated()) {
    apiProcess.kill('SIGKILL');
    await Promise.race([
      closePromise,
      new Promise((resolvePromise) => setTimeout(resolvePromise, 5_000)),
    ]);
    if (!hasTerminated()) {
      throw new Error('The isolated Test API did not stop cleanly.');
    }
  }
  if (runningApiProcess === apiProcess) runningApiProcess = undefined;
}

async function main() {
  let apiProcess;
  let testConfiguration;
  let fixtureState;
  let playwrightOutputDirectory;
  let nextDistDirectory;
  let failure;
  try {
    assertNoWebEnvironmentFiles();
    await assertPortAvailable(3000);
    await assertPortAvailable(3001);
    testConfiguration = await loadAndVerifyTestTarget();
    const databaseSecrets = [
      testConfiguration.TEST_DATABASE_URL,
      testConfiguration.TEST_DIRECT_URL,
      testConfiguration.TEST_NEON_API_KEY,
    ];
    for (const databaseUrl of databaseSecrets.slice(0, 2)) {
      try {
        const parsed = new URL(databaseUrl);
        databaseSecrets.push(
          decodeURIComponent(parsed.username),
          decodeURIComponent(parsed.password),
        );
      } catch {
        // The target guard reports malformed database URLs before this point.
      }
    }
    registerSensitiveValues(databaseSecrets);
    assertNotInterrupted();

    const buildEnvironment = minimalEnvironment({
      APP_ENV: 'test',
      NODE_ENV: 'test',
    });
    await runCommand(
      process.execPath,
      [resolve(repositoryRoot, 'node_modules/@nestjs/cli/bin/nest.js'), 'build'],
      { cwd: apiDirectory, env: buildEnvironment },
      'API build',
    );
    assertNotInterrupted();
    const nextDistCandidate = `.next-live-e2e-${randomUUID()}`;
    await mkdir(resolve(webDirectory, nextDistCandidate));
    nextDistDirectory = nextDistCandidate;
    playwrightOutputDirectory = await mkdtemp(join(tmpdir(), 'folktuk-live-e2e-'));
    assertNotInterrupted();

    const jwtSecret = randomBytes(48).toString('base64url');
    const totpKeyring = JSON.stringify({
      'live-e2e-v1': randomBytes(32).toString('base64url'),
    });
    registerSensitiveValues([jwtSecret, totpKeyring]);
    fixtureState = await createLiveE2eFixtures(testConfiguration, jwtSecret);
    registerSensitiveValues([
      fixtureState.fixture.password,
      fixtureState.fixture.owner.email,
      fixtureState.fixture.viewer.email,
    ]);
    assertNotInterrupted();
    const apiEnvironment = minimalEnvironment({
      APP_ENV: 'test',
      NODE_ENV: 'test',
      FOLKTUK_GUARDED_LIVE_E2E: 'true',
      TEST_DATABASE_URL: testConfiguration.TEST_DATABASE_URL,
      TEST_DIRECT_URL: testConfiguration.TEST_DIRECT_URL,
      TEST_NEON_PROJECT_ID: testConfiguration.TEST_NEON_PROJECT_ID,
      TEST_NEON_BRANCH_ID: testConfiguration.TEST_NEON_BRANCH_ID,
      MFA_RATE_LIMIT_MAX_ATTEMPTS: testConfiguration.MFA_RATE_LIMIT_MAX_ATTEMPTS || '5',
      JWT_SECRET: jwtSecret,
      WEB_APP_URL: webOrigin,
      MFA_TOTP_ACTIVE_KEY_VERSION: 'live-e2e-v1',
      MFA_TOTP_KEYRING_JSON: totpKeyring,
      EMAIL_VERIFICATION_WEBHOOK_URL: '',
      EMAIL_VERIFICATION_WEBHOOK_SECRET: '',
      PHONE_VERIFICATION_WEBHOOK_URL: '',
      PHONE_VERIFICATION_WEBHOOK_SECRET: '',
    });
    apiProcess = startApiServer(apiEnvironment, sensitiveValues);
    await waitForApiReady(apiProcess);

    const playwrightEnvironment = minimalEnvironment({
      NODE_ENV: 'test',
      LIVE_E2E_API_ORIGIN: apiOrigin,
      LIVE_E2E_OUTPUT_DIR: join(playwrightOutputDirectory, 'results'),
      LIVE_E2E_NEXT_DIST_DIR: nextDistDirectory,
    });
    await runCommand(
      process.execPath,
      [
        resolve(repositoryRoot, 'node_modules/@playwright/test/cli.js'),
        'test',
        '--config',
        'playwright.live.config.ts',
        'e2e/live-profile-privacy.spec.ts',
      ],
      {
        cwd: webDirectory,
        env: {
          ...playwrightEnvironment,
          LIVE_E2E_FIXTURES: JSON.stringify(fixtureState.fixture),
        },
      },
      'Live browser verification',
      sensitiveValues,
    );
    await verifyPrivateProfile(testConfiguration, fixtureState.fixture);
  } catch (error) {
    failure = error;
  } finally {
    if (apiProcess) {
      try {
        await stopApiServer(apiProcess);
      } catch (stopError) {
        failure = failure
          ? new AggregateError([failure, stopError], 'Live E2E verification and API shutdown both failed.')
          : stopError;
      }
    }
    if (fixtureState && testConfiguration) {
      try {
        await cleanupLiveE2eFixtures(
          testConfiguration,
          fixtureState.cleanup,
        );
      } catch (cleanupError) {
        failure = failure
          ? new AggregateError([failure, cleanupError], 'Live E2E verification and fixture cleanup both failed.')
          : cleanupError;
      }
    }
    if (playwrightOutputDirectory) {
      try {
        await rm(playwrightOutputDirectory, { recursive: true, force: true });
      } catch (outputCleanupError) {
        failure = failure
          ? new AggregateError([failure, outputCleanupError], 'Live E2E and temporary artifact cleanup both failed.')
          : outputCleanupError;
      }
    }
    if (nextDistDirectory) {
      try {
        await rm(resolve(webDirectory, nextDistDirectory), { recursive: true, force: true });
      } catch (nextCleanupError) {
        failure = failure
          ? new AggregateError([failure, nextCleanupError], 'Live E2E and temporary Next.js output cleanup both failed.')
          : nextCleanupError;
      }
    }
  }

  if (failure) {
    process.stderr.write(`${formatFailure(failure)}\n`);
    process.exitCode = 1;
  }
}

void main();
