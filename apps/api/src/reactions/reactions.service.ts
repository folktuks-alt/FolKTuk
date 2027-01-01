import { ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { PostsGateway } from '../posts/posts.gateway';
import { NotificationsService } from '../notifications/notifications.service';

@Injectable()
export class ReactionsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly postsGateway: PostsGateway,
    private readonly notificationsService: NotificationsService,
  ) {}

  async likePost(userId: string, postId: string) {
    const post = await this.ensurePostAccessible(userId, postId);

    await this.prisma.postReaction.deleteMany({
      where: { userId, postId, type: 'DISLIKE' },
    });
    const existingLike = await this.prisma.postLike.findUnique({
      where: { userId_postId: { userId, postId } },
    });
    const like = await this.prisma.postLike.upsert({
      where: { userId_postId: { userId, postId } },
      create: { userId, postId },
      update: {},
    });
    await this.emitPostLikeCount(postId, this.isPubliclyVisible(post));
    if (!existingLike && post.authorId !== userId) {
      const notification = await this.notificationsService.create(
        post.authorId,
        userId,
        'LIKE',
        postId,
      );
      await this.postsGateway.emitNotification(post.authorId, notification);
    }
    return like;
  }

  async unlikePost(userId: string, postId: string) {
    const post = await this.ensurePostAccessible(userId, postId);
    await this.prisma.postLike.deleteMany({ where: { userId, postId } });
    await this.emitPostLikeCount(postId, this.isPubliclyVisible(post));
  }

  async dislikePost(userId: string, postId: string) {
    await this.ensurePostAccessible(userId, postId);
    await this.prisma.postReaction.deleteMany({
      where: { userId, postId, type: 'LIKE' },
    });
    return this.prisma.postReaction.upsert({
      where: { userId_postId_type: { userId, postId, type: 'DISLIKE' } },
      create: { userId, postId, type: 'DISLIKE' },
      update: {},
    });
  }

  async undislikePost(userId: string, postId: string) {
    await this.ensurePostAccessible(userId, postId);
    await this.prisma.postReaction.deleteMany({
      where: { userId, postId, type: 'DISLIKE' },
    });
  }

  private async ensurePostAccessible(userId: string, postId: string) {
    const post = await this.prisma.post.findUnique({
      where: { id: postId },
      include: {
        community: true,
        author: {
          select: {
            id: true,
            status: true,
            profile: { select: { visibility: true } },
          },
        },
      },
    });
    if (!post || !post.published) throw new NotFoundException('Post not found');
    const membership = post.community
      ? await this.prisma.communityMember.findUnique({
          where: { userId_communityId: { userId, communityId: post.community.id } },
          select: { id: true },
        })
      : null;
    const mutualConnection = post.author.profile?.visibility === 'CONNECTIONS'
      ? await this.prisma.follow.findFirst({
          where: {
            followerId: userId,
            followingId: post.author.id,
            following: { following: { some: { followingId: userId } } },
          },
          select: { id: true },
        })
      : null;
    const authorVisible = post.author.id === userId
      || post.author.profile?.visibility === 'PUBLIC'
      || Boolean(mutualConnection);
    const communityVisible = !post.community
      || post.community.visibility === 'PUBLIC'
      || Boolean(membership);
    if (!authorVisible || !communityVisible) {
      throw new ForbiddenException('Post is not available to this viewer');
    }
    return post;
  }

  private isPubliclyVisible(post: {
    author: {
      status: string;
      profile: { visibility: string } | null;
    };
    community: { visibility: string } | null;
  }) {
    return (
      post.author.status === 'ACTIVE' &&
      post.author.profile?.visibility === 'PUBLIC' &&
      (!post.community || post.community.visibility === 'PUBLIC')
    );
  }

  private async emitPostLikeCount(postId: string, publiclyVisible: boolean) {
    const count = await this.prisma.postLike.count({ where: { postId } });
    if (publiclyVisible) {
      await this.postsGateway.emitPostLiked(postId, count);
    }
  }

  async likeComment(userId: string, commentId: string) {
    const comment = await this.prisma.comment.findUnique({
      where: { id: commentId },
      include: { post: true },
    });

    if (!comment) {
      throw new NotFoundException('Comment not found');
    }
    await this.ensurePostAccessible(userId, comment.postId);

    return this.prisma.commentLike.upsert({
      where: { userId_commentId: { userId, commentId } },
      create: { userId, commentId },
      update: {},
    });
  }

  async unlikeComment(userId: string, commentId: string) {
    const comment = await this.prisma.comment.findUnique({
      where: { id: commentId },
      include: { post: true },
    });
    if (!comment) throw new NotFoundException('Comment not found');
    await this.ensurePostAccessible(userId, comment.postId);
    await this.prisma.commentLike.deleteMany({ where: { userId, commentId } });
  }
}
