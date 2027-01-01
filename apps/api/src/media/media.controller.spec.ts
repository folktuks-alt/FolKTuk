import { ForbiddenException } from '@nestjs/common';
import { GUARDS_METADATA } from '@nestjs/common/constants';
import { describe, expect, it, jest } from '@jest/globals';
import { JwtAuthGuard } from '../identity/guards/jwt-auth.guard';
import { PlatformOwnerGuard } from '../identity/platform-owner.guard';
import { MediaController } from './media.controller';

describe('MediaController dead-letter recovery boundary', () => {
  it('requires an authenticated Platform Owner on the recovery route', () => {
    const guards = Reflect.getMetadata(
      GUARDS_METADATA,
      MediaController.prototype.recoverDeadLetter,
    );

    expect(guards).toEqual([JwtAuthGuard, PlatformOwnerGuard]);
  });

  it('refuses recovery outside Staging', async () => {
    const mediaService = { recoverDeadLetterEvent: jest.fn() };
    const configService = {
      get: jest.fn(() => 'production'),
      getOrThrow: jest.fn(),
    };
    const controller = new MediaController(
      mediaService as never,
      configService as never,
    );

    await expect(controller.recoverDeadLetter(
      { user: { userId: 'owner-1' } } as never,
      {
        eventId: 'event-1',
        assetId: 'asset-1',
        objectKey: 'quarantine/object',
        generation: 'generation-1',
        bucket: 'bucket',
        eventType: 'OBJECT_FINALIZE',
      },
    )).rejects.toBeInstanceOf(ForbiddenException);
    expect(mediaService.recoverDeadLetterEvent).not.toHaveBeenCalled();
  });
});
