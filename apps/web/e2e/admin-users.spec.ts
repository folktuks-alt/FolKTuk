import { expect, test, type Page } from '@playwright/test';

const user = {
  id: 'legal-reviewer',
  email: 'reviewer@example.test',
  createdAt: '2025-03-04T12:00:00.000Z',
  profile: {
    username: 'f@legal_reviewer',
    displayName: 'Legal Reviewer',
    bio: null,
    avatarUrl: null,
    bannerUrl: null,
  },
};

async function authenticate(page: Page, roles: string[] = ['LEGAL_PRIVACY_OFFICER']) {
  await page.route('**/identity/refresh', (route) =>
    route.fulfill({ json: { accessToken: 'transient-user-admin-token' } }),
  );
  await page.route('**/identity/me', (route) => route.fulfill({ json: user }));
  await page.route('**/identity/policies', (route) =>
    route.fulfill({ json: { allAccepted: true, missingPolicies: [] } }),
  );
  await page.route('**/identity/me/reviewer-roles', (route) =>
    route.fulfill({ json: { roles } }),
  );
}

test.describe('Admin User Management', () => {
  test('Legal Privacy Officer navigation exposes only the existing known-ID apply workflow', async ({ page }) => {
    await authenticate(page);
    let releaseResponse: () => void = () => {};
    const pendingResponse = new Promise<void>((resolve) => {
      releaseResponse = resolve;
    });
    let requestedUrl = '';
    let requestedBody: unknown;
    const requestedPaths: string[] = [];
    page.on('request', (request) => {
      const url = new URL(request.url());
      requestedPaths.push(url.pathname);
    });
    await page.route('**/identity/account-management/known-user-42/legal-hold', async (route) => {
      expect(route.request().method()).toBe('POST');
      requestedUrl = new URL(route.request().url()).pathname;
      requestedBody = route.request().postDataJSON();
      await pendingResponse;
      await route.fulfill({
        json: {
          id: 'hold-42',
          userId: 'known-user-42',
          reason: 'LEGAL_PROCESS',
          createdAt: '2026-11-26T09:00:00.000Z',
        },
      });
    });
    page.on('dialog', async (dialog) => {
      expect(dialog.message()).toBe(
        'Confirm apply of a legal process legal hold for account known-user-42?',
      );
      await dialog.accept();
    });

    await page.goto('/admin');
    await expect(page.getByRole('link', { name: 'User Management' })).toBeVisible();
    await page.getByRole('link', { name: 'User Management' }).click();
    await page.waitForURL('**/admin/users');
    await expect(page.getByRole('heading', { name: 'User Management' })).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Administrative user directory unavailable' })).toBeVisible();
    await expect(page.getByText(/no user-result pagination/i)).toBeVisible();
    await expect(page.getByRole('button', { name: 'Next page' })).toHaveCount(0);

    await page.getByLabel('Target user ID').fill('known-user-42');
    await page.getByLabel('Reason').selectOption('LEGAL_PROCESS');
    await page.getByRole('button', { name: 'Apply legal hold' }).click();
    await expect(page.getByRole('button', { name: 'Applying legal hold…' })).toBeDisabled();
    releaseResponse();

    await expect(page.getByText('Account legal hold applied.', { exact: true })).toBeVisible();
    expect(requestedUrl).toBe('/identity/account-management/known-user-42/legal-hold');
    expect(requestedBody).toEqual({ reason: 'LEGAL_PROCESS' });
    expect(requestedPaths.some((path) => path.startsWith('/users/'))).toBe(false);
  });

  test('Legal Privacy Officer can release a known account hold using the existing reason DTO', async ({ page }) => {
    await authenticate(page);
    let requestBody: unknown;
    await page.route('**/identity/account-management/known-user-17/legal-hold/release', async (route) => {
      expect(route.request().method()).toBe('POST');
      requestBody = route.request().postDataJSON();
      await route.fulfill({ json: { id: 'hold-17', releasedAt: '2026-11-26T09:10:00.000Z' } });
    });
    page.on('dialog', async (dialog) => {
      expect(dialog.message()).toBe(
        'Confirm release of a privacy obligation legal hold for account known-user-17?',
      );
      await dialog.accept();
    });

    await page.goto('/admin/users');
    await page.getByLabel('Target user ID').fill('known-user-17');
    await page.getByLabel('Action').selectOption('RELEASE');
    await page.getByLabel('Reason').selectOption('PRIVACY_OBLIGATION');
    await page.getByRole('button', { name: 'Release legal hold' }).click();

    await expect(page.getByText('Account legal hold released.', { exact: true })).toBeVisible();
    expect(requestBody).toEqual({ reason: 'PRIVACY_OBLIGATION' });
  });

  for (const roles of [[], ['INVESTIGATOR'], ['REVIEWER_ADMINISTRATOR']]) {
    test(`denies User Management for roles ${roles.join(',') || 'without reviewer grants'}`, async ({ page }) => {
      await authenticate(page, roles);
      let actionRequested = false;
      await page.route('**/identity/account-management/**', (route) => {
        actionRequested = true;
        return route.fulfill({ json: {} });
      });

      await page.goto('/admin/users');

      await expect(page.getByRole('heading', { name: 'Access denied' })).toBeVisible();
      await expect(page.getByRole('link', { name: 'User Management' })).toHaveCount(0);
      expect(actionRequested).toBe(false);
    });
  }

  test('surfaces request failures and requires confirmation again before retry', async ({ page }) => {
    await authenticate(page);
    let attempts = 0;
    await page.route('**/identity/account-management/retry-user/legal-hold', async (route) => {
      attempts += 1;
      if (attempts === 1) {
        await route.fulfill({ status: 503, json: { message: 'Legal-hold service temporarily unavailable.' } });
        return;
      }
      await route.fulfill({ json: { id: 'hold-retry', userId: 'retry-user' } });
    });
    let confirmations = 0;
    page.on('dialog', async (dialog) => {
      confirmations += 1;
      await dialog.accept();
    });

    await page.goto('/admin/users');
    await page.getByLabel('Target user ID').fill('retry-user');
    await page.getByRole('button', { name: 'Apply legal hold' }).click();
    await expect(page.getByText('Legal-hold service temporarily unavailable.', { exact: true })).toBeVisible();
    await page.getByRole('button', { name: 'Retry legal-hold request' }).click();

    await expect(page.getByText('Account legal hold applied.', { exact: true })).toBeVisible();
    expect(attempts).toBe(2);
    expect(confirmations).toBe(2);
  });

  test('expired sessions cannot access User Management or persist credentials', async ({ page }) => {
    await page.route('**/identity/refresh', (route) =>
      route.fulfill({ status: 401, json: { message: 'Session expired' } }),
    );

    await page.goto('/admin/users');

    await expect(page.getByRole('heading', { name: 'Sign in required' })).toBeVisible();
    await expect(page.getByRole('heading', { name: 'User Management' })).toHaveCount(0);
    const stored = await page.evaluate(() => ({
      local: Object.values(localStorage),
      session: Object.values(sessionStorage),
    }));
    expect(stored).toEqual({ local: [], session: [] });
  });
});
