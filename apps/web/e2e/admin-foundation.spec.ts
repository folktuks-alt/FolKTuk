import { expect, test, type Page } from '@playwright/test';

const user = {
  id: 'admin-foundation-user',
  email: 'person@example.test',
  createdAt: new Date().toISOString(),
  profile: {
    username: 'person',
    displayName: 'Person',
    bio: null,
    avatarUrl: null,
    bannerUrl: null,
  },
};

async function authenticate(
  page: Page,
  roles: string[],
  roleStatus: number = 200,
) {
  await page.route('**/identity/refresh', (route) =>
    route.fulfill({ json: { accessToken: 'admin-foundation-token' } }),
  );
  await page.route('**/identity/me', (route) =>
    route.fulfill({ json: user }),
  );
  await page.route('**/identity/policies', (route) =>
    route.fulfill({ json: { allAccepted: true, missingPolicies: [] } }),
  );
  await page.route('**/identity/me/reviewer-roles', (route) =>
    route.fulfill({
      status: roleStatus,
      json: roleStatus === 200 ? { roles } : { message: 'Unable to verify roles' },
    }),
  );
}

test.describe('Admin Frontend role-aware foundation', () => {
  test('ordinary authenticated user sees no reviewer navigation and is denied direct reviewer routes', async ({ page }) => {
    await authenticate(page, []);

    await page.goto('/admin');
    await expect(page.getByRole('heading', { name: 'Administration not available' })).toBeVisible();
    await expect(page.getByRole('link', { name: 'Reviewer Administration' })).not.toBeVisible();
    await expect(page.getByRole('link', { name: 'Recovery Review' })).not.toBeVisible();

    await page.goto('/admin/reviewers');
    await expect(page.getByRole('heading', { name: 'Access denied' })).toBeVisible();

    await page.goto('/admin/recovery');
    await expect(page.getByRole('heading', { name: 'Access denied' })).toBeVisible();

    await page.goto('/admin/security');
    await expect(page.getByRole('heading', { name: 'Account & Security' })).toBeVisible();
  });

  test('Investigator sees only Investigator and account-security navigation', async ({ page }) => {
    await authenticate(page, ['INVESTIGATOR']);

    await page.goto('/admin');
    await expect(page.getByRole('heading', { name: 'Admin overview' })).toBeVisible();
    await expect(page.getByRole('link', { name: 'Recovery Review' })).toBeVisible();
    await expect(page.getByRole('link', { name: 'Reviewer Administration' })).not.toBeVisible();
    await expect(page.getByRole('link', { name: 'My Account & Security' })).toBeVisible();

    await page.goto('/admin/recovery');
    await expect(page.getByRole('heading', { name: 'Recovery Review' })).toBeVisible();
  });

  test('Reviewer Administrator sees Reviewer Administration navigation', async ({ page }) => {
    await authenticate(page, ['REVIEWER_ADMINISTRATOR']);

    await page.goto('/admin');
    await expect(page.getByRole('link', { name: 'Reviewer Administration' })).toBeVisible();
    await expect(page.getByRole('link', { name: 'Recovery Review' })).not.toBeVisible();

    await page.goto('/admin/reviewers');
    await expect(page.getByRole('heading', { name: 'Reviewer Administration' })).toBeVisible();
  });

  test('Platform Owner has Admin overview access without inheriting role-specific permissions', async ({ page }) => {
    await authenticate(page, ['PLATFORM_OWNER']);

    await page.goto('/admin');
    await expect(page.getByRole('heading', { name: 'Admin overview' })).toBeVisible();
    await expect(page.getByText(/Platform Owner authorization is active/)).toBeVisible();
    await expect(page.getByRole('link', { name: 'Recovery Review' })).not.toBeVisible();
    await expect(page.getByRole('link', { name: 'Reviewer Administration' })).not.toBeVisible();
    await expect(page.getByRole('link', { name: 'User Management' })).not.toBeVisible();
    await expect(page.getByRole('link', { name: 'My Account & Security' })).toBeVisible();

    await page.goto('/admin/recovery');
    await expect(page.getByRole('heading', { name: 'Access denied' })).toBeVisible();
    await page.goto('/admin/reviewers');
    await expect(page.getByRole('heading', { name: 'Access denied' })).toBeVisible();
  });

  test('expired sessions are handled safely and access tokens are not persisted', async ({ page }) => {
    await page.route('**/identity/refresh', (route) =>
      route.fulfill({ status: 401, json: { message: 'No active session' } }),
    );

    await page.goto('/admin/recovery');
    await expect(page.getByRole('heading', { name: 'Sign in required' })).toBeVisible();
    await expect(page.getByRole('link', { name: 'Sign in' })).toBeVisible();

    const browserStorage = await page.evaluate(() =>
      [
        ...Array.from({ length: localStorage.length }, (_, index) => localStorage.key(index)),
        ...Array.from({ length: sessionStorage.length }, (_, index) => sessionStorage.key(index)),
      ].filter((key): key is string => key !== null),
    );
    expect(browserStorage).toEqual([]);
  });

  test('role discovery API errors fail closed', async ({ page }) => {
    await authenticate(page, [], 500);

    await page.goto('/admin');
    await expect(page.getByRole('heading', { name: 'Administration unavailable' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Retry' })).toBeVisible();
  });
});
