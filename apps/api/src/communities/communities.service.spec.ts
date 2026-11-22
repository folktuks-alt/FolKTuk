import { describe, expect, it, jest } from '@jest/globals';
import { CommunitiesService } from './communities.service';

describe('CommunitiesService privacy', () => {
  it('returns a private community preview without posts to non-members', async () => {
    const prisma = {
      community: {
        findFirst: jest.fn().mockResolvedValue({
          id: 'c1',
          name: 'Private',
          slug: 'private',
          description: 'Preview',
          topics: ['topic'],
          rules: ['private rule'],
          bannerUrl: null,
          avatarUrl: null,
          visibility: 'PRIVATE',
          createdAt: new Date(),
          updatedAt: new Date(),
          _count: { members: 2 },
        }),
      },
      communityMember: { findUnique: jest.fn() },
    };
    const service = new CommunitiesService(prisma as never);

    const result = await service.findByIdentifier('c1', { page: 1, limit: 10 });

    expect(result.posts.data).toEqual([]);
    expect(result).not.toHaveProperty('rules', ['private rule']);
    expect(result).toEqual(expect.objectContaining({ name: 'Private', description: 'Preview' }));
  });

  it('returns private community posts only to members', async () => {
    const community = {
      id: 'c1',
      name: 'Private',
      slug: 'private',
      description: 'Preview',
      topics: [],
      rules: [],
      bannerUrl: null,
      avatarUrl: null,
      visibility: 'PRIVATE',
      createdAt: new Date(),
      updatedAt: new Date(),
      _count: { members: 1 },
    };
    const prisma = {
      community: { findFirst: jest.fn().mockResolvedValue(community) },
      communityMember: {
        findUnique: jest.fn().mockResolvedValue({ id: 'membership' }),
      },
      post: { findMany: jest.fn(), count: jest.fn() },
      $transaction: jest.fn().mockResolvedValue([[{ id: 'p1' }], 1]),
    };
    const service = new CommunitiesService(prisma as never);

    const result = await service.findByIdentifier('c1', { page: 1, limit: 10 }, 'u1');

    expect(result.posts.data).toEqual([{ id: 'p1' }]);
    expect(prisma.$transaction).toHaveBeenCalled();
    expect(prisma.post.findMany).toHaveBeenCalledWith(
      expect.objectContaining({ where: expect.objectContaining({ author: { status: 'ACTIVE' } }) }),
    );
  });

  it('preserves public community access without membership', async () => {
    const prisma = {
      community: {
        findFirst: jest.fn().mockResolvedValue({
          id: 'c1',
          name: 'Public',
          slug: 'public',
          description: 'Public',
          topics: [],
          rules: ['rule'],
          bannerUrl: null,
          avatarUrl: null,
          visibility: 'PUBLIC',
          createdAt: new Date(),
          updatedAt: new Date(),
          _count: { members: 1 },
        }),
      },
      communityMember: { findUnique: jest.fn() },
      post: { findMany: jest.fn(), count: jest.fn() },
      $transaction: jest.fn().mockResolvedValue([[{ id: 'p1' }], 1]),
    };
    const service = new CommunitiesService(prisma as never);

    const result = await service.findByIdentifier('c1', { page: 1, limit: 10 });

    expect(result.posts.data).toEqual([{ id: 'p1' }]);
  });
});
