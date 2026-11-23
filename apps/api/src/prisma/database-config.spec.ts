import { describe, expect, it } from '@jest/globals';
import {
  getAppEnvironment,
  getEnvironmentFileName,
  getPrismaDatasourceUrl,
  getRuntimeDatabaseUrl,
} from './database-config';

const developmentEnvironment = {
  NODE_ENV: 'development',
  APP_ENV: 'development',
  DATABASE_URL:
    'postgresql://dev:placeholder@ep-dev-pooler.c-2.aws.neon.tech/neondb?sslmode=require',
  DIRECT_URL:
    'postgresql://dev:placeholder@ep-dev.c-2.aws.neon.tech/neondb?sslmode=require',
};

const testEnvironment = {
  NODE_ENV: 'test',
  APP_ENV: 'test',
  TEST_DATABASE_URL:
    'postgresql://test:placeholder@ep-test-pooler.c-2.aws.neon.tech/neondb?sslmode=require',
  TEST_DIRECT_URL:
    'postgresql://test:placeholder@ep-test.c-2.aws.neon.tech/neondb?sslmode=require',
};

const productionEnvironment = {
  NODE_ENV: 'production',
  APP_ENV: 'production',
  DATABASE_URL:
    'postgresql://prod:placeholder@ep-prod-pooler.c-2.aws.neon.tech/neondb?sslmode=require',
  DIRECT_URL:
    'postgresql://prod:placeholder@ep-prod.c-2.aws.neon.tech/neondb?sslmode=require',
};

const stagingEnvironment = {
  NODE_ENV: 'production',
  APP_ENV: 'staging',
  STAGING_DATABASE_URL:
    'postgresql://staging:placeholder@ep-autumn-dew-zat0182t-pooler.c-2.eu-west-2.aws.neon.tech/neondb?sslmode=require',
};

const stagingMigrationWorkflowEnvironment = {
  ...stagingEnvironment,
  STAGING_DIRECT_URL:
    'postgresql://staging:placeholder@ep-autumn-dew-zat0182t.c-2.eu-west-2.aws.neon.tech/neondb?sslmode=require',
  GITHUB_ACTIONS: 'true',
  GITHUB_WORKFLOW: 'Staging database migration',
  GITHUB_JOB: 'staging-migrate',
  GITHUB_REF: 'refs/heads/main',
};

