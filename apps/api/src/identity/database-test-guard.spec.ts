import { describe, expect, it, jest } from '@jest/globals';
import { createRequire } from 'node:module';
import { mkdtempSync, rmSync, rmdirSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import databaseTestGuard from '../../test/database-test-guard.cjs';

const require = createRequire(import.meta.url);
const { createTestProcessEnvironment } = require('../../test/run-integration.cjs') as {
  createTestProcessEnvironment: (
    testConfiguration: NodeJS.ProcessEnv,
    inheritedEnvironment?: NodeJS.ProcessEnv,
  ) => NodeJS.ProcessEnv;
};

const {
  PINNED_NEON_PROJECT_ID,
  readEnvTestFile,
  verifyTestDatabaseTarget,
} = databaseTestGuard as {
  PINNED_NEON_PROJECT_ID: string;
  readEnvTestFile: (envFilePath?: string) => NodeJS.ProcessEnv;
  verifyTestDatabaseTarget: (
    configuration: NodeJS.ProcessEnv,
    fetchImpl?: typeof fetch,
    options?: { expectedProjectId?: string; envFilePath?: string },
  ) => Promise<void>;
};

const configuration: NodeJS.ProcessEnv = {
  APP_ENV: 'test',
  TEST_DATABASE_URL:
    'postgresql://test:test@ep-folktuk-pooler.c-2.us-east-1.aws.neon.tech/test?sslmode=require',
  TEST_DIRECT_URL:
    'postgresql://test:test@ep-folktuk.c-2.us-east-1.aws.neon.tech/test?sslmode=require',
  TEST_NEON_PROJECT_ID: PINNED_NEON_PROJECT_ID,
  TEST_NEON_BRANCH_ID: 'br-testbranch',
  TEST_NEON_API_KEY: 'test-api-key',
};

function withTemporaryEnvironmentFile(contents: string, callback: (filePath: string) => void) {
  const directory = mkdtempSync(join(tmpdir(), 'folktuk-env-test-'));
  const filePath = join(directory, '.env.test');
  try {
    writeFileSync(filePath, contents);
    callback(filePath);
  } finally {
    rmSync(filePath, { force: true });
    rmdirSync(directory);
  }
}

function createNeonApiFetch(
  branchName = 'Test folktuk',
  endpointBranchId = 'br-testbranch',
  projectId = PINNED_NEON_PROJECT_ID,
) {
  return jest.fn(async (input: RequestInfo | URL) => {
    const url = String(input);
    if (url.endsWith('/branches/br-testbranch')) {
      return new Response(
        JSON.stringify({
          branch: { id: 'br-testbranch', project_id: projectId, name: branchName },
        }),
        { status: 200 },
      );
    }
    if (url.endsWith('/endpoints/ep-folktuk')) {
      return new Response(
        JSON.stringify({
          endpoint: {
            id: 'ep-folktuk',
            project_id: projectId,
            branch_id: endpointBranchId,
          },
        }),
        { status: 200 },
      );
    }
    throw new Error('Unexpected Neon API request.');
  }) as typeof fetch;
}

describe('integration database branch guard', () => {
  it('strips matching quotes when reading .env.test values', () => {
    const directUrl = 'postgresql://test:test@ep-folktuk.c-2.us-east-1.aws.neon.tech/test?sslmode=require';

    withTemporaryEnvironmentFile(
      `APP_ENV=test\nTEST_DIRECT_URL="${directUrl}"\n`,
      (filePath) => {
        expect(readEnvTestFile(filePath).TEST_DIRECT_URL).toBe(directUrl);
      },
    );
  });

  it('rejects duplicate .env.test settings instead of allowing a later value to override the direct URL', () => {
    withTemporaryEnvironmentFile(
      [
        'APP_ENV=test',
        'TEST_DIRECT_URL="postgresql://test:test@ep-folktuk.c-2.us-east-1.aws.neon.tech/test?sslmode=require"',
        'TEST_DIRECT_URL="postgresql://test:test@ep-<placeholder>.c-2.us-east-1.aws.neon.tech/test?sslmode=require"',
        '',
      ].join('\n'),
      (filePath) => {
        expect(() => readEnvTestFile(filePath)).toThrow(
          'TEST_DIRECT_URL is configured more than once in apps/api/.env.test.',
        );
      },
    );
  });

  it('verifies both endpoint and branch identity against the Neon API for the pinned project', async () => {
    const fetchImpl = createNeonApiFetch();

    await expect(
      verifyTestDatabaseTarget(configuration, fetchImpl),
    ).resolves.toBeUndefined();

    expect(fetchImpl).toHaveBeenCalledTimes(2);
    expect(fetchImpl).toHaveBeenCalledWith(
      `https://console.neon.tech/api/v2/projects/${PINNED_NEON_PROJECT_ID}/branches/br-testbranch`,
      expect.objectContaining({
        headers: expect.objectContaining({ Authorization: 'Bearer test-api-key' }),
      }),
    );
    expect(fetchImpl).toHaveBeenCalledWith(
      `https://console.neon.tech/api/v2/projects/${PINNED_NEON_PROJECT_ID}/endpoints/ep-folktuk`,
      expect.any(Object),
    );
  });

  it('rejects a direct URL containing an unexpanded endpoint placeholder before contacting Neon', async () => {
    const fetchImpl = createNeonApiFetch();
    const invalidDirectUrl = configuration.TEST_DIRECT_URL!.replace(
      'ep-folktuk.',
      'ep-<placeholder>.',
    );

    await expect(
      verifyTestDatabaseTarget(
        { ...configuration, TEST_DIRECT_URL: invalidDirectUrl },
        fetchImpl,
      ),
    ).rejects.toThrow('TEST_DIRECT_URL must be a valid PostgreSQL connection URL.');
    expect(fetchImpl).not.toHaveBeenCalled();
  });

  it('rejects a direct URL that does not match the pooled endpoint before contacting Neon', async () => {
    const fetchImpl = createNeonApiFetch();
    const otherDirectUrl = configuration.TEST_DIRECT_URL!.replace(
      'ep-folktuk.',
      'ep-other.',
    );

    await expect(
      verifyTestDatabaseTarget(
        { ...configuration, TEST_DIRECT_URL: otherDirectUrl },
        fetchImpl,
      ),
    ).rejects.toThrow(
      'The testing pooled and direct URLs must target the same Neon endpoint.',
    );
    expect(fetchImpl).not.toHaveBeenCalled();
  });

  it('rejects a Neon project ID that does not match the pinned FolkTuk test project', async () => {
    const fetchImpl = createNeonApiFetch('Test folktuk', 'br-testbranch', 'other-project-id');

    await expect(
      verifyTestDatabaseTarget(
        { ...configuration, TEST_NEON_PROJECT_ID: 'other-project-id' },
        fetchImpl,
      ),
    ).rejects.toThrow('TEST_NEON_PROJECT_ID must match the designated FolkTuk test project');
    expect(fetchImpl).not.toHaveBeenCalled();
  });

  it.each([
    'folktuk production',
    'Folktuk development',
    'Folktuk staging',
    'main',
    'production',
    'development',
    'staging',
  ])('explicitly rejects the %s Neon branch', async (branchName) => {
    await expect(
      verifyTestDatabaseTarget(configuration, createNeonApiFetch(branchName)),
    ).rejects.toThrow(/reject|only the Neon branch/);
  });

  it('fails closed when the verified endpoint belongs to another branch', async () => {
    await expect(
      verifyTestDatabaseTarget(
        configuration,
        createNeonApiFetch('Test folktuk', 'other-branch'),
      ),
    ).rejects.toThrow(
      'The configured Neon endpoint does not belong to the verified Test folktuk branch.',
    );
  });

  it('does not allow bypassing verification via FOLKTUK_INTEGRATION_TARGET_VERIFIED', async () => {
    const fetchImpl = createNeonApiFetch();
    const bypassAttempt: NodeJS.ProcessEnv = {
      ...configuration,
      TEST_NEON_API_KEY: undefined,
      FOLKTUK_INTEGRATION_TARGET_VERIFIED: 'true',
    };

    await expect(
      verifyTestDatabaseTarget(bypassAttempt, fetchImpl),
    ).rejects.toThrow('TEST_NEON_API_KEY is required');
    expect(fetchImpl).not.toHaveBeenCalled();
  });

  it('does not make API requests when branch identity configuration is missing', async () => {
    const fetchImpl = createNeonApiFetch();
    const incompleteConfiguration = { ...configuration, TEST_NEON_BRANCH_ID: undefined };

    await expect(
      verifyTestDatabaseTarget(incompleteConfiguration, fetchImpl),
    ).rejects.toThrow('TEST_NEON_BRANCH_ID is required');
    expect(fetchImpl).not.toHaveBeenCalled();
  });

  it('does not fall back to a generic Neon API key', async () => {
    const fetchImpl = createNeonApiFetch();
    const missingTestKey = {
      ...configuration,
      TEST_NEON_API_KEY: undefined,
      NEON_API_KEY: 'generic-api-key',
    };

    await expect(verifyTestDatabaseTarget(missingTestKey, fetchImpl)).rejects.toThrow(
      'TEST_NEON_API_KEY is required',
    );
    expect(fetchImpl).not.toHaveBeenCalled();
  });

  it('isolates the integration child from inherited secrets and never sets a boolean bypass flag', () => {
    const childEnvironment = createTestProcessEnvironment(configuration, {
      PATH: 'test-path',
      NEON_API_KEY: 'production-neon-key',
      TEST_NEON_API_KEY: 'test-neon-key',
      JWT_SECRET: 'production-jwt-secret',
      DATABASE_URL: 'production-database-url',
      DIRECT_URL: 'production-direct-url',
      PRODUCTION_DATABASE_URL: 'production-database-url',
      PRODUCTION_DIRECT_URL: 'production-direct-url',
      MFA_TOTP_KEYRING_JSON: 'production-totp-keyring',
    });

    expect(childEnvironment).toMatchObject({
      APP_ENV: 'test',
      NODE_ENV: 'test',
      TEST_DATABASE_URL: configuration.TEST_DATABASE_URL,
      TEST_DIRECT_URL: configuration.TEST_DIRECT_URL,
      TEST_NEON_PROJECT_ID: configuration.TEST_NEON_PROJECT_ID,
      TEST_NEON_BRANCH_ID: configuration.TEST_NEON_BRANCH_ID,
      PATH: 'test-path',
      MFA_TOTP_ACTIVE_KEY_VERSION: 'v1',
    });
    for (const name of [
      'FOLKTUK_INTEGRATION_TARGET_VERIFIED',
      'NEON_API_KEY',
      'JWT_SECRET',
      'TEST_NEON_API_KEY',
      'DATABASE_URL',
      'DIRECT_URL',
      'PRODUCTION_DATABASE_URL',
      'PRODUCTION_DIRECT_URL',
    ]) {
      expect(childEnvironment).not.toHaveProperty(name);
    }

    const keyRing = JSON.parse(childEnvironment.MFA_TOTP_KEYRING_JSON!);
    expect(Object.keys(keyRing)).toEqual(['v1']);
    expect(Buffer.from(keyRing.v1, 'base64url')).toHaveLength(32);
    expect(childEnvironment.MFA_TOTP_KEYRING_JSON).not.toBe('production-totp-keyring');
  });
});
