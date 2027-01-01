import {
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import type { Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { CreatePostDto } from './dto/create-post.dto';
import { UpdatePostDto } from './dto/update-post.dto';
import { PostQueryDto } from './dto/post-query.dto';
import { PostsGateway } from './posts.gateway';
import { PostAccessService } from './post-access.service';

@Injectable()
export class PostsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly postsGateway: PostsGateway,
    private readonly postAccess: PostAccessService,
  ) {}

  async create(authorId: string, dto: CreatePostDto) {
    if (dto.communityId) {
      await this.authorizeCommunityPost(authorId, dto.communityId);
    }
    const newPost = await this.prisma.post.create({
      data: {
        title: dto.title,
        content: dto.content,
        authorId,
        ...(dto.communityId ? { communityId: dto.communityId } : {}),
        published: dto.published ?? true,
      },
    });
    const authorProfile = await this.prisma.profile.findUnique({
      where: { userId: authorId },
      select: { visibility: true },
    });
    if (newPost.published && authorProfile?.visibility === 'PUBLIC') {
      await this.postsGateway.emitPostCreated(newPost);
    }
    return newPost;
  }

  private async authorizeCommunityPost(authorId: string, communityId: string) {
    const community = await this.prisma.community.findUnique({
      where: { id: communityId },
      select: {
        id: true,
        creatorId: true,
        visibility: true,
      },
    });
    if (!community) {
      throw new NotFoundException('Community not found');
    }

    const membership = await this.prisma.communityMember.findUnique({
      where: {
        userId_communityId: {
          userId: authorId,
          communityId,
        },
      },
      select: { role: true },
    });

    if (community.creatorId === authorId) return;
    if (
      !membership ||
      !['ADMIN', 'MODERATOR', 'MEMBER'].includes(membership.role)
    ) {
      throw new ForbiddenException('Only community members can create community posts');
    }
    if (community.visibility === 'PRIVATE' && !membership) {
      throw new ForbiddenException('Private community membership is required');
    }
  }

  async findPublished(query: PostQueryDto, viewerId?: string) {
    const where: Prisma.PostWhereInput = {
      published: true,
      ...(query.authorId ? { authorId: query.authorId } : {}),
      ...(query.communityId ? { communityId: query.communityId } : {}),
      ...(query.topic
        ? {
            OR: [
              { title: { contains: query.topic, mode: 'insensitive' as const } },
              { content: { contains: query.topic, mode: 'insensitive' as const } },
            ],
          }
        : {}),
      AND: [
        { author: { status: 'ACTIVE' } },
        {
          OR: [
            { communityId: null },
            { community: { visibility: 'PUBLIC' } },
            ...(viewerId
              ? [{ community: { members: { some: { userId: viewerId } } } }]
              : []),
          ],
        },
        {
          OR: this.postAccess.publicOrOwnerAuthorConditions(viewerId),
        },
      ],
    };
    const orderBy =
      query.sort === 'popular'
        ? { likes: { _count: 'desc' as const } }
        : { createdAt: 'desc' as const };
    const posts = await this.prisma.post.findMany({
      where,
      ...(query.cursor ? { cursor: { id: query.cursor }, skip: 1 } : {}),
      orderBy,
      take: query.limit + 1,
      include: {
        author: {
          select: {
            id: true,
            status: true,
            profile: {
              select: {
                username: true,
                displayName: true,
                bio: true,
                avatarUrl: true,
                bannerUrl: true,
                visibility: true,
              },
            },
          },
        },
        community: { select: { id: true, name: true, slug: true, visibility: true } },
        likes: { select: { id: true, userId: true } },
        reactions: { select: { id: true, userId: true, type: true } },
      },
    });
    const hasNextPage = posts.length > query.limit;
    const items = (hasNextPage ? posts.slice(0, query.limit) : posts).map((post) => {
      const { authorId: _authorId, author: _author, community: _community, ...postData } = post;
      const serialized = this.postAccess.serializePostResponse(post, viewerId);
      return {
        ...postData,
        ...(serialized.authorId ? { authorId: serialized.authorId } : {}),
        author: serialized.author,
        community: post.community
          ? { name: post.community.name, slug: post.community.slug }
          : null,
      };
    });

    return {
      items,
      nextCursor: hasNextPage ? items[items.length - 1].id : null,
    };
  }

  async trending() {
    const posts = await this.prisma.post.findMany({
      where: {
        published: true,
        AND: [
          {
            OR: [
              { communityId: null },
              { community: { visibility: 'PUBLIC' } },
            ],
          },
          { author: { status: 'ACTIVE', profile: { visibility: 'PUBLIC' } } },
        ],
      },
      orderBy: { createdAt: 'desc' },
      take: 100,
      select: { title: true, content: true },
    });
    const counts = new Map<string, number>();
    for (const post of posts) {
      const tags = `${post.title} ${post.content}`.match(/#[a-z0-9_]+/gi) ?? [];
      for (const tag of new Set(tags.map((value) => value.toLowerCase()))) {
        counts.set(tag, (counts.get(tag) ?? 0) + 1);
      }
    }
    return [...counts.entries()]
      .sort(([, first], [, second]) => second - first)
      .slice(0, 8)
      .map(([topic, count]) => ({ topic, count }));
  }

  async findOne(id: string, viewerId?: string) {
    const post = await this.postAccess.getAuthorizedPost(id, viewerId);
    if (!post.published) {
      throw new NotFoundException('Post not found');
    }

    const serialized = this.postAccess.serializePostResponse(post, viewerId);
    const { authorId: _authorId, author: _author, community: _community, ...publicPost } = post;
    return {
      ...publicPost,
      ...(serialized.authorId ? { authorId: serialized.authorId } : {}),
    };
  }

  async update(id: string, authorId: string, dto: UpdatePostDto) {
    const post = await this.prisma.post.findUnique({ where: { id } });

    if (!post) {
      throw new NotFoundException('Post not found');
    }

    if (post.authorId !== authorId) {
      throw new ForbiddenException('You can only update your own posts');
    }

    return this.prisma.post.update({
      where: { id },
      data: dto,
    });
  }

  async remove(id: string, authorId: string) {
    const post = await this.prisma.post.findUnique({ where: { id } });

    if (!post) {
      throw new NotFoundException('Post not found');
    }

    if (post.authorId !== authorId) {
      throw new ForbiddenException('You can only delete your own posts');
    }

    await this.prisma.post.delete({ where: { id } });
  }
}
