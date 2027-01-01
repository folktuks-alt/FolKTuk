import { defineConfig, devices } from '@playwright/test';
import { randomUUID } from 'node:crypto';
import { tmpdir } from 'node:os';
import { resolve } from 'node:path';

const apiOrigin = 'http://127.0.0.1:3000';
const webOrigin = 'http://127.0.0.1:3001';
if (!process.env.LIVE_E2E_NEXT_DIST_DIR && !process.argv.includes('--list')) {
  throw new Error('Run this live E2E configuration through the guarded API runner.');
}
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
] as const;

function minimalSystemEnvironment(nodeEnvironment: string) {
  const environment: Record<string, string> = { NODE_ENV: nodeEnvironment };
  for (const name of operatingSystemVariables) {
    const value = process.env[name];
    if (value !== undefined) environment[name] = value;
  }
  return environment;
}

const webServerEnvironment = {
  ...minimalSystemEnvironment('development'),
  NEXT_PUBLIC_API_URL: apiOrigin,
  APP_ENV: '',
  DATABASE_URL: '',
  DIRECT_URL: '',
  TEST_DATABASE_URL: '',
  TEST_DIRECT_URL: '',
  TEST_NEON_PROJECT_ID: '',
  TEST_NEON_BRANCH_ID: '',
  TEST_NEON_API_KEY: '',
  PRODUCTION_DATABASE_URL: '',
  PRODUCTION_DIRECT_URL: '',
  NEON_API_KEY: '',
  JWT_SECRET: '',
  MFA_TOTP_KEYRING_JSON: '',
  LIVE_E2E_FIXTURES: '',
  LIVE_E2E_JWT_SECRET: '',
  LIVE_E2E_API_ORIGIN: '',
  LIVE_E2E_WEB_ORIGIN: '',
  LIVE_E2E_OUTPUT_DIR: '',
  LIVE_E2E_NEXT_DIST_DIR: process.env.LIVE_E2E_NEXT_DIST_DIR ?? '',
};

const browserEnvironment = minimalSystemEnvironment('test');
const outputDirectory = process.env.LIVE_E2E_OUTPUT_DIR ??
  resolve(tmpdir(), `folktuk-live-e2e-${randomUUID()}`);

export default defineConfig({
  testDir: './e2e',
  testMatch: 'live-profile-privacy.spec.ts',
  outputDir: outputDirectory,
  timeout: 180_000,
  workers: 1,
  use: {
    ...devices['Desktop Chrome'],
    channel: 'chrome',
    baseURL: webOrigin,
    trace: 'off',
    launchOptions: { env: browserEnvironment },
  },
  webServer: {
    command: 'node ../../node_modules/next/dist/bin/next dev --hostname 127.0.0.1 --port 3001',
    url: `${webOrigin}/login`,
    reuseExistingServer: false,
    timeout: 180_000,
    env: webServerEnvironment,
  },
});
