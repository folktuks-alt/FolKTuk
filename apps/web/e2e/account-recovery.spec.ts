import { expect, test } from '@playwright/test';

const user = {
  id: 'recovery-user',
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

async function mockSignedOut(page: import('@playwright/test').Page) {
  await page.route('**/identity/refresh', (route) =>
    route.fulfill({ status: 401, json: { message: 'Session expired' } }),
  );
}

test.describe('account recovery', () => {
  test('requests password recovery from sign in with a generic acknowledgement', async ({ page }) => {
    await mockSignedOut(page);
    await page.route('**/identity/password-recovery', async (route) => {
      expect(route.request().postDataJSON()).toEqual({ email: 'person@example.test' });
      await route.fulfill({
        json: {
          requested: true,
          message: 'If an eligible account matches, recovery instructions will be sent.',
        },
      });
    });

    await page.goto('/login');
    await page.getByRole('link', { name: 'Forgot password?' }).click();
    await page.waitForURL('**/recover/password');
    await expect(page.getByRole('heading', { name: 'Recover your password' })).toBeVisible();
    await page.getByLabel('Email address').fill('person@example.test');
    await page.getByRole('button', { name: 'Send recovery instructions' }).click();

    await expect(page.getByRole('status')).toContainText(
      'If an eligible account matches, recovery instructions will be sent.',
    );
  });

  test('resets the password from a fragment, clears authentication, and requires sign in again', async ({ page }) => {
    let refreshRequests = 0;
    await page.route('**/identity/refresh', async (route) => {
      refreshRequests += 1;
      await route.fulfill(refreshRequests === 1
        ? { json: { accessToken: 'existing-session-token' } }
        : { status: 401, json: { message: 'Session expired' } });
    });
    await page.route('**/identity/me', (route) => route.fulfill({ json: user }));
    await page.route('**/identity/policies', (route) =>
      route.fulfill({ json: { allAccepted: true, missingPolicies: [] } }),
    );
    let resetAuthorization: string | undefined;
    await page.route('**/identity/password-recovery/complete', async (route) => {
      expect(route.request().postDataJSON()).toEqual({
        token: 'fragment-reset-token',
        newPassword: 'new-password-123',
      });
      resetAuthorization = await route.request().headerValue('authorization') ?? undefined;
      await route.fulfill({ json: { completed: true, signInRequired: true } });
    });
    let loginAuthorization: string | undefined;
    await page.route('**/identity/login', async (route) => {
      loginAuthorization = await route.request().headerValue('authorization') ?? undefined;
      await route.fulfill({ json: { accessToken: 'new-session-token', user } });
    });
    await page.route('**/posts?*', (route) =>
      route.fulfill({ json: { items: [], nextCursor: null } }),
    );
    await page.route('**/posts/trending', (route) => route.fulfill({ json: [] }));
    await page.route('**/tags/trending', (route) => route.fulfill({ json: [] }));
    await page.route('**/communities/joined', (route) => route.fulfill({ json: [] }));

    await page.goto('/recover/password#flow=password-reset&token=fragment-reset-token');
    await expect(page.getByRole('heading', { name: 'Recover your password' })).toBeVisible();
    await expect.poll(() => page.evaluate(() => window.location.hash)).toBe('');
    await page.getByLabel('New password').fill('new-password-123');
    await page.getByRole('button', { name: 'Reset password' }).click();

    await page.waitForURL(/\/login\?passwordReset=1$/, { waitUntil: 'load' });
    await expect(page.getByRole('status')).toContainText('Your password was reset.');
    expect(resetAuthorization).toBe('Bearer existing-session-token');
    expect(loginAuthorization).toBeUndefined();

    await page.getByLabel('Email or Folk ID').fill('person@example.test');
    await page.getByRole('textbox', { name: 'Password' }).fill('new-password-123');
    await page.getByRole('button', { name: 'Log in' }).click();
    await page.waitForURL((url) => url.pathname === '/', { waitUntil: 'commit' });
    await expect(page.getByRole('link', { name: 'Person' })).toBeVisible();
  });

  test('shows a safe error for invalid, expired, and reused password reset links', async ({ page }) => {
    await mockSignedOut(page);
    await page.route('**/identity/password-recovery/complete', (route) =>
      route.fulfill({
        status: 400,
        json: { message: 'This recovery link is invalid, expired, or already used.' },
      }),
    );

    for (const tokenState of ['invalid', 'expired', 'reused']) {
      await page.goto(`/recover/password#flow=password-reset&token=${tokenState}-token`);
      await page.getByLabel('New password').fill('new-password-123');
      await page.getByRole('button', { name: 'Reset password' }).click();
      await expect(page.getByRole('status')).toContainText(
        'This recovery link is invalid, expired, or already used.',
      );
    }
  });

  test('submits lost-email recovery and confirms the replacement email before review', async ({ page }) => {
    await mockSignedOut(page);
    await page.route('**/identity/recovery-cases', async (route) => {
      expect(route.request().postDataJSON()).toMatchObject({
        type: 'LOST_EMAIL',
        identifier: 'f@person',
        contactEmail: 'contact@example.test',
        replacementEmail: 'replacement@example.test',
      });
      await route.fulfill({ json: { submitted: true, caseReference: 'case-123' } });
    });
    await page.route('**/identity/recovery-cases/case-123/confirm-email', async (route) => {
      expect(route.request().postDataJSON()).toEqual({ token: 'replacement-confirmation-token' });
      await route.fulfill({ json: { confirmed: true, reviewRequired: true } });
    });

    await page.goto('/recover/account');
    await page.getByLabel('Registered email or Folk ID').fill('f@person');
    await page.getByLabel('Contact email for case updates').fill('contact@example.test');
    await page.getByLabel('Replacement email').fill('replacement@example.test');
    await page.getByLabel('Information to help reviewers verify ownership')
      .fill('I can provide additional private account history for authorized review.');
    await page.getByRole('button', { name: 'Submit for review' }).click();
    await expect(page.getByRole('status')).toContainText('Your request was received.');

    await page.goto('/recover/case#flow=lost-email-confirmation&caseId=case-123&token=replacement-confirmation-token');
    await expect(page.getByRole('status')).toContainText(
      'Replacement email confirmed. Account recovery still requires an authorized staff review.',
    );
    await expect(page).not.toHaveURL(/replacement-confirmation-token/);
  });

  test('reports suspected compromise without treating the report as account approval', async ({ page }) => {
    await mockSignedOut(page);
    await page.route('**/identity/recovery-cases', async (route) => {
      expect(route.request().postDataJSON()).toMatchObject({
        type: 'COMPROMISED_ACCOUNT',
        identifier: 'person@example.test',
      });
      expect(route.request().postDataJSON()).not.toHaveProperty('replacementEmail');
      await route.fulfill({ json: { submitted: true, caseReference: 'case-456' } });
    });

    await page.goto('/recover/account');
    await page.getByLabel('What happened?').selectOption('COMPROMISED_ACCOUNT');
    await page.getByLabel('Registered email or Folk ID').fill('person@example.test');
    await page.getByLabel('Contact email for case updates').fill('contact@example.test');
    await page.getByLabel('Information to help reviewers verify ownership')
      .fill('I noticed account activity I do not recognize and can provide private details.');
    await expect(page.getByText(/A report alone does not restrict an account/)).toBeVisible();
    await page.getByRole('button', { name: 'Submit for review' }).click();

    await expect(page.getByText('A reviewer will assess ownership before any account is restored.'))
      .toBeVisible();
  });

  test('shows a case status and accepts an appeal through the private case link', async ({ page }) => {
    await mockSignedOut(page);
    let status = 'DENIED';
    await page.route('**/identity/recovery-cases/case-789/access', async (route) =>
      route.fulfill({
        json: {
          caseReference: 'case-789',
          type: 'LOST_EMAIL',
          status,
          denialReason: status === 'DENIED' ? 'Ownership could not be verified.' : null,
          appealAvailable: status === 'DENIED',
        },
      }),
    );
    await page.route('**/identity/recovery-cases/case-789/appeals', async (route) => {
      expect(route.request().postDataJSON()).toEqual({
        token: 'private-case-access-token',
        statement: 'I can provide additional details for an independent reviewer to reconsider.',
      });
      status = 'APPEALED';
      await route.fulfill({ json: { submitted: true } });
    });

    await page.goto('/recover/case#flow=case-access&caseId=case-789&token=private-case-access-token');
    await expect(page.getByText('Status: denied')).toBeVisible();
    await expect(page.getByText('Ownership could not be verified.')).toBeVisible();
    await page.getByLabel('Appeal statement')
      .fill('I can provide additional details for an independent reviewer to reconsider.');
    await page.getByRole('button', { name: 'Submit an appeal' }).click();
    await expect(page.getByRole('status')).toContainText('Your appeal was submitted for an independent review.');
    await expect(page.getByText('Status: appealed')).toBeVisible();
  });
});
