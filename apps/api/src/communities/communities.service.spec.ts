import { describe, expect, it, jest } from '@jest/globals';
import { CommunitiesService } from './communities.service';

function createPostAccess() {
  return {
    publicOrOwnerAuthorConditions: jest.fn((viewerId?: string) => [
      { author: { is: { profile: { is: { visibility: 'PUBLIC' } } } } },
      ...(viewerId ? [{ authorId: viewerId }] : []),
    ]),
    serializePostResponse: jest.fn((post: { id: string }) => post),
  };
}

describe('CommunitiesService privacy', () => {
  it('lists only public communities', async () => {
    const prisma = {
      community: { findMany: jest.fn<(...args: unknown[]) => Promise<unknown>>().mockResolvedValue([{ id: 'public' }]) },
    };
    const service = new CommunitiesService(prisma as never, createPostAccess() as never);

    await expect(service.findAll()).resolves.toEqual([{ id: 'public' }]);
    expect(prisma.community.findMany).toHaveBeenCalledWith(
      expect.objectContaining({ where: { visibility: 'PUBLIC' } }),
    );
  });

  it('returns a private community preview without posts to non-members', async () => {
    const prisma = {
      community: {
        findFirst: jest.fn<(...args: unknown[]) => Promise<unknown>>().mockResolvedValue({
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
    const service = new CommunitiesService(prisma as never, createPostAccess() as never);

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
      community: { findFirst: jest.fn<(...args: unknown[]) => Promise<unknown>>().mockResolvedValue(community) },
      communityMember: {
        findUnique: jest.fn<(...args: unknown[]) => Promise<unknown>>().mockResolvedValue({ id: 'membership' }),
      },
      post: { findMany: jest.fn(), count: jest.fn() },
      $transaction: jest.fn<(...args: unknown[]) => Promise<unknown>>().mockResolvedValue([[{ id: 'p1' }], 1]),
    };
    const postAccess = createPostAccess();
    const service = new CommunitiesService(prisma as never, postAccess as never);

    const result = await service.findByIdentifier('c1', { page: 1, limit: 10 }, 'u1');

    expect(result.posts.data).toEqual([{ id: 'p1' }]);
    expect(prisma.$transaction).toHaveBeenCalled();
    expect(prisma.post.findMany).toHaveBeenCalledWith(expect.objectContaining({
      where: expect.objectContaining({
        AND: expect.arrayContaining([
          { author: { status: 'ACTIVE' } },
        ]),
      }),
    }));
    expect(postAccess.publicOrOwnerAuthorConditions).toHaveBeenCalledWith('u1');
    expect(postAccess.serializePostResponse).toHaveBeenCalledWith(
      expect.objectContaining({ id: 'p1' }),
      'u1',
    );
  });

  it('preserves public community access without membership', async () => {
    const prisma = {
      community: {
        findFirst: jest.fn<(...args: unknown[]) => Promise<unknown>>().mockResolvedValue({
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
      $transaction: jest.fn<(...args: unknown[]) => Promise<unknown>>().mockResolvedValue([[{ id: 'p1' }], 1]),
    };
    const service = new CommunitiesService(prisma as never, createPostAccess() as never);

    const result = await service.findByIdentifier('c1', { page: 1, limit: 10 });

    expect(result.posts.data).toEqual([{ id: 'p1' }]);
  });

  it('does not allow direct joining of private communities', async () => {
    const prisma = {
      community: {
        findUnique: jest.fn<(...args: unknown[]) => Promise<unknown>>().mockResolvedValue({ id: 'c1', visibility: 'PRIVATE' }),
      },
      communityMember: { upsert: jest.fn() },
    };
    const service = new CommunitiesService(prisma as never, createPostAccess() as never);

    await expect(service.join('u1', 'c1')).rejects.toMatchObject({ status: 403 });
    expect(prisma.communityMember.upsert).not.toHaveBeenCalled();
  });
});
