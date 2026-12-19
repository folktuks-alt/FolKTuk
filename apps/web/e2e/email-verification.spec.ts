import { expect, test } from '@playwright/test';

const profileUser = {
  id: 'verification-settings-user',
  email: 'current@example.test',
  createdAt: new Date().toISOString(),
  profile: {
    username: 'current',
    displayName: 'Current User',
    bio: null,
    avatarUrl: null,
    bannerUrl: null,
  },
};

async function mockVerificationSettings(page: import('@playwright/test').Page, initialStatus: {
  email: { verified: boolean; verifiedAt: string | null };
  emailChange: {
    pending: boolean;
    requestedAt: string | null;
    expiresAt: string | null;
    currentAddressConfirmed: boolean;
    proposedAddressConfirmed: boolean;
  };
}) {
  await page.route('**/identity/refresh', async (route) =>
    route.fulfill({ json: { accessToken: 'verification-settings-token' } }),
  );
  await page.route('**/identity/me', async (route) => route.fulfill({ json: profileUser }));
  await page.route('**/identity/policies', async (route) =>
    route.fulfill({ json: { allAccepted: true, missingPolicies: [] } }),
  );
  await page.route('**/users/me/activity?*', async (route) => route.fulfill({
    json: { ...profileUser, posts: { data: [] }, comments: [], postLikes: [], commentLikes: [] },
  }));
  await page.route('**/identity/verification-status', async (route) =>
    route.fulfill({ json: initialStatus }),
  );
  await page.route('**/identity/mfa/step-up', async (route) => {
    expect(route.request().postDataJSON()).toEqual({
      action: 'profile.settings.access',
      password: 'correct-password',
    });
    await route.fulfill({
      json: {
        assertion: 'profile-settings-step-up',
        expiresAt: new Date(Date.now() + 5 * 60_000).toISOString(),
      },
    });
  });
  await page.route('**/identity/profile/phone', async (route) =>
    route.fulfill({ json: { phoneNumber: null, verified: false, verifiedAt: null } }),
  );
  await page.route('**/identity/mfa/status', async (route) =>
    route.fulfill({ json: { enabled: false, enrollmentPending: false, activatedAt: null } }),
  );
  await page.route('**/identity/sessions', async (route) => route.fulfill({ json: [] }));
}

async function openContactSettings(page: import('@playwright/test').Page) {
  await page.goto('/profile');
  await expect(page.getByRole('heading', { name: 'Confirm access to Profile Settings' })).toBeVisible();
  await page.getByLabel('Current password', { exact: true }).fill('correct-password');
  await page.getByRole('button', { name: 'Continue' }).click();
  await expect(page.getByRole('heading', { name: 'Profile Settings' })).toBeVisible();
  await page.getByRole('button', { name: 'Contact Information' }).click();
}

