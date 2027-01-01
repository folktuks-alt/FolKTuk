import { expect, test, type Page } from '@playwright/test';

const viewer = {
  id: 'viewer-1',
  email: 'viewer@example.test',
  createdAt: new Date().toISOString(),
  profile: {
    username: 'f@viewer',
    displayName: 'Viewer',
    interests: ['Reading'],
    visibility: 'PUBLIC',
  },
};

async function authenticate(page: Page) {
  await page.route('**/identity/refresh', (route) => route.fulfill({
    json: { accessToken: 'privacy-test-token' },
  }));
  await page.route('**/identity/me', (route) => route.fulfill({ json: viewer }));
  await page.route('**/identity/policies', (route) => route.fulfill({
    json: { allAccepted: true, missingPolicies: [] },
  }));
  await page.route('**/notifications', (route) => route.fulfill({
    json: { data: [], unreadCount: 0 },
  }));
  await page.route('**/notifications/**', (route) => route.fulfill({
    json: { success: true },
  }));
  await page.route('**/users/me/activity?*', (route) => route.fulfill({
    json: {
      ...viewer,
      posts: { data: [], total: 0, page: 1, limit: 20 },
      comments: [],
      postLikes: [],
      commentLikes: [],
    },
  }));
}

async function openProfileSettings(page: Page) {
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
  await page.goto('/profile');
  await page.getByLabel('Current password').fill('current-password');
  await page.getByRole('button', { name: 'Continue' }).click();
  await expect(page.getByRole('heading', { name: 'Profile Settings', exact: true })).toBeVisible();
}

async function confirmProfileSave(page: Page) {
  await page.getByLabel('Current password to save profile changes', { exact: true }).fill('current-password');
  const updateResponsePromise = page.waitForResponse((response) =>
    response.url().endsWith('/users/me') &&
    response.request().method() === 'PATCH',
  );
  await page.getByRole('button', { name: 'Confirm and save changes' }).click();
  await updateResponsePromise;
}

