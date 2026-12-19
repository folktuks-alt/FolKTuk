import { PrismaService } from '../prisma/prisma.service';
import { PostAccessService } from './post-access.service';
import { describe, expect, it, jest } from '@jest/globals';

function createPost(
  visibility: 'PUBLIC' | 'CONNECTIONS' | 'PRIVATE',
  communityVisibility: 'PUBLIC' | 'PRIVATE' = 'PRIVATE',
  includeCommunity = true,
): {
  id: string;
  title: string;
  content: string;
  authorId: string;
  communityId: string | null;
  published: boolean;
  createdAt: Date;
  updatedAt: Date;
  author: {
    id: string;
    status: string;
    profile: {
      username: string;
      displayName: string;
      bio: string;
      avatarUrl: string;
      bannerUrl: string;
      visibility: 'PUBLIC' | 'CONNECTIONS' | 'PRIVATE';
    };
  };
  community: {
    id: string;
    name: string;
    slug: string;
    visibility: 'PUBLIC' | 'PRIVATE';
    members: Array<{ userId: string; role: string }>;
  } | null;
} {
  return {
    id: 'p1',
    title: 'Community post',
    content: 'Shared with members',
    authorId: 'author-id',
    communityId: 'community-id',
    published: true,
    createdAt: new Date('2026-01-01T00:00:00.000Z'),
    updatedAt: new Date('2026-01-01T00:00:00.000Z'),
    author: {
      id: 'author-id',
      status: 'ACTIVE',
      profile: {
        username: 'secret-user',
        displayName: 'Secret User',
        bio: 'Private bio',
        avatarUrl: 'https://example.test/avatar.png',
        bannerUrl: 'https://example.test/banner.png',
        visibility,
      },
    },
    community: includeCommunity
      ? {
          id: 'community-id',
          name: 'Private community',
          slug: 'private-community',
          visibility: communityVisibility,
          members: [{ userId: 'viewer-id', role: 'MEMBER' }],
        }
      : null,
  };
}

