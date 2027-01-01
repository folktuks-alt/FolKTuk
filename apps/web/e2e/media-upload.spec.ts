import { expect, test, type Page } from '@playwright/test';

const png = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=',
  'base64',
);

const user = {
  id: 'u1',
  email: 'alex@example.com',
  createdAt: new Date().toISOString(),
  profile: {
    username: 'alex',
    displayName: 'Alex',
    bio: 'Hello',
    avatarUrl: null,
    bannerUrl: null,
  },
};

async function authenticate(page: Page) {
  await page.route('**/identity/refresh', (route) => route.fulfill({
    json: { accessToken: 'test-token' },
  }));
  await page.route('**/identity/policies', (route) => route.fulfill({
    json: { allAccepted: true, missingPolicies: [] },
  }));
  await page.route('**/identity/me', (route) => route.fulfill({ json: user }));
}

async function mockUpload(
  page: Page,
  assetId: string,
  uploadFields?: Record<string, string>,
) {
  await page.route('**/media/upload-sessions', (route) => route.fulfill({
    status: 201,
    json: {
      assetId,
      state: 'UPLOAD_PENDING',
      uploadUrl: 'https://signed.example.test/upload',
      uploadHeaders: { 'Content-Type': 'image/png' },
      ...(uploadFields ? { uploadFields } : {}),
      expiresAt: new Date(Date.now() + 300_000).toISOString(),
    },
  }));
  await page.route('https://signed.example.test/upload', (route) => {
    if (uploadFields) expect(route.request().method()).toBe('POST');
    else expect(route.request().method()).toBe('PUT');
    return route.fulfill({ status: 200 });
  });
  await page.route(`**/media/${assetId}/complete`, (route) => route.fulfill({
    json: { id: assetId, state: 'APPROVED' },
  }));
  await page.route(`**/media/${assetId}/delivery`, (route) => route.fulfill({
    json: { assetId, state: 'APPROVED', url: 'https://cdn.example.test/media.png', expiresAt: new Date(Date.now() + 300_000).toISOString() },
  }));
}

