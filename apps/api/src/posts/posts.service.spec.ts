import { Test } from '@nestjs/testing';
import { PostsService } from './posts.service';
import { PrismaService } from '../prisma/prisma.service';
import { PostsGateway } from './posts.gateway';
import { PostAccessService } from './post-access.service';
import { describe, expect, it, jest } from '@jest/globals';

function createFeedPost(id: string, visibility: 'PUBLIC' | 'CONNECTIONS' = 'PUBLIC') {
  return {
    id,
    title: 'Post title',
    content: 'Post content',
    authorId: 'author-id',
    communityId: null as string | null,
    published: true,
    createdAt: new Date('2026-01-01T00:00:00.000Z'),
    updatedAt: new Date('2026-01-01T00:00:00.000Z'),
    author: {
      id: 'author-id',
      status: 'ACTIVE',
      profile: {
        username: 'author',
        displayName: 'Author',
        bio: null,
        avatarUrl: null,
        bannerUrl: null,
        visibility,
      },
    },
    community: null as null | { id: string; name: string; slug: string; visibility: 'PUBLIC' | 'PRIVATE' },
    likes: [],
    reactions: [],
  };
}

describe('PostsService', () => {
  let service: PostsService;
  let prisma: {
    post: {
      create: jest.Mock<(...args: unknown[]) => Promise<Record<string, unknown>>>;
      findMany: jest.Mock<(...args: unknown[]) => Promise<Record<string, unknown>[]>>;
      count: jest.Mock<(...args: unknown[]) => Promise<number>>;
      findUnique: jest.Mock<(...args: unknown[]) => Promise<Record<string, unknown> | null>>;
    };
    profile: { findUnique: jest.Mock<(...args: unknown[]) => Promise<{ visibility: string } | null>> };
    community: {
      findUnique: jest.Mock<(...args: unknown[]) => Promise<Record<string, unknown> | null>>;
    };
    communityMember: {
      findUnique: jest.Mock<(...args: unknown[]) => Promise<Record<string, unknown> | null>>;
    };
    follow: { findFirst: jest.Mock<(...args: unknown[]) => Promise<Record<string, unknown> | null>> };
    $transaction: jest.Mock<(...args: unknown[]) => Promise<unknown>>;
  };
  let gateway: { emitPostCreated: jest.Mock };

  beforeEach(async () => {
    prisma = {
      post: {
        create: jest.fn<(...args: unknown[]) => Promise<Record<string, unknown>>>(),
        findMany: jest.fn<(...args: unknown[]) => Promise<Record<string, unknown>[]>>(),
        count: jest.fn<(...args: unknown[]) => Promise<number>>(),
        findUnique: jest.fn<(...args: unknown[]) => Promise<Record<string, unknown> | null>>(),
      },
      profile: {
        findUnique: jest.fn<(...args: unknown[]) => Promise<{ visibility: string } | null>>()
          .mockResolvedValue({ visibility: 'PUBLIC' }),
      },
      community: {
        findUnique: jest.fn<(...args: unknown[]) => Promise<Record<string, unknown> | null>>(),
      },
      communityMember: {
        findUnique: jest.fn<(...args: unknown[]) => Promise<Record<string, unknown> | null>>(),
      },
      follow: {
        findFirst: jest.fn<(...args: unknown[]) => Promise<Record<string, unknown> | null>>(),
      },
      $transaction: jest.fn<(...args: unknown[]) => Promise<unknown>>(),
    };
    gateway = { emitPostCreated: jest.fn() };
    const module = await Test.createTestingModule({
      providers: [
        PostsService,
        { provide: PrismaService, useValue: prisma },
        { provide: PostsGateway, useValue: gateway },
        PostAccessService,
      ],
    }).compile();
    service = module.get(PostsService);
  });

  it('creates a post and broadcasts it', async () => {
    const post = { id: 'p1', title: 'Hello', content: 'World', authorId: 'u1', published: true };
    prisma.post.create.mockResolvedValue(post);

    await expect(service.create('u1', { title: 'Hello', content: 'World' })).resolves.toEqual(post);
    expect(prisma.post.create).toHaveBeenCalledWith({
      data: { title: 'Hello', content: 'World', authorId: 'u1', published: true },
    });
    expect(gateway.emitPostCreated).toHaveBeenCalledWith(post);
  });

  it('does not broadcast unpublished posts', async () => {
    const post = { id: 'p1', title: 'Draft', content: 'Not public', authorId: 'u1', published: false };
    prisma.post.create.mockResolvedValue(post);

    await service.create('u1', { title: 'Draft', content: 'Not public', published: false });

    expect(gateway.emitPostCreated).not.toHaveBeenCalled();
  });

  it.each([
    ['community owner', 'OWNER', true],
    ['community admin', 'ADMIN', false],
    ['community moderator', 'MODERATOR', false],
    ['community member', 'MEMBER', false],
  ])('allows %s to create a community post', async (_label, role, isCreator) => {
    const post = {
      id: 'p1',
      title: 'Community',
      content: 'Post',
      authorId: 'u1',
      communityId: 'c1',
      published: true,
    };
    prisma.community.findUnique.mockResolvedValue({
      id: 'c1',
      creatorId: isCreator ? 'u1' : 'u2',
      visibility: 'PUBLIC',
    });
    prisma.communityMember.findUnique.mockResolvedValue(
      isCreator ? null : { role },
    );
    prisma.post.create.mockResolvedValue(post);

    await expect(service.create('u1', {
      title: 'Community',
      content: 'Post',
      communityId: 'c1',
    })).resolves.toEqual(post);
    expect(prisma.post.create).toHaveBeenCalledWith({
      data: {
        title: 'Community',
        content: 'Post',
        authorId: 'u1',
        communityId: 'c1',
        published: true,
      },
    });
  });

  it('rejects an eligible visitor without community membership', async () => {
    prisma.community.findUnique.mockResolvedValue({
      id: 'c1',
      creatorId: 'u2',
      visibility: 'PUBLIC',
    });
    prisma.communityMember.findUnique.mockResolvedValue(null);

    await expect(service.create('u1', {
      title: 'Community',
      content: 'Post',
      communityId: 'c1',
    })).rejects.toMatchObject({ status: 403 });
    expect(prisma.post.create).not.toHaveBeenCalled();
  });

  it('rejects a non-member from creating a private-community post', async () => {
    prisma.community.findUnique.mockResolvedValue({
      id: 'c1',
      creatorId: 'u2',
      visibility: 'PRIVATE',
    });
    prisma.communityMember.findUnique.mockResolvedValue(null);

    await expect(service.create('u1', {
      title: 'Community',
      content: 'Post',
      communityId: 'c1',
    })).rejects.toMatchObject({ status: 403 });
  });

  it('allows an approved member to create a private-community post', async () => {
    const post = {
      id: 'p1',
      title: 'Private community',
      content: 'Post',
      authorId: 'u1',
      communityId: 'c1',
      published: true,
    };
    prisma.community.findUnique.mockResolvedValue({
      id: 'c1',
      creatorId: 'u2',
      visibility: 'PRIVATE',
    });
    prisma.communityMember.findUnique.mockResolvedValue({ role: 'MEMBER' });
    prisma.post.create.mockResolvedValue(post);

    await expect(service.create('u1', {
      title: 'Private community',
      content: 'Post',
      communityId: 'c1',
    })).resolves.toEqual(post);
  });

  it('rejects an attempt to associate a post with another community', async () => {
    prisma.community.findUnique.mockResolvedValue({
      id: 'c2',
      creatorId: 'u2',
      visibility: 'PUBLIC',
    });
    prisma.communityMember.findUnique.mockResolvedValue(null);

    await expect(service.create('u1', {
      title: 'Wrong community',
      content: 'Post',
      communityId: 'c2',
    })).rejects.toMatchObject({ status: 403 });
    expect(prisma.post.create).not.toHaveBeenCalled();
  });

  it('rejects a nonexistent community ID', async () => {
    prisma.community.findUnique.mockResolvedValue(null);

    await expect(service.create('u1', {
      title: 'Community',
      content: 'Post',
      communityId: 'missing',
    })).rejects.toMatchObject({ status: 404 });
    expect(prisma.post.create).not.toHaveBeenCalled();
  });

  it('returns a paged published feed', async () => {
    const posts = [createFeedPost('p1')];
    prisma.$transaction.mockResolvedValue([posts, 1]);

    prisma.post.findMany.mockResolvedValue(posts);

    await expect(service.findPublished({ limit: 10, sort: 'latest' }))
      .resolves.toMatchObject({ items: [{ id: 'p1' }], nextCursor: null });
    expect(prisma.post.findMany).toHaveBeenCalledWith(expect.objectContaining({ take: 11 }));
  });

  it('uses the cursor and returns the last item as nextCursor when another page exists', async () => {
    const posts = Array.from({ length: 3 }, (_, index) => createFeedPost(`p${index + 1}`));
    prisma.post.findMany.mockResolvedValue(posts);

    await expect(service.findPublished({ cursor: 'p0', limit: 2, sort: 'latest' }))
      .resolves.toMatchObject({ items: [{ id: 'p1' }, { id: 'p2' }], nextCursor: 'p2' });
    expect(prisma.post.findMany).toHaveBeenCalledWith(expect.objectContaining({
      cursor: { id: 'p0' }, skip: 1, take: 3,
    }));
  });

  it('redacts restricted author identity in private-community feed items', async () => {
    const post = createFeedPost('p1', 'CONNECTIONS');
    post.communityId = 'community-id';
    post.community = {
      id: 'community-id',
      name: 'Private community',
      slug: 'private-community',
      visibility: 'PRIVATE',
    };
    prisma.post.findMany.mockResolvedValue([post]);

    const result = await service.findPublished({ limit: 10, sort: 'latest' }, 'viewer-id');

    expect(result.items[0]).not.toHaveProperty('authorId');
    expect(result.items[0].author).toEqual({ displayName: 'Community member' });
  });

  it('does not expose posts by deactivated authors through direct lookup', async () => {
    prisma.post.findUnique.mockResolvedValue({
      id: 'p1',
      authorId: 'u2',
      published: true,
      author: { id: 'u2', status: 'DEACTIVATED', profile: { visibility: 'CONNECTIONS' } },
      community: null,
    });

    await expect(service.findOne('p1', 'u1')).rejects.toThrow('Post not found');
    expect(prisma.follow.findFirst).not.toHaveBeenCalled();
  });

  it('redacts restricted author identity on private-community direct lookup', async () => {
    prisma.post.findUnique.mockResolvedValue({
      ...createFeedPost('p1', 'CONNECTIONS'),
      communityId: 'community-id',
      community: {
        id: 'community-id',
        name: 'Private community',
        slug: 'private-community',
        visibility: 'PRIVATE',
        members: [{ userId: 'viewer-id', role: 'MEMBER' }],
      },
    });
    prisma.follow.findFirst.mockResolvedValue({ id: 'mutual' });

    const result = await service.findOne('p1', 'viewer-id');

    expect(result).not.toHaveProperty('authorId');
  });
});
