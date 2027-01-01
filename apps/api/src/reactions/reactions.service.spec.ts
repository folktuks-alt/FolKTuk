import { Test } from '@nestjs/testing';
import { ReactionsService } from './reactions.service';
import { PrismaService } from '../prisma/prisma.service';
import { PostsGateway } from '../posts/posts.gateway';
import { NotificationsService } from '../notifications/notifications.service';
import { describe, expect, it, jest } from '@jest/globals';

describe('ReactionsService', () => {
  it('toggles a post like and emits the authoritative count', async () => {
    const prisma = {
      post: {
        findUnique: jest.fn<(...args: unknown[]) => Promise<unknown>>().mockResolvedValue({
          id: 'p1',
          authorId: 'owner',
          published: true,
          community: null,
          author: { id: 'owner', status: 'ACTIVE', profile: { visibility: 'PUBLIC' } },
        }),
      },
      postLike: {
        findUnique: jest.fn<(...args: unknown[]) => Promise<unknown>>().mockResolvedValue(null),
        upsert: jest.fn<(...args: unknown[]) => Promise<unknown>>().mockResolvedValue({ id: 'l1' }),
        count: jest.fn<(...args: unknown[]) => Promise<unknown>>().mockResolvedValue(7),
      },
      postReaction: { deleteMany: jest.fn<(...args: unknown[]) => Promise<unknown>>().mockResolvedValue({ count: 0 }) },
    };
    const gateway = { emitPostLiked: jest.fn(), emitNotification: jest.fn() };
    const notifications = { create: jest.fn<(...args: unknown[]) => Promise<unknown>>().mockResolvedValue({ id: 'n1' }) };
    const module = await Test.createTestingModule({
      providers: [
        ReactionsService,
        { provide: PrismaService, useValue: prisma },
        { provide: PostsGateway, useValue: gateway },
        { provide: NotificationsService, useValue: notifications },
      ],
    }).compile();

    await module.get(ReactionsService).likePost('actor', 'p1');
    expect(gateway.emitPostLiked).toHaveBeenCalledWith('p1', 7);
    expect(notifications.create).toHaveBeenCalledWith('owner', 'actor', 'LIKE', 'p1');
  });

  it('does not broadcast like counts for private-profile posts', async () => {
    const prisma = {
      post: {
        findUnique: jest.fn<(...args: unknown[]) => Promise<unknown>>().mockResolvedValue({
          id: 'p1',
          authorId: 'owner',
          published: true,
          community: null,
          author: { id: 'owner', status: 'ACTIVE', profile: { visibility: 'PRIVATE' } },
        }),
      },
      postLike: {
        findUnique: jest.fn<(...args: unknown[]) => Promise<unknown>>().mockResolvedValue(null),
        upsert: jest.fn<(...args: unknown[]) => Promise<unknown>>().mockResolvedValue({ id: 'l1' }),
        count: jest.fn<(...args: unknown[]) => Promise<unknown>>().mockResolvedValue(1),
      },
      postReaction: { deleteMany: jest.fn<(...args: unknown[]) => Promise<unknown>>().mockResolvedValue({ count: 0 }) },
      communityMember: { findUnique: jest.fn() },
    };
    const gateway = { emitPostLiked: jest.fn(), emitNotification: jest.fn() };
    const notifications = { create: jest.fn() };
    const module = await Test.createTestingModule({
      providers: [
        ReactionsService,
        { provide: PrismaService, useValue: prisma },
        { provide: PostsGateway, useValue: gateway },
        { provide: NotificationsService, useValue: notifications },
      ],
    }).compile();

    await module.get(ReactionsService).likePost('owner', 'p1');

    expect(gateway.emitPostLiked).not.toHaveBeenCalled();
  });
});
