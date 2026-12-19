import { expect, test, type Page } from '@playwright/test';

const user = {
  id: 'security-user',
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

const sessionFixtures: SessionFixture[] = [
  {
    id: 'session-current',
    createdAt: new Date().toISOString(),
    lastRefreshedAt: new Date().toISOString(),
    idleExpiresAt: new Date(Date.now() + 60_000).toISOString(),
    absoluteExpiresAt: new Date(Date.now() + 120_000).toISOString(),
    deviceLabel: null,
    browserDescription: 'Firefox 142',
    operatingSystemDescription: 'Linux',
    ipHint: '1234abcd',
    current: true,
  },
  {
    id: 'session-other',
    createdAt: new Date().toISOString(),
    lastRefreshedAt: new Date().toISOString(),
    idleExpiresAt: new Date(Date.now() + 60_000).toISOString(),
    absoluteExpiresAt: new Date(Date.now() + 120_000).toISOString(),
    deviceLabel: null,
    browserDescription: 'Chrome 142',
    operatingSystemDescription: 'macOS',
    ipHint: null,
    current: false,
  },
  {
    id: 'session-third',
    createdAt: new Date().toISOString(),
    lastRefreshedAt: new Date().toISOString(),
    idleExpiresAt: new Date(Date.now() + 60_000).toISOString(),
    absoluteExpiresAt: new Date(Date.now() + 120_000).toISOString(),
    deviceLabel: 'Tablet',
    browserDescription: 'Safari 18',
    operatingSystemDescription: 'iOS',
    ipHint: null,
    current: false,
  },
];

async function hydrateProfile(page: Page, mfaEnabled = false) {
  await page.route('**/identity/refresh', (route) =>
    route.fulfill({ json: { accessToken: 'security-session-token' } }),
  );
  await page.route('**/identity/me', (route) => route.fulfill({ json: user }));
  await page.route('**/identity/policies', (route) =>
    route.fulfill({ json: { allAccepted: true, missingPolicies: [] } }),
  );
  await page.route('**/users/me/activity?*', (route) =>
    route.fulfill({
      json: {
        ...user,
        posts: { data: [], total: 0, page: 1, limit: 20 },
        comments: [],
        postLikes: [],
        commentLikes: [],
      },
    }),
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
    route.fulfill({
      json: { enabled: mfaEnabled, enrollmentPending: false, activatedAt: null },
    }),
  );
  await page.route('**/identity/mfa/step-up', async (route) => {
    expect(route.request().postDataJSON()).toEqual({
      action: 'profile.settings.access',
      password: 'current-password',
    });
    await route.fulfill({
      json: {
        assertion: 'profile-settings-step-up',
        expiresAt: new Date(Date.now() + 5 * 60 * 1000).toISOString(),
      },
    });
  });
}

async function openSecuritySettings(page: Page) {
  await page.goto('/profile');
  await page.getByLabel('Current password').fill('current-password');
  await page.getByRole('button', { name: 'Continue' }).click();
  await expect(page.getByRole('heading', { name: 'Profile Settings', exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Password & Security', exact: true }).click();
}

test.describe('account security settings', () => {
  test('shows generated backup codes once after successful MFA enrollment', async ({ page }) => {
    await hydrateProfile(page);
    await page.route('**/identity/sessions', (route) => route.fulfill({ json: [] }));
    await page.route('**/identity/mfa/step-up', async (route) => {
      const body = route.request().postDataJSON();
      if (body.action === 'profile.settings.access') {
        await route.fulfill({
          json: {
            assertion: 'profile-settings-step-up',
            expiresAt: new Date(Date.now() + 5 * 60 * 1000).toISOString(),
          },
        });
        return;
      }
      expect(body.action).toMatch(/^mfa\.enrollment\.(start|confirm)$/);
      expect(body.password).toBe('current-password');
      await route.fulfill({ json: { assertion: `assertion-${body.action}` } });
    });
    await page.route('**/identity/mfa/enrollment', async (route) => {
      expect(route.request().headers()['x-step-up-assertion'])
        .toBe('assertion-mfa.enrollment.start');
      await route.fulfill({
        json: {
          provisioningUri: 'otpauth://totp/FolkTuk:person%40example.test?secret=temporary-secret',
          qrCodeDataUrl: 'data:image/png;base64,dGVzdA==',
          expiresAt: new Date(Date.now() + 60_000).toISOString(),
        },
      });
    });
    await page.route('**/identity/mfa/enrollment/confirm', async (route) => {
      expect(route.request().headers()['x-step-up-assertion'])
        .toBe('assertion-mfa.enrollment.confirm');
      expect(route.request().postDataJSON()).toEqual({ code: '123456' });
      await route.fulfill({
        json: { enabled: true, backupCodes: Array.from({ length: 8 }, (_, index) => `CODE-${index + 1}`) },
      });
    });

    await openSecuritySettings(page);
    const mfa = page.getByRole('region', { name: 'Two-factor authentication' });
    await mfa.getByLabel('Current password').fill('current-password');
    await mfa.getByRole('button', { name: 'Set up authenticator' }).click();
    await expect(mfa.getByRole('img', { name: 'QR code for authenticator enrollment' })).toBeVisible();
    await mfa.getByLabel('Current authenticator code').fill('123456');
    await mfa.getByLabel('Confirm current password').fill('current-password');
    await mfa.getByRole('button', { name: 'Verify and enable' }).click();
    await expect(mfa.getByRole('listitem')).toHaveCount(8);
    const stored = await page.evaluate(() => JSON.stringify({
      local: Object.values(localStorage),
      session: Object.values(sessionStorage),
    }));
    expect(stored).not.toContain('CODE-1');
    expect(page.url()).not.toContain('temporary-secret');
    await mfa.getByRole('button', { name: 'I’ve saved my codes — sign in again' }).click();
    await page.waitForURL('**/login');
  });

  test('changes the password with step-up proof and signs out after session revocation', async ({ page }) => {
    await hydrateProfile(page, true);
    await page.route('**/identity/sessions', (route) =>
      route.fulfill({ json: sessionFixtures }),
    );
    await page.route('**/identity/mfa/step-up', async (route) => {
      const body = route.request().postDataJSON();
      if (body.action === 'profile.settings.access') {
        await route.fulfill({
          json: {
            assertion: 'profile-settings-step-up',
            expiresAt: new Date(Date.now() + 5 * 60 * 1000).toISOString(),
          },
        });
        return;
      }
      expect(body).toEqual({
        action: 'password.change',
        password: 'current-password',
        code: '123456',
      });
      await route.fulfill({ json: { assertion: 'single-use-step-up' } });
    });
    await page.route('**/identity/password', async (route) => {
      expect(route.request().method()).toBe('PATCH');
      expect(route.request().headers()['x-step-up-assertion']).toBe('single-use-step-up');
      expect(route.request().postDataJSON()).toEqual({
        currentPassword: 'current-password',
        newPassword: 'new-password-123',
      });
      await route.fulfill({ json: { changed: true } });
    });

    await openSecuritySettings(page);
    const security = page.getByRole('region', { name: 'Account security' });
    await expect(security.getByRole('heading', { name: 'Active sessions' })).toBeVisible();
    await security.getByLabel('Current password').fill('current-password');
    await security.getByLabel('Authenticator or backup code').fill('123456');
    await security.getByLabel('New password', { exact: true }).fill('new-password-123');
    await security.getByLabel('Confirm new password').fill('new-password-123');
    await security.getByRole('button', { name: 'Change password' }).click();

    await page.waitForURL(/\/login\?passwordChanged=1$/);
    await expect(page.getByRole('status')).toContainText('active sessions were revoked');
  });

  test('lets the owner label a device and revoke other sessions', async ({ page }) => {
    await hydrateProfile(page);
    let activeSessions = [...sessionFixtures];
    await page.route('**/identity/sessions', (route) =>
      route.fulfill({ json: activeSessions }),
    );
    await page.route('**/identity/sessions/session-other', async (route) => {
      if (route.request().method() === 'PATCH') {
        expect(route.request().postDataJSON()).toEqual({ label: 'Work laptop' });
        activeSessions = activeSessions.map((session) => session.id === 'session-other'
          ? { ...session, deviceLabel: 'Work laptop' }
          : session);
        await route.fulfill({ json: { updated: true } });
        return;
      }
      expect(route.request().method()).toBe('DELETE');
      activeSessions = activeSessions.filter((session) => session.id !== 'session-other');
      await route.fulfill({ json: { revoked: true } });
    });
    await page.route('**/identity/sessions/others', async (route) => {
      expect(route.request().method()).toBe('DELETE');
      activeSessions = activeSessions.filter((session) => session.current);
      await route.fulfill({ json: { revokedCount: 1 } });
    });

    await openSecuritySettings(page);
    const security = page.getByRole('region', { name: 'Account security' });
    const targetSession = security.locator('li').nth(1);
    await targetSession.getByLabel('Label for Chrome 142').fill('Work laptop');
    await targetSession.getByRole('button', { name: 'Save label' }).click();
    await expect(security).toContainText('Work laptop');
    const labeledSession = security.locator('li').filter({ hasText: 'Work laptop' });
    await labeledSession.getByRole('button', { name: 'Revoke' }).click();
    await expect(security).toContainText('Session revoked.');
    await expect(labeledSession).toHaveCount(0);
    await security.getByRole('button', { name: 'Revoke other sessions' }).click();
    await expect(security).toContainText('1 other session revoked.');
    await expect(security.getByText('Work laptop')).toHaveCount(0);
  });
});

test('clears an MFA challenge after failure and keeps it out of browser storage', async ({ page }) => {
  await page.route('**/identity/refresh', (route) =>
    route.fulfill({ status: 401, json: { message: 'Session expired' } }),
  );
  await page.route('**/identity/login', (route) =>
    route.fulfill({
      json: {
        mfaRequired: true,
        challenge: 'transient-mfa-challenge',
        expiresAt: new Date(Date.now() + 60_000).toISOString(),
      },
    }),
  );
  await page.route('**/identity/mfa/login/verify', async (route) => {
    expect(route.request().postDataJSON()).toEqual({
      challenge: 'transient-mfa-challenge',
      code: '000000',
    });
    await route.fulfill({ status: 401, json: { message: 'Invalid or expired MFA challenge.' } });
  });

  await page.goto('/login');
  await page.getByLabel('Email or Folk ID').fill('person@example.test');
  await page.getByLabel('Password', { exact: true }).fill('current-password');
  await page.getByRole('button', { name: 'Log in' }).click();
  await expect(page.getByLabel('Authenticator or backup code')).toBeVisible();
  const stored = await page.evaluate(() => JSON.stringify({
    local: Object.values(localStorage),
    session: Object.values(sessionStorage),
  }));
  expect(stored).not.toContain('transient-mfa-challenge');
  await page.getByLabel('Authenticator or backup code').fill('000000');
  await page.getByRole('button', { name: 'Verify and log in' }).click();
  await expect(page.getByLabel('Password', { exact: true })).toBeVisible();
  await expect(page.locator('p[role="alert"]')).toContainText('Invalid or expired MFA challenge.');
  await expect(page.getByLabel('Authenticator or backup code')).toHaveCount(0);
});

test('requires MFA proof before completing sign-in', async ({ page }) => {
  await page.route('**/identity/refresh', (route) =>
    route.fulfill({ status: 401, json: { message: 'Session expired' } }),
  );
  await page.route('**/identity/login', (route) =>
    route.fulfill({
      json: {
        mfaRequired: true,
        challenge: 'successful-mfa-challenge',
        expiresAt: new Date(Date.now() + 60_000).toISOString(),
      },
    }),
  );
  await page.route('**/identity/mfa/login/verify', async (route) => {
    expect(route.request().postDataJSON()).toEqual({
      challenge: 'successful-mfa-challenge',
      code: '654321',
    });
    await route.fulfill({
      json: {
        accessToken: 'authenticated-after-mfa',
        user: { ...user, status: 'ACTIVE' },
      },
    });
  });
  await page.route('**/identity/policies', (route) =>
    route.fulfill({ json: { allAccepted: true, missingPolicies: [] } }),
  );
  await page.route('**/posts?*', (route) =>
    route.fulfill({ json: { items: [], nextCursor: null } }),
  );
  await page.route('**/posts/trending', (route) => route.fulfill({ json: [] }));
  await page.route('**/tags/trending', (route) => route.fulfill({ json: [] }));
  await page.route('**/communities/joined', (route) => route.fulfill({ json: [] }));

  await page.goto('/login');
  await page.getByLabel('Email or Folk ID').fill('person@example.test');
  await page.getByLabel('Password', { exact: true }).fill('current-password');
  await page.getByRole('button', { name: 'Log in' }).click();
  await expect(page.getByRole('button', { name: 'Log out' })).toHaveCount(0);
  await page.getByLabel('Authenticator or backup code').fill('654321');
  await page.getByRole('button', { name: 'Verify and log in' }).click();
  await page.waitForURL('**/');
  await expect(page.getByRole('link', { name: 'Person' })).toBeVisible();
});

test('expires the MFA challenge and returns to credential sign-in', async ({ page }) => {
  await page.route('**/identity/refresh', (route) =>
    route.fulfill({ status: 401, json: { message: 'Session expired' } }),
  );
  await page.route('**/identity/login', (route) =>
    route.fulfill({
      json: {
        mfaRequired: true,
        challenge: 'expired-mfa-challenge',
        expiresAt: new Date(Date.now() - 1_000).toISOString(),
      },
    }),
  );

  await page.goto('/login');
  await page.getByLabel('Email or Folk ID').fill('person@example.test');
  await page.getByLabel('Password', { exact: true }).fill('current-password');
  await page.getByRole('button', { name: 'Log in' }).click();
  await expect(page.getByLabel('Password', { exact: true })).toBeVisible();
  await expect(page.getByLabel('Authenticator or backup code')).toHaveCount(0);
  await expect(page.locator('p[role="alert"]')).toContainText('challenge expired');
});
