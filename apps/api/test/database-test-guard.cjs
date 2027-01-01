const { readFileSync } = require('node:fs');
const { resolve } = require('node:path');

const PINNED_NEON_PROJECT_ID = 'divine-sun-22909949';
const ALLOWED_BRANCH_NAME = 'Test folktuk';
const FORBIDDEN_BRANCH_NAMES = new Set([
  'folktuk production',
  'folktuk development',
  'folktuk staging',
  'main',
  'production',
  'development',
  'staging',
]);
const NEON_API_BASE_URL = 'https://console.neon.tech/api/v2';

// Private in-memory cache of verified target fingerprints for the active Node process.
// Cannot be spoofed via environment variables.
const verifiedProcessTargets = new Set();

function requireValue(configuration, name) {
  const value = configuration[name];
  if (typeof value !== 'string' || value.trim() === '') {
    throw new Error(`${name} is required to verify the integration-test database branch.`);
  }
  return value.trim();
}

function parseNeonEndpoint(value, name, pooled) {
  let url;
  try {
    url = new URL(value);
  } catch {
    throw new Error(`${name} must be a valid PostgreSQL connection URL.`);
  }

  if (
    !['postgres:', 'postgresql:'].includes(url.protocol) ||
    !url.hostname.toLowerCase().endsWith('.neon.tech')
  ) {
    throw new Error(`${name} must target a Neon PostgreSQL endpoint.`);
  }

  const sslMode = url.searchParams.get('sslmode');
  if (sslMode !== 'require' && sslMode !== 'verify-full') {
    throw new Error(`${name} must enforce sslmode=require or sslmode=verify-full.`);
  }

  const endpointLabel = url.hostname.split('.')[0];
  const endpointId = endpointLabel.replace(/-pooler$/, '');
  if (!/^ep-[a-z0-9-]+$/i.test(endpointId)) {
    throw new Error(`${name} does not identify a Neon endpoint.`);
  }
  if (pooled && endpointId === endpointLabel) {
    throw new Error(`${name} must use a Neon pooled endpoint.`);
  }
  if (!pooled && endpointId !== endpointLabel) {
    throw new Error(`${name} must use a Neon direct endpoint.`);
  }

  return { endpointId };
}

