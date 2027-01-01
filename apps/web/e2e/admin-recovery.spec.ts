import { expect, test, type Page, type Route } from '@playwright/test';

const user = {
  id: 'investigator-user',
  email: 'investigator@example.test',
  createdAt: '2026-01-01T00:00:00.000Z',
  profile: {
    username: 'investigator',
    displayName: 'Investigator',
    bio: null,
    avatarUrl: null,
    bannerUrl: null,
  },
};

const recoveryCase = {
  id: 'case-001',
  type: 'LOST_EMAIL',
  status: 'SUBMITTED',
  targetUserId: 'target-user-001',
  assignedReviewerId: null,
  createdAt: '2026-01-02T03:04:05.000Z',
  proposedEmailVerifiedAt: null,
  legalHold: false,
  evidence: [],
};

async function authenticate(page: Page, roles: string[] = ['INVESTIGATOR']) {
  await page.route('**/identity/refresh', (route) =>
    route.fulfill({ json: { accessToken: 'recovery-test-token' } }),
  );
  await page.route('**/identity/me', (route) => route.fulfill({ json: user }));
  await page.route('**/identity/policies', (route) =>
    route.fulfill({ json: { allAccepted: true, missingPolicies: [] } }),
  );
  await page.route('**/identity/me/reviewer-roles', (route) =>
    route.fulfill({ json: { roles } }),
  );
}

async function fulfillQueue(route: Route, items: unknown[], nextCursor: string | null = null) {
  await route.fulfill({
    json: { items, limit: 50, nextCursor },
  });
}

