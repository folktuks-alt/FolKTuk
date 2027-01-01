import { describe, expect, it, jest } from '@jest/globals';
import { GUARDS_METADATA } from '@nestjs/common/constants';
import { ReviewerAdministrationController } from './reviewer-administration.controller';
import { JwtAuthGuard } from './guards/jwt-auth.guard';
import { ReviewerAdministratorGuard } from './reviewer-administrator.guard';

describe('ReviewerAdministrationController authorization', () => {
  it('requires JWT and reviewer-administrator guards', () => {
    const guards = Reflect.getMetadata(GUARDS_METADATA, ReviewerAdministrationController);
    expect(guards).toEqual(expect.arrayContaining([
      JwtAuthGuard,
      ReviewerAdministratorGuard,
    ]));
  });
});

describe('ReviewerAdministrationController ordinary grant directory', () => {
  it('passes the principal and validated query to the service', async () => {
    const service = {
      listOrdinaryGrants: jest.fn<(...args: unknown[]) => Promise<unknown>>().mockResolvedValue({
        items: [],
        nextCursor: null,
      }),
    };
    const controller = new ReviewerAdministrationController(service as never);
    const request = {
      user: { userId: 'admin-1', sid: 'session-1', email: 'admin@example.test' },
    };
    const query = {
      status: 'ACTIVE' as const,
      role: 'INVESTIGATOR',
      limit: 50,
    };

    await expect(controller.listOrdinaryGrants(request as never, query as never))
      .resolves.toEqual({ items: [], nextCursor: null });
    expect(service.listOrdinaryGrants).toHaveBeenCalledWith('admin-1', query);
  });

  it('requires class-level JWT and reviewer-administrator guards', () => {
    const guards = Reflect.getMetadata(GUARDS_METADATA, ReviewerAdministrationController);
    expect(guards).toEqual([
      JwtAuthGuard,
      ReviewerAdministratorGuard,
    ]);
  });
});

describe('ReviewerAdministrationController administrator change-request directory', () => {
  it('passes the principal and validated query to the service', async () => {
    const service = {
      listAdministratorChangeRequests: jest.fn<(...args: unknown[]) => Promise<unknown>>().mockResolvedValue({
        items: [],
        nextCursor: null,
      }),
    };
    const controller = new ReviewerAdministrationController(service as never);
    const request = {
      user: { userId: 'admin-1', sid: 'session-1', email: 'admin@example.test' },
    };
    const query = {
      status: 'PENDING' as const,
      action: 'GRANT' as const,
      limit: 50,
    };

    await expect(
      controller.listAdministratorChangeRequests(request as never, query as never),
    ).resolves.toEqual({ items: [], nextCursor: null });
    expect(service.listAdministratorChangeRequests).toHaveBeenCalledWith(
      'admin-1',
      query,
    );
  });
});
