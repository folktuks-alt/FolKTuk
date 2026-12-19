import { describe, expect, it, jest } from '@jest/globals';
import { SearchService } from './search.service';
import { PostAccessService } from '../posts/post-access.service';

type PostQuery = {
  where: { AND: unknown[] };
  include: { author: { select: { email?: unknown; profile: { select: Record<string, unknown> } } } };
};

type UserQuery = {
  where: { profile: { AND: unknown[] } };
  select: { profile: { select: Record<string, unknown> } };
};

describe('SearchService privacy', () => {
  it('uses visibility-aware user and post filters with safe author fields', async () => {
    const prisma = {
      post: { findMany: jest.fn<(args: PostQuery) => Promise<unknown[]>>().mockResolvedValue([]) },
      community: { findMany: jest.fn<(args: { where: { visibility: string } }) => Promise<unknown[]>>().mockResolvedValue([]) },
      user: { findMany: jest.fn<(args: UserQuery) => Promise<unknown[]>>().mockResolvedValue([]) },
    };
    const postAccess = new PostAccessService(prisma as never);
    const service = new SearchService(prisma as never, postAccess);

    await service.search('alex', 'all', 'viewer-1');

    const postQuery = prisma.post.findMany.mock.calls[0][0];
    const userQuery = prisma.user.findMany.mock.calls[0][0];
    expect(postQuery.where.AND).toHaveLength(3);
    expect(postQuery.where.AND[0]).toEqual({ author: { status: 'ACTIVE' } });
    expect(postQuery.include.author.select).not.toHaveProperty('email');
    expect(postQuery.include.author.select.profile.select).toEqual(expect.objectContaining({
      username: true,
      displayName: true,
    }));
    expect(prisma.community.findMany.mock.calls[0][0].where.visibility).toBe('PUBLIC');
    expect(userQuery.where.profile.AND).toBeDefined();
    expect(userQuery.select.profile.select).not.toHaveProperty('visibility');
  });

  it('redacts restricted author identity in private-community search results', async () => {
    const privatePost = {
      id: 'p1',
      title: 'Private post',
      content: 'Searchable content',
      authorId: 'author-id',
      communityId: 'community-id',
      published: true,
      createdAt: new Date(),
      updatedAt: new Date(),
      author: {
        id: 'author-id',
        status: 'ACTIVE',
        profile: {
          username: 'restricted',
          displayName: 'Restricted author',
          bio: null,
          avatarUrl: null,
          bannerUrl: null,
          visibility: 'CONNECTIONS',
        },
      },
      community: {
        id: 'community-id',
        name: 'Private community',
        slug: 'private-community',
        visibility: 'PRIVATE',
      },
      likes: [],
    };
    const prisma = {
      post: {
        findMany: jest.fn<(...args: unknown[]) => Promise<unknown>>().mockResolvedValueOnce([privatePost]).mockResolvedValue([]),
      },
      community: { findMany: jest.fn<(...args: unknown[]) => Promise<unknown>>().mockResolvedValue([]) },
      user: { findMany: jest.fn<(...args: unknown[]) => Promise<unknown>>().mockResolvedValue([]) },
    };
    const postAccess = new PostAccessService(prisma as never);
    const service = new SearchService(prisma as never, postAccess);

    const result = await service.search('searchable', 'posts', 'viewer-id');

    expect(result.posts[0]).not.toHaveProperty('authorId');
    expect(result.posts[0].author).toEqual({ displayName: 'Community member' });
  });
});
