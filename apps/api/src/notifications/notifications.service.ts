import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';

@Injectable()
export class NotificationsService {
  constructor(private readonly prisma: PrismaService) {}

  async create(
    recipientId: string,
    actorId: string,
    type: 'LIKE' | 'COMMENT' | 'FOLLOW',
    targetId: string,
  ) {
    const notification = await this.prisma.notification.create({
      data: { recipientId, actorId, type, targetId },
      include: {
        actor: {
          select: {
            id: true,
            profile: {
              select: {
                username: true,
                displayName: true,
                avatarUrl: true,
                visibility: true,
              },
            },
          },
        },
      },
    });
    return this.sanitizeNotificationActor(notification, recipientId);
  }

  findForUser(recipientId: string) {
    return this.prisma.notification.findMany({
      where: { recipientId, actor: { status: 'ACTIVE' } },
      include: {
        actor: {
          select: {
            id: true,
            profile: {
              select: {
                username: true,
                displayName: true,
                avatarUrl: true,
                visibility: true,
              },
            },
          },
        },
      },
      orderBy: { createdAt: 'desc' },
      take: 30,
    }).then(async (items) => ({
      data: await Promise.all(items.map((item) => this.sanitizeNotificationActor(item, recipientId))),
      unreadCount: await this.prisma.notification.count({
        where: { recipientId, read: false, actor: { status: 'ACTIVE' } },
      }),
    }));
  }

  async markRead(id: string, recipientId: string) {
    const notification = await this.prisma.notification.findFirst({ where: { id, recipientId } });
    if (!notification) throw new NotFoundException('Notification not found');
    return this.prisma.notification.update({ where: { id }, data: { read: true } });
  }

  markAllRead(recipientId: string) {
    return this.prisma.notification.updateMany({ where: { recipientId, read: false }, data: { read: true } });
  }

  private async sanitizeNotificationActor<
    T extends {
      actor: {
        id: string;
        profile: {
          username: string;
          displayName: string;
          avatarUrl: string | null;
          visibility: 'PUBLIC' | 'CONNECTIONS' | 'PRIVATE';
        } | null;
      } | null;
    },
  >(notification: T, viewerId: string): Promise<T> {
    const actor = notification.actor;
    if (!actor?.profile) return notification;
    const visibility = actor.profile.visibility;
    const canView = visibility === 'PUBLIC'
      || actor.id === viewerId
      || (visibility === 'CONNECTIONS'
        && Boolean(await this.prisma.follow.findFirst({
          where: {
            followerId: viewerId,
            followingId: actor.id,
            following: { following: { some: { followingId: viewerId } } },
          },
          select: { id: true },
        })));
    if (canView) {
      const { visibility: _visibility, ...profile } = actor.profile;
      return { ...notification, actor: { ...actor, profile } };
    }
    const { visibility: _visibility, ..._profile } = actor.profile;
    return { ...notification, actor: { ...actor, profile: null } };
  }
}
