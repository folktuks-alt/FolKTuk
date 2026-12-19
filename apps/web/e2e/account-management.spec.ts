import { expect, test } from '@playwright/test';

const user = {
  id: 'lifecycle-user',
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

async function mockSignedInProfile(page: import('@playwright/test').Page) {
  await page.route('**/identity/refresh', (route) =>
    route.fulfill({ status: 401, json: { message: 'Session expired' } }),
  );
  await page.route('**/identity/login', (route) =>
    route.fulfill({
      json: {
        accessToken: 'session-token',
        user: { ...user, status: 'ACTIVE' },
        accountLifecycleAction: 'reactivated',
      },
    }),
  );
  await page.route('**/identity/policies', (route) =>
    route.fulfill({ json: { allAccepted: true, missingPolicies: [] } }),
  );
  await page.route('**/identity/verification-status', (route) =>
    route.fulfill({
      json: {
        email: { verified: true, verifiedAt: new Date().toISOString() },
        emailChange: {
          pending: false,
          requestedAt: null,
          expiresAt: null,
          currentAddressConfirmed: false,
          proposedAddressConfirmed: false,
        },
      },
    }),
  );
  await page.route('**/identity/mfa/status', (route) =>
    route.fulfill({ json: { enabled: false, enrollmentPending: false, activatedAt: null } }),
  );
  await page.route('**/identity/sessions', (route) => route.fulfill({ json: [] }));
  await page.route('**/identity/mfa/step-up', (route) => {
    expect(route.request().postDataJSON()).toEqual({
      action: 'profile.settings.access',
      password: 'correct-password',
    });
    return route.fulfill({
      json: {
        assertion: 'profile-settings-step-up',
        expiresAt: new Date(Date.now() + 5 * 60_000).toISOString(),
      },
    });
  });
  await page.route('**/users/me/activity?*', (route) =>
    route.fulfill({ json: { ...user, posts: { data: [], nextCursor: null }, comments: [], postLikes: [], commentLikes: [] } }),
  );
}

async function openAccountManagement(page: import('@playwright/test').Page) {
  await expect(page.getByRole('heading', { name: 'Confirm access to Profile Settings' })).toBeVisible();
  await page.getByLabel('Current password', { exact: true }).fill('correct-password');
  await page.getByRole('button', { name: 'Continue' }).click();
  await expect(page.getByRole('heading', { name: 'Profile Settings' })).toBeVisible();
  await page.getByRole('button', { name: 'Account Management' }).click();
}

async function openHydratedPage(page: import('@playwright/test').Page, path: string) {
  await page.goto(path, { waitUntil: 'domcontentloaded' });
  await page.waitForLoadState('networkidle');
  await expect(page.getByRole('heading', { name: 'Welcome back' })).toBeVisible();
  await expect(page.getByLabel('Email or Folk ID')).toBeVisible();
  await expect(page.getByLabel('Password', { exact: true })).toBeVisible();
}

test.describe('account management', () => {
  test('confirms deactivation, sends the request, and signs the user out', async ({ page }) => {
    await mockSignedInProfile(page);
    await openHydratedPage(page, '/login');
    await page.getByLabel('Email or Folk ID').fill('person@example.test');
    await page.getByLabel('Password', { exact: true }).fill('correct-password');
    await page.getByRole('button', { name: 'Log in' }).click();
    await page.waitForURL(/\/profile\?accountLifecycleAction=reactivated$/);
    await openAccountManagement(page);
    await page.getByRole('button', { name: 'Deactivate account' }).click();
    await expect(page.getByRole('dialog')).toContainText('Your account and content will be hidden');
    await page.getByRole('dialog').getByLabel('Current password').fill('correct-password');
    await page.getByLabel('Type DEACTIVATE to confirm').fill('DEACTIVATE');
    await page.route('**/identity/account/deactivation', async (route) => {
      expect(route.request().postDataJSON()).toEqual({
        currentPassword: 'correct-password',
        confirmation: 'DEACTIVATE',
      });
      await route.fulfill({ json: { deactivated: true, notificationSent: true } });
    });
    await page.getByRole('button', { name: 'Confirm deactivation' }).click();

    await page.waitForURL(/\/login\?accountLifecycle=deactivated$/);
    await expect(page.getByRole('status')).toContainText('Sign in to reactivate it.');
  });

  test('explains deletion effects and schedules deletion after explicit confirmation', async ({ page }) => {
    await mockSignedInProfile(page);
    await openHydratedPage(page, '/login');
    await page.getByLabel('Email or Folk ID').fill('person@example.test');
    await page.getByLabel('Password', { exact: true }).fill('correct-password');
    await page.getByRole('button', { name: 'Log in' }).click();
    await page.waitForURL(/\/profile\?accountLifecycleAction=reactivated$/);
    await openAccountManagement(page);
    await page.getByRole('button', { name: 'Delete account' }).click();
    const dialog = page.getByRole('dialog');
    await expect(dialog).toContainText('30-day cancellation period');
    await expect(dialog).toContainText('Community pages and other members’ content are preserved.');
    await page.getByRole('dialog').getByLabel('Current password').fill('correct-password');
    await page.getByLabel('Type DELETE MY ACCOUNT to confirm').fill('DELETE MY ACCOUNT');
    await page.route('**/identity/account/deletion', async (route) => {
      expect(route.request().postDataJSON()).toEqual({
        currentPassword: 'correct-password',
        confirmation: 'DELETE MY ACCOUNT',
      });
      await route.fulfill({ json: { deletionScheduled: true, notificationSent: true } });
    });
    await page.getByRole('button', { name: 'Schedule deletion' }).click();

    await page.waitForURL(/\/login\?accountLifecycle=deletion-scheduled$/);
    await expect(page.getByRole('status')).toContainText('Sign in within 30 days to cancel it.');
  });

  test('reports that sign-in cancelled a pending deletion', async ({ page }) => {
    await page.route('**/identity/refresh', (route) =>
      route.fulfill({ status: 401, json: { message: 'Session expired' } }),
    );
    await page.route('**/identity/login', async (route) => {
      expect(route.request().postDataJSON()).toEqual({
        identifier: 'person@example.test',
        password: 'correct-password',
      });
      await route.fulfill({
        json: {
          accessToken: 'reactivated-session',
          user: { ...user, status: 'ACTIVE' },
          accountLifecycleAction: 'deletion_cancelled',
        },
      });
    });
    await page.route('**/identity/policies', (route) =>
      route.fulfill({ json: { allAccepted: true, missingPolicies: [] } }),
    );
    await page.route('**/identity/verification-status', (route) =>
      route.fulfill({
        json: {
          email: { verified: true, verifiedAt: new Date().toISOString() },
          emailChange: {
            pending: false,
            requestedAt: null,
            expiresAt: null,
            currentAddressConfirmed: false,
            proposedAddressConfirmed: false,
          },
        },
      }),
    );
    await page.route('**/users/me/activity?*', (route) =>
      route.fulfill({ json: { ...user, posts: { data: [], nextCursor: null }, comments: [], postLikes: [], commentLikes: [] } }),
    );
    await page.route('**/identity/mfa/step-up', (route) => {
      expect(route.request().postDataJSON()).toEqual({
        action: 'profile.settings.access',
        password: 'correct-password',
      });
      return route.fulfill({
        json: {
          assertion: 'profile-settings-step-up',
          expiresAt: new Date(Date.now() + 5 * 60_000).toISOString(),
        },
      });
    });

    await openHydratedPage(page, '/login');
    await page.getByLabel('Email or Folk ID').fill('person@example.test');
    await page.getByLabel('Password', { exact: true }).fill('correct-password');
    await page.getByRole('button', { name: 'Log in' }).click();
    await page.waitForURL(/\/profile\?accountLifecycleAction=deletion_cancelled$/);
    await openAccountManagement(page);
    await expect(page.getByText(
      'Your deletion request was cancelled and your account is active again.',
      { exact: true },
    )).toBeVisible();
  });
});