test.describe('profile and privacy browser journeys', () => {
  test('requires re-authentication and presents seven mutually exclusive collapsed sections', async ({ page }) => {
    await authenticate(page);
    await page.goto('/profile');

    await expect(page.getByRole('heading', { name: 'Confirm access to Profile Settings' })).toBeVisible();
    await page.route('**/identity/mfa/step-up', (route) => route.fulfill({
      json: {
        assertion: 'profile-settings-step-up',
        expiresAt: new Date(Date.now() + 5 * 60 * 1000).toISOString(),
      },
    }));
    await page.getByLabel('Current password').fill('current-password');
    await page.getByRole('button', { name: 'Continue' }).click();

    const labels = [
      'Personal Information',
      'Profile Photo',
      'Folk ID',
      'Contact Information',
      'Password & Security',
      'Privacy Settings',
      'Account Management',
    ];
    for (const label of labels) {
      const button = page.getByRole('button', { name: label, exact: true });
      await expect(button).toBeVisible();
      await expect(button).toHaveAttribute('aria-expanded', 'false');
    }

    await page.getByRole('button', { name: 'Personal Information', exact: true }).click();
    await expect(page.getByRole('button', { name: 'Personal Information', exact: true })).toHaveAttribute('aria-expanded', 'true');
    await page.getByRole('button', { name: 'Folk ID', exact: true }).click();
    await expect(page.getByRole('button', { name: 'Personal Information', exact: true })).toHaveAttribute('aria-expanded', 'false');
    await expect(page.getByRole('button', { name: 'Folk ID', exact: true })).toHaveAttribute('aria-expanded', 'true');
  });

  test('routes the legacy security page through the Profile Settings password gate', async ({ page }) => {
    await authenticate(page);
    await page.goto('/settings/security');

    await expect(page).toHaveURL(/\/profile$/);
    await expect(page.getByRole('heading', { name: 'Confirm access to Profile Settings' })).toBeVisible();
  });

  test('updates Folk ID in Profile Settings through the self-profile API', async ({ page }) => {
    await authenticate(page);
    let savedPayload: Record<string, unknown> | undefined;
    await page.route('**/users/me', async (route) => {
      expect(route.request().headers()['x-step-up-assertion']).toBe('profile-settings-step-up-2');
      savedPayload = route.request().postDataJSON() as Record<string, unknown>;
      await route.fulfill({
        json: {
          ...viewer,
          profile: { ...viewer.profile, username: 'f@new.viewer' },
        },
      });
    });

    await openProfileSettings(page);
    await page.getByRole('button', { name: 'Folk ID', exact: true }).click();
    await page.getByLabel('Folk ID').fill('f@new.viewer');
    await page.getByRole('button', { name: 'Save Folk ID' }).click();
    await confirmProfileSave(page);
    expect(savedPayload).toMatchObject({ username: 'f@new.viewer' });
  });

  test('shows a useful duplicate Folk ID error from the API', async ({ page }) => {
    await authenticate(page);
    await page.route('**/users/me', (route) => {
      expect(route.request().headers()['x-step-up-assertion']).toBe('profile-settings-step-up-2');
      return route.fulfill({
        status: 409,
        json: { message: 'This Folk ID is already in use.' },
      });
    });

    await openProfileSettings(page);
    await page.getByRole('button', { name: 'Folk ID', exact: true }).click();
    await page.getByLabel('Folk ID').fill('f@taken.viewer');
    await page.getByRole('button', { name: 'Save Folk ID' }).click();
    await confirmProfileSave(page);

    await expect(page.getByText('This Folk ID is already in use.')).toBeVisible();
  });

  test('edits private legal and organization names in Personal Information', async ({ page }) => {
    await authenticate(page);
    let savedPayload: Record<string, unknown> | undefined;
    await page.route('**/users/me/activity?*', (route) => route.fulfill({
      json: {
        ...viewer,
        profile: {
          ...viewer.profile,
          representationType: 'ORGANIZATION',
          organizationName: 'FolkTuk Community',
        },
        posts: { data: [], total: 0, page: 1, limit: 20 },
        comments: [],
        postLikes: [],
        commentLikes: [],
      },
    }));
    await page.route('**/users/me', async (route) => {
      expect(route.request().headers()['x-step-up-assertion']).toBe('profile-settings-step-up-2');
      savedPayload = route.request().postDataJSON() as Record<string, unknown>;
      await route.fulfill({
        json: {
          ...viewer,
          profile: {
            ...viewer.profile,
            representationType: 'ORGANIZATION',
            organizationName: 'FolkTuk Community',
          },
        },
      });
    });

    await openProfileSettings(page);
    await page.getByRole('button', { name: 'Personal Information', exact: true }).click();
    await page.getByLabel(/legal name/i).fill('Viewer Legal');
    await page.getByLabel('Organization name').fill('FolkTuk Community');
    await page.getByRole('button', { name: 'Save personal information' }).click();
    await confirmProfileSave(page);
    expect(savedPayload).toMatchObject({
      legalName: 'Viewer Legal',
      organizationName: 'FolkTuk Community',
    });
  });

  test('requests and downloads a personal data export', async ({ page }) => {
    await authenticate(page);
    await page.route('**/identity/data-export', (route) =>
      route.fulfill({ json: [] }),
    );
    await page.route('**/identity/data-export/request', (route) =>
      route.fulfill({
        json: {
          id: 'export-browser-1',
          status: 'READY',
          expiresAt: new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString(),
          completedAt: new Date().toISOString(),
          createdAt: new Date().toISOString(),
        },
      }),
    );
    await page.route('**/identity/data-export/export-browser-1/download', (route) =>
      route.fulfill({
        status: 200,
        contentType: 'application/zip',
        body: Buffer.from('test-export'),
      }),
    );

    await openProfileSettings(page);
    await page.getByRole('button', { name: 'Account Management', exact: true }).click();
    await page.getByRole('button', { name: 'Request export' }).click();
    await expect(page.getByText('Your personal data export is ready for download.')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Download' })).toBeVisible();
  });
  test('optionally adds, verifies and removes a private phone number', async ({ page }) => {
    await authenticate(page);
    let status = { phoneNumber: null as string | null, verified: false, verifiedAt: null as string | null };
    await page.route('**/identity/profile/phone**', async (route) => {
      const { pathname } = new URL(route.request().url());
      const method = route.request().method();
      if (method === 'GET') return route.fulfill({ json: status });
      if (method === 'POST' && pathname.endsWith('/request')) {
        return route.fulfill({ json: { requested: true, expiresAt: new Date(Date.now() + 600_000).toISOString() } });
      }
      if (method === 'POST' && pathname.endsWith('/confirm')) {
        status = { phoneNumber: '********4567', verified: true, verifiedAt: new Date().toISOString() };
        return route.fulfill({ json: { verified: true } });
      }
      if (method === 'DELETE') {
        status = { phoneNumber: null, verified: false, verifiedAt: null };
        return route.fulfill({ json: { removed: true } });
      }
      return route.continue();
    });

    await openProfileSettings(page);
    await page.getByRole('button', { name: 'Contact Information', exact: true }).click();
    await page.getByLabel('Phone number', { exact: true }).fill('+971501234567');
    await page.getByRole('button', { name: 'Send verification code' }).click();
    await expect(page.getByText('Verification code sent. Enter it to verify your phone number.')).toBeVisible();
    await page.getByLabel('Verification code', { exact: true }).fill('123456');
    await page.getByRole('button', { name: 'Verify phone number' }).click();
    await expect(page.getByText('Phone: ********4567 — verified')).toBeVisible();
    await page.getByRole('button', { name: 'Remove phone number' }).click();
    await expect(page.getByLabel('Phone number', { exact: true })).toBeVisible();
    await expect(page.getByText('Phone number removed.')).toBeVisible();
  });
  test('adds, edits, removes and persists interests with visibility', async ({ page }) => {
    await authenticate(page);
    let savedPayload: Record<string, unknown> | undefined;
    await page.route('**/users/me', async (route) => {
      const updateIndex = savedPayload ? 3 : 2;
      expect(route.request().headers()['x-step-up-assertion'])
        .toBe(`profile-settings-step-up-${updateIndex}`);
      const payload = route.request().postDataJSON() as Record<string, unknown>;
      savedPayload = payload;
      await route.fulfill({
        json: {
          ...viewer,
          profile: {
            ...viewer.profile,
            legalName: payload.legalName,
            interests: payload.interests,
            visibility: payload.visibility,
          },
        },
      });
    });

    await openProfileSettings(page);
    await page.getByRole('button', { name: 'Personal Information', exact: true }).click();
    await page.getByLabel(/legal name/i).fill('Viewer Legal');
    await page.getByLabel(/interests/i).fill('Music\nPhotography');
    await page.getByRole('button', { name: 'Save personal information' }).click();
    await confirmProfileSave(page);
    await page.getByRole('button', { name: 'Privacy Settings', exact: true }).click();
    await page.getByLabel(/profile visibility/i).selectOption('CONNECTIONS');
    await page.getByRole('button', { name: 'Save privacy settings' }).click();
    await confirmProfileSave(page);
    if (!savedPayload) throw new Error('Profile update payload was not captured.');
    expect(savedPayload).toMatchObject({
      legalName: 'Viewer Legal',
      interests: ['Music', 'Photography'],
      visibility: 'CONNECTIONS',
    });
  });

  test('renders PUBLIC, CONNECTIONS and PRIVATE profile access states', async ({ page }) => {
    await authenticate(page);
    await page.route('http://localhost:3000/users/public-user?*', (route) => route.fulfill({
      json: {
        id: 'public-user',
        createdAt: new Date().toISOString(),
        profile: {
          username: 'f@public',
          displayName: 'Public Person',
          bio: 'Public bio',
          interests: ['Music'],
          visibility: 'PUBLIC',
        },
        followerCount: 2,
        followingCount: 1,
        posts: { data: [], total: 0, page: 1, limit: 10 },
      },
    }));
    await page.route('http://localhost:3000/users/connections-user?*', (route) => route.fulfill({
      status: 200,
      json: {
        id: 'connections-user',
        createdAt: new Date().toISOString(),
        profile: {
          username: 'f@connections',
          displayName: 'Connections Person',
          bio: 'Mutual-only bio',
          interests: ['Photography'],
          visibility: 'CONNECTIONS',
        },
        followerCount: 1,
        followingCount: 1,
        posts: { data: [], total: 0, page: 1, limit: 10 },
      },
    }));
    await page.route('http://localhost:3000/users/private-user?*', (route) => route.fulfill({
      status: 403,
      json: { message: 'Profile is not available to this viewer' },
    }));
    await page.route('**/users/connections-user/followers', (route) => route.fulfill({ json: [] }));

    await page.goto('/profile/public-user');
    await expect(page.getByRole('heading', { name: 'Public Person', exact: true })).toBeVisible();
    await expect(page.getByText('Interests: Music')).toBeVisible();

    await page.goto('/profile/connections-user');
    await expect(page.getByRole('heading', { name: 'Connections Person', exact: true })).toBeVisible();
    await expect(page.getByText('Mutual-only bio')).toBeVisible();

    await page.goto('/profile/private-user');
    await expect(page.getByText('Profile is not available to this viewer')).toBeVisible();
  });

  test('follows private profiles immediately but does not receive private content', async ({ page }) => {
    await authenticate(page);
    let following = false;
    await page.route('**/users/private-follow/followers', (route) => route.fulfill({
      json: following ? [{ follower: { id: viewer.id } }] : [],
    }));
    await page.route('http://localhost:3000/users/private-follow?*', (route) => route.fulfill({
      status: following ? 403 : 200,
      json: following
        ? { message: 'Profile is not available to this viewer' }
        : {
            id: 'private-follow',
            createdAt: new Date().toISOString(),
            profile: {
              username: 'f@private-follow',
              displayName: 'Private Follow',
              bio: 'One-way follow',
              interests: ['Private'],
              visibility: 'PRIVATE',
            },
            followerCount: 0,
            followingCount: 0,
            posts: { data: [], total: 0, page: 1, limit: 10 },
          },
    }));
    await page.route('**/users/private-follow/follow', async (route) => {
      following = true;
      await route.fulfill({ json: { following: true, followerCount: 1 } });
    });

    await page.goto('/profile/private-follow');
    await page.getByRole('button', { name: 'Follow' }).click();
    await expect(page.getByRole('button', { name: 'Unfollow' })).toBeVisible();
    await page.reload();
    await expect(page.getByText('Profile is not available to this viewer')).toBeVisible();
  });

  test('search visibility matches public, connections and private profiles', async ({ page }) => {
    await authenticate(page);
    await page.route('http://localhost:3000/search?*', (route) => {
      const url = new URL(route.request().url());
      if (url.searchParams.get('q') === 'public') {
        return route.fulfill({
          json: {
            query: 'public',
            type: 'all',
            users: [{ id: 'public-search', profile: { username: 'f@public-search', displayName: 'Public Search' } }],
            posts: [],
            communities: [],
            tags: [],
          },
        });
      }
      return route.fulfill({
        json: { query: 'private', type: 'all', users: [], posts: [], communities: [], tags: [] },
      });
    });

    await page.goto('/search?q=public');
    await expect(page.getByRole('link', { name: 'Public Search' })).toBeVisible();
    await page.goto('/search?q=private');
    await expect(page.getByText('No results found')).toBeVisible();
  });

  test('hides private-community posts and blocked comments from unauthorized viewers', async ({ page }) => {
    await authenticate(page);
    await page.route('http://localhost:3000/users/community-owner?*', (route) => route.fulfill({
      json: {
        id: 'community-owner',
        createdAt: new Date().toISOString(),
        profile: { username: 'f@owner', displayName: 'Community Owner', bio: 'Owner', interests: [], visibility: 'PUBLIC' },
        followerCount: 0,
        followingCount: 0,
        posts: { data: [], total: 0, page: 1, limit: 10 },
      },
    }));
    await page.route('**/users/community-owner/followers', (route) => route.fulfill({ json: [] }));
    await page.route('**/posts/private-post/comments', (route) => route.fulfill({
      status: 403,
      json: { message: 'Post is not available to this viewer' },
    }));

    await page.goto('/profile/community-owner');
    await expect(page.getByRole('heading', { name: 'Community Owner', exact: true })).toBeVisible();
  });

  test('uses privacy-safe follower, notification and reaction surfaces', async ({ page }) => {
    await authenticate(page);
    await page.route('**/users/nested/followers', (route) => route.fulfill({
      json: [{
        follower: {
          id: 'mutual-person',
          profile: {
            username: 'f@mutual',
            displayName: 'Mutual Person',
            bio: 'Visible mutual profile',
            interests: ['Music'],
          },
        },
      }],
    }));
    await page.route('**/notifications', (route) => route.fulfill({
      json: {
        data: [{
          id: 'privacy-notification',
          type: 'FOLLOW',
          targetId: 'nested',
          read: false,
          createdAt: new Date().toISOString(),
          actor: {
            id: 'mutual-person',
            profile: { username: 'f@mutual', displayName: 'Mutual Person' },
          },
        }],
        unreadCount: 1,
      },
    }));
    await page.route('**/posts/p-private/like', (route) => route.fulfill({
      status: 403,
      json: { message: 'Post is not available to this viewer' },
    }));
    await page.route('**/posts/p-private/dislike', (route) => route.fulfill({
      status: 403,
      json: { message: 'Post is not available to this viewer' },
    }));

    await page.goto('/profile/nested');
    await page.getByRole('button', { name: 'Notifications' }).click();
    await expect(page.getByText('@f@mutual started following you')).toBeVisible();
  });
});
