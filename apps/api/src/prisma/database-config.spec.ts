import { describe, expect, it } from '@jest/globals';
import {
  getEnvironmentFileName,
  getPrismaDatasourceUrl,
  getRuntimeDatabaseUrl,
} from './database-config';

const developmentEnvironment = {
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
  APP_ENV: 'production',
  DATABASE_URL: 'postgresql://test:test@ep-prod-pooler.c-2.aws.neon.tech/neondb?sslmode=require',
  DIRECT_URL: 'postgresql://test:test@ep-prod.c-2.aws.neon.tech/neondb?sslmode=require',
};

describe('database environment safety', () => {
  it('selects only the environment-specific dotenv file', () => {
    expect(getEnvironmentFileName({ APP_ENV: 'development' }))
      .toBe('.env.development');
    expect(getEnvironmentFileName({ APP_ENV: 'test' }))
      .toBe('.env.test');
    expect(getEnvironmentFileName({ APP_ENV: 'production' }))
      .toBe('.env.production');
    expect(getEnvironmentFileName({ NODE_ENV: 'test' }))
      .toBe('.env.test');
  });

  it('uses the pooled development URL at runtime', () => {
    expect(getRuntimeDatabaseUrl(developmentEnvironment))
      .toBe(developmentEnvironment.DATABASE_URL);
  });

  it('requires and selects a separate test branch without falling back to development', () => {
    expect(getRuntimeDatabaseUrl({
      ...testEnvironment,
      DATABASE_URL: developmentEnvironment.DATABASE_URL,
      DIRECT_URL: developmentEnvironment.DIRECT_URL,
    })).toBe(testEnvironment.TEST_DATABASE_URL);

    expect(() => getRuntimeDatabaseUrl({
      NODE_ENV: 'test',
      APP_ENV: 'test',
      DATABASE_URL: developmentEnvironment.DATABASE_URL,
    })).toThrow('TEST_DATABASE_URL must be configured');
    expect(() => getRuntimeDatabaseUrl({
      NODE_ENV: 'test',
      APP_ENV: 'test',
      TEST_DATABASE_URL: '',
      DATABASE_URL: developmentEnvironment.DATABASE_URL,
    })).toThrow('TEST_DATABASE_URL must be configured');
  });

  it('rejects a test URL that shares a branch endpoint with development', () => {
    expect(() => getRuntimeDatabaseUrl({
      ...testEnvironment,
      DATABASE_URL: testEnvironment.TEST_DATABASE_URL,
    })).toThrow('separate Neon branch');
  });

  it('rejects a test URL that shares a branch endpoint with production', () => {
    expect(() => getRuntimeDatabaseUrl({
      ...testEnvironment,
      PRODUCTION_DATABASE_URL: testEnvironment.TEST_DATABASE_URL,
    })).toThrow('separate Neon branch');
    expect(() => getRuntimeDatabaseUrl({
      ...testEnvironment,
      PRODUCTION_DIRECT_URL: testEnvironment.TEST_DIRECT_URL,
    })).toThrow('separate Neon branch');
  });

  it('does not allow a production process to select the testing branch', () => {
    expect(() => getRuntimeDatabaseUrl({
      NODE_ENV: 'production',
      APP_ENV: 'test',
      TEST_DATABASE_URL: testEnvironment.TEST_DATABASE_URL,
    })).toThrow('Production processes cannot use APP_ENV=test');
  });

  it('does not allow test processes to select development configuration', () => {
    expect(() => getRuntimeDatabaseUrl({
      NODE_ENV: 'test',
      APP_ENV: 'development',
      TEST_DATABASE_URL: testEnvironment.TEST_DATABASE_URL,
    })).toThrow('Tests must use APP_ENV=test');
  });

  it('requires a direct URL for Prisma schema and migration commands', () => {
    expect(getPrismaDatasourceUrl(
      ['prisma', 'migrate', 'deploy'],
      developmentEnvironment,
    )).toBe(developmentEnvironment.DIRECT_URL);
    expect(() => getPrismaDatasourceUrl(
      ['prisma', 'db', 'pull'],
      { APP_ENV: 'development', DATABASE_URL: developmentEnvironment.DATABASE_URL },
    )).toThrow('DIRECT_URL must be configured');
  });

  it('blocks production migrations until a protected approval workflow exists', () => {
    expect(() => getPrismaDatasourceUrl(
      ['prisma', 'migrate', 'deploy'],
      productionEnvironment,
    )).toThrow('protected deployment workflow with human approval');
  });

  it('uses only the testing branch direct URL for test migration commands', () => {
    expect(getPrismaDatasourceUrl(
      ['prisma', 'migrate', 'deploy'],
      { ...developmentEnvironment, ...testEnvironment },
    )).toBe(testEnvironment.TEST_DIRECT_URL);
    expect(() => getPrismaDatasourceUrl(
      ['prisma', 'migrate', 'deploy'],
      {
        ...developmentEnvironment,
        ...testEnvironment,
        TEST_DATABASE_URL: developmentEnvironment.DATABASE_URL,
        TEST_DIRECT_URL: developmentEnvironment.DIRECT_URL,
      },
    )).toThrow('separate Neon branch');
  });

  it('rejects a pooled URL for direct database operations', () => {
    expect(() => getPrismaDatasourceUrl(
      ['prisma', 'migrate', 'dev'],
      { APP_ENV: 'development', DIRECT_URL: developmentEnvironment.DATABASE_URL },
    )).toThrow('direct endpoint');
  });

  it('uses a loopback-only placeholder for Prisma generation without database credentials', () => {
    expect(getPrismaDatasourceUrl(['prisma', 'generate'], {}))
      .toContain('@127.0.0.1:5432/folktuk_schema_only');
  });
});
