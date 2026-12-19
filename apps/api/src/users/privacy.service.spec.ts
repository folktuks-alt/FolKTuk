import { Test } from '@nestjs/testing';
import { describe, expect, it, jest } from '@jest/globals';
import { UsersService } from './users.service';
import { PrismaService } from '../prisma/prisma.service';
import { PostsGateway } from '../posts/posts.gateway';
import { NotificationsService } from '../notifications/notifications.service';
import { IdentityService } from '../identity/identity.service';
import { StepUpService } from '../identity/step-up.service';

type PrivacyUserFixture = {
  id: string;
  status?: string;
  email?: string;
  createdAt?: Date;
  profile?: {
    username?: string;
    displayName?: string;
    legalName?: string;
    bio?: string;
    avatarUrl?: string | null;
    bannerUrl?: string | null;
    interests?: string[];
    visibility?: string;
  };
  _count?: Record<string, number>;
  comments?: Record<string, unknown>[];
  communityMemberships?: Record<string, unknown>[];
  postLikes?: Record<string, unknown>[];
  commentLikes?: Record<string, unknown>[];
};

function createService() {
  const prisma = {
    profile: {
      update: jest.fn<(...args: unknown[]) => Promise<Record<string, unknown>>>(),
      findUnique: jest.fn<(...args: unknown[]) => Promise<Record<string, unknown> | null>>(),
    },
    user: {
      findUnique: jest.fn<(...args: unknown[]) => Promise<PrivacyUserFixture | null>>(),
    },
    post: {
      findMany: jest.fn<(...args: unknown[]) => Promise<Record<string, unknown>[]>>(),
      count: jest.fn<(...args: unknown[]) => Promise<number>>(),
    },
    communityMember: {
      findUnique: jest.fn<(...args: unknown[]) => Promise<Record<string, unknown> | null>>(),
    },
    follow: {
      findUnique: jest.fn<(...args: unknown[]) => Promise<Record<string, unknown> | null>>(),
      findFirst: jest.fn<(...args: unknown[]) => Promise<Record<string, unknown> | null>>(),
      findMany: jest.fn<(...args: unknown[]) => Promise<Record<string, unknown>[]>>(),
      upsert: jest.fn<(...args: unknown[]) => Promise<Record<string, unknown>>>(),
      deleteMany: jest.fn<(...args: unknown[]) => Promise<{ count: number }>>(),
      count: jest.fn<(...args: unknown[]) => Promise<number>>(),
    },
    $transaction: jest.fn(
      async (operation: unknown) => typeof operation === 'function'
        ? (operation as (transaction: never) => Promise<unknown>)({} as never)
        : [[], 0],
    ),
  };
  const stepUp = {
    consumeInTransaction: jest
      .fn<(transaction: unknown, assertion: string | undefined, userId: string, sessionId: string, action: string) => Promise<void>>()
      .mockResolvedValue(undefined),
  };
  return Test.createTestingModule({
    providers: [
      UsersService,
      { provide: PrismaService, useValue: prisma },
      { provide: PostsGateway, useValue: { emitNotification: jest.fn() } },
      { provide: NotificationsService, useValue: { create: jest.fn() } },
      { provide: IdentityService, useValue: { updateProfile: jest.fn() } },
      { provide: StepUpService, useValue: stepUp },
    ],
  }).compile().then((module) => ({ service: module.get(UsersService), prisma, stepUp }));
}

const profile = {
  username: 'alex',
  displayName: 'Alex',
  legalName: 'Alex Example',
  bio: 'Hello',
  avatarUrl: null,
  bannerUrl: null,
  interests: ['Music'],
  visibility: 'PUBLIC',
};