function readEnvTestFile(envFilePath = resolve(__dirname, '..', '.env.test')) {
  let contents;
  try {
    contents = readFileSync(envFilePath, 'utf8');
  } catch {
    throw new Error('Integration tests require apps/api/.env.test to verify the Neon test target.');
  }

  const parsed = {};
  const seen = new Set();
  for (const line of contents.split(/\r?\n/)) {
    const match = line.match(/^\s*(?:export\s+)?([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*?)\s*$/);
    if (!match) continue;

    const [, name] = match;
    if (
      ![
        'APP_ENV',
        'MFA_RATE_LIMIT_MAX_ATTEMPTS',
        'TEST_DATABASE_URL',
        'TEST_DIRECT_URL',
        'TEST_NEON_PROJECT_ID',
        'TEST_NEON_BRANCH_ID',
        'TEST_NEON_API_KEY',
      ].includes(name)
    ) {
      continue;
    }
    if (seen.has(name)) {
      throw new Error(`${name} is configured more than once in apps/api/.env.test.`);
    }
    seen.add(name);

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

  return parsed;
}

async function getApiResource(fetchImpl, resourceUrl, apiKey, resourceName) {
  let response;
  try {
    response = await fetchImpl(resourceUrl, {
      headers: {
        Accept: 'application/json',
        Authorization: `Bearer ${apiKey}`,
      },
      signal: AbortSignal.timeout(10_000),
    });
  } catch {
    throw new Error(`Unable to verify the Neon ${resourceName} using the Neon API.`);
  }

  if (!response.ok) {
    throw new Error(`The Neon API could not verify the configured ${resourceName}.`);
  }

  try {
    return await response.json();
  } catch {
    throw new Error(`The Neon API returned an invalid ${resourceName} response.`);
  }
}

function buildTargetFingerprint(projectId, branchId, endpointId, pooledUrl, directUrl) {
  return `${projectId}|${branchId}|${endpointId}|${pooledUrl}|${directUrl}`;
}

async function verifyTestDatabaseTarget(
  configuration,
  fetchImpl = globalThis.fetch,
  options = {},
) {
  const expectedProjectId = options.expectedProjectId ?? PINNED_NEON_PROJECT_ID;

  if (configuration.APP_ENV !== 'test') {
    throw new Error('Integration tests require APP_ENV=test.');
  }
  if (configuration.NODE_ENV !== undefined && configuration.NODE_ENV !== 'test') {
    throw new Error('Integration tests require NODE_ENV=test.');
  }

  const projectId = requireValue(configuration, 'TEST_NEON_PROJECT_ID');
  const branchId = requireValue(configuration, 'TEST_NEON_BRANCH_ID');

  if (!/^[a-z0-9-]+$/i.test(projectId) || !/^br-[a-z0-9-]+$/i.test(branchId)) {
    throw new Error('Neon project and branch identifiers have an invalid format.');
  }
  if (projectId !== expectedProjectId) {
    throw new Error(
      `TEST_NEON_PROJECT_ID must match the designated FolkTuk test project (${expectedProjectId}).`,
    );
  }

  const rawPooledUrl = requireValue(configuration, 'TEST_DATABASE_URL');
  const rawDirectUrl = requireValue(configuration, 'TEST_DIRECT_URL');
  const pooled = parseNeonEndpoint(rawPooledUrl, 'TEST_DATABASE_URL', true);
  const direct = parseNeonEndpoint(rawDirectUrl, 'TEST_DIRECT_URL', false);

  if (pooled.endpointId !== direct.endpointId) {
    throw new Error('The testing pooled and direct URLs must target the same Neon endpoint.');
  }

  const fingerprint = buildTargetFingerprint(
    projectId,
    branchId,
    pooled.endpointId,
    rawPooledUrl,
    rawDirectUrl,
  );

  // If running against process.env where TEST_NEON_API_KEY was intentionally stripped
  // by the guarded runner, return immediately if already verified in-memory for this process,
  // or load TEST_NEON_API_KEY privately from .env.test without mutating process.env.
  let apiKey =
    typeof configuration.TEST_NEON_API_KEY === 'string' &&
    configuration.TEST_NEON_API_KEY.trim() !== ''
      ? configuration.TEST_NEON_API_KEY.trim()
      : undefined;

  if (!apiKey && configuration === process.env) {
    if (verifiedProcessTargets.has(fingerprint)) {
      return;
    }
    const diskEnv = readEnvTestFile(options.envFilePath);
    if (
      diskEnv.TEST_DATABASE_URL !== rawPooledUrl ||
      diskEnv.TEST_DIRECT_URL !== rawDirectUrl ||
      diskEnv.TEST_NEON_PROJECT_ID !== projectId ||
      diskEnv.TEST_NEON_BRANCH_ID !== branchId
    ) {
      throw new Error(
        'Active process test database configuration does not match apps/api/.env.test.',
      );
    }
    apiKey = requireValue(diskEnv, 'TEST_NEON_API_KEY');
  } else if (!apiKey) {
    throw new Error('TEST_NEON_API_KEY is required to verify the integration-test database branch.');
  }

  if (typeof fetchImpl !== 'function') {
    throw new Error('A supported fetch implementation is required to verify the Neon branch.');
  }

  const projectPath = `/projects/${encodeURIComponent(projectId)}`;
  const [branchResponse, endpointResponse] = await Promise.all([
    getApiResource(
      fetchImpl,
      `${NEON_API_BASE_URL}${projectPath}/branches/${encodeURIComponent(branchId)}`,
      apiKey,
      'branch identity',
    ),
    getApiResource(
      fetchImpl,
      `${NEON_API_BASE_URL}${projectPath}/endpoints/${encodeURIComponent(pooled.endpointId)}`,
      apiKey,
      'endpoint identity',
    ),
  ]);
  const branch = branchResponse?.branch;
  const endpoint = endpointResponse?.endpoint;

  if (branch?.id !== branchId || branch?.project_id !== expectedProjectId) {
    throw new Error('The Neon API branch identity did not match the designated test project and branch.');
  }
  if (typeof branch.name !== 'string') {
    throw new Error('The Neon API did not return a branch name.');
  }

  const normalizedBranchName = branch.name.trim().toLowerCase();
  if (FORBIDDEN_BRANCH_NAMES.has(normalizedBranchName)) {
    throw new Error('Integration tests explicitly reject Development, Staging, and Production branches.');
  }
  if (branch.name !== ALLOWED_BRANCH_NAME) {
    throw new Error('Integration tests may use only the Neon branch named Test folktuk.');
  }
  if (
    endpoint?.id !== pooled.endpointId ||
    endpoint?.project_id !== expectedProjectId ||
    endpoint?.branch_id !== branchId
  ) {
    throw new Error('The configured Neon endpoint does not belong to the verified Test folktuk branch.');
  }

  if (configuration === process.env) {
    verifiedProcessTargets.add(fingerprint);
  }
}

module.exports = {
  PINNED_NEON_PROJECT_ID,
  ALLOWED_BRANCH_NAME,
  readEnvTestFile,
  verifyTestDatabaseTarget,
};
