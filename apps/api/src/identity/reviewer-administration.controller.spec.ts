import { describe, expect, it } from '@jest/globals';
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