test.describe('Managed media upload journeys', () => {
  test('uploads and publishes a profile picture through the profile settings flow', async ({ page }) => {
    await authenticate(page);
    await page.route('**/users/me/activity?*', (route) => route.fulfill({
      json: {
        ...user,
        posts: { data: [], total: 0, page: 1, limit: 20 },
        comments: [],
        postLikes: [],
        commentLikes: [],
      },
    }));
    let assertionCount = 0;
    await page.route('**/identity/mfa/step-up', (route) => {
      assertionCount += 1;
      return route.fulfill({
        json: {
          assertion: `assertion-${assertionCount}`,
          expiresAt: new Date(Date.now() + 300_000).toISOString(),
        },
      });
    });
    await mockUpload(page, 'profile-picture');
    await page.route('**/media/profile-picture/publish-profile', (route) => route.fulfill({
      json: { assetId: 'profile-picture', category: 'PROFILE_PICTURE', published: true },
    }));
    await page.route('**/media/profile-picture', (route) => route.fulfill({
      status: 204,
    }));

    await page.goto('/profile');
    await page.getByLabel('Current password').fill('current-password');
    await page.getByRole('button', { name: 'Continue' }).click();
    await page.getByRole('button', { name: 'Profile Photo' }).click();
    await page.getByLabel('Current password for media upload').fill('current-password');
    await page.getByLabel('Profile picture').setInputFiles({
      name: 'profile.png',
      mimeType: 'image/png',
      buffer: png,
    });

    await expect(page.getByText('Upload complete.')).toBeVisible();
    await page.getByRole('button', { name: 'Remove profile picture' }).click();
    await expect(page.getByText('Managed media removed.')).toBeVisible();
    expect(assertionCount).toBeGreaterThanOrEqual(3);
  });

  test('uploads and publishes a profile banner', async ({ page }) => {
    await authenticate(page);
    await page.route('**/users/me/activity?*', (route) => route.fulfill({
      json: {
        ...user,
        posts: { data: [], total: 0, page: 1, limit: 20 },
        comments: [],
        postLikes: [],
        commentLikes: [],
      },
    }));
    await page.route('**/identity/mfa/step-up', (route) => route.fulfill({
      json: {
        assertion: 'banner-assertion',
        expiresAt: new Date(Date.now() + 300_000).toISOString(),
      },
    }));
    await mockUpload(page, 'profile-banner');
    await page.route('**/media/profile-banner/publish-profile', (route) => route.fulfill({
      json: { assetId: 'profile-banner', category: 'PROFILE_BANNER', published: true },
    }));

    await page.goto('/profile');
    await page.getByLabel('Current password').fill('current-password');
    await page.getByRole('button', { name: 'Continue' }).click();
    await page.getByRole('button', { name: 'Profile Photo' }).click();
    await page.getByLabel('Current password for media upload').fill('current-password');
    await page.getByLabel('Profile banner').setInputFiles({
      name: 'banner.png',
      mimeType: 'image/png',
      buffer: png,
    });

    await expect(page.getByText('Upload complete.')).toBeVisible();
  });

  test('creates a community post and attaches a post image', async ({ page }) => {
    await authenticate(page);
    await page.route('**/communities/c1?*', (route) => route.fulfill({
      json: {
        id: 'c1',
        name: 'Photography',
        slug: 'photography',
        description: 'Community',
        topics: [],
        rules: [],
        bannerUrl: null,
        avatarUrl: null,
        visibility: 'PUBLIC',
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
        memberCount: 1,
        posts: { data: [], total: 0, page: 1, limit: 10 },
      },
    }));
    await page.route('**/communities/joined', (route) => route.fulfill({
      json: [{ community: { id: 'c1', name: 'Photography', slug: 'photography' }, role: 'ADMIN' }],
    }));
    await page.route('**/posts?*', (route) => route.fulfill({
      json: { items: [], nextCursor: null },
    }));
    await page.route('**/posts', (route) => route.fulfill({
      status: 201,
      json: {
        id: 'p1',
        title: 'Community post',
        content: 'Body',
        authorId: 'u1',
        communityId: 'c1',
        published: true,
        createdAt: new Date().toISOString(),
      },
    }));
    await mockUpload(page, 'post-image');
    await page.route('**/posts/p1/media', (route) => route.fulfill({
      json: { assetId: 'post-image', category: 'POST_IMAGE', resourceId: 'p1', attached: true },
    }));

    await page.goto('/communities/c1');
    await page.getByPlaceholder('Post title').fill('Community post');
    await page.getByPlaceholder("What's on your mind?").fill('Body');
    await page.getByRole('button', { name: 'Publish post' }).click();
    await page.getByLabel('Post image').setInputFiles({
      name: 'post.png',
      mimeType: 'image/png',
      buffer: png,
    });

    await expect(page.getByText('Upload complete.')).toBeVisible();
  });

  test('uploads and attaches a community image', async ({ page }) => {
    await authenticate(page);
    await page.route('**/communities/c1?*', (route) => route.fulfill({
      json: {
        id: 'c1',
        name: 'Photography',
        slug: 'photography',
        description: 'Community',
        topics: [],
        rules: [],
        bannerUrl: null,
        avatarUrl: null,
        visibility: 'PUBLIC',
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
        memberCount: 1,
        posts: { data: [], total: 0, page: 1, limit: 10 },
      },
    }));
    await page.route('**/communities/joined', (route) => route.fulfill({
      json: [{ community: { id: 'c1', name: 'Photography', slug: 'photography' }, role: 'ADMIN' }],
    }));
    await page.route('**/posts?*', (route) => route.fulfill({
      json: { items: [], nextCursor: null },
    }));
    await mockUpload(page, 'community-image', {
      key: 'signed-key',
      policy: 'signed-policy',
      signature: 'signed-signature',
    });
    await page.route('**/communities/c1/media', (route) => route.fulfill({
      json: {
        assetId: 'community-image',
        category: 'COMMUNITY_IMAGE',
        resourceId: 'c1',
        attached: true,
      },
    }));

    await page.goto('/communities/c1');
    await page.getByLabel('Community image').setInputFiles({
      name: 'community.png',
      mimeType: 'image/png',
      buffer: png,
    });

    await expect(page.getByText('Upload complete.')).toBeVisible();
  });

  test('renders public profile managed media through authorized delivery', async ({ page }) => {
    await authenticate(page);
    await page.route('http://localhost:3000/users/u2?page=1&limit=10', (route) => route.fulfill({
      json: {
        id: 'u2',
        email: 'person@example.com',
        createdAt: new Date().toISOString(),
        profile: {
          username: 'person',
          displayName: 'Person',
          avatarUrl: null,
          bannerUrl: null,
          avatarMediaId: 'profile-picture',
          bannerMediaId: 'profile-banner',
          interests: [],
          visibility: 'PUBLIC',
        },
        followerCount: 0,
        followingCount: 0,
        posts: { data: [], total: 0, page: 1, limit: 10 },
        comments: [],
        communityMemberships: [],
      },
    }));
    await page.route('**/posts?*', (route) => route.fulfill({
      json: { items: [], nextCursor: null },
    }));
    await page.route('http://localhost:3000/media/profile-picture/delivery', (route) => route.fulfill({
      json: {
        assetId: 'profile-picture',
        state: 'APPROVED',
        url: 'https://cdn.example.test/profile-picture.png',
        expiresAt: new Date(Date.now() + 300_000).toISOString(),
      },
    }));
    await page.route('http://localhost:3000/media/profile-banner/delivery', (route) => route.fulfill({
      json: {
        assetId: 'profile-banner',
        state: 'APPROVED',
        url: 'https://cdn.example.test/profile-banner.png',
        expiresAt: new Date(Date.now() + 300_000).toISOString(),
      },
    }));

    await page.goto('/profile/u2');
    await expect(page.locator('img[src="https://cdn.example.test/profile-picture.png"]')).toBeVisible();
    await expect(page.locator('img[src="https://cdn.example.test/profile-banner.png"]')).toBeVisible();
  });

  test('rejects unsupported community image files before upload authorization', async ({ page }) => {
    await authenticate(page);
    await page.route('**/communities/c1?*', (route) => route.fulfill({
      json: {
        id: 'c1',
        name: 'Photography',
        slug: 'photography',
        description: 'Community',
        topics: [],
        rules: [],
        bannerUrl: null,
        avatarUrl: null,
        visibility: 'PUBLIC',
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
        memberCount: 1,
        posts: { data: [], total: 0, page: 1, limit: 10 },
      },
    }));
    await page.route('**/communities/joined', (route) => route.fulfill({
      json: [{ community: { id: 'c1', name: 'Photography', slug: 'photography' }, role: 'ADMIN' }],
    }));
    await page.route('**/posts?*', (route) => route.fulfill({
      json: { items: [], nextCursor: null },
    }));
    let uploadSessionRequests = 0;
    await page.route('**/media/upload-sessions', (route) => {
      uploadSessionRequests += 1;
      return route.fulfill({ status: 201, json: {} });
    });

    await page.goto('/communities/c1');
    await page.getByLabel('Community image').setInputFiles({
      name: 'community.txt',
      mimeType: 'text/plain',
      buffer: Buffer.from('not an image'),
    });

    await expect(page.getByText('Choose a JPEG, PNG or WebP image.')).toBeVisible();
    expect(uploadSessionRequests).toBe(0);
  });

  test('hides community posting and image controls for an eligible visitor', async ({ page }) => {
    await authenticate(page);
    await page.route('**/communities/c1?*', (route) => route.fulfill({
      json: {
        id: 'c1',
        name: 'Photography',
        slug: 'photography',
        description: 'Community',
        topics: [],
        rules: [],
        bannerUrl: null,
        avatarUrl: null,
        visibility: 'PUBLIC',
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
        memberCount: 1,
        posts: { data: [], total: 0, page: 1, limit: 10 },
      },
    }));
    await page.route('**/communities/joined', (route) => route.fulfill({ json: [] }));
    await page.route('**/posts?*', (route) => route.fulfill({
      json: { items: [], nextCursor: null },
    }));

    await page.goto('/communities/c1');
    await expect(page.getByPlaceholder('Post title')).toHaveCount(0);
    await expect(page.getByLabel('Community image')).toHaveCount(0);
  });

  test('retries a failed community image upload session', async ({ page }) => {
    await authenticate(page);
    await page.route('**/communities/c1?*', (route) => route.fulfill({
      json: {
        id: 'c1',
        name: 'Photography',
        slug: 'photography',
        description: 'Community',
        topics: [],
        rules: [],
        bannerUrl: null,
        avatarUrl: null,
        visibility: 'PUBLIC',
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
        memberCount: 1,
        posts: { data: [], total: 0, page: 1, limit: 10 },
      },
    }));
    await page.route('**/communities/joined', (route) => route.fulfill({
      json: [{ community: { id: 'c1', name: 'Photography', slug: 'photography' }, role: 'ADMIN' }],
    }));
    await page.route('**/posts?*', (route) => route.fulfill({
      json: { items: [], nextCursor: null },
    }));
    let uploadSessionRequests = 0;
    await page.route('**/media/upload-sessions', (route) => {
      uploadSessionRequests += 1;
      if (uploadSessionRequests === 1) {
        return route.fulfill({ status: 503, json: { message: 'Upload unavailable' } });
      }
      return route.fulfill({
        status: 201,
        json: {
          assetId: 'community-retry',
          state: 'UPLOAD_PENDING',
          uploadUrl: 'https://signed.example.test/upload',
          uploadHeaders: { 'Content-Type': 'image/png' },
          expiresAt: new Date(Date.now() + 300_000).toISOString(),
        },
      });
    });
    await page.route('https://signed.example.test/upload', (route) => route.fulfill({
      status: 200,
    }));
    await page.route('**/media/community-retry/complete', (route) => route.fulfill({
      json: { id: 'community-retry', state: 'APPROVED' },
    }));
    await page.route('**/communities/c1/media', (route) => route.fulfill({
      json: {
        assetId: 'community-retry',
        category: 'COMMUNITY_IMAGE',
        resourceId: 'c1',
        attached: true,
      },
    }));

    await page.goto('/communities/c1');
    const input = page.getByLabel('Community image');
    await input.setInputFiles({
      name: 'community.png',
      mimeType: 'image/png',
      buffer: png,
    });
    await expect(page.getByText('Upload unavailable')).toBeVisible();
    await input.setInputFiles({
      name: 'community.png',
      mimeType: 'image/png',
      buffer: png,
    });
    await expect(page.getByText('Upload complete.')).toBeVisible();
    expect(uploadSessionRequests).toBe(2);
  });
});
