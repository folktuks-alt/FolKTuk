import { expect, test, type Page } from '@playwright/test';

const user = {
  id: 'security-owner',
  email: 'owner@example.test',
  createdAt: '2025-03-04T12:00:00.000Z',
  profile: {
    username: 'f@owner_id',
    displayName: 'Account Owner',
    bio: null,
    avatarUrl: null,
    bannerUrl: null,
  },
};

type SessionFixture = {
  id: string;
  createdAt: string;
  lastRefreshedAt: string;
  idleExpiresAt: string;
  absoluteExpiresAt: string;
  deviceLabel: string | null;
  browserDescription: string;
  operatingSystemDescription: string;
  ipHint: string | null;
  current: boolean;
};

const currentSession: SessionFixture = {
  id: 'owner-current-session',
  createdAt: '2026-11-25T10:00:00.000Z',
  lastRefreshedAt: '2026-11-26T09:00:00.000Z',
  idleExpiresAt: '2026-11-27T09:00:00.000Z',
  absoluteExpiresAt: '2026-12-25T10:00:00.000Z',
  deviceLabel: null,
  browserDescription: 'Firefox',
  operatingSystemDescription: 'Linux',
  ipHint: null,
  current: true,
};

const otherSession = (id: string, browserDescription: string): SessionFixture => ({
  ...currentSession,
  id,
  browserDescription,
  current: false,
});

async function authenticate(page: Page) {
  await page.route('**/identity/refresh', (route) =>
    route.fulfill({ json: { accessToken: 'transient-security-access-token' } }),
  );
  await page.route('**/identity/me', (route) => route.fulfill({ json: user }));
  await page.route('**/identity/policies', (route) =>
    route.fulfill({ json: { allAccepted: true, missingPolicies: [] } }),
  );
  await page.route('**/identity/me/reviewer-roles', (route) =>
    route.fulfill({ json: { roles: [] } }),
  );
}

async function mockSessions(page: Page, sessions: SessionFixture[]) {
  await page.route('**/identity/sessions', (route) => route.fulfill({ json: sessions }));
}

async function mockMfaStatus(page: Page, enabled = false) {
  await page.route('**/identity/mfa/status', (route) =>
    route.fulfill({
      json: {
        enabled,
        enrollmentPending: false,
        activatedAt: enabled ? '2026-01-01T00:00:00.000Z' : null,
      },
    }),
  );
}