describe('PostAccessService', () => {
  function makeService(post: ReturnType<typeof createPost> | null) {
    const prisma = {
      post: {
        findUnique: jest.fn<(...args: unknown[]) => Promise<ReturnType<typeof createPost> | null>>()
          .mockResolvedValue(post),
      },
      follow: {
        findFirst: jest.fn<(...args: unknown[]) => Promise<{ id?: string } | null>>(),
      },
    };
    const service = new PostAccessService(prisma as unknown as PrismaService);
    return { prisma, service };
  }

  it('allows a member to read a public-author post in a private community', async () => {
    const { prisma, service } = makeService(createPost('PUBLIC'));

    const post = await service.getAuthorizedPost('p1', 'viewer-id');
    const response = service.serializePostResponse(post, 'viewer-id');

    expect(response).toMatchObject({
      id: 'p1',
      content: 'Shared with members',
      author: { id: 'author-id' },
    });
    expect(prisma.follow.findFirst).not.toHaveBeenCalled();
  });

  it('does not let private-community membership bypass private author visibility', async () => {
    const { service } = makeService(createPost('PRIVATE'));

    await expect(service.getAuthorizedPost('p1', 'viewer-id')).rejects.toMatchObject({
      status: 404,
    });
  });

  it('keeps restricted author identities anonymous in private communities', async () => {
    const { prisma, service } = makeService(createPost('CONNECTIONS'));
    prisma.follow.findFirst.mockResolvedValue({ id: 'mutual' });

    const post = await service.getAuthorizedPost('p1', 'viewer-id');
    const response = service.serializePostResponse(post, 'viewer-id');

    expect(response.author).toEqual({ displayName: 'Community member' });
    expect(response).not.toHaveProperty('authorId');
  });

  it('denies a non-member even when the author owns the post', async () => {
    const post = createPost('PUBLIC');
    post.author.id = 'viewer-id';
    post.authorId = 'viewer-id';
    if (!post.community) throw new Error('Expected fixture community.');
    post.community.members = [];
    const { service } = makeService(post);

    await expect(service.getAuthorizedPost('p1', 'viewer-id')).rejects.toMatchObject({
      status: 404,
    });
  });

  it('denies access when a private-community membership row is absent', async () => {
    const post = createPost('PUBLIC');
    if (!post.community) throw new Error('Expected fixture community.');
    post.community.members = [];
    const { service } = makeService(post);

    await expect(service.getAuthorizedPost('p1', 'other-viewer')).rejects.toMatchObject({
      status: 404,
    });
  });

  it('allows the owner to access their own CONNECTIONS-restricted post', async () => {
    const post = createPost('CONNECTIONS', 'PUBLIC', false);
    post.authorId = 'viewer-id';
    post.communityId = null;
    const { prisma, service } = makeService(post);

    await expect(service.getAuthorizedPost('p1', 'viewer-id')).resolves.toEqual(post);
    expect(prisma.follow.findFirst).not.toHaveBeenCalled();
  });

  it('allows a mutual follower to access CONNECTIONS content', async () => {
    const post = createPost('CONNECTIONS', 'PUBLIC', false);
    post.communityId = null;
    const { prisma, service } = makeService(post);
    prisma.follow.findFirst.mockResolvedValue({ id: 'mutual' });

    await expect(service.getAuthorizedPost('p1', 'viewer-id')).resolves.toEqual(post);
    expect(prisma.follow.findFirst).toHaveBeenCalledWith({
      where: {
        followerId: 'viewer-id',
        followingId: 'author-id',
        following: { following: { some: { followingId: 'viewer-id' } } },
      },
      select: { id: true },
    });
  });

  it.each([
    ['a one-way follower', null],
    ['a non-follower', null],
  ])('denies CONNECTIONS content to %s', async (_relationship, follow) => {
    const post = createPost('CONNECTIONS', 'PUBLIC', false);
    post.communityId = null;
    const { prisma, service } = makeService(post);
    prisma.follow.findFirst.mockResolvedValue(follow);

    await expect(service.getAuthorizedPost('p1', 'viewer-id')).rejects.toMatchObject({
      status: 404,
    });
  });

  it('does not grant access based on a hypothetical pending connection request', async () => {
    const post = createPost('CONNECTIONS', 'PUBLIC', false);
    post.communityId = null;
    const { prisma, service } = makeService(post);
    prisma.follow.findFirst.mockResolvedValue(null);

    await expect(service.getAuthorizedPost('p1', 'viewer-id')).rejects.toMatchObject({
      status: 404,
    });
    expect(prisma.follow.findFirst).toHaveBeenCalled();
  });

  it('does not let private-community membership grant access to another private post', async () => {
    const post = createPost('PRIVATE', 'PUBLIC', false);
    post.communityId = null;
    const { service } = makeService(post);

    await expect(service.getAuthorizedPost('p1', 'viewer-id')).rejects.toMatchObject({
      status: 404,
    });
  });

  it('retains the public profile DTO for public authors', async () => {
    const post = createPost('PUBLIC', 'PUBLIC');
    const { service } = makeService(post);

    const response = service.serializePostResponse(post);
    expect(response).toMatchObject({
      authorId: 'author-id',
      author: {
        id: 'author-id',
        profile: {
          username: 'secret-user',
          displayName: 'Secret User',
          bio: 'Private bio',
          avatarUrl: 'https://example.test/avatar.png',
          bannerUrl: 'https://example.test/banner.png',
        },
      },
    });
  });

  it('includes active public authors, the viewer, and mutual connections', () => {
    const { service } = makeService(null);

    const conditions = service.publicOrOwnerAuthorConditions('viewer-id');
    expect(JSON.stringify(conditions)).toContain('"visibility":"CONNECTIONS"');
    expect(JSON.stringify(conditions)).toContain('"followerId":"viewer-id"');
    expect(JSON.stringify(conditions)).toContain('"followingId":"viewer-id"');
    expect(JSON.stringify(conditions)).toContain('"status":"ACTIVE"');
  });
});
