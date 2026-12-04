import { expect, test, type Page, type Route } from '@playwright/test';

const currentUser = {
  id: 'admin-current',
  email: 'admin@example.test',
  createdAt: '2026-01-01T00:00:00.000Z',
  profile: {
    username: 'admin',
    displayName: 'Reviewer Administrator',
    bio: null,
    avatarUrl: null,
    bannerUrl: null,
  },
};

const activeGrant = {
  id: 'grant-active',
  recipientUserId: 'reviewer-user-1',
  role: 'INVESTIGATOR',
  status: 'ACTIVE',
  grantedById: 'admin-current',
  grantedAt: '2026-01-10T12:00:00.000Z',
  revokedById: null,
  revokedAt: null,
  email: 'private-reviewer@example.test',
  profile: { displayName: 'Should not be rendered' },
  passwordHash: 'never-render-this',
};

const requestBase = {
  action: 'GRANT',
  status: 'PENDING',
  reason: 'Approved staffing requirement',
  createdAt: '2026-01-10T12:00:00.000Z',
  expiresAt: '2099-01-11T12:00:00.000Z',
  resolvedAt: null,
  approverUserId: null,
  privateProfile: 'not part of the list presentation',
};

async function authenticate(page: Page, roles: string[] = ['REVIEWER_ADMINISTRATOR']) {
  await page.route('**/identity/refresh', (route) =>
    route.fulfill({ json: { accessToken: 'reviewer-admin-test-token' } }),
  );
  await page.route('**/identity/me', (route) => route.fulfill({ json: currentUser }));
  await page.route('**/identity/policies', (route) =>
    route.fulfill({ json: { allAccepted: true, missingPolicies: [] } }),
  );
  await page.route('**/identity/me/reviewer-roles', (route) =>
    route.fulfill({ json: { roles } }),
  );
}

async function emptyListings(page: Page) {
  await page.route('**/identity/reviewer-administration/ordinary-grants?*', (route) =>
    route.fulfill({ json: { items: [], nextCursor: null } }),
  );
  await page.route('**/identity/reviewer-administration/administrator-change-requests?*', (route) =>
    route.fulfill({ json: { items: [], nextCursor: null } }),
  );
}

async function fulfillList(route: Route, items: unknown[], nextCursor: string | null = null) {
  await route.fulfill({ json: { items, nextCursor } });
}

