import {
  GoneException,
  Injectable,
  Logger,
  NotFoundException,
  ServiceUnavailableException,
} from '@nestjs/common';
import { strToU8, zipSync } from 'fflate';
import { PrismaService } from '../prisma/prisma.service';

const EXPORT_AVAILABILITY_MS = 24 * 60 * 60 * 1000;

@Injectable()
export class PersonalDataExportService {
  private readonly logger = new Logger(PersonalDataExportService.name);

  constructor(private readonly prisma: PrismaService) {}

  async requestExport(userId: string) {
    const now = new Date();
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: { id: true, status: true },
    });
    if (!user || user.status !== 'ACTIVE') {
      throw new NotFoundException('Account export is not available.');
    }

    const exportRequest = await this.prisma.personalDataExport.create({
      data: {
        userId,
        status: 'PENDING',
        expiresAt: new Date(now.getTime() + EXPORT_AVAILABILITY_MS),
      },
      select: {
        id: true,
        status: true,
        expiresAt: true,
        createdAt: true,
      },
    });

    await this.prisma.authAuditEvent.create({
      data: {
        userId,
        eventType: 'personal_data_export_requested',
        outcome: 'success',
        reason: 'owner_request',
      },
    });

    try {
      await this.buildArchive(userId);
      const completedAt = new Date();
      await this.prisma.personalDataExport.updateMany({
        where: { id: exportRequest.id, userId },
        data: { status: 'READY', completedAt },
      });
      await this.prisma.authAuditEvent.create({
        data: {
          userId,
          eventType: 'personal_data_export_ready',
          outcome: 'success',
          reason: 'archive_ready',
        },
      });
      return {
        id: exportRequest.id,
        status: 'READY',
        expiresAt: exportRequest.expiresAt,
        createdAt: exportRequest.createdAt,
        completedAt,
      };
    } catch (error) {
      await this.prisma.personalDataExport.updateMany({
        where: { id: exportRequest.id, userId },
        data: { status: 'FAILED', failureReason: 'processing_failed' },
      });
      await this.prisma.authAuditEvent.create({
        data: {
          userId,
          eventType: 'personal_data_export_ready',
          outcome: 'failure',
          reason: 'processing_failed',
        },
      });
      this.logger.error(
        'Personal data export processing failed.',
        error instanceof Error ? error.stack : undefined,
      );
      throw new ServiceUnavailableException('The personal data export could not be processed.');
    }
  }

  async listExports(userId: string) {
    const now = new Date();
    await this.expireExports(userId, now);
    return this.prisma.personalDataExport.findMany({
      where: { userId },
      orderBy: { createdAt: 'desc' },
      take: 20,
      select: {
        id: true,
        status: true,
        expiresAt: true,
        downloadedAt: true,
        completedAt: true,
        createdAt: true,
      },
    });
  }

  async getDownload(userId: string, exportId: string) {
    const now = new Date();
    const exportRequest = await this.prisma.personalDataExport.findFirst({
      where: { id: exportId, userId },
      select: { id: true, status: true, expiresAt: true },
    });
    if (!exportRequest) {
      throw new NotFoundException('Export was not found.');
    }
    if (exportRequest.expiresAt <= now) {
      await this.prisma.personalDataExport.updateMany({
        where: { id: exportId, userId, status: 'READY' },
        data: { status: 'EXPIRED' },
      });
      throw new GoneException('Export is no longer available.');
    }
    if (exportRequest.status !== 'READY') {
      throw new NotFoundException('Export is not available.');
    }

    const archive = await this.buildArchive(userId);
    await this.prisma.personalDataExport.updateMany({
      where: { id: exportId, userId },
      data: { downloadedAt: new Date() },
    });
    await this.prisma.authAuditEvent.create({
      data: {
        userId,
        eventType: 'personal_data_export_downloaded',
        outcome: 'success',
        reason: 'owner_download',
      },
    });
    return archive;
  }

  private async expireExports(userId: string, now: Date) {
    await this.prisma.personalDataExport.updateMany({
      where: { userId, status: 'READY', expiresAt: { lte: now } },
      data: { status: 'EXPIRED' },
    });
  }

  private async buildArchive(userId: string) {
    const [
      user,
      posts,
      comments,
      postLikes,
      postReactions,
      commentLikes,
      memberships,
      createdCommunities,
      notifications,
    ] = await Promise.all([
      this.prisma.user.findUnique({
        where: { id: userId },
        select: {
          id: true,
          email: true,
          status: true,
          emailVerifiedAt: true,
          dateOfBirth: true,
          createdAt: true,
          updatedAt: true,
          profile: {
            select: {
              username: true,
              displayName: true,
              legalName: true,
              bio: true,
              avatarUrl: true,
              bannerUrl: true,
              interests: true,
              visibility: true,
              phoneNumber: true,
              phoneVerifiedAt: true,
              createdAt: true,
              updatedAt: true,
            },
          },
        },
      }),
      this.prisma.post.findMany({
        where: { authorId: userId },
        orderBy: { createdAt: 'asc' },
        select: {
          id: true,
          title: true,
          content: true,
          published: true,
          communityId: true,
          createdAt: true,
          updatedAt: true,
        },
      }),
      this.prisma.comment.findMany({
        where: { authorId: userId },
        orderBy: { createdAt: 'asc' },
        select: {
          id: true,
          content: true,
          postId: true,
          createdAt: true,
          updatedAt: true,
        },
      }),
      this.prisma.postLike.findMany({
        where: { userId },
        select: { postId: true, createdAt: true },
      }),
      this.prisma.postReaction.findMany({
        where: { userId },
        select: { postId: true, type: true, createdAt: true },
      }),
      this.prisma.commentLike.findMany({
        where: { userId },
        select: { commentId: true, createdAt: true },
      }),
      this.prisma.communityMember.findMany({
        where: { userId },
        select: {
          role: true,
          createdAt: true,
          community: {
            select: {
              id: true,
              name: true,
              slug: true,
              description: true,
              topics: true,
              visibility: true,
            },
          },
        },
      }),
      this.prisma.community.findMany({
        where: { creatorId: userId },
        select: {
          id: true,
          name: true,
          slug: true,
          description: true,
          topics: true,
          rules: true,
          visibility: true,
          createdAt: true,
          updatedAt: true,
        },
      }),
      this.prisma.notification.findMany({
        where: { recipientId: userId },
        orderBy: { createdAt: 'asc' },
        select: {
          id: true,
          type: true,
          targetId: true,
          read: true,
          createdAt: true,
        },
      }),
    ]);

    if (!user) {
      throw new NotFoundException('Account export is not available.');
    }

    const files: Record<string, Uint8Array> = {
      'account.json': strToU8(JSON.stringify({
        id: user.id,
        email: user.email,
        status: user.status,
        emailVerifiedAt: user.emailVerifiedAt,
        dateOfBirth: user.dateOfBirth,
        createdAt: user.createdAt,
        updatedAt: user.updatedAt,
      }, null, 2)),
      'profile.json': strToU8(JSON.stringify({
        username: user.profile?.username ?? null,
        displayName: user.profile?.displayName ?? null,
        legalName: user.profile?.legalName ?? null,
        bio: user.profile?.bio ?? null,
        avatarUrl: user.profile?.avatarUrl ?? null,
        bannerUrl: user.profile?.bannerUrl ?? null,
        interests: user.profile?.interests ?? [],
        visibility: user.profile?.visibility ?? null,
        phoneNumber: user.profile?.phoneVerifiedAt
          ? user.profile.phoneNumber
          : null,
        phoneVerifiedAt: user.profile?.phoneVerifiedAt ?? null,
        createdAt: user.profile?.createdAt ?? null,
        updatedAt: user.profile?.updatedAt ?? null,
      }, null, 2)),
      'posts.json': strToU8(JSON.stringify(posts.map((post) => ({
        id: post.id,
        title: post.title,
        content: post.content,
        published: post.published,
        communityId: post.communityId,
        createdAt: post.createdAt,
        updatedAt: post.updatedAt,
      })), null, 2)),
      'comments.json': strToU8(JSON.stringify(comments.map((comment) => ({
        id: comment.id,
        content: comment.content,
        postId: comment.postId,
        createdAt: comment.createdAt,
        updatedAt: comment.updatedAt,
      })), null, 2)),
      'reactions.json': strToU8(JSON.stringify({
        postLikes: postLikes.map((like) => ({
          postId: like.postId,
          createdAt: like.createdAt,
        })),
        postReactions: postReactions.map((reaction) => ({
          postId: reaction.postId,
          type: reaction.type,
          createdAt: reaction.createdAt,
        })),
        commentLikes: commentLikes.map((like) => ({
          commentId: like.commentId,
          createdAt: like.createdAt,
        })),
      }, null, 2)),
      'communities.json': strToU8(JSON.stringify({
        created: createdCommunities.map((community) => ({
          id: community.id,
          name: community.name,
          slug: community.slug,
          description: community.description,
          topics: community.topics,
          rules: community.rules,
          visibility: community.visibility,
          createdAt: community.createdAt,
          updatedAt: community.updatedAt,
        })),
        memberships: memberships.map((membership) => ({
          role: membership.role,
          createdAt: membership.createdAt,
          community: {
            id: membership.community.id,
            name: membership.community.name,
            slug: membership.community.slug,
            description: membership.community.description,
            topics: membership.community.topics,
            visibility: membership.community.visibility,
          },
        })),
      }, null, 2)),
      'notifications.json': strToU8(JSON.stringify(notifications.map((notification) => ({
        type: notification.type,
        read: notification.read,
        createdAt: notification.createdAt,
      })), null, 2)),
      'README.txt': strToU8([
        'FolkTuk personal data export',
        'Format: ZIP archive containing JSON data files and this human-readable manifest',
        'Availability: 24 hours from export request',
        '',
        'Included categories:',
        '- Account identity/profile',
        '- Posts',
        '- Comments',
        '- Reactions',
        '- Communities',
        '- Notifications',
        '',
        'Excluded sensitive records:',
        '- Password hashes and credential material',
        '- Refresh/access/recovery/verification tokens',
        '- MFA secrets and backup codes',
        '- Authentication, security, recovery and verification audit records',
        '- Other users protected profile/contact information',
        '',
        'Per-record notice: notification actor identity and target/security-sensitive relations are omitted.',
      ].join('\n')),
    };

    return Buffer.from(zipSync(files, { level: 6 }));
  }
}
