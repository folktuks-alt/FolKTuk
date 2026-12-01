import {
  getAppEnvironment,
  getPrismaDatasourceUrl,
  getRuntimeDatabaseUrl,
} from './database-config';

const stagingPooledUrl =
  'postgresql://staging:secret@ep-autumn-dew-zat0182t-pooler.c-2.eu-west-2.aws.neon.tech/neondb?sslmode=verify-full';
const stagingDirectUrl =
  'postgresql://staging:secret@ep-autumn-dew-zat0182t.c-2.eu-west-2.aws.neon.tech/neondb?sslmode=verify-full';
const testPooledUrl =
  'postgresql://test:secret@ep-test-pooler.region.aws.neon.tech/testdb?sslmode=verify-full';

describe('Staging database configuration', () => {
  it('requires explicit full certificate and hostname verification', () => {
    expect(() =>
      getRuntimeDatabaseUrl({
        APP_ENV: 'staging',
        STAGING_DATABASE_URL: stagingPooledUrl.replace(
          'sslmode=verify-full',
          'sslmode=require',
        ),
      }),
    ).toThrow('must use sslmode=verify-full for certificate verification');

    expect(() =>
      getPrismaDatasourceUrl(['node', 'prisma', 'migrate', 'deploy'], {
        APP_ENV: 'staging',
        NODE_ENV: 'production',
        GITHUB_ACTIONS: 'true',
        GITHUB_WORKFLOW: 'Staging database migration',
        GITHUB_JOB: 'staging-migrate',
        GITHUB_REF: 'refs/heads/main',
        STAGING_DATABASE_URL: stagingPooledUrl,
        STAGING_DIRECT_URL: stagingDirectUrl.replace(
          'sslmode=verify-full',
          'sslmode=require',
        ),
      }),
    ).toThrow('must use sslmode=verify-full for certificate verification');
  });

  it('accepts Staging APP_ENV with production Node runtime', () => {
    expect(
      getAppEnvironment({ APP_ENV: 'staging', NODE_ENV: 'production' }),
    ).toBe('staging');
  });

  it('requires the approved pooled endpoint and excludes the direct URL at runtime', () => {
    expect(
      getRuntimeDatabaseUrl({
        APP_ENV: 'staging',
        NODE_ENV: 'production',
        STAGING_DATABASE_URL: stagingPooledUrl,
      }),
    ).toBe(stagingPooledUrl);

    expect(() =>
      getRuntimeDatabaseUrl({
        APP_ENV: 'staging',
        STAGING_DATABASE_URL: stagingPooledUrl,
        STAGING_DIRECT_URL: stagingDirectUrl,
      }),
    ).toThrow('STAGING_DIRECT_URL must not be provided to the Staging runtime.');
  });

  it('rejects fallback database variables and wrong Staging identity', () => {
    expect(() =>
      getRuntimeDatabaseUrl({
        APP_ENV: 'staging',
        STAGING_DATABASE_URL: stagingPooledUrl,
        DATABASE_URL: 'postgresql://other:secret@localhost/other',
      }),
    ).toThrow('Staging must not receive non-Staging database configuration');

    expect(() =>
      getRuntimeDatabaseUrl({
        APP_ENV: 'staging',
        STAGING_DATABASE_URL:
          'postgresql://staging:secret@other.neon.tech/neondb?sslmode=verify-full',
      }),
    ).toThrow('must target the approved Staging branch');
  });

  it('keeps Test runtime on its dedicated pooled Neon variable', () => {
    expect(
      getRuntimeDatabaseUrl({
        APP_ENV: 'test',
        NODE_ENV: 'test',
        TEST_DATABASE_URL: testPooledUrl,
      }),
    ).toBe(testPooledUrl);
    expect(() =>
      getRuntimeDatabaseUrl({
        APP_ENV: 'test',
        NODE_ENV: 'test',
        TEST_DATABASE_URL: testPooledUrl,
        DATABASE_URL: stagingPooledUrl,
      }),
    ).toThrow('must not receive database configuration for other environments');
  });

  it('uses a non-connecting schema URL for generation without credentials', () => {
    expect(
      getPrismaDatasourceUrl(['node', 'prisma', 'generate'], {
        APP_ENV: 'staging',
        NODE_ENV: 'production',
      }),
    ).toContain('folktuk_schema_only');
  });

  it('uses a non-connecting schema URL for offline commands with CI placeholders', () => {
    const ciEnvironment = {
      CI: 'true',
      DATABASE_URL: 'postgresql://folktuk:folktuk@localhost:5432/folktuk',
    };

    expect(
      getPrismaDatasourceUrl(['node', 'prisma', 'generate'], ciEnvironment),
    ).toContain('folktuk_schema_only');
    expect(
      getPrismaDatasourceUrl(['node', 'prisma', 'validate'], ciEnvironment),
    ).toContain('folktuk_schema_only');
  });

  it('does not expose the Staging direct URL to schema-only commands', () => {
    expect(() =>
      getPrismaDatasourceUrl(['node', 'prisma', 'generate'], {
        APP_ENV: 'staging',
        NODE_ENV: 'production',
        STAGING_DIRECT_URL: stagingDirectUrl,
      }),
    ).toThrow('STAGING_DIRECT_URL is restricted to the migration workflow.');
  });

  it('allows only protected main-branch migrate deploy in the Staging workflow', () => {
    const args = ['node', 'prisma', 'migrate', 'deploy'];
    const workflowEnvironment = {
      APP_ENV: 'staging',
      NODE_ENV: 'production',
      GITHUB_ACTIONS: 'true',
      GITHUB_WORKFLOW: 'Staging database migration',
      GITHUB_JOB: 'staging-migrate',
      GITHUB_REF: 'refs/heads/main',
      STAGING_DATABASE_URL: stagingPooledUrl,
      STAGING_DIRECT_URL: stagingDirectUrl,
    };

    expect(getPrismaDatasourceUrl(args, workflowEnvironment)).toBe(
      stagingDirectUrl,
    );
    expect(() =>
      getPrismaDatasourceUrl(args, {
        ...workflowEnvironment,
        GITHUB_REF: 'refs/heads/feature',
      }),
    ).toThrow('restricted to the designated GitHub staging workflow');
    expect(() =>
      getPrismaDatasourceUrl(['node', 'prisma', 'migrate', 'dev'], workflowEnvironment),
    ).toThrow('disabled except for migrate deploy');
    expect(() =>
      getPrismaDatasourceUrl(args, {
        ...workflowEnvironment,
        STAGING_DIRECT_URL:
          'postgresql://staging:secret@other.neon.tech/neondb?sslmode=verify-full',
      }),
    ).toThrow('must target the approved Staging branch');
  });
});