test.describe('Admin Reviewer Administration', () => {
  test('Reviewer Administrator can open the interface and navigate its sections', async ({ page }) => {
    await authenticate(page);
    await emptyListings(page);

    await page.goto('/admin/reviewers');
    await expect(page.getByRole('heading', { name: 'Reviewer Administration' })).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Ordinary reviewer grants' })).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Administrator change requests' })).toBeVisible();
    await expect(page.getByRole('link', { name: 'Ordinary reviewer grants' })).toHaveAttribute('href', '#ordinary-grants');
    await expect(page.getByRole('link', { name: 'Administrator change requests' })).toHaveAttribute('href', '#administrator-change-requests');
    await expect(page.getByText('No reviewer grants match these filters.')).toBeVisible();
    await expect(page.getByText('No administrator change requests match these filters.')).toBeVisible();
  });

  test('ordinary authenticated users are denied and cannot request reviewer lists', async ({ page }) => {
    await authenticate(page, []);
    let listRequested = false;
    await page.route('**/identity/reviewer-administration/**', (route) => {
      listRequested = true;
      return route.fulfill({ json: { items: [], nextCursor: null } });
    });

    await page.goto('/admin/reviewers');
    await expect(page.getByRole('heading', { name: 'Access denied' })).toBeVisible();
    expect(listRequested).toBe(false);
  });

  test('Investigator role alone cannot access Reviewer Administration', async ({ page }) => {
    await authenticate(page, ['INVESTIGATOR']);
    let listRequested = false;
    await page.route('**/identity/reviewer-administration/**', (route) => {
      listRequested = true;
      return route.fulfill({ json: { items: [], nextCursor: null } });
    });

    await page.goto('/admin/reviewers');
    await expect(page.getByRole('heading', { name: 'Access denied' })).toBeVisible();
    expect(listRequested).toBe(false);
  });

  test('ordinary-grant listing supports status/role filtering and opaque cursor pagination', async ({ page }) => {
    await authenticate(page);
    await page.route('**/identity/reviewer-administration/ordinary-grants?*', async (route) => {
      const url = new URL(route.request().url());
      if (url.searchParams.get('cursor') === 'grant-cursor-opaque') {
        await fulfillList(route, [{
          ...activeGrant,
          id: 'grant-second',
          recipientUserId: 'reviewer-user-2',
          status: 'REVOKED',
          revokedById: 'admin-current',
          revokedAt: '2026-01-12T12:00:00.000Z',
        }]);
      } else if (url.searchParams.get('status') === 'REVOKED') {
        await fulfillList(route, [{
          ...activeGrant,
          status: 'REVOKED',
          revokedById: 'admin-current',
          revokedAt: '2026-01-11T12:00:00.000Z',
        }], 'grant-cursor-opaque');
      } else {
        await fulfillList(route, [activeGrant]);
      }
    });
    await page.route('**/identity/reviewer-administration/administrator-change-requests?*', (route) =>
      fulfillList(route, []),
    );
    const listUrls: URL[] = [];
    page.on('request', (request) => {
      if (request.url().includes('/ordinary-grants?')) listUrls.push(new URL(request.url()));
    });

    await page.goto('/admin/reviewers');
    await page.getByRole('combobox', { name: 'Status' }).first().selectOption('REVOKED');
    await page.getByRole('combobox', { name: 'Role' }).first().selectOption('INVESTIGATOR');
    await expect(page.getByRole('cell', { name: 'reviewer-user-1' })).toBeVisible();
    await page.getByRole('button', { name: 'Next page' }).first().click();
    await expect(page.getByRole('cell', { name: 'reviewer-user-2' })).toBeVisible();
    await expect(page.getByText(/private-reviewer@example\.test|Should not be rendered|never-render-this/)).toHaveCount(0);

    const filteredRequest = listUrls.find((url) =>
      url.searchParams.get('status') === 'REVOKED' &&
      url.searchParams.get('role') === 'INVESTIGATOR',
    );
    expect(filteredRequest?.searchParams.get('limit')).toBe('50');
    const nextRequest = listUrls.find((url) =>
      url.searchParams.get('cursor') === 'grant-cursor-opaque',
    );
    expect(nextRequest?.searchParams.get('status')).toBe('REVOKED');
    expect(nextRequest?.searchParams.get('role')).toBe('INVESTIGATOR');
    expect(nextRequest?.searchParams.get('limit')).toBe('50');
    await expect(page.getByRole('button', { name: 'Next page' }).first()).toBeDisabled();
  });

  test('administrator change-request listing filters and paginates returned statuses and actions', async ({ page }) => {
    await authenticate(page);
    await page.route('**/identity/reviewer-administration/ordinary-grants?*', (route) =>
      fulfillList(route, []),
    );
    await page.route('**/identity/reviewer-administration/administrator-change-requests?*', async (route) => {
      const url = new URL(route.request().url());
      if (url.searchParams.get('cursor') === 'change-cursor-opaque') {
        await fulfillList(route, [{
          ...requestBase,
          id: 'change-approved-2',
          recipientUserId: 'recipient-2',
          requesterUserId: 'requester-2',
          status: 'APPROVED',
          approverUserId: 'approver-2',
        }]);
      } else if (url.searchParams.get('status') === 'APPROVED') {
        await fulfillList(route, [{
          ...requestBase,
          id: 'change-approved-1',
          recipientUserId: 'recipient-1',
          requesterUserId: 'requester-1',
          status: 'APPROVED',
          approverUserId: 'approver-1',
        }], 'change-cursor-opaque');
      } else {
        await fulfillList(route, []);
      }
    });
    const listUrls: URL[] = [];
    page.on('request', (request) => {
      if (request.url().includes('/administrator-change-requests?')) listUrls.push(new URL(request.url()));
    });

    await page.goto('/admin/reviewers');
    await page.getByRole('combobox', { name: 'Status' }).nth(1).selectOption('APPROVED');
    await page.getByRole('combobox', { name: 'Action' }).first().selectOption('REVOKE');
    await expect(page.getByRole('cell', { name: 'change-approved-1' })).toBeVisible();
    await expect(page.getByRole('cell', { name: 'approver-1' })).toBeVisible();
    await expect(page.getByText('not part of the list presentation')).toHaveCount(0);
    await page.getByRole('button', { name: 'Next page' }).first().click();
    await expect(page.getByRole('cell', { name: 'change-approved-2' })).toBeVisible();

    const filteredRequest = listUrls.find((url) =>
      url.searchParams.get('status') === 'APPROVED' &&
      url.searchParams.get('action') === 'REVOKE',
    );
    expect(filteredRequest?.searchParams.get('limit')).toBe('50');
    const nextRequest = listUrls.find((url) =>
      url.searchParams.get('cursor') === 'change-cursor-opaque',
    );
    expect(nextRequest?.searchParams.get('status')).toBe('APPROVED');
    expect(nextRequest?.searchParams.get('action')).toBe('REVOKE');
    expect(nextRequest?.searchParams.get('limit')).toBe('50');
  });

  test('shows list loading and empty states', async ({ page }) => {
    await authenticate(page);
    let release!: () => void;
    const gate = new Promise<void>((resolve) => { release = resolve; });
    await page.route('**/identity/reviewer-administration/ordinary-grants?*', async (route) => {
      await gate;
      await fulfillList(route, []);
    });
    await page.route('**/identity/reviewer-administration/administrator-change-requests?*', (route) =>
      fulfillList(route, []),
    );

    try {
      const requestStarted = page.waitForRequest((request) =>
        request.url().includes('/ordinary-grants?'),
      );
      await page.goto('/admin/reviewers');
      await requestStarted;
      await expect(page.getByText('Loading reviewer grants…')).toBeVisible();
    } finally {
      release();
    }
    await expect(page.getByText('No reviewer grants match these filters.')).toBeVisible();
    await expect(page.getByText('No administrator change requests match these filters.')).toBeVisible();
  });

  test('shows a safe list API error and retries the failed request', async ({ page }) => {
    await authenticate(page);
    let attempts = 0;
    let shouldFail = true;
    await page.route('**/identity/reviewer-administration/ordinary-grants?*', async (route) => {
      attempts += 1;
      if (shouldFail) {
        await route.fulfill({ status: 500, json: { message: 'private database diagnostic' } });
      } else {
        await fulfillList(route, []);
      }
    });
    await page.route('**/identity/reviewer-administration/administrator-change-requests?*', (route) =>
      fulfillList(route, []),
    );

    await page.goto('/admin/reviewers');
    await expect(page.getByRole('alert').filter({ hasText: 'Reviewer grants could not be loaded' })).toBeVisible();
    await expect(page.getByText('private database diagnostic')).toHaveCount(0);
    shouldFail = false;
    await page.getByRole('button', { name: 'Retry grants' }).click();
    await expect(page.getByText('No reviewer grants match these filters.')).toBeVisible();
    expect(attempts).toBeGreaterThanOrEqual(2);
  });

  test('ordinary grant form enforces client validation and uses the existing grant API', async ({ page }) => {
    await authenticate(page);
    await emptyListings(page);
    let grantPayload: Record<string, string> | undefined;
    await page.route('**/identity/reviewer-administration/ordinary-grants', async (route) => {
      if (route.request().method() === 'POST') {
        grantPayload = route.request().postDataJSON() as Record<string, string>;
        await route.fulfill({ json: { granted: true } });
      } else {
        await fulfillList(route, []);
      }
    });

    await page.goto('/admin/reviewers');
    await page.getByRole('textbox', { name: 'Recipient user ID' }).first().fill('reviewer-recipient-1');
    await page.getByRole('textbox', { name: 'Reason (12–96 characters)' }).first().fill('short');
    await expect(page.getByRole('button', { name: 'Grant ordinary role' })).toBeDisabled();

    await page.getByRole('textbox', { name: 'Recipient user ID' }).first().fill('admin-current');
    await page.getByRole('textbox', { name: 'Reason (12–96 characters)' }).first().fill('Valid administrative reason');
    await expect(page.getByRole('button', { name: 'Grant ordinary role' })).toBeDisabled();
    await expect(page.getByText('Self-grant and self-revocation are prohibited.')).toBeVisible();

    await page.getByRole('textbox', { name: 'Recipient user ID' }).first().fill('reviewer-recipient-1');
    await page.getByRole('combobox', { name: 'Ordinary reviewer role' }).selectOption('DECISION_MAKER');
    await page.getByRole('textbox', { name: 'Reason (12–96 characters)' }).first().fill('Approved for review duties');
    await page.getByRole('button', { name: 'Grant ordinary role' }).click();
    await expect(page.getByText('Grant request completed for DECISION_MAKER.')).toBeVisible();
    expect(grantPayload).toEqual({
      recipientUserId: 'reviewer-recipient-1',
      role: 'DECISION_MAKER',
      reason: 'Approved for review duties',
    });
    const roleOptions = await page.getByRole('combobox', { name: 'Ordinary reviewer role' }).locator('option').allTextContents();
    expect(roleOptions.map((option) => option.toLowerCase())).not.toContain('reviewer administrator');
  });

  test('revoke is prepared from an active ordinary grant and uses the existing DELETE contract', async ({ page }) => {
    await authenticate(page);
    await page.route('**/identity/reviewer-administration/ordinary-grants?*', (route) =>
      fulfillList(route, [activeGrant]),
    );
    await page.route('**/identity/reviewer-administration/administrator-change-requests?*', (route) =>
      fulfillList(route, []),
    );
    let revokedUrl = '';
    let revokePayload: Record<string, string> | undefined;
    await page.route('**/identity/reviewer-administration/ordinary-grants/**', async (route) => {
      if (route.request().method() === 'DELETE') {
        revokedUrl = new URL(route.request().url()).pathname;
        revokePayload = route.request().postDataJSON() as Record<string, string>;
        await route.fulfill({ json: { revoked: true } });
      } else {
        await route.fallback();
      }
    });

    await page.goto('/admin/reviewers');
    await page.getByRole('button', { name: 'Prepare revoke' }).click();
    await expect(page.getByRole('combobox', { name: 'Operation' })).toHaveValue('REVOKE');
    await expect(page.getByRole('textbox', { name: 'Recipient user ID' }).first()).toHaveValue('reviewer-user-1');
    await expect(page.getByRole('combobox', { name: 'Ordinary reviewer role' })).toHaveValue('INVESTIGATOR');
    await page.getByRole('textbox', { name: 'Reason (12–96 characters)' }).first().fill('Revocation requested by manager');
    await page.getByRole('button', { name: 'Revoke ordinary role' }).click();
    await expect(page.getByText('Revocation completed for INVESTIGATOR.')).toBeVisible();
    expect(revokedUrl).toBe('/identity/reviewer-administration/ordinary-grants/reviewer-user-1/INVESTIGATOR');
    expect(revokePayload).toEqual({ reason: 'Revocation requested by manager' });
  });

  test('administrator change request form enforces no-self-change and uses the existing request API', async ({ page }) => {
    await authenticate(page);
    await emptyListings(page);
    let requestPayload: Record<string, string> | undefined;
    await page.route('**/identity/reviewer-administration/administrator-change-requests', async (route) => {
      if (route.request().method() === 'POST') {
        requestPayload = route.request().postDataJSON() as Record<string, string>;
        await route.fulfill({ json: { requestId: 'change-new', status: 'PENDING' } });
      } else {
        await fulfillList(route, []);
      }
    });

    await page.goto('/admin/reviewers');
    await page.getByRole('textbox', { name: 'Recipient user ID' }).nth(1).fill('admin-current');
    await page.getByRole('textbox', { name: 'Reason (12–96 characters)' }).nth(1).fill('short');
    await expect(page.getByRole('button', { name: 'Submit change request' })).toBeDisabled();
    await page.getByRole('textbox', { name: 'Reason (12–96 characters)' }).nth(1).fill('Request an administrator grant');
    await expect(page.getByRole('button', { name: 'Submit change request' })).toBeDisabled();
    await expect(page.getByText('You cannot request a change for your own account.')).toBeVisible();

    await page.getByRole('textbox', { name: 'Recipient user ID' }).nth(1).fill('new-admin-recipient');
    await page.getByRole('combobox', { name: 'Action' }).last().selectOption('GRANT');
    await page.getByRole('textbox', { name: 'Reason (12–96 characters)' }).nth(1).fill('Request an administrator grant');
    await page.getByRole('button', { name: 'Submit change request' }).click();
    await expect(page.getByText('Administrator change request submitted for separate approval.')).toBeVisible();
    expect(requestPayload).toEqual({
      recipientUserId: 'new-admin-recipient',
      action: 'GRANT',
      reason: 'Request an administrator grant',
    });
  });

  test('only an eligible distinct approver can attempt approval; backend restrictions remain authoritative', async ({ page }) => {
    await authenticate(page);
    await page.route('**/identity/reviewer-administration/ordinary-grants?*', (route) =>
      fulfillList(route, []),
    );
    const changeRequests = [
      {
        ...requestBase,
        id: 'change-requester-self',
        recipientUserId: 'recipient-a',
        requesterUserId: 'admin-current',
      },
      {
        ...requestBase,
        id: 'change-recipient-self',
        recipientUserId: 'admin-current',
        requesterUserId: 'requester-b',
      },
      {
        ...requestBase,
        id: 'change-expired',
        recipientUserId: 'recipient-c',
        requesterUserId: 'requester-c',
        expiresAt: '2020-01-01T00:00:00.000Z',
      },
      {
        ...requestBase,
        id: 'change-last-admin',
        recipientUserId: 'recipient-d',
        requesterUserId: 'requester-d',
        action: 'REVOKE',
      },
    ];
    await page.route('**/identity/reviewer-administration/administrator-change-requests?*', (route) =>
      fulfillList(route, changeRequests),
    );
    let attemptedApproval = '';
    await page.route('**/identity/reviewer-administration/administrator-change-requests/change-last-admin/approve', async (route) => {
      attemptedApproval = new URL(route.request().url()).pathname;
      await route.fulfill({
        status: 409,
        json: { message: 'The last active reviewer administrator cannot be removed.' },
      });
    });

    await page.goto('/admin/reviewers');
    const requesterRow = page.getByRole('row').filter({ hasText: 'change-requester-self' });
    const recipientRow = page.getByRole('row').filter({ hasText: 'change-recipient-self' });
    const expiredRow = page.getByRole('row').filter({ hasText: 'change-expired' });
    const protectedRow = page.getByRole('row').filter({ hasText: 'change-last-admin' });
    await expect(requesterRow.getByRole('button', { name: 'Approve request' })).toBeDisabled();
    await expect(recipientRow.getByRole('button', { name: 'Approve request' })).toBeDisabled();
    await expect(expiredRow.getByRole('button', { name: 'Expired' })).toBeDisabled();
    await protectedRow.getByRole('button', { name: 'Approve request' }).click();
    await expect(page.getByRole('alert').filter({
      hasText: 'The last active reviewer administrator cannot be removed.',
    })).toBeVisible();
    expect(attemptedApproval).toBe('/identity/reviewer-administration/administrator-change-requests/change-last-admin/approve');
  });

  test('expired sessions fail closed and browser storage contains no credentials', async ({ page }) => {
    await page.route('**/identity/refresh', (route) =>
      route.fulfill({ status: 401, json: { message: 'No active session' } }),
    );

    await page.goto('/admin/reviewers');
    await expect(page.getByRole('heading', { name: 'Sign in required' })).toBeVisible();
    const browserStorage = await page.evaluate(() => ({
      local: Object.keys(localStorage),
      session: Object.keys(sessionStorage),
    }));
    expect(browserStorage).toEqual({ local: [], session: [] });
  });
});