test.describe('email verification links', () => {
  test('reads an activation challenge from the fragment and removes it from history', async ({ page }) => {
    let postedToken: string | undefined;
    await page.route('**/identity/refresh', async (route) =>
      route.fulfill({ status: 401, json: { message: 'Session expired' } }),
    );
    await page.route('**/identity/verify-email', async (route) => {
      postedToken = route.request().postDataJSON().token;
      await route.fulfill({ json: { verified: true } });
    });

    const verificationResponse = page.waitForResponse((response) =>
      response.url().endsWith('/identity/verify-email'),
    );
    await page.goto('/verify-email#token=fragment-activation-token');
    expect((await verificationResponse).status()).toBe(200);

    await expect(page.getByText('Your email is verified. You can now sign in.')).toBeVisible();
    expect(postedToken).toBe('fragment-activation-token');
    expect(page.url()).not.toContain('fragment-activation-token');
  });

  test('scrubs legacy query tokens without submitting them', async ({ page }) => {
    let verificationRequests = 0;
    await page.route('**/identity/refresh', async (route) =>
      route.fulfill({ status: 401, json: { message: 'Session expired' } }),
    );
    await page.route('**/identity/verify-email', async (route) => {
      verificationRequests += 1;
      await route.fulfill({ json: { verified: true } });
    });

    await page.goto('/verify-email?token=legacy-query-token&delivery=sent');

    await expect(page.getByRole('heading', { name: 'Verify your email' })).toBeVisible();
    await expect.poll(() => page.url()).not.toContain('legacy-query-token');
    expect(verificationRequests).toBe(0);
  });

  test('clears authentication and directs the user to sign in after email change', async ({ page }) => {
    let refreshRequests = 0;
    await page.route('**/identity/refresh', async (route) => {
      refreshRequests += 1;
      if (refreshRequests === 1) {
        await route.fulfill({ json: { accessToken: 'email-change-session-token' } });
        return;
      }
      await route.fulfill({ status: 401, json: { message: 'Session expired' } });
    });
    await page.route('**/identity/me', async (route) => route.fulfill({
      json: {
        id: 'email-change-user',
        email: 'current@example.test',
        createdAt: new Date().toISOString(),
      },
    }));
    await page.route('**/identity/policies', async (route) => route.fulfill({
      json: { allAccepted: true, missingPolicies: [] },
    }));
    await page.route('**/identity/email-change/confirm', async (route) =>
      route.fulfill({ json: { confirmed: true, completed: true, notificationsSent: true } }),
    );

    await page.goto('/verify-email#flow=email-change&token=email-change-token');

    await page.waitForURL(/\/login\?emailChanged=1$/, { waitUntil: 'load' });
    await expect(page.getByRole('status')).toContainText(
      'Your email address was changed. Sign in again with the new address.',
    );
    await expect(page.getByRole('link', { name: 'Log in' })).toBeVisible();
    await expect(page.getByRole('link', { name: 'Current User' })).toHaveCount(0);
    expect(refreshRequests).toBe(2);

    await page.getByRole('link', { name: 'Log in' }).click();
    await page.getByLabel('Email or Folk ID').fill('new@example.test');
    await page.getByLabel('Password', { exact: true }).fill('test-password');
    let loginEmail: string | undefined;
    await page.route('**/identity/login', async (route) => {
      loginEmail = route.request().postDataJSON().identifier;
      await route.fulfill({
        json: {
          accessToken: 'new-email-session-token',
          user: {
            ...profileUser,
            email: 'new@example.test',
          },
        },
      });
    });
    await page.getByRole('button', { name: 'Log in' }).click();

    await expect(page.getByRole('link', { name: 'Current User' })).toBeVisible();
    expect(loginEmail).toBe('new@example.test');
  });

  test('shows a safe message for invalid, expired, or reused links', async ({ page }) => {
    await page.route('**/identity/refresh', async (route) =>
      route.fulfill({ status: 401, json: { message: 'Session expired' } }),
    );
    await page.route('**/identity/verify-email', async (route) =>
      route.fulfill({ status: 400, json: { message: 'This verification link is invalid or expired.' } }),
    );

    const verificationResponse = page.waitForResponse((response) =>
      response.url().endsWith('/identity/verify-email'),
    );
    await page.goto('/verify-email#token=expired-activation-token');
    expect((await verificationResponse).status()).toBe(400);

    await expect(page.locator('p[role="alert"]')).toContainText(
      'This link is invalid, expired, or has already been used.',
    );
  });

  test('requests an email change and shows the pending dual-confirmation state', async ({ page }) => {
    let pending = false;
    await mockVerificationSettings(page, {
      email: { verified: true, verifiedAt: new Date().toISOString() },
      emailChange: {
        pending: false,
        requestedAt: null,
        expiresAt: null,
        currentAddressConfirmed: false,
        proposedAddressConfirmed: false,
      },
    });
    await page.unroute('**/identity/verification-status');
    await page.route('**/identity/verification-status', async (route) => route.fulfill({
      json: {
        email: { verified: true, verifiedAt: new Date().toISOString() },
        emailChange: {
          pending,
          requestedAt: pending ? new Date().toISOString() : null,
          expiresAt: pending ? new Date(Date.now() + 60_000).toISOString() : null,
          currentAddressConfirmed: false,
          proposedAddressConfirmed: false,
        },
      },
    }));
    await page.unroute('**/identity/mfa/step-up');
    await page.route('**/identity/mfa/step-up', async (route) => {
      const request = route.request().postDataJSON();
      if (request.action === 'profile.settings.access') {
        expect(request).toEqual({
          action: 'profile.settings.access',
          password: 'correct-password',
        });
        await route.fulfill({
          json: {
            assertion: 'profile-settings-step-up',
            expiresAt: new Date(Date.now() + 5 * 60_000).toISOString(),
          },
        });
        return;
      }
      expect(request).toEqual({
        action: 'email.change.request',
        password: 'correct-password',
      });
      await route.fulfill({ json: { assertion: 'email-change-step-up' } });
    });
    await page.route('**/identity/email-change', async (route) => {
      expect(route.request().method()).toBe('POST');
      expect(route.request().headers()['x-step-up-assertion']).toBe('email-change-step-up');
      expect(route.request().postDataJSON()).toEqual({ email: 'new@example.test' });
      pending = true;
      await route.fulfill({ json: { requested: true, confirmationsRequired: 2 } });
    });

    await openContactSettings(page);
    const verification = page.getByRole('region', { name: 'Account verification' });
    await verification.getByRole('textbox', { name: 'New email address' }).fill('new@example.test');
    await verification.getByLabel('Current password', { exact: true }).fill('correct-password');
    await verification.getByRole('button', { name: 'Request email change' }).click();

    await expect(page.getByRole('status')).toContainText(
      'If eligible, confirmation links were sent to both the current and proposed email addresses.',
    );
    await expect(page.getByText('Pending email change.')).toBeVisible();
    await expect(page.getByText('Current address: waiting. Proposed address: waiting.')).toBeVisible();
  });

  test('cancels a pending email change', async ({ page }) => {
    let pending = true;
    await mockVerificationSettings(page, {
      email: { verified: true, verifiedAt: new Date().toISOString() },
      emailChange: {
        pending: true,
        requestedAt: new Date().toISOString(),
        expiresAt: new Date(Date.now() + 60_000).toISOString(),
        currentAddressConfirmed: true,
        proposedAddressConfirmed: false,
      },
    });
    await page.unroute('**/identity/verification-status');
    await page.route('**/identity/verification-status', async (route) => route.fulfill({
      json: {
        email: { verified: true, verifiedAt: new Date().toISOString() },
        emailChange: {
          pending,
          requestedAt: pending ? new Date().toISOString() : null,
          expiresAt: pending ? new Date(Date.now() + 60_000).toISOString() : null,
          currentAddressConfirmed: pending,
          proposedAddressConfirmed: false,
        },
      },
    }));
    await page.route('**/identity/email-change', async (route) => {
      expect(route.request().method()).toBe('DELETE');
      pending = false;
      await route.fulfill({ json: { cancelled: true } });
    });

    await openContactSettings(page);
    await expect(page.getByText('Current address: confirmed. Proposed address: waiting.')).toBeVisible();
    await page.getByRole('button', { name: 'Cancel email change' }).click();

    await expect(page.getByRole('status')).toContainText('The pending email change was cancelled.');
    await expect(page.getByRole('button', { name: 'Request email change' })).toBeVisible();
  });

  test('keeps the existing email active while the second address confirmation is pending', async ({ page }) => {
    await page.route('**/identity/refresh', async (route) =>
      route.fulfill({ status: 401, json: { message: 'Session expired' } }),
    );
    await page.route('**/identity/email-change/confirm', async (route) => {
      expect(route.request().postDataJSON()).toEqual({ token: 'first-address-token' });
      await route.fulfill({ json: { confirmed: true, completed: false } });
    });

    const confirmationResponse = page.waitForResponse((response) =>
      response.url().endsWith('/identity/email-change/confirm'),
    );
    await page.goto('/verify-email#flow=email-change&token=first-address-token');
    expect((await confirmationResponse).status()).toBe(200);

    await expect(page.getByRole('status')).toContainText(
      'This address is confirmed. Your current email remains active until the other address is confirmed.',
    );
    await expect(page.getByText('Waiting for confirmation from the other email address.')).toBeVisible();
    await expect(page).toHaveURL(/\/verify-email$/);
  });

  for (const linkState of ['invalid', 'expired', 'reused']) {
    test(`shows a generic message for an ${linkState} email-change link`, async ({ page }) => {
      await page.route('**/identity/refresh', async (route) =>
        route.fulfill({ status: 401, json: { message: 'Session expired' } }),
      );
      await page.route('**/identity/email-change/confirm', async (route) =>
        route.fulfill({
          status: 400,
          json: { message: 'This verification link is invalid, expired, or already used.' },
        }),
      );

      const confirmationResponse = page.waitForResponse((response) =>
        response.url().endsWith('/identity/email-change/confirm'),
      );
      await page.goto(`/verify-email#flow=email-change&token=${linkState}-email-change-token`);
      expect((await confirmationResponse).status()).toBe(400);

      await expect(page.locator('p[role="alert"]')).toContainText(
        'This link is invalid, expired, or has already been used.',
      );
      await expect(page).toHaveURL(/\/verify-email$/);
    });
  }
});
