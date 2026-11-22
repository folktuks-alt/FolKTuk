import { defineConfig, devices } from '@playwright/test';

const webPort = process.env.WEB_PORT ?? '3001';
const webServerUrl = `http://127.0.0.1:${webPort}`;

export default defineConfig({
  testDir: './e2e',
  timeout: 180_000,
  workers: 1,
  use: {
    channel: 'chrome',
    baseURL: process.env.WEB_BASE_URL ?? webServerUrl,
    trace: 'retain-on-failure',
    ...devices['Desktop Chrome'],
  
    },
  webServer: process.env.START_WEB_SERVER === 'true'
    ? {
        command: `npm run dev -- --hostname 127.0.0.1 --port ${webPort}`,
        url: `${webServerUrl}/verify-email`,
        reuseExistingServer: true,
        timeout: 180_000,
      }
    : undefined,
});


