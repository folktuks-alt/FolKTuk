import { test, expect, type Page } from '@playwright/test';

const user = {
  id: 'u1',
  email: 'alex@example.com',
  createdAt: new Date().toISOString(),
  profile: { username: 'alex', displayName: 'Alex', bio: 'Hello', avatarUrl: null, bannerUrl: null },
};

const post = {
  id: 'p1',
  title: 'A new FolkTuk post',
  content: 'Hello from the feed #folk',
  authorId: 'u1',
  published: true,
  createdAt: new Date().toISOString(),
  author: user,
  likes: [],
};

async function mockCommonApi(page: Page) {
  await page.route('**/identity/me', async (route) => route.fulfill({ json: user }));
  await page.route('**/posts?*', async (route) => route.fulfill({ json: { items: [], nextCursor: null } }));
  await page.route('**/posts/trending', async (route) => route.fulfill({ json: [{ topic: '#folk', count: 3 }] }));
  await page.route('**/tags/trending', async (route) => route.fulfill({ json: [{ tag: '#folk', count: 3 }] }));
  await page.route('**/communities/joined', async (route) => route.fulfill({ json: [] }));
}

async function authenticate(page: Page) {
  await page.route('**/identity/refresh', async (route) => route.fulfill({
    json: { accessToken: 'test-token' },
  }));
  await page.route('**/identity/policies', async (route) => route.fulfill({
    json: { allAccepted: true, missingPolicies: [] },
  }));
  await mockCommonApi(page);
}

async function mockSignedOutSession(page: Page) {
  await page.route('**/identity/refresh', async (route) => route.fulfill({
    status: 401,
    json: { message: 'No active session' },
  }));
}

async function storedBrowserValues(page: Page) {
  return page.evaluate(() => {
    const values = (storage: Storage) =>
      Array.from({ length: storage.length }, (_, index) =>
        storage.getItem(storage.key(index)!),
      );
    return [...values(localStorage), ...values(sessionStorage)];
  });
}