test.describe('Admin Investigator recovery queue', () => {
  test('shows loading while the queue request is pending', async ({ page }) => {
    await authenticate(page);
    let releaseRequest!: () => void;
    const requestGate = new Promise<void>((resolve) => {
      releaseRequest = resolve;
    });
    await page.route('**/identity/recovery-review/case-queue?*', async (route) => {
      await requestGate;
      await fulfillQueue(route, []);
    });

    try {
      const requestStarted = page.waitForRequest((request) =>
        request.url().includes('/identity/recovery-review/case-queue'),
      );
      await page.goto('/admin/recovery');
      await requestStarted;
      await expect(page.getByText('Loading recovery cases…')).toBeVisible();
    } finally {
      releaseRequest();
    }
    await expect(page.getByText('No recovery cases match this queue filter.')).toBeVisible();
  });

  test('renders an empty queue state', async ({ page }) => {
    await authenticate(page);
    await page.route('**/identity/recovery-review/case-queue?*', (route) =>
      fulfillQueue(route, []),
    );

    await page.goto('/admin/recovery');
    await expect(page.getByText('No recovery cases match this queue filter.')).toBeVisible();
  });

  test('renders queue fields and opens a case through the existing authorized detail route', async ({ page }) => {
    await authenticate(page);
    await page.route('**/identity/recovery-review/case-queue?*', (route) =>
      fulfillQueue(route, [recoveryCase]),
    );
    let detailRequestPath = '';
    await page.route('**/identity/recovery-review/cases/case-001', async (route) => {
      detailRequestPath = new URL(route.request().url()).pathname;
      await route.fulfill({
        json: {
          ...recoveryCase,
          evidence: [{
            id: 'evidence-001',
            type: 'IDENTITY_DOCUMENT',
            createdAt: '2026-01-03T03:04:05.000Z',
            reviewedAt: null,
            reviewOutcome: null,
            statement: 'private evidence statement',
          }],
          contactEmail: 'private-contact@example.test',
          replacementEmail: 'private-replacement@example.test',
          accountHistory: { authenticationEvents: [{ reason: 'sensitive account history' }] },
        },
      });
    });

    await page.goto('/admin/recovery');
    await expect(page.getByRole('cell', { name: 'case-001' })).toBeVisible();
    await expect(page.getByRole('cell', { name: 'lost email' })).toBeVisible();
    await page.getByRole('button', { name: 'Open case' }).click();
    await expect(page.getByRole('dialog')).toBeVisible();
    await expect(page.getByText('identity document')).toBeVisible();
    expect(detailRequestPath).toBe('/identity/recovery-review/cases/case-001');
    await expect(page.getByText(/private evidence statement|private-contact@example\.test|private-replacement@example\.test|sensitive account history/)).toHaveCount(0);
  });

  test('passes the opaque next cursor unchanged and disables navigation at the final page', async ({ page }) => {
    await authenticate(page);
    const opaqueCursor = 'eyJjdXJyZW50IjoidGllZCJ9+/=';
    const requestedUrls: URL[] = [];
    await page.route('**/identity/recovery-review/case-queue?*', async (route) => {
      const requestUrl = new URL(route.request().url());
      requestedUrls.push(requestUrl);
      if (requestUrl.searchParams.has('cursor')) {
        await fulfillQueue(route, [{ ...recoveryCase, id: 'case-002' }]);
      } else {
        await fulfillQueue(route, [recoveryCase], opaqueCursor);
      }
    });

    await page.goto('/admin/recovery');
    await expect(page.getByRole('cell', { name: 'case-001' })).toBeVisible();
    await page.getByRole('button', { name: 'Next page' }).click();
    await expect(page.getByRole('cell', { name: 'case-002' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Next page' })).toBeDisabled();
    const paginatedRequest = requestedUrls.find((url) => url.searchParams.has('cursor'));
    expect(paginatedRequest?.searchParams.get('cursor')).toBe(opaqueCursor);
    expect(paginatedRequest?.searchParams.get('limit')).toBe('50');
    expect(requestedUrls.every((url) => url.searchParams.get('limit') === '50')).toBe(true);
  });

  test('resets pagination and sends the selected supported status filter', async ({ page }) => {
    await authenticate(page);
    const requestedUrls: URL[] = [];
    await page.route('**/identity/recovery-review/case-queue?*', async (route) => {
      requestedUrls.push(new URL(route.request().url()));
      await fulfillQueue(route, [recoveryCase]);
    });

    await page.goto('/admin/recovery');
    await page.getByLabel('Filter by status').selectOption('UNDER_REVIEW');
    await expect.poll(() => requestedUrls.some((url) =>
      url.searchParams.get('status') === 'UNDER_REVIEW',
    )).toBe(true);
    await expect(page.getByRole('button', { name: 'Previous page' })).toBeDisabled();
    const filteredRequest = requestedUrls.find((url) =>
      url.searchParams.get('status') === 'UNDER_REVIEW',
    );
    expect(filteredRequest?.searchParams.get('cursor')).toBeNull();
    expect(filteredRequest?.searchParams.get('limit')).toBe('50');
  });

  test('shows a safe retry state after an API error', async ({ page }) => {
    await authenticate(page);
    let attempts = 0;
    let allowSuccess = false;
    await page.route('**/identity/recovery-review/case-queue?*', async (route) => {
      attempts += 1;
      if (!allowSuccess) {
        await route.fulfill({ status: 500, json: { message: 'internal database detail' } });
      } else {
        await fulfillQueue(route, []);
      }
    });

    await page.goto('/admin/recovery');
    await expect(page.getByRole('alert').filter({ hasText: 'Recovery cases could not be loaded' })).toBeVisible();
    await expect(page.getByText('internal database detail')).toHaveCount(0);
    allowSuccess = true;
    await page.getByRole('button', { name: 'Retry' }).click();
    await expect(page.getByText('No recovery cases match this queue filter.')).toBeVisible();
    expect(attempts).toBeGreaterThanOrEqual(2);
  });

  test('denies users without the Investigator role without requesting the queue', async ({ page }) => {
    await authenticate(page, []);
    let queueRequested = false;
    await page.route('**/identity/recovery-review/case-queue?*', (route) => {
      queueRequested = true;
      return fulfillQueue(route, [recoveryCase]);
    });

    await page.goto('/admin/recovery');
    await expect(page.getByRole('heading', { name: 'Access denied' })).toBeVisible();
    expect(queueRequested).toBe(false);
  });

  test('shows the expired-session state and does not persist credentials', async ({ page }) => {
    await page.route('**/identity/refresh', (route) =>
      route.fulfill({ status: 401, json: { message: 'No active session' } }),
    );

    await page.goto('/admin/recovery');
    await expect(page.getByRole('heading', { name: 'Sign in required' })).toBeVisible();
    const browserStorage = await page.evaluate(() => ({
      local: Object.keys(localStorage),
      session: Object.keys(sessionStorage),
    }));
    expect(browserStorage).toEqual({ local: [], session: [] });
  });
});
