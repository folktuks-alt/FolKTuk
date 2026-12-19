import { Test } from '@nestjs/testing';
import { NotificationsService } from './notifications.service';
import { PrismaService } from '../prisma/prisma.service';
import { describe, expect, it, jest } from '@jest/globals';

describe('NotificationsService', () => {
  it('persists typed events and filters notifications by recipient', async () => {
    const created = { id: 'n1', recipientId: 'u1', actorId: 'u2', type: 'FOLLOW', targetId: 'u2' };
    const prisma = {
      notification: {
        create: jest.fn<(...args: unknown[]) => Promise<unknown>>().mockResolvedValue(created),
        findMany: jest.fn<(...args: unknown[]) => Promise<unknown>>().mockResolvedValue([created]),
        count: jest.fn<(...args: unknown[]) => Promise<unknown>>().mockResolvedValue(1),
      },
    };
    const module = await Test.createTestingModule({
      providers: [NotificationsService, { provide: PrismaService, useValue: prisma }],
    }).compile();
    const service = module.get(NotificationsService);

    await expect(service.create('u1', 'u2', 'FOLLOW', 'u2')).resolves.toEqual(created);
    await expect(service.findForUser('u1')).resolves.toMatchObject({ data: [created], unreadCount: 1 });
    expect(prisma.notification.findMany).toHaveBeenCalledWith(expect.objectContaining({
      where: { recipientId: 'u1', actor: { status: 'ACTIVE' } },
    }));
  });

  it('hides private and unauthorized connections-only actor profiles', async () => {
    const privateNotification = {
      id: 'n1',
      recipientId: 'u1',
      actorId: 'u2',
      type: 'FOLLOW',
      targetId: 'u2',
      actor: {
        id: 'u2',
        profile: {
          username: 'private',
          displayName: 'Private Person',
          avatarUrl: 'https://example.com/avatar.png',
          visibility: 'PRIVATE',
        },
      },
    };
    const prisma = {
      follow: { findFirst: jest.fn<(...args: unknown[]) => Promise<unknown>>().mockResolvedValue(null) },
      notification: {
        create: jest.fn<(...args: unknown[]) => Promise<unknown>>().mockResolvedValue(privateNotification),
        findMany: jest.fn<(...args: unknown[]) => Promise<unknown>>().mockResolvedValue([privateNotification]),
        count: jest.fn<(...args: unknown[]) => Promise<unknown>>().mockResolvedValue(1),
      },
    };
    const module = await Test.createTestingModule({
      providers: [NotificationsService, { provide: PrismaService, useValue: prisma }],
    }).compile();
    const service = module.get(NotificationsService);

    const created = await service.create('u1', 'u2', 'FOLLOW', 'u2');
    expect(created.actor.profile).toBeNull();

    prisma.follow.findFirst.mockResolvedValue({ id: 'mutual' });
    const connectionsNotification = {
      ...privateNotification,
      actor: {
        ...privateNotification.actor,
        profile: { ...privateNotification.actor.profile, visibility: 'CONNECTIONS' },
      },
    };
    prisma.notification.findMany.mockResolvedValue([connectionsNotification]);
    const listed = await service.findForUser('u1');
    expect(listed.data[0].actor.profile).toEqual(expect.objectContaining({
      username: 'private',
      displayName: 'Private Person',
    }));
  });
});