describe('UsersService privacy', () => {
  it('returns a public profile without email or visibility internals', async () => {
    const { service, prisma } = await createService();
    prisma.user.findUnique.mockResolvedValue({
      id: 'u1',
      status: 'ACTIVE',
      email: 'private@example.com',
      createdAt: new Date(),
      profile,
      _count: { followers: 0, following: 0 },
      comments: [],
      communityMemberships: [],
    });
    prisma.$transaction.mockResolvedValue([[], 0]);

    const result = await service.getPublicProfile('u1', { page: 1, limit: 10 });

    expect(result).not.toHaveProperty('email');
    expect(result.profile).not.toHaveProperty('visibility');
    expect(result.profile).not.toHaveProperty('legalName');
    expect(prisma.user.findUnique).toHaveBeenCalledWith(expect.objectContaining({
      select: expect.not.objectContaining({ email: true }),
    }));
  });

  it('returns the private legal name only when the profile owner views it', async () => {
    const { service, prisma } = await createService();
    prisma.user.findUnique.mockResolvedValue({
      id: 'u1',
      status: 'ACTIVE',
      createdAt: new Date(),
      profile,
      _count: { followers: 0, following: 0 },
      comments: [],
      communityMemberships: [],
    });
    prisma.$transaction.mockResolvedValue([[], 0]);

    const result = await service.getPublicProfile('u1', { page: 1, limit: 10 }, 'u1');

    expect(result.profile).toHaveProperty('legalName', 'Alex Example');
  });

  it('returns legal name to the authenticated profile activity response', async () => {
    const { service, prisma, stepUp } = await createService();
    prisma.user.findUnique.mockResolvedValue({
      id: 'u1',
      email: 'private@example.com',
      createdAt: new Date(),
      profile,
      comments: [],
      communityMemberships: [],
      postLikes: [],
      commentLikes: [],
    });

    const result = await service.getActivity('u1', { page: 1, limit: 10 }, 'session-1', 'profile-assertion');

    expect(result.profile).toHaveProperty('legalName', 'Alex Example');
    expect(stepUp.consumeInTransaction).toHaveBeenCalledWith(
      expect.any(Object),
      'profile-assertion',
      'u1',
      'session-1',
      'profile.settings.access',
    );
  });

  it('allows a mutual connection to view a connections-only profile', async () => {
    const { service, prisma } = await createService();
    prisma.user.findUnique.mockResolvedValue({
      id: 'u2',
      status: 'ACTIVE',
      createdAt: new Date(),
      profile: { ...profile, visibility: 'CONNECTIONS' },
      _count: { followers: 0, following: 0 },
      comments: [],
      communityMemberships: [],
    });
    prisma.follow.findFirst.mockResolvedValue({ id: 'connection' });
    prisma.$transaction.mockResolvedValue([[], 0]);

    await expect(service.getPublicProfile('u2', { page: 1, limit: 10 }, 'u1')).resolves.toEqual(
      expect.objectContaining({ id: 'u2' }),
    );
  });

  it('rejects unauthorized connections-only and private profile access', async () => {
    const { service, prisma } = await createService();
    prisma.user.findUnique.mockResolvedValue({
      id: 'u2',
      status: 'ACTIVE',
      createdAt: new Date(),
      profile: { ...profile, visibility: 'CONNECTIONS' },
      _count: { followers: 0, following: 0 },
      comments: [],
      communityMemberships: [],
    });
    prisma.follow.findFirst.mockResolvedValue(null);

    await expect(service.getPublicProfile('u2', { page: 1, limit: 10 }, 'u1')).rejects.toThrow();

    prisma.user.findUnique.mockResolvedValue({
      id: 'u2',
      status: 'ACTIVE',
      createdAt: new Date(),
      profile: { ...profile, visibility: 'PRIVATE' },
      _count: { followers: 0, following: 0 },
      comments: [],
      communityMemberships: [],
    });
    await expect(service.getPublicProfile('u2', { page: 1, limit: 10 }, 'u1')).rejects.toThrow();
  });

  it('rejects follower access for an unauthorized private profile viewer', async () => {
    const { service, prisma } = await createService();
    prisma.user.findUnique.mockResolvedValue({ id: 'u2' });
    prisma.profile.findUnique.mockResolvedValue({ visibility: 'PRIVATE' });

    await expect(service.getFollowers('u2', 'u1')).rejects.toThrow();
    await expect(service.getFollowing('u2', 'u1')).rejects.toThrow();
  });

  it('allows mutual viewers in nested follower projections and hides one-way connections-only profiles', async () => {
    const { service, prisma } = await createService();
    prisma.user.findUnique.mockResolvedValue({
      id: 'u2',
      status: 'ACTIVE',
    });
    prisma.profile.findUnique.mockResolvedValue({ visibility: 'PUBLIC' });
    prisma.follow.findMany.mockResolvedValue([
      {
        createdAt: new Date(),
        follower: {
          id: 'u3',
          status: 'ACTIVE',
          profile: {
            username: 'conn',
            displayName: 'Connection',
            bio: 'Hello',
            avatarUrl: null,
            bannerUrl: null,
            interests: ['Music'],
            visibility: 'CONNECTIONS',
          },
        },
      },
    ]);
    prisma.follow.findFirst.mockResolvedValue({ id: 'mutual' });

    await expect(service.getFollowers('u2', 'u1')).resolves.toEqual([
      expect.objectContaining({
        follower: expect.objectContaining({ id: 'u3' }),
      }),
    ]);

    prisma.follow.findFirst.mockResolvedValue(null);
    await expect(service.getFollowers('u2', 'u1')).resolves.toEqual([]);
  });

  it('filters profile comments using post visibility, community membership and mutual connections', async () => {
    const { service, prisma } = await createService();
    prisma.user.findUnique.mockResolvedValue({
      id: 'u1',
      status: 'ACTIVE',
      createdAt: new Date(),
      profile,
      _count: { followers: 0, following: 0 },
      comments: [
        {
          id: 'c1',
          content: 'Public comment',
          postId: 'p1',
          authorId: 'u1',
          createdAt: new Date(),
          post: {
            published: true,
            community: null,
            author: { id: 'u2', status: 'ACTIVE', profile: { visibility: 'PUBLIC' } },
          },
        },
        {
          id: 'c2',
          content: 'Private community comment',
          postId: 'p2',
          authorId: 'u1',
          createdAt: new Date(),
          post: {
            published: true,
            community: { id: 'community-1', visibility: 'PRIVATE' },
            author: { id: 'u2', status: 'ACTIVE', profile: { visibility: 'PUBLIC' } },
          },
        },
        {
          id: 'c3',
          content: 'Connections comment',
          postId: 'p3',
          authorId: 'u1',
          createdAt: new Date(),
          post: {
            published: true,
            community: null,
            author: { id: 'u3', status: 'ACTIVE', profile: { visibility: 'CONNECTIONS' } },
          },
        },
      ],
      communityMemberships: [],
    });
    prisma.communityMember.findUnique.mockResolvedValue(null);
    prisma.follow.findFirst.mockResolvedValue(null);
    prisma.$transaction.mockResolvedValue([[], 0]);

    const result = await service.getPublicProfile('u1', { page: 1, limit: 10 }, 'u4');
    expect(result.comments.map((comment) => comment.id)).toEqual(['c1']);

    prisma.communityMember.findUnique.mockResolvedValue({ id: 'member' });
    prisma.follow.findFirst.mockResolvedValue({ id: 'mutual' });
    const authorized = await service.getPublicProfile('u1', { page: 1, limit: 10 }, 'u4');
    expect(authorized.comments.map((comment) => comment.id)).toEqual(['c1', 'c2', 'c3']);
  });
});
