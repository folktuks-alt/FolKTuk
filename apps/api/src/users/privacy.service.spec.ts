import { Test } from '@nestjs/testing';
import { describe, expect, it, jest } from '@jest/globals';
import { UsersService } from './users.service';
import { PrismaService } from '../prisma/prisma.service';
import { PostsGateway } from '../posts/posts.gateway';
import { NotificationsService } from '../notifications/notifications.service';

function createService() {
  const prisma = {
    profile: { update: jest.fn(), findUnique: jest.fn() },
    user: { findUnique: jest.fn() },
    post: { findMany: jest.fn(), count: jest.fn() },
    follow: { findUnique: jest.fn(), findFirst: jest.fn(), findMany: jest.fn(), upsert: jest.fn(), deleteMany: jest.fn(), count: jest.fn() },
    $transaction: jest.fn(),
  };
  return Test.createTestingModule({
    providers: [
      UsersService,
      { provide: PrismaService, useValue: prisma },
      { provide: PostsGateway, useValue: { emitNotification: jest.fn() } },
      { provide: NotificationsService, useValue: { create: jest.fn() } },
    ],
  }).compile().then((module) => ({ service: module.get(UsersService), prisma }));
}

const profile = {
  username: 'alex',
  displayName: 'Alex',
  legalName: 'Alex Example',
  bio: 'Hello',
  avatarUrl: null,
  bannerUrl: null,
  visibility: 'PUBLIC',
};

describe('UsersService privacy', () => {
  it('returns a public profile without email or visibility internals', async () => {
    const { service, prisma } = await createService();
    prisma.user.findUnique.mockResolvedValue({
      id: 'u1',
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
    const { service, prisma } = await createService();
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
    prisma.$transaction.mockResolvedValue([[], 0]);

    const result = await service.getActivity('u1', { page: 1, limit: 10 });

    expect(result.profile).toHaveProperty('legalName', 'Alex Example');
  });

  it('allows a mutual connection to view a connections-only profile', async () => {
    const { service, prisma } = await createService();
    prisma.user.findUnique.mockResolvedValue({
      id: 'u2',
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
});