describe('database environment safety', () => {
  it('selects only the environment-specific dotenv file', () => {
    expect(getEnvironmentFileName({ APP_ENV: 'development' })).toBe('.env.development');
    expect(getEnvironmentFileName({ APP_ENV: 'test' })).toBe('.env.test');
    expect(getEnvironmentFileName({
      APP_ENV: 'staging',
      NODE_ENV: 'production',
    })).toBe('.env.staging');
    expect(getEnvironmentFileName({ APP_ENV: 'production' })).toBe('.env.production');
    expect(getEnvironmentFileName({ NODE_ENV: 'test' })).toBe('.env.test');
    expect(getEnvironmentFileName({ NODE_ENV: 'production' })).toBe('.env.production');
  });

  it('keeps strict environment identity while allowing Staging in production runtime mode', () => {
    expect(getAppEnvironment(developmentEnvironment)).toBe('development');
    expect(getAppEnvironment(testEnvironment)).toBe('test');
    expect(getAppEnvironment(productionEnvironment)).toBe('production');
    expect(getAppEnvironment(stagingEnvironment)).toBe('staging');

    expect(() =>
      getAppEnvironment({ NODE_ENV: 'development', APP_ENV: 'test' }),
    ).toThrow('APP_ENV (test) must match NODE_ENV (development)');

    expect(() =>
      getAppEnvironment({ NODE_ENV: 'development', APP_ENV: 'production' }),
    ).toThrow('APP_ENV (production) must match NODE_ENV (development)');

    expect(() =>
      getAppEnvironment({ NODE_ENV: 'test', APP_ENV: 'development' }),
    ).toThrow('APP_ENV (development) must match NODE_ENV (test)');

    expect(() =>
      getAppEnvironment({ NODE_ENV: 'test', APP_ENV: 'production' }),
    ).toThrow('APP_ENV (production) must match NODE_ENV (test)');

    expect(() =>
      getAppEnvironment({ NODE_ENV: 'production', APP_ENV: 'development' }),
    ).toThrow('APP_ENV (development) must match NODE_ENV (production)');

    expect(() =>
      getAppEnvironment({ NODE_ENV: 'production', APP_ENV: 'test' }),
    ).toThrow('APP_ENV (test) must match NODE_ENV (production)');
    expect(() =>
      getAppEnvironment({ NODE_ENV: 'test', APP_ENV: 'staging' }),
    ).toThrow('APP_ENV (staging) must match NODE_ENV (test)');
    expect(() =>
      getAppEnvironment({ NODE_ENV: 'development', APP_ENV: 'staging' }),
    ).toThrow('APP_ENV (staging) must match NODE_ENV (development)');
    expect(() =>
      getAppEnvironment({
        NODE_ENV: 'production',
        STAGING_DATABASE_URL: stagingEnvironment.STAGING_DATABASE_URL,
      }),
    ).toThrow('Staging-specific configuration requires APP_ENV=staging');
  });

  it('fails closed on unknown or unsupported NODE_ENV values', () => {
    expect(() => getAppEnvironment({ NODE_ENV: 'staging' })).toThrow(
      'NODE_ENV must be development, test, or production.',
    );
    expect(() => getAppEnvironment({ NODE_ENV: 'qa' })).toThrow(
      'NODE_ENV must be development, test, or production.',
    );
  });

  it('uses the pooled development URL at runtime', () => {
    expect(getRuntimeDatabaseUrl(developmentEnvironment)).toBe(
      developmentEnvironment.DATABASE_URL,
    );
  });

  it('uses only the pooled Staging URL at runtime and never falls back', () => {
    expect(getRuntimeDatabaseUrl(stagingEnvironment)).toBe(
      stagingEnvironment.STAGING_DATABASE_URL,
    );
    expect(() =>
      getRuntimeDatabaseUrl({
        NODE_ENV: 'production',
        APP_ENV: 'staging',
      }),
    ).toThrow('STAGING_DATABASE_URL must be configured');
    expect(() =>
      getRuntimeDatabaseUrl({
        ...stagingEnvironment,
        DATABASE_URL: developmentEnvironment.DATABASE_URL,
      }),
    ).toThrow('Staging must not receive non-Staging database configuration (DATABASE_URL)');
    expect(() =>
      getRuntimeDatabaseUrl({
        ...stagingEnvironment,
        STAGING_DIRECT_URL: stagingMigrationWorkflowEnvironment.STAGING_DIRECT_URL,
      }),
    ).toThrow('STAGING_DIRECT_URL must not be provided to the Staging runtime');
  });

  it('pins Staging runtime URLs to the approved pooled host and database', () => {
    expect(() =>
      getRuntimeDatabaseUrl({
        ...stagingEnvironment,
        STAGING_DATABASE_URL: developmentEnvironment.DATABASE_URL,
      }),
    ).toThrow('must target the approved Staging branch');
    expect(() =>
      getRuntimeDatabaseUrl({
        ...stagingEnvironment,
        STAGING_DATABASE_URL:
          'postgresql://staging:placeholder@ep-autumn-dew-zat0182t-pooler.c-2.eu-west-2.aws.neon.tech/otherdb?sslmode=require',
      }),
    ).toThrow('must target the approved Staging database');
    expect(() =>
      getRuntimeDatabaseUrl({
        ...stagingEnvironment,
        STAGING_DATABASE_URL:
          'postgresql://staging:placeholder@ep-autumn-dew-zat0182t.c-2.eu-west-2.aws.neon.tech/neondb?sslmode=require',
      }),
    ).toThrow('pooled endpoint');
    expect(() =>
      getRuntimeDatabaseUrl({
        ...stagingEnvironment,
        STAGING_DATABASE_URL:
          'postgresql://staging:placeholder@ep-staging-pooler.c-2.aws.neon.tech/neondb?sslmode=disable',
      }),
    ).toThrow('sslmode=require');
  });

  it('rejects Staging URL query parameters that override the pinned endpoint', () => {
    expect(() =>
      getRuntimeDatabaseUrl({
        ...stagingEnvironment,
        STAGING_DATABASE_URL:
          'postgresql://staging:placeholder@ep-autumn-dew-zat0182t-pooler.c-2.eu-west-2.aws.neon.tech/neondb?sslmode=require&host=ep-prod.c-2.aws.neon.tech',
      }),
    ).toThrow('must not override its approved endpoint');
    expect(() =>
      getPrismaDatasourceUrl(['prisma', 'migrate', 'deploy'], {
        ...stagingMigrationWorkflowEnvironment,
        STAGING_DIRECT_URL:
          'postgresql://staging:placeholder@ep-autumn-dew-zat0182t.c-2.eu-west-2.aws.neon.tech/neondb?sslmode=require&port=5433',
      }),
    ).toThrow('must not override its approved endpoint');
  });

  it.each([
    'DATABASE_URL',
    'DIRECT_URL',
    'TEST_DATABASE_URL',
    'TEST_DIRECT_URL',
    'PRODUCTION_DATABASE_URL',
    'PRODUCTION_DIRECT_URL',
  ])('rejects non-Staging database configuration in Staging (%s)', (variable) => {
    expect(() =>
      getRuntimeDatabaseUrl({
        ...stagingEnvironment,
        [variable]: developmentEnvironment.DATABASE_URL,
      }),
    ).toThrow(`Staging must not receive non-Staging database configuration (${variable})`);
  });

  it('requires sslmode=require or verify-full on Neon database URLs', () => {
    expect(() =>
      getRuntimeDatabaseUrl({
        NODE_ENV: 'development',
        APP_ENV: 'development',
        DATABASE_URL:
          'postgresql://dev:placeholder@ep-dev-pooler.c-2.aws.neon.tech/neondb',
      }),
    ).toThrow('sslmode=require');

    expect(() =>
      getRuntimeDatabaseUrl({
        NODE_ENV: 'test',
        APP_ENV: 'test',
        TEST_DATABASE_URL:
          'postgresql://test:placeholder@ep-test-pooler.c-2.aws.neon.tech/neondb?sslmode=disable',
      }),
    ).toThrow('sslmode=require');
  });

  it('requires and selects a separate test branch without falling back to development', () => {
    expect(
      getRuntimeDatabaseUrl({
        ...testEnvironment,
        DATABASE_URL: developmentEnvironment.DATABASE_URL,
        DIRECT_URL: developmentEnvironment.DIRECT_URL,
      }),
    ).toBe(testEnvironment.TEST_DATABASE_URL);

    expect(() =>
      getRuntimeDatabaseUrl({
        NODE_ENV: 'test',
        APP_ENV: 'test',
        DATABASE_URL: developmentEnvironment.DATABASE_URL,
      }),
    ).toThrow('TEST_DATABASE_URL must be configured');
    expect(() =>
      getRuntimeDatabaseUrl({
        NODE_ENV: 'test',
        APP_ENV: 'test',
        TEST_DATABASE_URL: '',
        DATABASE_URL: developmentEnvironment.DATABASE_URL,
      }),
    ).toThrow('TEST_DATABASE_URL must be configured');
  });

  it('rejects a test URL that shares a branch endpoint with development', () => {
    expect(() =>
      getRuntimeDatabaseUrl({
        ...testEnvironment,
        DATABASE_URL: testEnvironment.TEST_DATABASE_URL,
      }),
    ).toThrow('separate Neon branch');
  });

  it('rejects a test URL that shares a branch endpoint with production', () => {
    expect(() =>
      getRuntimeDatabaseUrl({
        ...testEnvironment,
        PRODUCTION_DATABASE_URL: testEnvironment.TEST_DATABASE_URL,
      }),
    ).toThrow('separate Neon branch');
    expect(() =>
      getRuntimeDatabaseUrl({
        ...testEnvironment,
        PRODUCTION_DIRECT_URL: testEnvironment.TEST_DIRECT_URL,
      }),
    ).toThrow('separate Neon branch');
  });

  it('does not allow a production process to select the testing branch', () => {
    expect(() =>
      getRuntimeDatabaseUrl({
        NODE_ENV: 'production',
        APP_ENV: 'test',
        TEST_DATABASE_URL: testEnvironment.TEST_DATABASE_URL,
      }),
    ).toThrow('APP_ENV (test) must match NODE_ENV (production)');
  });

  it('does not allow test processes to select development configuration', () => {
    expect(() =>
      getRuntimeDatabaseUrl({
        NODE_ENV: 'test',
        APP_ENV: 'development',
        TEST_DATABASE_URL: testEnvironment.TEST_DATABASE_URL,
      }),
    ).toThrow('APP_ENV (development) must match NODE_ENV (test)');
  });

  it('requires a direct URL for Prisma schema and migration commands', () => {
    expect(
      getPrismaDatasourceUrl(['prisma', 'migrate', 'deploy'], developmentEnvironment),
    ).toBe(developmentEnvironment.DIRECT_URL);
    expect(() =>
      getPrismaDatasourceUrl(['prisma', 'db', 'pull'], {
        NODE_ENV: 'development',
        APP_ENV: 'development',
        DATABASE_URL: developmentEnvironment.DATABASE_URL,
      }),
    ).toThrow('DIRECT_URL must be configured');
  });

  it('uses only the owner-approved Staging host and database for migrations', () => {
    expect(
      getPrismaDatasourceUrl(
        ['prisma', 'migrate', 'deploy'],
        stagingMigrationWorkflowEnvironment,
      ),
    ).toBe(stagingMigrationWorkflowEnvironment.STAGING_DIRECT_URL);

    expect(() =>
      getPrismaDatasourceUrl(['prisma', 'migrate', 'deploy'], {
        ...stagingMigrationWorkflowEnvironment,
        STAGING_DIRECT_URL: developmentEnvironment.DIRECT_URL,
      }),
    ).toThrow('must target the approved Staging branch');
    expect(() =>
      getPrismaDatasourceUrl(['prisma', 'migrate', 'deploy'], {
        ...stagingMigrationWorkflowEnvironment,
        STAGING_DATABASE_URL: productionEnvironment.DATABASE_URL,
      }),
    ).toThrow('must target the approved Staging branch');
    expect(() =>
      getPrismaDatasourceUrl(['prisma', 'migrate', 'deploy'], {
        ...stagingMigrationWorkflowEnvironment,
        STAGING_DIRECT_URL:
          'postgresql://staging:placeholder@ep-autumn-dew-zat0182t.c-2.eu-west-2.aws.neon.tech/otherdb?sslmode=require',
      }),
    ).toThrow('must target the approved Staging database');
    expect(() =>
      getPrismaDatasourceUrl(['prisma', 'migrate', 'deploy'], {
        ...stagingMigrationWorkflowEnvironment,
        STAGING_DIRECT_URL: undefined,
      }),
    ).toThrow('STAGING_DIRECT_URL must be configured');
  });

  it('restricts Staging admin commands to the migration workflow context', () => {
    expect(() =>
      getPrismaDatasourceUrl(['prisma', 'migrate', 'deploy'], stagingEnvironment),
    ).toThrow('designated GitHub staging workflow context');
    expect(() =>
      getPrismaDatasourceUrl(['prisma', 'migrate', 'deploy'], {
        ...stagingEnvironment,
        STAGING_MIGRATION_APPROVED: 'true',
      }),
    ).toThrow('designated GitHub staging workflow context');

    for (const command of [
      ['prisma', 'migrate', 'dev'],
      ['prisma', 'migrate', 'reset'],
      ['prisma', 'migrate', 'deploy', 'db'],
      ['prisma', 'db', 'push'],
      ['prisma', 'db', 'execute'],
      ['prisma', 'studio'],
      ['prisma', 'introspect'],
    ]) {
      expect(() =>
        getPrismaDatasourceUrl(command, stagingMigrationWorkflowEnvironment),
      ).toThrow('disabled except for migrate deploy');
    }

    expect(() =>
      getPrismaDatasourceUrl(
        ['prisma', 'migrate', 'deploy'],
        {
          ...stagingMigrationWorkflowEnvironment,
          APP_ENV: 'production',
        },
      ),
    ).toThrow('Staging-specific configuration requires APP_ENV=staging');
  });

  it.each([
    ['prisma', 'migrate', 'deploy'],
    ['prisma', 'migrate', 'dev'],
    ['prisma', 'migrate', 'reset'],
    ['prisma', 'db', 'push'],
    ['prisma', 'db', 'pull'],
    ['prisma', 'db', 'execute'],
    ['prisma', 'studio'],
    ['prisma', 'introspect'],
  ])(
    'blocks production database administration command (%s) until a protected workflow exists',
    (...commandArgs) => {
      expect(() =>
        getPrismaDatasourceUrl(commandArgs, productionEnvironment),
      ).toThrow('Production database administration commands are disabled');
    },
  );

  it('uses only the testing branch direct URL for test migration commands', () => {
    expect(
      getPrismaDatasourceUrl(['prisma', 'migrate', 'deploy'], {
        DATABASE_URL: developmentEnvironment.DATABASE_URL,
        DIRECT_URL: developmentEnvironment.DIRECT_URL,
        ...testEnvironment,
      }),
    ).toBe(testEnvironment.TEST_DIRECT_URL);
    expect(() =>
      getPrismaDatasourceUrl(['prisma', 'migrate', 'deploy'], {
        DATABASE_URL: developmentEnvironment.DATABASE_URL,
        DIRECT_URL: developmentEnvironment.DIRECT_URL,
        ...testEnvironment,
        TEST_DATABASE_URL: developmentEnvironment.DATABASE_URL,
        TEST_DIRECT_URL: developmentEnvironment.DIRECT_URL,
      }),
    ).toThrow('separate Neon branch');
  });

  it('rejects a pooled URL for direct database operations', () => {
    expect(() =>
      getPrismaDatasourceUrl(['prisma', 'migrate', 'dev'], {
        NODE_ENV: 'development',
        APP_ENV: 'development',
        DIRECT_URL: developmentEnvironment.DATABASE_URL,
      }),
    ).toThrow('direct endpoint');
  });

  it('uses a loopback-only placeholder for Prisma generation without database credentials or in production', () => {
    expect(getPrismaDatasourceUrl(['prisma', 'generate'], {})).toContain(
      '@127.0.0.1:5432/folktuk_schema_only',
    );
    expect(
      getPrismaDatasourceUrl(['prisma', 'generate'], productionEnvironment),
    ).toContain('@127.0.0.1:5432/folktuk_schema_only');
  });
});
