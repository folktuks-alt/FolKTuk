import { expect, test, type Page } from '@playwright/test';

type FixtureUser = {
  id: string;
  email: string;
  username: string;
  displayName: string;
  profile: FixtureProfile;
};

type FixtureProfile = {
  username: string;
  displayName: string;
  representationType: 'INDIVIDUAL' | 'ORGANIZATION';
  organizationName: string | null;
  legalName: string;
  bio: string | null;
  avatarUrl: string | null;
  bannerUrl: string | null;
  interests: string[];
  visibility: 'PUBLIC' | 'CONNECTIONS' | 'PRIVATE';
};

type FixtureDescriptor = {
  owner: FixtureUser;
  viewer: FixtureUser;
  password: string;
  initialInterest: string;
  privateInterest: string;
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isFixtureProfile(value: unknown): value is FixtureProfile {
  if (!isRecord(value)) return false;
  return typeof value.username === 'string' &&
    typeof value.displayName === 'string' &&
    ['INDIVIDUAL', 'ORGANIZATION'].includes(String(value.representationType)) &&
    (value.organizationName === null || typeof value.organizationName === 'string') &&
    typeof value.legalName === 'string' &&
    (value.bio === null || typeof value.bio === 'string') &&
    (value.avatarUrl === null || typeof value.avatarUrl === 'string') &&
    (value.bannerUrl === null || typeof value.bannerUrl === 'string') &&
    Array.isArray(value.interests) &&
    value.interests.every((interest) => typeof interest === 'string') &&
    ['PUBLIC', 'CONNECTIONS', 'PRIVATE'].includes(String(value.visibility));
}

function isFixtureUser(value: unknown): value is FixtureUser {
  if (!isRecord(value)) return false;
  return ['id', 'email', 'username', 'displayName'].every(
    (key) => typeof value[key] === 'string',
  ) && isFixtureProfile(value.profile);
}

function getFixtures(): FixtureDescriptor {
  const serialized = process.env.LIVE_E2E_FIXTURES;
  if (!serialized) throw new Error('Guarded live E2E fixtures were not supplied.');

  const value: unknown = JSON.parse(serialized);
  if (
    typeof value !== 'object' ||
    value === null ||
    !('owner' in value) ||
    !('viewer' in value) ||
    !('password' in value) ||
    !('initialInterest' in value) ||
    !('privateInterest' in value) ||
    !isFixtureUser(value.owner) ||
    !isFixtureUser(value.viewer) ||
    typeof value.password !== 'string' ||
    typeof value.initialInterest !== 'string' ||
    typeof value.privateInterest !== 'string'
  ) {
    throw new Error('Guarded live E2E fixture descriptor is invalid.');
  }
  return {
    owner: value.owner,
    viewer: value.viewer,
    password: value.password,
    initialInterest: value.initialInterest,
    privateInterest: value.privateInterest,
  };
}

const apiOrigin = process.env.LIVE_E2E_API_ORIGIN ?? 'http://127.0.0.1:3000';

async function getProfileData(
  response: import('@playwright/test').Response,
): Promise<Record<string, unknown>> {
  const body: unknown = await response.json();
  if (!isRecord(body) || !isRecord(body.profile)) {
    throw new Error('Profile response did not contain a profile object.');
  }
  return body.profile;
}

async function getProfileVisibility(response: import('@playwright/test').Response) {
  const profile = await getProfileData(response);
  return typeof profile.visibility === 'string' ? profile.visibility : undefined;
}

async function getProfileDisplayName(response: import('@playwright/test').Response) {
  const profile = await getProfileData(response);
  return typeof profile.displayName === 'string' ? profile.displayName : undefined;
}

async function unlockProfileSettings(page: Page, password: string) {
  await expect(page.getByRole('heading', { name: 'Confirm access to Profile Settings' })).toBeVisible();
  const activityResponsePromise = page.waitForResponse((response) =>
    response.url().startsWith(`${apiOrigin}/users/me/activity?`),
  );
  await page.getByLabel('Current password', { exact: true }).fill(password);
  await page.getByRole('button', { name: 'Continue' }).click();
  const response = await activityResponsePromise;
  expect(response.status(), 'Profile Settings activity response status').toBe(200);
  await expect(page.getByRole('heading', { name: 'Profile Settings' })).toBeVisible();
  return response;
}

async function saveProfileSection(page: Page, password: string, buttonName: string) {
  const updateResponsePromise = page.waitForResponse((response) =>
    response.url() === `${apiOrigin}/users/me` &&
    response.request().method() === 'PATCH',
  );
  await page.getByRole('button', { name: buttonName }).click();
  await page.getByLabel('Current password to save profile changes', { exact: true }).fill(password);
  await page.getByRole('button', { name: 'Confirm and save changes' }).click();
  return updateResponsePromise;
}

async function logIn(
  page: Page,
  account: FixtureUser,
  fixtures: FixtureDescriptor,
) {
  await page.goto('/login');
  const loginResponsePromise = page.waitForResponse((response) =>
    response.url() === `${apiOrigin}/identity/login`,
  );
  await page.getByLabel('Email or Folk ID').fill(account.email);
  await page.getByLabel('Password').fill(fixtures.password);
  await page.getByRole('button', { name: 'Log in' }).click();
  const loginResponse = await loginResponsePromise;
  expect(loginResponse.status()).toBe(201);
  await page.waitForURL((url) => url.pathname === '/', { waitUntil: 'commit' });
  const profileLink = page.getByRole('link', { name: account.displayName, exact: true });
  await expect(profileLink).toBeVisible();
  await profileLink.click();
  await page.waitForURL((url) => url.pathname === '/profile', { waitUntil: 'commit' });
  await unlockProfileSettings(page, fixtures.password);
}

test.skip(
  !process.env.LIVE_E2E_FIXTURES,
  'Guarded live E2E fixtures are not configured for ordinary CI.',
);

test('rejects forged cross-owner updates and enforces profile privacy', async ({
  browser,
}) => {
  const fixtures = getFixtures();
  const viewerContext = await browser.newContext();
  const ownerContext = await browser.newContext();
  try {
    const viewerPage = await viewerContext.newPage();
    const ownerPage = await ownerContext.newPage();
    await logIn(viewerPage, fixtures.viewer, fixtures);
    await logIn(ownerPage, fixtures.owner, fixtures);

    const refreshCookie = (await ownerContext.cookies(apiOrigin))
      .find(({ name }) => name === 'folktuk_refresh');
    expect(refreshCookie).toMatchObject({
      httpOnly: true,
      secure: false,
      sameSite: 'Lax',
    });

    const updateUrl = `${apiOrigin}/users/me`;
    await viewerPage.route(updateUrl, async (route) => {
      if (route.request().method() !== 'PATCH') {
        await route.continue();
        return;
      }

      const requestBody: unknown = route.request().postDataJSON();
      if (!isRecord(requestBody)) {
        throw new Error('Profile update request body was not a JSON object.');
      }
      const forgedName = `Forged ${fixtures.owner.id.slice(0, 8)}`;
      await route.continue({
        postData: JSON.stringify({
          ...requestBody,
          userId: fixtures.owner.id,
          displayName: forgedName,
          legalName: forgedName,
          representationType: 'ORGANIZATION',
          organizationName: forgedName,
          bio: 'Forged profile update',
          avatarUrl: 'https://example.test/forged-avatar.png',
          bannerUrl: 'https://example.test/forged-banner.png',
          interests: [fixtures.privateInterest],
          visibility: 'PRIVATE',
        }),
      });
    });

    const forgedUpdateResponsePromise = viewerPage.waitForResponse((response) =>
      response.url() === updateUrl &&
      response.request().method() === 'PATCH',
    );
    try {
      await viewerPage.getByRole('button', { name: 'Personal Information' }).click();
      await viewerPage.getByRole('button', { name: 'Save personal information' }).click();
      await viewerPage.getByLabel('Current password to save profile changes', { exact: true })
        .fill(fixtures.password);
      await viewerPage.getByRole('button', { name: 'Confirm and save changes' }).click();
      expect(
        (await forgedUpdateResponsePromise).status(),
        'Forged cross-owner profile update response status',
      ).toBe(400);
    } finally {
      await viewerPage.unroute(updateUrl);
    }

    await Promise.all([ownerPage.reload(), viewerPage.reload()]);
    const [ownerSnapshotResponse, viewerSnapshotResponse] = await Promise.all([
      unlockProfileSettings(ownerPage, fixtures.password),
      unlockProfileSettings(viewerPage, fixtures.password),
    ]);
    expect(ownerSnapshotResponse.status()).toBe(200);
    expect(viewerSnapshotResponse.status()).toBe(200);
    expect(await getProfileData(ownerSnapshotResponse)).toEqual(fixtures.owner.profile);
    expect(await getProfileData(viewerSnapshotResponse)).toEqual(fixtures.viewer.profile);

    const publicProfileResponsePromise = viewerPage.waitForResponse((response) =>
      response.url().startsWith(`${apiOrigin}/users/${fixtures.owner.id}?`),
    );
    await viewerPage.goto(`/profile/${fixtures.owner.id}`);
    expect((await publicProfileResponsePromise).status()).toBe(200);
    await expect(viewerPage.getByText(`Interests: ${fixtures.initialInterest}`)).toBeVisible();

    await ownerPage.getByRole('button', { name: 'Personal Information' }).click();
    await ownerPage.getByLabel('Interests')
      .fill(`${fixtures.initialInterest}\n${fixtures.privateInterest}`);
    const interestsUpdateResponsePromise = saveProfileSection(
      ownerPage,
      fixtures.password,
      'Save personal information',
    );
    const interestsUpdateResponse = await interestsUpdateResponsePromise;
    expect(interestsUpdateResponse.status()).toBe(200);

    await ownerPage.getByRole('button', { name: 'Privacy Settings' }).click();
    await ownerPage.getByLabel('Profile visibility').selectOption('PRIVATE');
    const updateResponsePromise = saveProfileSection(
      ownerPage,
      fixtures.password,
      'Save privacy settings',
    );
    const updateResponse = await updateResponsePromise;
    expect(updateResponse.status()).toBe(200);
    expect(await getProfileVisibility(updateResponse)).toBe('PRIVATE');

    const refreshResponsePromise = ownerPage.waitForResponse((response) =>
      response.url() === `${apiOrigin}/identity/refresh`,
    );
    const currentUserResponsePromise = ownerPage.waitForResponse((response) =>
      response.url() === `${apiOrigin}/identity/me` &&
      response.request().method() === 'GET',
    );
    const policiesResponsePromise = ownerPage.waitForResponse((response) =>
      response.url() === `${apiOrigin}/identity/policies` &&
      response.request().method() === 'GET',
    );
    await ownerPage.reload();
    const refreshResponse = await refreshResponsePromise;
    expect(refreshResponse.status(), 'Refresh response status after reload').toBe(201);
    const [currentUserResponse, policiesResponse] = await Promise.all([
      currentUserResponsePromise,
      policiesResponsePromise,
    ]);
    expect(currentUserResponse.status(), 'Current-user response after refresh').toBe(200);
    expect(await getProfileDisplayName(currentUserResponse)).toBe(fixtures.owner.displayName);
    expect(policiesResponse.status(), 'Policy-status response after refresh').toBe(200);
    await expect(ownerPage.getByRole('link', {
      name: fixtures.owner.displayName,
      exact: true,
    })).toBeVisible();
    const reloadActivityResponse = await unlockProfileSettings(ownerPage, fixtures.password);
    expect(reloadActivityResponse.status(), 'Reloaded owner activity response status').toBe(200);
    expect(await getProfileVisibility(reloadActivityResponse)).toBe('PRIVATE');
    await ownerPage.getByRole('button', { name: 'Personal Information' }).click();
    await expect(ownerPage.getByLabel('Interests')).toHaveValue(
      `${fixtures.initialInterest}\n${fixtures.privateInterest}`,
    );
    await ownerPage.getByRole('button', { name: 'Privacy Settings' }).click();
    await expect(ownerPage.getByLabel('Profile visibility')).toHaveValue('PRIVATE');

    const privateProfileResponsePromise = viewerPage.waitForResponse((response) =>
      response.url().startsWith(`${apiOrigin}/users/${fixtures.owner.id}?`),
    );
    await viewerPage.reload();
    const privateProfileResponse = await privateProfileResponsePromise;
    expect(privateProfileResponse.status()).toBe(403);
    const privateProfileBody: unknown = await privateProfileResponse.json();
    expect(privateProfileBody).toMatchObject({
      message: 'Profile is not available to this viewer',
    });
    const serializedPrivateProfileBody = JSON.stringify(privateProfileBody);
    expect(serializedPrivateProfileBody).not.toContain(fixtures.privateInterest);
    expect(serializedPrivateProfileBody).not.toContain(fixtures.owner.displayName);
    expect(serializedPrivateProfileBody).not.toContain(fixtures.owner.username);
    await expect(viewerPage.getByText('Profile is not available to this viewer')).toBeVisible();
    await expect(viewerPage.getByText(fixtures.privateInterest, { exact: false })).toHaveCount(0);
  } finally {
    await ownerContext.close();
    await viewerContext.close();
  }
});
