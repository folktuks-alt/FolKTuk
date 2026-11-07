import { describe, expect, it, jest } from '@jest/globals';
import { SearchService } from './search.service';

describe('SearchService privacy', () => {
  it('uses visibility-aware user and post filters with safe author fields', async () => {
    const prisma = {
      post: { findMany: jest.fn().mockResolvedValue([]) },
      community: { findMany: jest.fn().mockResolvedValue([]) },
      user: { findMany: jest.fn().mockResolvedValue([]) },
    };
    const service = new SearchService(prisma as never);

    await service.search('alex', 'all', 'viewer-1');

    const postQuery = prisma.post.findMany.mock.calls[0][0];
    const userQuery = prisma.user.findMany.mock.calls[0][0];
    expect(postQuery.where.AND).toHaveLength(2);
    expect(postQuery.include.author.select).not.toHaveProperty('email');
    expect(postQuery.include.author.select.profile.select).toEqual(expect.objectContaining({
      username: true,
      displayName: true,
    }));
    expect(userQuery.where.profile.AND).toBeDefined();
    expect(userQuery.select.profile.select).not.toHaveProperty('visibility');
  });
});
