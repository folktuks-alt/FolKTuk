import { describe, expect, it, jest } from '@jest/globals';
import { UpdateProfileDto } from '../identity/dto/update-profile.dto';
import { AuthenticatedRequest } from '../identity/guards/jwt-auth.guard';
import { UsersController } from './users.controller';

describe('UsersController self profile updates', () => {
  it('uses the authenticated user ID rather than a target supplied by the client', async () => {
    const usersService = {
      updateProfile: jest.fn<(...args: unknown[]) => Promise<unknown>>().mockResolvedValue({ id: 'owner-id' }),
    };
    const controller = new UsersController(usersService as never);
    const request = {
      user: { userId: 'owner-id', sid: 'session-1' },
    } as AuthenticatedRequest;
    const dto = {
      legalName: 'Owner Name',
      username: 'f@owner.name',
    } as UpdateProfileDto;

    await controller.updateMe(request, dto, 'profile-assertion');

    expect(usersService.updateProfile).toHaveBeenCalledWith(
      'owner-id',
      dto,
      'session-1',
      'profile-assertion',
    );
  });
});
