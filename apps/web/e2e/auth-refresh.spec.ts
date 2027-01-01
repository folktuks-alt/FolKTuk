import { expect, test, type Page } from '@playwright/test';

const user = {
  id: 'auth-refresh-user',
  email: 'alex@example.com',
  createdAt: new Date().toISOString(),
  profile: {
    username: 'alex',
    displayName: 'Alex',
    bio: null,
    avatarUrl: null,
    bannerUrl: null,
  },
};

async function mockUserEndpoints(page: Page) {
  await page.route('**/identity/me', async (route) => route.fulfill({ json: user }));
  await page.route('**/identity/policies', async (route) => route.fulfill({
    json: { allAccepted: true, missingPolicies: [] },
  }));
  await page.route('**/posts?*', async (route) => route.fulfill({
    json: { items: [], nextCursor: null },
  }));
  await page.route('**/posts/trending', async (route) => route.fulfill({ json: [] }));
  await page.route('**/tags/trending', async (route) => route.fulfill({ json: [] }));
  await page.route('**/communities/joined', async (route) => route.fulfill({ json: [] }));
}

async function expectLoggedOut(page: Page) {
  await expect(page.getByRole('link', { name: 'Log in' })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Alex' })).toHaveCount(0);
  const storedValues = await page.evaluate(() => {
    const values = (storage: Storage) =>
      Array.from({ length: storage.length }, (_, index) =>
        storage.getItem(storage.key(index)!),
      );
    return [...values(localStorage), ...values(sessionStorage)];
  });
  expect(storedValues.some((value) => value?.startsWith('in-memory-token-'))).toBe(false);
}

test.describe('authentication session refresh', () => {
  test('completes initial session hydration and clears the loading state', async ({ page }) => {
    let finishRefresh!: () => void;
    const refreshGate = new Promise<void>((resolve) => {
      finishRefresh = resolve;
    });
    await page.route('**/identity/refresh', async (route) => {
      await refreshGate;
      await route.fulfill({ json: { accessToken: 'in-memory-token-hydrated' } });
    });
    await page.route('**/identity/me', async (route) => route.fulfill({ json: user }));
    await page.route('**/identity/policies', async (route) => route.fulfill({
      json: { allAccepted: true, missingPolicies: [] },
    }));

    await page.goto('/');
    await expect(page.locator('nav[aria-busy="true"]')).toBeVisible();
    finishRefresh();
    await expect(page.locator('nav[aria-busy="false"]')).toBeVisible();
    await expect(page.getByRole('link', { name: 'Alex' })).toBeVisible();
  });

  test('clears React auth state when a refresh responds with HTTP failure', async ({ page }) => {
    await mockUserEndpoints(page);
    let refreshRequests = 0;
    await page.route('**/search?*', async (route) => route.fulfill({
      status: 401,
      json: { message: 'Session expired' },
    }));
    await page.route('**/identity/refresh', async (route) => {
      refreshRequests += 1;
      if (refreshRequests === 1) {
        await route.fulfill({ json: { accessToken: 'in-memory-token-initial' } });
        return;
      }
      await route.fulfill({ status: 401, json: { message: 'Session expired' } });
    });

    await page.goto('/');
    await expect(page.getByRole('link', { name: 'Alex' })).toBeVisible();
    await page.getByRole('textbox', { name: 'Search posts and communities' }).fill('session');

    await expectLoggedOut(page);
    expect(refreshRequests).toBe(2);
  });

  test('clears React auth state when refresh fails with a network error', async ({ page }) => {
    let refreshRequests = 0;
    await mockUserEndpoints(page);
    await page.route('**/identity/refresh', async (route) => {
      refreshRequests += 1;
      if (refreshRequests === 1) {
        await route.fulfill({ json: { accessToken: 'in-memory-token-initial' } });
      } else {
        await route.abort('failed');
      }
    });
    await page.route('**/search?*', async (route) => route.fulfill({
      status: 401,
      json: { message: 'Session expired' },
    }));

    await page.goto('/');
    await expect(page.getByRole('link', { name: 'Alex' })).toBeVisible();
    await page.getByRole('textbox', { name: 'Search posts and communities' }).fill('session');

    await expectLoggedOut(page);
  });

  test('shares one refresh request between concurrent unauthorized API requests', async ({ page }) => {
    let finishRefresh!: () => void;
    const refreshGate = new Promise<void>((resolve) => {
      finishRefresh = resolve;
    });
    let finishStaleUnauthorizedResponses!: () => void;
    const staleUnauthorizedResponses = new Promise<void>((resolve) => {
      finishStaleUnauthorizedResponses = resolve;
    });
    let refreshRequests = 0;
    let unauthorizedRequests = 0;
    let retriedRequests = 0;
    await page.route('**/identity/refresh', async (route) => {
      refreshRequests += 1;
      if (refreshRequests === 1) {
        await route.fulfill({ json: { accessToken: 'in-memory-token-initial' } });
        return;
      }
      await refreshGate;
      await route.fulfill({ json: { accessToken: 'in-memory-token-refreshed' } });
    });
    await mockUserEndpoints(page);
    await page.route('**/communities/joined', async (route) => {
      if (!route.request().headers()['authorization']?.includes('in-memory-token-refreshed')) {
        unauthorizedRequests += 1;
        await route.fulfill({ status: 401, json: { message: 'Session expired' } });
        return;
      }
      retriedRequests += 1;
      await route.fulfill({ json: [] });
    });
    await page.route('**/notifications', async (route) => {
      if (!route.request().headers()['authorization']?.includes('in-memory-token-refreshed')) {
        unauthorizedRequests += 1;
        await staleUnauthorizedResponses;
        await route.fulfill({ status: 401, json: { message: 'Session expired' } });
        return;
      }
      retriedRequests += 1;
      await route.fulfill({ json: { data: [], unreadCount: 0 } });
    });

    await page.goto('/');
    await expect(page.getByRole('link', { name: 'Alex' })).toBeVisible();
    await expect.poll(() => unauthorizedRequests).toBeGreaterThanOrEqual(2);
    await expect.poll(() => refreshRequests).toBe(2);
    finishRefresh();
    await expect.poll(() => retriedRequests).toBeGreaterThanOrEqual(1);
    finishStaleUnauthorizedResponses();
    await expect.poll(() => retriedRequests).toBeGreaterThanOrEqual(2);
    expect(refreshRequests).toBe(2);
  });
});
