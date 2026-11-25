import { describe, expect, it } from '@jest/globals';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const {
  assertApprovedTestTarget,
  assertNoForeignDatabaseEnvironment,
} = require('../../test/live-e2e-target.cjs') as {
  assertApprovedTestTarget: (configuration: NodeJS.ProcessEnv) => void;
  assertNoForeignDatabaseEnvironment: (
    environment: NodeJS.ProcessEnv,
    envFileContents: string,
  ) => void;
};

const approvedConfiguration: NodeJS.ProcessEnv = {
  APP_ENV: 'test',
  TEST_NEON_PROJECT_ID: 'divine-sun-22909949',
  TEST_NEON_BRANCH_ID: 'br-holy-bird-zahrjdja',
  TEST_DATABASE_URL:
    'postgresql://test:placeholder@ep-test-pooler.eu-west-2.aws.neon.tech/neondb?sslmode=require',
  TEST_DIRECT_URL:
    'postgresql://test:placeholder@ep-test.eu-west-2.aws.neon.tech/neondb?sslmode=verify-full',
};

describe('guarded live E2E Test target', () => {
  it('accepts only the pinned Test project, branch, database and TLS mode', () => {
    expect(() => assertApprovedTestTarget(approvedConfiguration)).not.toThrow();
  });

  it.each([
    ['APP_ENV', 'development'],
    ['TEST_NEON_PROJECT_ID', 'other-project'],
    ['TEST_NEON_BRANCH_ID', 'br-other-branch'],
    [
      'TEST_DATABASE_URL',
      'postgresql://test:placeholder@ep-test-pooler.eu-west-2.aws.neon.tech/otherdb?sslmode=require',
    ],
    [
      'TEST_DIRECT_URL',
      'postgresql://test:placeholder@ep-test.eu-west-2.aws.neon.tech/neondb?sslmode=disable',
    ],
  ])('rejects invalid %s configuration', (key, value) => {
    expect(() => assertApprovedTestTarget({
      ...approvedConfiguration,
      [key]: value,
    })).toThrow();
  });

  it.each([
    'DATABASE_URL',
    'DIRECT_URL',
    'STAGING_DATABASE_URL',
    'PRODUCTION_DATABASE_URL',
    'NEON_API_KEY',
  ])('rejects %s in the runner environment', (name) => {
    expect(() => assertNoForeignDatabaseEnvironment({ [name]: 'configured' }, ''))
      .toThrow(`rejects ${name} in the runner environment`);
  });

  it.each([
    'DATABASE_URL',
    'DIRECT_URL',
    'STAGING_DATABASE_URL',
    'PRODUCTION_DATABASE_URL',
    'NEON_API_KEY',
  ])('rejects %s in the Test environment file', (name) => {
    expect(() => assertNoForeignDatabaseEnvironment({}, `${name}=configured`))
      .toThrow(`rejects ${name} in apps/api/.env.test`);
  });

  it('allows empty foreign settings alongside Test values', () => {
    expect(() => assertNoForeignDatabaseEnvironment(
      { DATABASE_URL: '', PRODUCTION_DATABASE_URL: '  ' },
      'APP_ENV=test\nTEST_DATABASE_URL=postgresql://test.example\n',
    )).not.toThrow();
  });
});