test.describe('FolkTuk user journeys', () => {
  test('registers and opens the email verification step', async ({ page }) => {
    await mockSignedOutSession(page);
    let registrationRequests = 0;
    await page.route('**/identity/register', async (route) => {
      registrationRequests += 1;
      await route.fulfill({ status: 201, json: {
        verificationRequired: true,
        verificationDelivery: 'unconfigured',
        folkId: 'f@alex.person',
      } });
    });
    await page.goto('/register');
    await page.getByRole('textbox', { name: 'First name' }).fill('Alex');
    await page.getByRole('textbox', { name: 'Last name' }).fill('Person');
    await page.getByRole('textbox', { name: 'Display name' }).fill('Alex');
    await page.getByRole('textbox', { name: 'Email address' }).fill(user.email);
    await page.getByRole('textbox', { name: /^Date of birth/ }).fill('1990-01-01');
    await page.getByLabel('Password', { exact: true }).fill('Password123!');
    const terms = page.getByRole('checkbox', { name: /Terms of Service/ });
    const privacy = page.getByRole('checkbox', { name: /Privacy Policy/ });
    await page.getByRole('button', { name: /create account/i }).click();
    await expect.poll(() => terms.evaluate((element) => (element as HTMLInputElement).validity.valueMissing)).toBe(true);
    await expect.poll(() => privacy.evaluate((element) => (element as HTMLInputElement).validity.valueMissing)).toBe(true);
    expect(registrationRequests).toBe(0);

    await terms.check();
    await privacy.check();
    const registrationResponse = page.waitForResponse((response) =>
      response.url().endsWith('/identity/register') && response.request().method() === 'POST',
    );
    await page.getByRole('button', { name: /create account/i }).click();
    const response = await registrationResponse;
    expect(response.status()).toBe(201);
    expect(response.request().postDataJSON()).toMatchObject({
      firstName: 'Alex',
      lastName: 'Person',
      termsAccepted: true,
      privacyAccepted: true,
      marketingConsent: false,
    });
    expect(response.request().postDataJSON()).not.toHaveProperty('folkId');
    await expect(page.getByText('f@alex.person')).toBeVisible();
    await expect(page.getByText(/edit your Folk ID in Profile Settings once every 30 days/i)).toBeVisible();
    await page.getByRole('link', { name: 'Continue to email verification' }).click();
    await page.waitForURL(/\/verify-email\?delivery=unconfigured/, { waitUntil: 'commit', timeout: 15_000 });
    await expect(page.getByRole('heading', { name: 'Verify your email' })).toBeVisible();
    await expect(page.getByText(/Email delivery is not configured yet/)).toBeVisible();
    await expect(page.getByRole('button', { name: /request another verification email/i })).toBeVisible();
  });

  test('submits the token from the verification link fragment', async ({ page }) => {
    await mockSignedOutSession(page);
    await page.route('**/identity/verify-email', async (route) => {
      expect(route.request().postDataJSON()).toEqual({ token: 'fragment-token' });
      await route.fulfill({ json: { verified: true } });
    });

    await page.goto('/verify-email#token=fragment-token');

    await expect(page.getByText('Your email is verified. You can now sign in.')).toBeVisible();
    await expect.poll(() => page.evaluate(() => window.location.hash)).toBe('');
  });

  test('blocks unverified accounts from logging in', async ({ page }) => {
    await mockSignedOutSession(page);
    await page.route('**/identity/login', async (route) => route.fulfill({
      status: 401,
      json: { message: 'Invalid credentials' },
    }));
    await page.goto('/login');
    await page.getByPlaceholder('Email or Folk ID (f@...)').fill(user.email);
    await page.getByPlaceholder('Password').fill('Password123!');
    await page.getByRole('button', { name: /log in/i }).click();
    await expect(page.getByText('Invalid credentials')).toBeVisible();
    expect(await storedBrowserValues(page)).not.toContain('test-token');
  });

  test('toggles login password visibility without clearing the value', async ({ page }) => {
    await mockSignedOutSession(page);
    await page.goto('/login');

    const password = page.getByRole('textbox', { name: 'Password' });
    await password.fill('Password123!');
    await expect(password).toHaveAttribute('type', 'password');

    await page.getByRole('button', { name: 'Show password' }).click();
    await expect(password).toHaveAttribute('type', 'text');
    await expect(password).toHaveValue('Password123!');

    await page.getByRole('button', { name: 'Hide password' }).click();
    await expect(password).toHaveAttribute('type', 'password');
    await expect(password).toHaveValue('Password123!');
  });

  test('logs in and accepts required current policies', async ({ page }) => {
    await mockSignedOutSession(page);
    await page.route('**/identity/login', async (route) => route.fulfill({
      json: { accessToken: 'test-token', user },
    }));
    let policiesAccepted = false;
    let policyAuthorization: string | undefined;
    await page.route('**/identity/policies', async (route) => {
      policyAuthorization = await route.request().headerValue('authorization') ?? undefined;
      await route.fulfill({
        json: {
          allAccepted: policiesAccepted,
          missingPolicies: policiesAccepted ? [] : [
            { policyId: 'terms-of-use', version: '1.0' },
            { policyId: 'privacy-policy', version: '1.0' },
          ],
        },
      });
    });
    await page.route('**/identity/policies/accept', async (route) => {
      expect(route.request().postDataJSON()).toEqual({ termsAccepted: true, privacyAccepted: true });
      policiesAccepted = true;
      await route.fulfill({ json: { allAccepted: true, missingPolicies: [] } });
    });
    await page.goto('/login');
    await page.getByPlaceholder('Email or Folk ID (f@...)').fill(user.email);
    await page.getByPlaceholder('Password').fill('Password123!');
    await page.getByRole('button', { name: /log in/i }).click();
    await expect.poll(() => policyAuthorization).toBe('Bearer test-token');
    expect(await storedBrowserValues(page)).not.toContain('test-token');
    await page.waitForURL((url) => url.pathname === '/', { waitUntil: 'commit' });
    await page.getByRole('link', { name: 'Review policies' }).click();
    await page.waitForURL((url) => url.pathname === '/policies/accept');
    await expect(page.getByRole('heading', { name: 'Review updated policies' })).toBeVisible();
    await page.getByRole('checkbox', { name: /current Terms of Use/ }).check();
    await page.getByRole('checkbox', { name: /current Privacy Policy/ }).check();
    await page.getByRole('button', { name: 'Accept required policies' }).click();
    await expect(page.getByText('Your policy acceptances were recorded.')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Accept required policies' })).toHaveCount(0);
  });

  test('creates a post and renders it immediately', async ({ page }) => {
    await authenticate(page);
    await page.route('**/posts', async (route) => {
      if (route.request().method() === 'POST') await route.fulfill({ status: 201, json: post });
    });
    await page.goto('/');
    await page.getByPlaceholder('Post title').fill(post.title);
    await page.getByPlaceholder("What's on your mind?").fill(post.content);
    await page.getByRole('button', { name: /publish post/i }).click();
    await expect(page.getByRole('heading', { name: post.title })).toBeVisible();
  });

  test('opens comments, adds a comment, and toggles a like', async ({ page }) => {
    await authenticate(page);
    await page.route('**/posts?*', async (route) => route.fulfill({ json: { items: [post], nextCursor: null } }));
    await page.route('**/posts/p1/comments', async (route) => {
      if (route.request().method() === 'GET') await route.fulfill({ json: [] });
      else await route.fulfill({ status: 201, json: { id: 'c1', postId: 'p1', authorId: 'u1', content: 'Great post', createdAt: new Date().toISOString() } });
    });
    await page.route('**/posts/p1/like', async (route) => route.fulfill({ status: 201, json: { id: 'like-1' } }));
    await page.goto('/');
    await page.getByRole('button', { name: /comment/i }).click();
    await expect(page.getByText('No comments yet.')).toBeVisible();
    await page.getByPlaceholder('Add a comment...').fill('Great post');
    await page.getByRole('button', { name: 'Send' }).click();
    await expect(page.getByText('Great post')).toBeVisible();
    await page.getByRole('button', { name: /like/i }).first().click();
    await expect(page.getByRole('button', { name: /liked/i })).toBeVisible();
  });

  test('updates the profile display name and bio through Profile Settings', async ({ page }) => {
    await authenticate(page);
    await page.route('http://localhost:3000/users/me/activity?*', async (route) => route.fulfill({ json: { ...user, posts: { data: [], total: 0, page: 1, limit: 20 }, comments: [], postLikes: [], commentLikes: [] } }));
    let assertionNumber = 0;
    await page.route('**/identity/mfa/step-up', async (route) => {
      expect(route.request().postDataJSON()).toMatchObject({
        action: 'profile.settings.access',
        password: 'current-password',
      });
      assertionNumber += 1;
      await route.fulfill({
        json: {
          assertion: `profile-settings-step-up-${assertionNumber}`,
          expiresAt: new Date(Date.now() + 5 * 60 * 1000).toISOString(),
        },
      });
    });
    let savedProfile: Record<string, unknown> | undefined;
    await page.route('http://localhost:3000/users/me', async (route) => {
      expect(route.request().headers()['x-step-up-assertion']).toBe('profile-settings-step-up-2');
      savedProfile = route.request().postDataJSON() as Record<string, unknown>;
      expect(savedProfile).toMatchObject({
        displayName: 'Updated Alex',
        legalName: 'Alex Example',
        interests: ['Music', 'Photography'],
      });
      await route.fulfill({
        json: {
          ...user,
          profile: {
            ...user.profile,
            displayName: 'Updated Alex',
            legalName: 'Alex Example',
            bio: 'Updated bio',
            interests: ['Music', 'Photography'],
          },
        },
      });
    });
    await page.goto('/profile');
    await page.getByLabel('Current password').fill('current-password');
    await page.getByRole('button', { name: 'Continue' }).click();
    await expect(page.getByRole('heading', { name: 'Profile Settings', exact: true })).toBeVisible();
    await page.getByRole('button', { name: 'Personal Information', exact: true }).click();
    await page.getByLabel(/display name/i).fill('Updated Alex');
    await page.getByLabel(/legal name/i).fill('Alex Example');
    await page.getByLabel('Bio').fill('Updated bio');
    await page.getByLabel(/interests/i).fill('Music\nPhotography');
    await page.getByRole('button', { name: 'Save personal information' }).click();
    await page.getByLabel('Current password to save profile changes', { exact: true }).fill('current-password');
    const updateResponsePromise = page.waitForResponse((response) =>
      response.url() === 'http://localhost:3000/users/me' &&
      response.request().method() === 'PATCH',
    );
    await page.getByRole('button', { name: 'Confirm and save changes' }).click();
    await updateResponsePromise;
    await expect(page.getByRole('link', { name: 'Updated Alex' })).toBeVisible();
    await expect(page.getByRole('status')).toContainText('Changes saved.');
    expect(savedProfile).toMatchObject({ bio: 'Updated bio' });
  });

  test('searches and selects a trending tag', async ({ page }) => {
    await page.route('http://localhost:3000/search?*', async (route) => route.fulfill({ json: { query: '#folk', type: 'tags', posts: [], communities: [], users: [], tags: [{ tag: '#folk', count: 3 }] } }));
    await page.goto('/search?q=%23folk');
    await expect(page.getByText('#folk')).toBeVisible();
    await page.getByRole('button', { name: /#folk/ }).click();
    await expect(page.getByPlaceholder('Search posts, communities, and tags...').last()).toHaveValue('#folk');
  });
});
