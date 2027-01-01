import {
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { CreateCommentDto } from './dto/create-comment.dto';
import { UpdateCommentDto } from './dto/update-comment.dto';
import { PostsGateway } from '../posts/posts.gateway';
import { NotificationsService } from '../notifications/notifications.service';

@Injectable()
export class CommentsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly postsGateway: PostsGateway,
    private readonly notificationsService: NotificationsService,
  ) {}

  async create(postId: string, authorId: string, dto: CreateCommentDto) {
    const post = await this.prisma.post.findUnique({
      where: { id: postId },
      include: {
        community: true,
        author: { select: { id: true, status: true, profile: { select: { visibility: true } } } },
      },
    });

    if (!post) {
      throw new NotFoundException('Post not found');
    }
    const communityMember = post.community
      ? await this.prisma.communityMember.findUnique({
          where: {
            userId_communityId: {
              userId: authorId,
              communityId: post.community.id,
            },
          },
          select: { id: true },
        })
      : null;
    const mutualConnection = post.author.profile?.visibility === 'CONNECTIONS'
      ? await this.prisma.follow.findFirst({
          where: {
            followerId: authorId,
            followingId: post.author.id,
            following: { following: { some: { followingId: authorId } } },
          },
          select: { id: true },
        })
      : null;
    const authorAccessible = post.author.status === 'ACTIVE' &&
      (post.author.id === authorId ||
        post.author.profile?.visibility === 'PUBLIC' ||
        Boolean(mutualConnection));
    const communityAccessible = !post.community ||
      post.community.visibility === 'PUBLIC' ||
      Boolean(communityMember);
    if (!post.published || !authorAccessible || !communityAccessible) {
      throw new NotFoundException('Post not found');
    }

    const comment = await this.prisma.comment.create({
      data: {
        content: dto.content,
        postId,
        authorId,
      },
    });
    if (post.author.profile?.visibility === 'PUBLIC' &&
        (!post.community || post.community.visibility === 'PUBLIC')) {
      await this.postsGateway.emitPostCommented(comment);
    }
    if (post.authorId !== authorId) {
      const notification = await this.notificationsService.create(
        post.authorId,
        authorId,
        'COMMENT',
        postId,
      );
      await this.postsGateway.emitNotification(post.authorId, notification);
    }
    return comment;
  }

  async findByPost(postId: string, viewerId?: string) {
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

    if (!post) {
      throw new NotFoundException('Post not found');
    }
    const communityMember = viewerId && post.community
      ? await this.prisma.communityMember.findUnique({
          where: {
            userId_communityId: {
              userId: viewerId,
              communityId: post.community.id,
            },
          },
          select: { id: true },
        })
      : null;
    const mutualConnection = viewerId && post.author.profile?.visibility === 'CONNECTIONS'
      ? await this.prisma.follow.findFirst({
          where: {
            followerId: viewerId,
            followingId: post.author.id,
            following: { following: { some: { followingId: viewerId } } },
          },
          select: { id: true },
        })
      : null;
    const authorVisible = post.author.status === 'ACTIVE' && (
      post.author.profile?.visibility === 'PUBLIC'
      || post.author.id === viewerId
      || Boolean(mutualConnection));
    const communityVisible = !post.community
      || post.community.visibility === 'PUBLIC'
      || Boolean(communityMember);
    if (!post.published || !authorVisible || !communityVisible) {
      throw new NotFoundException('Post not found');
    }

    return this.prisma.comment.findMany({
      where: { postId, author: { status: 'ACTIVE' } },
      orderBy: { createdAt: 'asc' },
    });
  }

  async update(id: string, authorId: string, dto: UpdateCommentDto) {
    const comment = await this.prisma.comment.findUnique({ where: { id } });

    if (!comment) {
      throw new NotFoundException('Comment not found');
    }

    if (comment.authorId !== authorId) {
      throw new ForbiddenException('You can only update your own comments');
    }

    return this.prisma.comment.update({
      where: { id },
      data: dto,
    });
  }

  async remove(id: string, authorId: string) {
    const comment = await this.prisma.comment.findUnique({ where: { id } });

    if (!comment) {
      throw new NotFoundException('Comment not found');
    }

    if (comment.authorId !== authorId) {
      throw new ForbiddenException('You can only delete your own comments');
    }

    await this.prisma.comment.delete({ where: { id } });
  }
}
