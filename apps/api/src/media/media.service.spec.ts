import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  ServiceUnavailableException,
} from '@nestjs/common';
import { describe, expect, it, jest } from '@jest/globals';
import { MediaService } from './media.service';

function makePrisma(overrides: Record<string, unknown> = {}) {
  return {
    profile: {
      findUnique: jest.fn(),
      update: jest.fn(),
    },
    post: {
      findUnique: jest.fn(),
    },
    community: {
      findUnique: jest.fn(),
    },
    communityMember: {
      findUnique: jest.fn(),
    },
    mediaAsset: {
      create: jest.fn(),
      findUnique: jest.fn(),
      update: jest.fn(),
      updateMany: jest.fn(),
      findMany: jest.fn(),
    },
    follow: {
      findFirst: jest.fn(),
    },
    $transaction: jest.fn(async (callback: (transaction: unknown) => unknown) =>
      callback({ mediaAsset: { create: jest.fn() } })),
    ...overrides,
  };
}

describe('MediaService authorization foundation', () => {
  it('rejects invalid categories', async () => {
    const prisma = makePrisma();
    const stepUp = { consumeInTransaction: jest.fn() };
    const storage = { initiateUpload: jest.fn(), completeUpload: jest.fn(), readObject: jest.fn(), promoteApprovedObject: jest.fn(), issueDeliveryUrl: jest.fn(), deleteObject: jest.fn() };
    const validation = { validate: jest.fn() };
    const processor = { process: jest.fn() };
    const scanner = { scan: jest.fn() };
    const service = new MediaService(
      prisma as never,
      stepUp as never,
      storage as never,
      validation as never,
      processor as never,
      scanner as never,
    );

    await expect(service.initiateUpload(
      { userId: 'u1', sessionId: 's1' },
      { category: 'INVALID', resourceId: 'p1', declaredMimeType: 'image/png', declaredSizeBytes: 100 } as never,
    )).rejects.toBeInstanceOf(BadRequestException);
  });

  it('denies public profile delivery for an inactive account', async () => {
    const prisma = makePrisma();
    (prisma.mediaAsset.findUnique as jest.Mock).mockResolvedValue({
      id: 'asset-1',
      ownerId: 'u2',
      category: 'PROFILE_PICTURE',
      profileId: 'profile-1',
      postId: null,
      communityId: null,
      state: 'APPROVED',
      objectKey: 'approved/key',
    });
    (prisma.profile.findUnique as jest.Mock).mockResolvedValue({
      visibility: 'PUBLIC',
      userId: 'u2',
      user: { status: 'DEACTIVATED' },
    });
    const storage = { issueDeliveryUrl: jest.fn() };
    const service = new MediaService(
      prisma as never,
      { consumeInTransaction: jest.fn() } as never,
      storage as never,
      { validate: jest.fn() } as never,
      { process: jest.fn() } as never,
      { scan: jest.fn() } as never,
    );

    await expect(service.getAuthorizedMedia(undefined, 'asset-1'))
      .rejects.toBeInstanceOf(ForbiddenException);
    expect(storage.issueDeliveryUrl).not.toHaveBeenCalled();
  });

  it('rejects a post upload when the caller is not the post author', async () => {
    const prisma = makePrisma();
    (prisma.post.findUnique as jest.Mock).mockResolvedValue({ id: 'p1', authorId: 'u2' });
    const service = new MediaService(
      prisma as never,
      { consumeInTransaction: jest.fn() } as never,
      { initiateUpload: jest.fn() } as never,
      { validate: jest.fn() } as never,
      { process: jest.fn() } as never,
      { scan: jest.fn() } as never,
    );

    await expect(service.initiateUpload(
      { userId: 'u1', sessionId: 's1' },
      { category: 'POST_IMAGE', resourceId: 'p1', declaredMimeType: 'image/png', declaredSizeBytes: 100 },
    )).rejects.toBeInstanceOf(ForbiddenException);
  });

  it('rejects community media for an ordinary member', async () => {
    const prisma = makePrisma();
    (prisma.community.findUnique as jest.Mock).mockResolvedValue({ id: 'c1', creatorId: 'u2' });
    (prisma.communityMember.findUnique as jest.Mock).mockResolvedValue({ role: 'MEMBER' });
    const service = new MediaService(
      prisma as never,
      { consumeInTransaction: jest.fn() } as never,
      { initiateUpload: jest.fn() } as never,
      { validate: jest.fn() } as never,
      { process: jest.fn() } as never,
      { scan: jest.fn() } as never,
    );

    await expect(service.initiateUpload(
      { userId: 'u1', sessionId: 's1' },
      { category: 'COMMUNITY_IMAGE', resourceId: 'c1', declaredMimeType: 'image/png', declaredSizeBytes: 100 },
    )).rejects.toBeInstanceOf(ForbiddenException);
  });

  it('requires profile step-up for profile media initiation', async () => {
    const prisma = makePrisma();
    (prisma.profile.findUnique as jest.Mock).mockResolvedValue({ id: 'profile-1', userId: 'u1' });
    let stepUpCalled = false;
    prisma.$transaction = jest.fn(async (callback: (transaction: unknown) => unknown) => {
      stepUpCalled = true;
      return callback({
        mediaAsset: {
          create: jest.fn().mockResolvedValue({
            id: 'asset-1',
            ownerId: 'u1',
            category: 'PROFILE_PICTURE',
            objectKey: 'profile/u1/asset-1/avatar',
            declaredMimeType: 'image/png',
            sizeBytes: 100,
          }),
        },
      });
    }) as never;
    const service = new MediaService(
      prisma as never,
      { consumeInTransaction: jest.fn().mockRejectedValue(new ForbiddenException('Fresh authentication is required.')) } as never,
      { initiateUpload: jest.fn() } as never,
      { validate: jest.fn() } as never,
      { process: jest.fn() } as never,
      { scan: jest.fn() } as never,
    );

    await expect(service.initiateUpload(
      { userId: 'u1', sessionId: 's1' },
      { category: 'PROFILE_PICTURE', declaredMimeType: 'image/png', declaredSizeBytes: 100 },
      undefined,
    )).rejects.toBeInstanceOf(ForbiddenException);
    expect(stepUpCalled).toBe(true);
  });

  it('accepts community creator authorization', async () => {
    const prisma = makePrisma();
    (prisma.community.findUnique as jest.Mock).mockResolvedValue({ id: 'c1', creatorId: 'u1' });
    (prisma.mediaAsset.create as jest.Mock).mockResolvedValue({
      id: 'asset-1',
      ownerId: 'u1',
      category: 'COMMUNITY_IMAGE',
      objectKey: 'community/c1/asset-1/attachment',
      declaredMimeType: 'image/png',
      sizeBytes: 100,
    });
    const service = new MediaService(
      prisma as never,
      { consumeInTransaction: jest.fn() } as never,
      {
        initiateUpload: jest.fn().mockResolvedValue({
          assetId: 'asset-1',
          expiresAt: new Date(Date.now() + 60_000),
        }),
      } as never,
      { validate: jest.fn() } as never,
      { process: jest.fn() } as never,
      { scan: jest.fn() } as never,
    );

    await expect(service.initiateUpload(
      { userId: 'u1', sessionId: 's1' },
      { category: 'COMMUNITY_IMAGE', resourceId: 'c1', declaredMimeType: 'image/png', declaredSizeBytes: 100 },
    )).resolves.toEqual(expect.objectContaining({ assetId: 'asset-1', state: 'UPLOAD_PENDING' }));
  });

  it('returns an already approved asset without replaying processing', async () => {
    const approvedAsset = { id: 'asset-1', state: 'APPROVED', objectKey: 'approved/key' };
    const prisma = makePrisma();
    (prisma.mediaAsset.findUnique as jest.Mock).mockResolvedValue(approvedAsset);
    const processor = { process: jest.fn() };
    const scanner = { scan: jest.fn() };
    const service = new MediaService(
      prisma as never,
      { consumeInTransaction: jest.fn() } as never,
      { readObject: jest.fn(), promoteApprovedObject: jest.fn() } as never,
      { validate: jest.fn() } as never,
      processor as never,
      scanner as never,
    );

    await expect(service.completeUpload('asset-1', 'approved/key')).resolves.toBe(approvedAsset);
    expect(processor.process).not.toHaveBeenCalled();
    expect(scanner.scan).not.toHaveBeenCalled();
  });

  it('marks processing unavailable as failed and fail closes', async () => {
    const prisma = makePrisma();
    (prisma.mediaAsset.findUnique as jest.Mock).mockResolvedValue({
      id: 'asset-1',
      state: 'UPLOAD_PENDING',
      objectKey: 'quarantine/key',
      declaredMimeType: 'image/png',
    });
    (prisma.mediaAsset.update as jest.Mock).mockResolvedValue({});
    (prisma.mediaAsset.updateMany as jest.Mock).mockResolvedValue({ count: 1 });
    const service = new MediaService(
      prisma as never,
      { consumeInTransaction: jest.fn() } as never,
      {
        readObject: jest.fn().mockRejectedValue(new Error('storage unavailable')),
      } as never,
      { validate: jest.fn() } as never,
      { process: jest.fn() } as never,
      { scan: jest.fn() } as never,
    );

    await expect(service.completeUpload('asset-1', 'quarantine/key'))
      .rejects.toBeInstanceOf(ServiceUnavailableException);
  });

  it('rejects validation failure and leaves the asset inaccessible', async () => {
    const prisma = makePrisma();
    (prisma.mediaAsset.findUnique as jest.Mock).mockResolvedValue({
      id: 'asset-1',
      state: 'UPLOAD_PENDING',
      objectKey: 'quarantine/key',
      declaredMimeType: 'image/png',
    });
    (prisma.mediaAsset.updateMany as jest.Mock).mockResolvedValue({ count: 1 });
    (prisma.mediaAsset.update as jest.Mock).mockResolvedValue({});
    const service = new MediaService(
      prisma as never,
      { consumeInTransaction: jest.fn() } as never,
      { readObject: jest.fn().mockResolvedValue(Buffer.from('bad')) } as never,
      { validate: jest.fn().mockRejectedValue(new BadRequestException('invalid')) } as never,
      { process: jest.fn() } as never,
      { scan: jest.fn() } as never,
    );

    await expect(service.completeUpload('asset-1', 'quarantine/key'))
      .rejects.toBeInstanceOf(BadRequestException);
    expect(prisma.mediaAsset.update).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          state: 'REJECTED',
          scanStatus: 'REJECTED',
        }),
      }),
    );
  });

  it('fails closed when the scanner returns an inconclusive result', async () => {
    const prisma = makePrisma();
    (prisma.mediaAsset.findUnique as jest.Mock).mockResolvedValue({
      id: 'asset-1',
      state: 'UPLOAD_PENDING',
      objectKey: 'quarantine/key',
      declaredMimeType: 'image/png',
    });
    (prisma.mediaAsset.updateMany as jest.Mock).mockResolvedValue({ count: 1 });
    (prisma.mediaAsset.update as jest.Mock).mockResolvedValue({});
    const service = new MediaService(
      prisma as never,
      { consumeInTransaction: jest.fn() } as never,
      { readObject: jest.fn().mockResolvedValue(Buffer.from('image')) } as never,
      {
        validate: jest.fn().mockResolvedValue({
          detectedMimeType: 'image/png',
          sizeBytes: 5,
          width: 1,
          height: 1,
          sha256: 'digest',
        }),
      } as never,
      { process: jest.fn().mockResolvedValue({ bytes: Buffer.from('safe'), sha256: 'safe-digest', contentType: 'image/png' }) } as never,
      { scan: jest.fn().mockResolvedValue({ status: 'FAILED', reference: 'scan-failed' }) } as never,
    );

    await expect(service.completeUpload('asset-1', 'quarantine/key')).resolves
      .toEqual(expect.anything());
    expect(prisma.mediaAsset.update).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          state: 'FAILED',
          scanStatus: 'FAILED',
        }),
      }),
    );
  });

  it('fails closed when approved-object promotion fails', async () => {
    const prisma = makePrisma();
    (prisma.mediaAsset.findUnique as jest.Mock).mockResolvedValue({
      id: 'asset-1',
      state: 'UPLOAD_PENDING',
      objectKey: 'quarantine/key',
      declaredMimeType: 'image/png',
    });
    (prisma.mediaAsset.updateMany as jest.Mock).mockResolvedValue({ count: 1 });
    (prisma.mediaAsset.update as jest.Mock).mockResolvedValue({});
    const service = new MediaService(
      prisma as never,
      { consumeInTransaction: jest.fn() } as never,
      {
        readObject: jest.fn().mockResolvedValue(Buffer.from('image')),
        promoteApprovedObject: jest.fn().mockRejectedValue(new Error('promotion unavailable')),
      } as never,
      {
        validate: jest.fn().mockResolvedValue({
          detectedMimeType: 'image/png',
          sizeBytes: 5,
          width: 1,
          height: 1,
          sha256: 'digest',
        }),
      } as never,
      { process: jest.fn().mockResolvedValue({ bytes: Buffer.from('safe'), sha256: 'safe-digest', contentType: 'image/png' }) } as never,
      { scan: jest.fn().mockResolvedValue({ status: 'APPROVED', reference: 'scan-approved' }) } as never,
    );

    await expect(service.completeUpload('asset-1', 'quarantine/key'))
      .rejects.toBeInstanceOf(ServiceUnavailableException);
    expect(prisma.mediaAsset.update).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          state: 'FAILED',
          lastErrorCode: 'APPROVED_PROMOTION_FAILED',
        }),
      }),
    );
  });

  it('rejects replacement of another owner or unapproved asset', async () => {
    const prisma = makePrisma();
    (prisma.profile.findUnique as jest.Mock).mockResolvedValue({ id: 'profile-1', userId: 'u1' });
    (prisma.mediaAsset.findUnique as jest.Mock).mockResolvedValue({
      id: 'old-asset',
      ownerId: 'u2',
      category: 'PROFILE_PICTURE',
      state: 'APPROVED',
    });
    const service = new MediaService(
      prisma as never,
      { consumeInTransaction: jest.fn().mockResolvedValue(undefined) } as never,
      { initiateUpload: jest.fn() } as never,
      { validate: jest.fn() } as never,
      { process: jest.fn() } as never,
      { scan: jest.fn() } as never,
    );

    await expect(service.initiateUpload(
      { userId: 'u1', sessionId: 's1' },
      {
        category: 'PROFILE_PICTURE',
        declaredMimeType: 'image/png',
        declaredSizeBytes: 100,
        replacementAssetId: 'old-asset',
      },
      'valid-step-up',
    )).rejects.toBeInstanceOf(ForbiddenException);
  });

  it('rejects replacement of a same-owner asset from another post', async () => {
    const prisma = makePrisma();
    (prisma.post.findUnique as jest.Mock).mockResolvedValue({
      id: 'p2',
      authorId: 'u1',
    });
    (prisma.mediaAsset.findUnique as jest.Mock).mockResolvedValue({
      id: 'old-asset',
      ownerId: 'u1',
      category: 'POST_IMAGE',
      state: 'APPROVED',
      profileId: null,
      postId: 'p1',
      communityId: null,
    });
    const service = new MediaService(
      prisma as never,
      { consumeInTransaction: jest.fn() } as never,
      { initiateUpload: jest.fn() } as never,
      { validate: jest.fn() } as never,
      { process: jest.fn() } as never,
      { scan: jest.fn() } as never,
    );

    await expect(service.initiateUpload(
      { userId: 'u1', sessionId: 's1' },
      {
        category: 'POST_IMAGE',
        resourceId: 'p2',
        declaredMimeType: 'image/png',
        declaredSizeBytes: 100,
        replacementAssetId: 'old-asset',
      },
    )).rejects.toBeInstanceOf(ForbiddenException);
  });

  it('rejects deletion by a cross-user caller', async () => {
    const prisma = makePrisma();
    (prisma.mediaAsset.findUnique as jest.Mock).mockResolvedValue({
      id: 'asset-1',
      ownerId: 'u2',
      category: 'POST_IMAGE',
      postId: 'p1',
      communityId: null,
      state: 'APPROVED',
      objectKey: 'post/p1/asset-1/attachment',
    });
    const service = new MediaService(
      prisma as never,
      { consumeInTransaction: jest.fn() } as never,
      { deleteObject: jest.fn() } as never,
      { validate: jest.fn() } as never,
      { process: jest.fn() } as never,
      { scan: jest.fn() } as never,
    );

    await expect(service.deleteAuthorized(
      { userId: 'u1', sessionId: 's1' },
      'asset-1',
    )).rejects.toBeInstanceOf(ForbiddenException);
  });

  it('clears a profile media reference when deleting profile media', async () => {
    const prisma = makePrisma();
    (prisma.mediaAsset.findUnique as jest.Mock).mockResolvedValue({
      id: 'asset-1',
      ownerId: 'u1',
      category: 'PROFILE_PICTURE',
      profileId: 'profile-1',
      postId: null,
      communityId: null,
      state: 'APPROVED',
      objectKey: 'approved/profile/u1/asset-1/avatar',
    });
    const mediaUpdate = jest.fn();
    const profileUpdateMany = jest.fn();
    prisma.$transaction = jest.fn(async (callback: (transaction: unknown) => unknown) =>
      callback({
        mediaAsset: { update: mediaUpdate },
        profile: { updateMany: profileUpdateMany },
      })) as never;
    (prisma.mediaAsset.update as jest.Mock).mockResolvedValue({
      id: 'asset-1',
      state: 'DELETED',
    });
    const service = new MediaService(
      prisma as never,
      { consumeInTransaction: jest.fn().mockResolvedValue(undefined) } as never,
      { deleteObject: jest.fn().mockResolvedValue(undefined) } as never,
      { validate: jest.fn() } as never,
      { process: jest.fn() } as never,
      { scan: jest.fn() } as never,
    );

    await expect(service.deleteAuthorized(
      { userId: 'u1', sessionId: 's1' },
      'asset-1',
      'valid-step-up',
    )).resolves.toEqual(expect.objectContaining({ state: 'DELETED' }));
    expect(profileUpdateMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: 'profile-1', avatarMediaId: 'asset-1' },
        data: { avatarMediaId: null },
      }),
    );
  });

  it('allows only the media owner to complete an upload', async () => {
    const prisma = makePrisma();
    (prisma.mediaAsset.findUnique as jest.Mock).mockResolvedValue({
      id: 'asset-1',
      ownerId: 'u2',
      category: 'POST_IMAGE',
      postId: 'p1',
      communityId: null,
      state: 'UPLOAD_PENDING',
      objectKey: 'quarantine/post/p1/asset-1/attachment',
      declaredMimeType: 'image/png',
    });
    const service = new MediaService(
      prisma as never,
      { consumeInTransaction: jest.fn() } as never,
      { readObject: jest.fn() } as never,
      { validate: jest.fn() } as never,
      { process: jest.fn() } as never,
      { scan: jest.fn() } as never,
    );

    await expect(service.completeAuthorized(
      { userId: 'u1', sessionId: 's1' },
      'asset-1',
    )).rejects.toBeInstanceOf(ForbiddenException);
  });

  it('rejects completion when the post owner changed', async () => {
    const prisma = makePrisma();
    (prisma.mediaAsset.findUnique as jest.Mock).mockResolvedValue({
      id: 'asset-1',
      ownerId: 'u1',
      category: 'POST_IMAGE',
      postId: 'p1',
      communityId: null,
      state: 'UPLOAD_PENDING',
      objectKey: 'quarantine/post/p1/asset-1/attachment',
      declaredMimeType: 'image/png',
    });
    (prisma.post.findUnique as jest.Mock).mockResolvedValue({ authorId: 'u2' });
    const service = new MediaService(
      prisma as never,
      { consumeInTransaction: jest.fn() } as never,
      { readObject: jest.fn() } as never,
      { validate: jest.fn() } as never,
      { process: jest.fn() } as never,
      { scan: jest.fn() } as never,
    );

    await expect(service.completeAuthorized(
      { userId: 'u1', sessionId: 's1' },
      'asset-1',
    )).rejects.toBeInstanceOf(ForbiddenException);
  });

  it('does not issue delivery for unapproved media', async () => {
    const prisma = makePrisma();
    (prisma.mediaAsset.findUnique as jest.Mock).mockResolvedValue({
      id: 'asset-1',
      ownerId: 'u1',
      category: 'PROFILE_PICTURE',
      profileId: 'profile-1',
      postId: null,
      communityId: null,
      state: 'SCANNING',
      objectKey: 'quarantine/key',
    });
    const storage = { issueDeliveryUrl: jest.fn() };
    const service = new MediaService(
      prisma as never,
      { consumeInTransaction: jest.fn() } as never,
      storage as never,
      { validate: jest.fn() } as never,
      { process: jest.fn() } as never,
      { scan: jest.fn() } as never,
    );

    await expect(service.getAuthorizedMedia('u1', 'asset-1'))
      .rejects.toBeInstanceOf(ConflictException);
    expect(storage.issueDeliveryUrl).not.toHaveBeenCalled();
  });

  it('issues protected delivery only for an approved owned asset', async () => {
    const prisma = makePrisma();
    (prisma.mediaAsset.findUnique as jest.Mock).mockResolvedValue({
      id: 'asset-1',
      ownerId: 'u1',
      category: 'PROFILE_PICTURE',
      profileId: 'profile-1',
      postId: null,
      communityId: null,
      state: 'APPROVED',
      objectKey: 'approved/key',
    });
    (prisma.mediaAsset.findUnique as jest.Mock).mockResolvedValue({
      id: 'asset-1',
      ownerId: 'u1',
      category: 'PROFILE_PICTURE',
      profileId: 'profile-1',
      postId: null,
      communityId: null,
      state: 'APPROVED',
      objectKey: 'approved/key',
    });
    const storage = {
      issueDeliveryUrl: jest.fn().mockResolvedValue({
        url: 'urn:delivery',
        expiresAt: new Date(Date.now() + 60_000),
      }),
    };
    const service = new MediaService(
      prisma as never,
      { consumeInTransaction: jest.fn() } as never,
      storage as never,
      { validate: jest.fn() } as never,
      { process: jest.fn() } as never,
      { scan: jest.fn() } as never,
    );

    await expect(service.getAuthorizedMedia('u1', 'asset-1'))
      .resolves.toEqual(expect.objectContaining({
      assetId: 'asset-1',
      state: 'APPROVED',
      url: 'urn:delivery',
    }));
  });

  it('denies private profile delivery to a non-owner', async () => {
    const prisma = makePrisma();
    (prisma.mediaAsset.findUnique as jest.Mock).mockResolvedValue({
      id: 'asset-1',
      ownerId: 'u2',
      category: 'PROFILE_PICTURE',
      profileId: 'profile-1',
      postId: null,
      communityId: null,
      state: 'APPROVED',
      objectKey: 'approved/key',
    });
    (prisma.profile.findUnique as jest.Mock).mockResolvedValue({
      visibility: 'PRIVATE',
      userId: 'u2',
      user: { status: 'ACTIVE' },
    });
    const storage = { issueDeliveryUrl: jest.fn() };
    const service = new MediaService(
      prisma as never,
      { consumeInTransaction: jest.fn() } as never,
      storage as never,
      { validate: jest.fn() } as never,
      { process: jest.fn() } as never,
      { scan: jest.fn() } as never,
    );

    await expect(service.getAuthorizedMedia('u1', 'asset-1'))
      .rejects.toBeInstanceOf(ForbiddenException);
    expect(storage.issueDeliveryUrl).not.toHaveBeenCalled();
  });

  it('allows anonymous delivery of public profile media', async () => {
    const prisma = makePrisma();
    (prisma.mediaAsset.findUnique as jest.Mock).mockResolvedValue({
      id: 'asset-1',
      ownerId: 'u2',
      category: 'PROFILE_PICTURE',
      profileId: 'profile-1',
      postId: null,
      communityId: null,
      state: 'APPROVED',
      objectKey: 'approved/key',
    });
    (prisma.profile.findUnique as jest.Mock).mockResolvedValue({
      visibility: 'PUBLIC',
      userId: 'u2',
      user: { status: 'ACTIVE' },
    });
    const storage = {
      issueDeliveryUrl: jest.fn().mockResolvedValue({
        url: 'urn:public-delivery',
        expiresAt: new Date(Date.now() + 60_000),
      }),
    };
    const service = new MediaService(
      prisma as never,
      { consumeInTransaction: jest.fn() } as never,
      storage as never,
      { validate: jest.fn() } as never,
      { process: jest.fn() } as never,
      { scan: jest.fn() } as never,
    );

    await expect(service.getAuthorizedMedia(undefined, 'asset-1'))
      .resolves.toEqual(expect.objectContaining({
        url: 'urn:public-delivery',
      }));
  });

  it('publishes profile media and schedules the previous asset for deletion', async () => {
    const prisma = makePrisma();
    (prisma.mediaAsset.findUnique as jest.Mock)
      .mockResolvedValueOnce({
        id: 'asset-2',
        ownerId: 'u1',
        category: 'PROFILE_PICTURE',
        profileId: 'profile-1',
        postId: null,
        communityId: null,
        state: 'APPROVED',
      })
      .mockResolvedValueOnce({
        id: 'asset-1',
        objectKey: 'approved/old-key',
        state: 'APPROVED',
      });
    (prisma.profile.findUnique as jest.Mock).mockResolvedValue({
      id: 'profile-1',
      avatarMediaId: 'asset-1',
      bannerMediaId: null,
    });
    const transactionProfileUpdate = jest.fn();
    const transactionMediaUpdate = jest.fn();
    prisma.$transaction = jest.fn(async (callback: (transaction: unknown) => unknown) =>
      callback({
        profile: { update: transactionProfileUpdate },
        mediaAsset: { update: transactionMediaUpdate },
      })) as never;
    const deleteObject = jest.fn();
    const service = new MediaService(
      prisma as never,
      { consumeInTransaction: jest.fn().mockResolvedValue(undefined) } as never,
      { deleteObject } as never,
      { validate: jest.fn() } as never,
      { process: jest.fn() } as never,
      { scan: jest.fn() } as never,
    );

    await expect(service.publishProfileMedia(
      { userId: 'u1', sessionId: 's1' },
      'asset-2',
      'PROFILE_PICTURE',
      'valid-step-up',
    )).resolves.toEqual(expect.objectContaining({ published: true }));
    expect(transactionProfileUpdate).toHaveBeenCalledWith(
      expect.objectContaining({
        data: { avatarMediaId: 'asset-2' },
      }),
    );
    expect(transactionMediaUpdate).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: 'asset-1' },
        data: expect.objectContaining({ state: 'DELETION_PENDING' }),
      }),
    );
    expect(deleteObject).toHaveBeenCalledWith('approved/old-key');
  });

  it('fails closed when previous profile media cleanup fails', async () => {
      const prisma = makePrisma();
      (prisma.mediaAsset.findUnique as jest.Mock)
        .mockResolvedValueOnce({
          id: 'asset-2',
          ownerId: 'u1',
          category: 'PROFILE_PICTURE',
          profileId: 'profile-1',
          postId: null,
          communityId: null,
          state: 'APPROVED',
        })
        .mockResolvedValueOnce({
          id: 'asset-1',
          objectKey: 'approved/old-key',
          state: 'APPROVED',
        });
      (prisma.profile.findUnique as jest.Mock).mockResolvedValue({
        id: 'profile-1',
        avatarMediaId: 'asset-1',
        bannerMediaId: null,
      });
      prisma.$transaction = jest.fn(async (callback: (transaction: unknown) => unknown) =>
        callback({
          profile: { update: jest.fn() },
          mediaAsset: { update: jest.fn() },
        })) as never;
      const service = new MediaService(
        prisma as never,
        { consumeInTransaction: jest.fn().mockResolvedValue(undefined) } as never,
        { deleteObject: jest.fn().mockRejectedValue(new Error('cleanup failed')) } as never,
        { validate: jest.fn() } as never,
        { process: jest.fn() } as never,
        { scan: jest.fn() } as never,
      );

      await expect(service.publishProfileMedia(
        { userId: 'u1', sessionId: 's1' },
        'asset-2',
        'PROFILE_PICTURE',
        'valid-step-up',
      )).rejects.toBeInstanceOf(ServiceUnavailableException);
    });

  it('rejects attaching a post asset to a different post', async () => {
    const prisma = makePrisma();
    (prisma.mediaAsset.findUnique as jest.Mock).mockResolvedValue({
      id: 'asset-1',
      ownerId: 'u1',
      category: 'POST_IMAGE',
      postId: 'p1',
      communityId: null,
      state: 'APPROVED',
    });
    const service = new MediaService(
      prisma as never,
      { consumeInTransaction: jest.fn() } as never,
      { deleteObject: jest.fn() } as never,
      { validate: jest.fn() } as never,
      { process: jest.fn() } as never,
      { scan: jest.fn() } as never,
    );

    await expect(service.attachResourceMedia(
      { userId: 'u1', sessionId: 's1' },
      'asset-1',
      'POST_IMAGE',
      'p2',
    )).rejects.toBeInstanceOf(ForbiddenException);
  });

  it('rejects attaching a community asset to a different community', async () => {
    const prisma = makePrisma();
    (prisma.mediaAsset.findUnique as jest.Mock).mockResolvedValue({
      id: 'asset-1',
      ownerId: 'u1',
      category: 'COMMUNITY_IMAGE',
      postId: null,
      communityId: 'c1',
      state: 'APPROVED',
    });
    const service = new MediaService(
      prisma as never,
      { consumeInTransaction: jest.fn() } as never,
      { deleteObject: jest.fn() } as never,
      { validate: jest.fn() } as never,
      { process: jest.fn() } as never,
      { scan: jest.fn() } as never,
    );

    await expect(service.attachResourceMedia(
      { userId: 'u1', sessionId: 's1' },
      'asset-1',
      'COMMUNITY_IMAGE',
      'c2',
    )).rejects.toBeInstanceOf(ForbiddenException);
  });

  it('does not process duplicate completion when the upload was already claimed', async () => {
    const prisma = makePrisma();
    (prisma.mediaAsset.findUnique as jest.Mock)
      .mockResolvedValueOnce({
        id: 'asset-1',
        state: 'UPLOAD_PENDING',
        objectKey: 'quarantine/key',
        declaredMimeType: 'image/png',
      })
      .mockResolvedValueOnce({
        id: 'asset-1',
        state: 'QUARANTINED',
        objectKey: 'quarantine/key',
      });
    (prisma.mediaAsset.updateMany as jest.Mock).mockResolvedValue({ count: 0 });
    const storage = { readObject: jest.fn(), promoteApprovedObject: jest.fn() };
    const processor = { process: jest.fn() };
    const scanner = { scan: jest.fn() };
    const service = new MediaService(
      prisma as never,
      { consumeInTransaction: jest.fn() } as never,
      storage as never,
      { validate: jest.fn() } as never,
      processor as never,
      scanner as never,
    );

    await expect(service.completeUpload('asset-1', 'quarantine/key')).resolves
      .toEqual(expect.objectContaining({ state: 'QUARANTINED' }));
    expect(storage.readObject).not.toHaveBeenCalled();
    expect(processor.process).not.toHaveBeenCalled();
    expect(scanner.scan).not.toHaveBeenCalled();
  });

  it('acknowledges a valid processing event and rejects a mismatched event', async () => {
    const prisma = makePrisma();
    (prisma.mediaAsset.findUnique as jest.Mock)
      .mockResolvedValueOnce({
        id: 'asset-1',
        objectKey: 'quarantine/key',
        state: 'UPLOAD_PENDING',
        processingEventId: null,
      })
      .mockResolvedValueOnce({
        id: 'asset-1',
        state: 'UPLOAD_PENDING',
        objectKey: 'quarantine/key',
        declaredMimeType: 'image/png',
      })
      .mockResolvedValueOnce({
        id: 'asset-1',
        state: 'QUARANTINED',
        objectKey: 'quarantine/key',
      });
    (prisma.mediaAsset.updateMany as jest.Mock).mockResolvedValue({ count: 0 });
    const source = {
      acknowledge: jest.fn(),
      reject: jest.fn(),
    };
    const service = new MediaService(
      prisma as never,
      { consumeInTransaction: jest.fn() } as never,
      { readObject: jest.fn(), promoteApprovedObject: jest.fn() } as never,
      { validate: jest.fn() } as never,
      { process: jest.fn() } as never,
      { scan: jest.fn() } as never,
    );

    await expect(service.processEvent({
      eventId: 'event-1',
      assetId: 'asset-1',
      objectKey: 'quarantine/key',
      generation: '1',
      bucket: 'quarantine',
      eventType: 'OBJECT_FINALIZE',
    }, source as never, 'quarantine')).resolves
      .toEqual(expect.objectContaining({ state: 'QUARANTINED' }));
    expect(source.acknowledge).toHaveBeenCalledWith('event-1');

    await service.processEvent({
      eventId: 'event-2',
      assetId: 'asset-1',
      objectKey: 'quarantine/key',
      generation: '2',
      bucket: 'wrong',
      eventType: 'OBJECT_FINALIZE',
    }, source as never, 'quarantine');
    expect(source.reject).toHaveBeenCalledWith('event-2', false);
  });

  it('recovers stuck processing records and cleans expired uploads', async () => {
    const prisma = makePrisma();
    (prisma.mediaAsset.findMany as jest.Mock)
      .mockResolvedValueOnce([{ id: 'asset-1', state: 'PROCESSING' }])
      .mockResolvedValueOnce([{ id: 'asset-2' }]);
    (prisma.mediaAsset.update as jest.Mock).mockResolvedValue({});
    const service = new MediaService(
      prisma as never,
      { consumeInTransaction: jest.fn() } as never,
      { deleteObject: jest.fn() } as never,
      { validate: jest.fn() } as never,
      { process: jest.fn() } as never,
      { scan: jest.fn() } as never,
    );

    await expect(service.recoverStuck(new Date('2026-12-19T00:00:00Z')))
      .resolves.toEqual({ recovered: 1 });
    await expect(service.cleanupAbandonedUploads(new Date('2026-12-19T00:00:00Z')))
      .resolves.toEqual({ cleaned: 1 });
    expect(prisma.mediaAsset.update).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          state: 'FAILED',
          lastErrorCode: 'STUCK_PROCESSING',
        }),
      }),
    );
  });
});