test.describe('Admin My Account & Security', () => {
  test('shows only the authenticated user account and available owner security controls', async ({ page }) => {
    await authenticate(page);
    await mockSessions(page, []);
    await mockMfaStatus(page);

    await page.goto('/admin/security');

    await expect(page.getByRole('heading', { name: 'Account & Security' })).toBeVisible();
    await expect(page.getByRole('link', { name: 'My Account & Security' })).toBeVisible();
    const main = page.getByRole('main');
    await expect(main.getByText('Account Owner')).toBeVisible();
    await expect(main.getByText('f@owner_id')).toBeVisible();
    await expect(main.getByText('owner@example.test')).toBeVisible();
    await expect(page.getByText('No active sessions found.')).toBeVisible();
    await expect(page.getByText('Two-factor authentication is not enabled.', { exact: false })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Set up authenticator' })).toHaveCount(0);
    await expect(page.getByText('CODE-1')).toHaveCount(0);
    const stored = await page.evaluate(() => JSON.stringify({
      local: Object.values(localStorage),
      session: Object.values(sessionStorage),
    }));
    expect(stored).not.toContain('transient-security-access-token');
    expect(stored).toBe('{"local":[],"session":[]}');
  });

  test('identifies the current session and confirms individual and bulk revocation', async ({ page }) => {
    await authenticate(page);
    let activeSessions = [
      currentSession,
      otherSession('session-other', 'Chrome'),
      otherSession('session-third', 'Safari'),
    ];
    await page.route('**/identity/sessions', (route) => route.fulfill({ json: activeSessions }));
    await mockMfaStatus(page);
    let individualRevocations = 0;
    let bulkRevocations = 0;
    await page.route('**/identity/sessions/session-other', async (route) => {
      expect(route.request().method()).toBe('DELETE');
      individualRevocations += 1;
      activeSessions = activeSessions.filter(({ id }) => id !== 'session-other');
      await route.fulfill({ json: { revoked: true } });
    });
    await page.route('**/identity/sessions/others', async (route) => {
      expect(route.request().method()).toBe('DELETE');
      bulkRevocations += 1;
      activeSessions = activeSessions.filter(({ current }) => current);
      await route.fulfill({ json: { revokedCount: 1 } });
    });
    const confirmationMessages: string[] = [];
    page.on('dialog', async (dialog) => {
      confirmationMessages.push(dialog.message());
      await dialog.accept();
    });

    await page.goto('/admin/security');
    const security = page.getByRole('region', { name: 'Account security' });
    await expect(security.getByText('(This session)')).toBeVisible();
    await expect(security).toContainText('Firefox');
    await expect(security).toContainText('Chrome');

    const chromeSession = security.locator('li').filter({ hasText: 'Chrome' });
    await chromeSession.getByRole('button', { name: 'Revoke', exact: true }).click();
    await expect(security).toContainText('Session revoked.');
    await expect(security).not.toContainText('Chrome');
    await security.getByRole('button', { name: 'Revoke other sessions' }).click();
    await expect(security).toContainText('1 other session revoked.');
    await expect(security).not.toContainText('Safari');
    expect(individualRevocations).toBe(1);
    expect(bulkRevocations).toBe(1);
    expect(confirmationMessages).toEqual([
      'Revoke this session? The device will need to sign in again.',
      'Revoke 1 other active session?',
    ]);
  });

  test('changes the authenticated user password with step-up proof and confirmation', async ({ page }) => {
    await authenticate(page);
    await mockSessions(page, []);
    await mockMfaStatus(page, true);
    await page.route('**/identity/mfa/step-up', async (route) => {
      expect(route.request().postDataJSON()).toEqual({
        action: 'password.change',
        password: 'current-password',
        code: '654321',
      });
      await route.fulfill({ json: { assertion: 'single-use-step-up-proof' } });
    });
    await page.route('**/identity/password', async (route) => {
      expect(route.request().method()).toBe('PATCH');
      expect(route.request().headers()['x-step-up-assertion']).toBe('single-use-step-up-proof');
      expect(route.request().postDataJSON()).toEqual({
        currentPassword: 'current-password',
        newPassword: 'new-password-123',
      });
      await route.fulfill({ json: { changed: true } });
    });
    page.on('dialog', async (dialog) => {
      expect(dialog.message()).toBe('Change your password and sign out all active sessions?');
      await dialog.accept();
    });

    await page.goto('/admin/security');
    const security = page.getByRole('region', { name: 'Account security' });
    await security.getByLabel('Current password').fill('current-password');
    await security.getByLabel('Authenticator or backup code').fill('654321');
    await security.getByLabel('New password', { exact: true }).fill('new-password-123');
    await security.getByLabel('Confirm new password').fill('new-password-123');
    await security.getByRole('button', { name: 'Change password' }).click();

    await page.waitForURL(/\/login\?passwordChanged=1$/);
    await expect(page.getByRole('status')).toContainText('Your password was changed and active sessions were revoked.');
  });

  test('disables MFA only after step-up and confirmation without rendering secret responses', async ({ page }) => {
    await authenticate(page);
    await mockSessions(page, []);
    await mockMfaStatus(page, true);
    await page.route('**/identity/mfa/step-up', async (route) => {
      expect(route.request().postDataJSON()).toEqual({
        action: 'mfa.disable',
        password: 'current-password',
        code: '123456',
      });
      await route.fulfill({ json: { assertion: 'mfa-disable-proof' } });
    });
    await page.route('**/identity/mfa/disable', async (route) => {
      expect(route.request().headers()['x-step-up-assertion']).toBe('mfa-disable-proof');
      await route.fulfill({ json: { disabled: true } });
    });
    page.on('dialog', async (dialog) => {
      expect(dialog.message()).toBe('Disable two-factor authentication and revoke your active sessions?');
      await dialog.accept();
    });

    await page.goto('/admin/security');
    const mfa = page.getByRole('region', { name: 'Two-factor authentication' });
    await expect(mfa).toContainText('Authenticator-based two-factor authentication is enabled.');
    await expect(mfa.getByRole('button', { name: 'Regenerate recovery codes' })).toHaveCount(0);
    await mfa.getByLabel('Current password').fill('current-password');
    await mfa.getByLabel('Authenticator or recovery code').fill('123456');
    await mfa.getByRole('button', { name: 'Disable two-factor authentication' }).click();
    await expect(mfa).toContainText('MFA was disabled and your sessions were revoked.');
    await expect(mfa.getByRole('button', { name: 'Sign in again' })).toBeVisible();
    await expect(mfa.getByText('mfa-disable-proof')).toHaveCount(0);
    await expect(mfa.getByText('temporary-provisioning-secret')).toHaveCount(0);
    await mfa.getByRole('button', { name: 'Sign in again' }).click();
    await page.waitForURL('**/login');
  });

  test('shows loading and empty states, then retries failed account-security requests', async ({ page }) => {
    await authenticate(page);
    let sessionAttempts = 0;
    let mfaAttempts = 0;
    let releaseInitialSessions: () => void = () => {};
    let releaseInitialMfaStatuses: () => void = () => {};
    const initialSessionsResponse = new Promise<void>((resolve) => {
      releaseInitialSessions = resolve;
    });
    const initialMfaResponses = new Promise<void>((resolve) => {
      releaseInitialMfaStatuses = resolve;
    });
    await page.route('**/identity/sessions', async (route) => {
      sessionAttempts += 1;
      if (sessionAttempts === 1) {
        await initialSessionsResponse;
        await route.fulfill({ status: 503, json: { message: 'Sessions temporarily unavailable.' } });
        return;
      }
      await route.fulfill({ json: [] });
    });
    await page.route('**/identity/mfa/status', async (route) => {
      mfaAttempts += 1;
      if (mfaAttempts <= 2) {
        await initialMfaResponses;
        await route.fulfill({ status: 503, json: { message: 'MFA status temporarily unavailable.' } });
        return;
      }
      await route.fulfill({
        json: { enabled: false, enrollmentPending: false, activatedAt: null },
      });
    });

    await page.goto('/admin/security');
    await expect(page.getByText('Loading active sessions...')).toBeVisible();
    await expect(page.getByText('Loading two-factor authentication status...')).toBeVisible();
    releaseInitialSessions();
    releaseInitialMfaStatuses();
    await expect(page.getByRole('button', { name: 'Retry security data' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Retry MFA status' })).toBeVisible();

    await page.getByRole('button', { name: 'Retry security data' }).click();
    await page.getByRole('button', { name: 'Retry MFA status' }).click();
    await expect(page.getByText('No active sessions found.')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Retry security data' })).toHaveCount(0);
    await expect(page.getByRole('button', { name: 'Retry MFA status' })).toHaveCount(0);
  });

  test('expired sessions cannot access the page and credentials are not persisted', async ({ page }) => {
    await page.route('**/identity/refresh', (route) =>
      route.fulfill({ status: 401, json: { message: 'Session expired' } }),
    );

    await page.goto('/admin/security');

    await expect(page.getByRole('heading', { name: 'Sign in required' })).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Account & Security' })).toHaveCount(0);
    const stored = await page.evaluate(() => ({
      local: Object.values(localStorage),
      session: Object.values(sessionStorage),
    }));
    expect(stored).toEqual({ local: [], session: [] });
  });
});
