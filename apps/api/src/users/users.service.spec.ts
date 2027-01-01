import { Test } from '@nestjs/testing';
import { UsersService } from './users.service';
import { PrismaService } from '../prisma/prisma.service';
import { PostsGateway } from '../posts/posts.gateway';
import { NotificationsService } from '../notifications/notifications.service';
import { IdentityService } from '../identity/identity.service';
import { StepUpService } from '../identity/step-up.service';
import { beforeEach, describe, expect, it, jest } from '@jest/globals';

describe('UsersService', () => {
  let service: UsersService;
  const prisma = {
    profile: {
      update: jest.fn<(...args: unknown[]) => Promise<Record<string, unknown>>>(),
    },
    user: {
      findUnique: jest.fn<(...args: unknown[]) => Promise<Record<string, unknown> | null>>(),
    },
    post: {
      findMany: jest.fn<(...args: unknown[]) => Promise<Record<string, unknown>[]>>(),
      count: jest.fn<(...args: unknown[]) => Promise<number>>(),
    },
    follow: {
      findUnique: jest.fn<(...args: unknown[]) => Promise<Record<string, unknown> | null>>(),
      upsert: jest.fn<(...args: unknown[]) => Promise<Record<string, unknown>>>(),
      deleteMany: jest.fn<(...args: unknown[]) => Promise<{ count: number }>>(),
      findMany: jest.fn<(...args: unknown[]) => Promise<Record<string, unknown>[]>>(),
      count: jest.fn<(...args: unknown[]) => Promise<number>>(),
    },
    $transaction: jest.fn(
      async (operation: (transaction: never) => Promise<unknown>) => operation({} as never),
    ),
  };
  const gateway = { emitNotification: jest.fn() };
  const notifications = {
    create: jest.fn<(...args: unknown[]) => Promise<Record<string, unknown>>>(),
  };
  const identity = {
    updateProfile: jest.fn<(...args: unknown[]) => Promise<Record<string, unknown>>>(),
  };
  const stepUp = {
    consumeInTransaction: jest
      .fn<(transaction: unknown, assertion: string | undefined, userId: string, sessionId: string, action: string) => Promise<void>>()
      .mockResolvedValue(undefined),
  };

  beforeEach(async () => {
    jest.clearAllMocks();
    stepUp.consumeInTransaction.mockResolvedValue(undefined);
    const module = await Test.createTestingModule({
      providers: [
        UsersService,
        { provide: PrismaService, useValue: prisma },
        { provide: PostsGateway, useValue: gateway },
        { provide: NotificationsService, useValue: notifications },
        { provide: IdentityService, useValue: identity },
        { provide: StepUpService, useValue: stepUp },
      ],
    }).compile();
    service = module.get(UsersService);
  });

  it('updates and returns the sanitized profile', async () => {
    const updatedUser = {
      id: 'u1', email: 'a@example.com', createdAt: new Date(),
      profile: { username: 'alex', displayName: 'Alex', bio: 'Hello', avatarUrl: null, bannerUrl: null, interests: ['Music'], visibility: 'PRIVATE' },
    };
    identity.updateProfile.mockResolvedValue(updatedUser);

    await expect(service.updateProfile('u1', {
      displayName: 'Alex',
      legalName: 'Alex Example',
      interests: ['Music'],
      visibility: 'PRIVATE',
    }, 'session-1', 'profile-assertion')).resolves.toBe(updatedUser);
    expect(stepUp.consumeInTransaction).toHaveBeenCalledWith(
      expect.any(Object),
      'profile-assertion',
      'u1',
      'session-1',
      'profile.settings.access',
    );
    expect(identity.updateProfile).toHaveBeenCalledWith('u1', {
      displayName: 'Alex',
      legalName: 'Alex Example',
      interests: ['Music'],
      visibility: 'PRIVATE',
    });
  });

  it('does not update a profile when the step-up assertion is inactive', async () => {
    stepUp.consumeInTransaction.mockRejectedValue(new Error('Fresh authentication is required.'));

    await expect(service.updateProfile(
      'u1',
      { displayName: 'Alex' },
      'session-1',
      'expired-assertion',
    )).rejects.toThrow('Fresh authentication is required.');

    expect(identity.updateProfile).not.toHaveBeenCalled();
  });

  it('creates a follow, increments the target count, and notifies the target', async () => {
    prisma.user.findUnique.mockResolvedValue({ id: 'u2', status: 'ACTIVE' });
    prisma.follow.findUnique.mockResolvedValueOnce(null).mockResolvedValueOnce({ followerId: 'u1', followingId: 'u2' });
    prisma.follow.upsert.mockResolvedValue({});
    prisma.$transaction.mockResolvedValue([{}, 4]);
    notifications.create.mockResolvedValue({ id: 'n1', type: 'FOLLOW' });

    await expect(service.follow('u1', 'u2')).resolves.toEqual({ following: true, followerCount: 4 });
    expect(notifications.create).toHaveBeenCalledWith('u2', 'u1', 'FOLLOW', 'u1');
    expect(gateway.emitNotification).toHaveBeenCalledWith('u2', { id: 'n1', type: 'FOLLOW' });
  });

  it('removes a follow and returns the decremented count', async () => {
    prisma.follow.deleteMany.mockResolvedValue({ count: 1 });
    prisma.follow.findUnique.mockResolvedValue(null);
    prisma.$transaction.mockResolvedValue([null, 3]);

    await expect(service.unfollow('u1', 'u2')).resolves.toEqual({ following: false, followerCount: 3 });
  });

  it('omits comments on posts by deactivated users from public profiles', async () => {
    prisma.user.findUnique.mockResolvedValue({
      id: 'u1',
      status: 'ACTIVE',
      createdAt: new Date(),
      _count: { followers: 0, following: 0 },
      profile: { visibility: 'PUBLIC', username: 'person' },
      comments: [{
        id: 'comment-1',
        content: 'Hidden with its post',
        postId: 'post-1',
        authorId: 'u1',
        createdAt: new Date(),
        post: {
          published: true,
          community: null,
          author: { status: 'DEACTIVATED', profile: { visibility: 'PUBLIC' } },
        },
      }],
      communityMemberships: [],
    });
    prisma.$transaction.mockResolvedValue([[], 0]);

    const result = await service.getPublicProfile('u1', { page: 1, limit: 10 });

    expect(result.comments).toEqual([]);
  });

  it('hides private-community posts from public profile activity', async () => {
    prisma.user.findUnique.mockResolvedValue({
      id: 'u1',
      status: 'ACTIVE',
      createdAt: new Date(),
      profile: { visibility: 'PUBLIC', username: 'person', interests: [] },
      _count: { followers: 0, following: 0 },
      comments: [],
      communityMemberships: [],
    });
    prisma.post.findMany.mockResolvedValue([]);
    prisma.post.count.mockResolvedValue(0);
    prisma.$transaction.mockResolvedValue([[], 0]);

    await service.getPublicProfile('u1', { page: 1, limit: 10 }, 'u2');

    expect(prisma.post.findMany).toHaveBeenCalledWith(expect.objectContaining({
      where: expect.objectContaining({
        AND: expect.arrayContaining([
          expect.objectContaining({
            OR: expect.arrayContaining([
              { communityId: null },
              { community: { visibility: 'PUBLIC' } },
            ]),
          }),
        ]),
      }),
    }));
  });

  it('returns owner-managed profile media identifiers for public profile delivery', async () => {
    prisma.user.findUnique.mockResolvedValue({
      id: 'u1',
      status: 'ACTIVE',
      createdAt: new Date(),
      profile: {
        visibility: 'PUBLIC',
        username: 'person',
        displayName: 'Person',
        avatarUrl: null,
        bannerUrl: null,
        avatarMediaId: 'picture-1',
        bannerMediaId: 'banner-1',
        interests: [],
      },
      _count: { followers: 0, following: 0 },
      comments: [],
      communityMemberships: [],
    });
    prisma.post.findMany.mockResolvedValue([]);
    prisma.post.count.mockResolvedValue(0);
    prisma.$transaction.mockResolvedValue([[], 0]);

    const result = await service.getPublicProfile(
      'u1',
      { page: 1, limit: 10 },
    );

    expect(result.profile).toEqual(expect.objectContaining({
      avatarMediaId: 'picture-1',
      bannerMediaId: 'banner-1',
    }));
  });
});
