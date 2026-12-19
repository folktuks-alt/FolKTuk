import { Test } from '@nestjs/testing';
import { CommentsService } from './comments.service';
import { PrismaService } from '../prisma/prisma.service';
import { PostsGateway } from '../posts/posts.gateway';
import { NotificationsService } from '../notifications/notifications.service';
import { describe, expect, it, jest } from '@jest/globals';

describe('CommentsService', () => {
  it('creates an inline comment, broadcasts it, and notifies the post owner', async () => {
    const post = {
      id: 'p1',
      authorId: 'owner',
      published: true,
      community: null,
      author: { status: 'ACTIVE', profile: { visibility: 'PUBLIC' } },
    };
    const comment = { id: 'c1', postId: 'p1', authorId: 'commenter', content: 'Nice!' };
    const prisma = {
      post: { findUnique: jest.fn<(...args: unknown[]) => Promise<unknown>>().mockResolvedValue(post) },
      communityMember: { findUnique: jest.fn<(...args: unknown[]) => Promise<unknown>>() },
      comment: { create: jest.fn<(...args: unknown[]) => Promise<unknown>>().mockResolvedValue(comment) },
    };
    const gateway = {
      emitPostCommented: jest.fn<(...args: unknown[]) => void>(),
      emitNotification: jest.fn<(...args: unknown[]) => void>(),
    };
    const notifications = { create: jest.fn<(...args: unknown[]) => Promise<unknown>>().mockResolvedValue({ id: 'n1' }) };
    const module = await Test.createTestingModule({
      providers: [
        CommentsService,
        { provide: PrismaService, useValue: prisma },
        { provide: PostsGateway, useValue: gateway },
        { provide: NotificationsService, useValue: notifications },
      ],
    }).compile();

    await expect(module.get(CommentsService).create('p1', 'commenter', { content: 'Nice!' })).resolves.toEqual(comment);
    expect(gateway.emitPostCommented).toHaveBeenCalledWith(comment);
    expect(notifications.create).toHaveBeenCalledWith('owner', 'commenter', 'COMMENT', 'p1');
  });

  it('does not notify the author for their own comment', async () => {
    const comment = { id: 'c1', postId: 'p1', authorId: 'owner', content: 'Self note' };
    const prisma = {
      post: {
        findUnique: jest.fn<(...args: unknown[]) => Promise<unknown>>().mockResolvedValue({
          id: 'p1',
          authorId: 'owner',
          published: true,
          community: null,
          author: { status: 'ACTIVE', profile: { visibility: 'PUBLIC' } },
        }),
      },
      communityMember: { findUnique: jest.fn<(...args: unknown[]) => Promise<unknown>>() },
      comment: { create: jest.fn<(...args: unknown[]) => Promise<unknown>>().mockResolvedValue(comment) },
    };
    const gateway = {
      emitPostCommented: jest.fn<(...args: unknown[]) => void>(),
      emitNotification: jest.fn<(...args: unknown[]) => void>(),
    };
    const notifications = { create: jest.fn<(...args: unknown[]) => Promise<unknown>>() };
    const module = await Test.createTestingModule({
      providers: [
        CommentsService,
        { provide: PrismaService, useValue: prisma },
        { provide: PostsGateway, useValue: gateway },
        { provide: NotificationsService, useValue: notifications },
      ],
    }).compile();

    await module.get(CommentsService).create('p1', 'owner', { content: 'Self note' });
    expect(notifications.create).not.toHaveBeenCalled();
    expect(gateway.emitNotification).not.toHaveBeenCalled();
  });

  it('rejects comment creation on private-profile and unauthorized connections-only posts', async () => {
    for (const visibility of ['PRIVATE', 'CONNECTIONS'] as const) {
      const post = {
        id: 'p1',
        authorId: 'owner',
        published: true,
        community: null,
        author: { id: 'owner', status: 'ACTIVE', profile: { visibility } },
      };
      const prisma = {
        post: { findUnique: jest.fn<(...args: unknown[]) => Promise<unknown>>().mockResolvedValue(post) },
        follow: { findFirst: jest.fn<(...args: unknown[]) => Promise<unknown>>().mockResolvedValue(null) },
        communityMember: { findUnique: jest.fn<(...args: unknown[]) => Promise<unknown>>() },
        comment: { create: jest.fn<(...args: unknown[]) => Promise<unknown>>() },
      };
      const module = await Test.createTestingModule({
        providers: [
          CommentsService,
          { provide: PrismaService, useValue: prisma },
          { provide: PostsGateway, useValue: {
            emitPostCommented: jest.fn<(...args: unknown[]) => void>(),
            emitNotification: jest.fn<(...args: unknown[]) => void>(),
          } },
          { provide: NotificationsService, useValue: {
            create: jest.fn<(...args: unknown[]) => Promise<unknown>>(),
          } },
        ],
      }).compile();

      await expect(module.get(CommentsService).create('p1', 'follower', { content: 'No access' }))
        .rejects.toThrow('Post not found');
      expect(prisma.comment.create).not.toHaveBeenCalled();
    }
  });
});
