import {
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import type { Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { CreateCommunityDto } from './dto/create-community.dto';
import { UpdateCommunityDto } from './dto/update-community.dto';
import { CommunityPostQueryDto } from './dto/community-post-query.dto';
import { PostAccessService } from '../posts/post-access.service';

@Injectable()
export class CommunitiesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly postAccess: PostAccessService,
  ) {}

  async create(creatorId: string, dto: CreateCommunityDto) {
    const existing = await this.prisma.community.findFirst({
      where: { OR: [{ name: dto.name }, { slug: dto.slug }] },
    });

    if (existing) {
      throw new ConflictException(
        existing.name === dto.name
          ? 'Community name already exists'
          : 'Community slug already exists',
      );
    }

    return this.prisma.$transaction(async (transaction) => {
      const community = await transaction.community.create({
        data: {
          name: dto.name,
          slug: dto.slug,
          description: dto.description,
          topics: dto.topics ?? [],
          visibility: dto.visibility ?? 'PUBLIC',
          creatorId,
        },
      });

      await transaction.communityMember.create({
        data: {
          userId: creatorId,
          communityId: community.id,
          role: 'ADMIN',
        },
      });

      return community;
    });
  }

  findAll() {
    return this.prisma.community.findMany({
      where: { visibility: 'PUBLIC' },
      orderBy: { createdAt: 'desc' },
      select: {
        id: true,
        name: true,
        slug: true,
        description: true,
        topics: true,
        bannerUrl: true,
        avatarUrl: true,
        createdAt: true,
      },
    });
  }

  findJoined(userId: string) {
    return this.prisma.communityMember.findMany({
      where: { userId },
      include: { community: true },
      orderBy: { createdAt: 'desc' },
    });
  }

  async findByIdentifier(identifier: string, query: CommunityPostQueryDto, viewerId?: string) {
    const community = await this.prisma.community.findFirst({
      where: { OR: [{ id: identifier }, { slug: identifier }] },
      select: {
        id: true,
        name: true,
        slug: true,
        description: true,
        topics: true,
        rules: true,
        bannerUrl: true,
        avatarUrl: true,
        visibility: true,
        createdAt: true,
        updatedAt: true,
        _count: { select: { members: true } },
      },
    });

    if (!community) {
      throw new NotFoundException('Community not found');
    }

    const isMember = viewerId
      ? Boolean(await this.prisma.communityMember.findUnique({
          where: { userId_communityId: { userId: viewerId, communityId: community.id } },
          select: { id: true },
        }))
      : false;
    if (community.visibility === 'PRIVATE' && !isMember) {
      return {
        id: community.id,
        name: community.name,
        slug: community.slug,
        visibility: community.visibility,
        description: community.description,
        topics: [],
        rules: [],
        bannerUrl: community.bannerUrl,
        avatarUrl: community.avatarUrl,
        createdAt: community.createdAt,
        updatedAt: community.updatedAt,
        memberCount: community._count.members,
        posts: { data: [], total: 0, page: query.page, limit: query.limit },
      };
    }

    const where: Prisma.PostWhereInput = {
      communityId: community.id,
      published: true,
      AND: [
        { author: { status: 'ACTIVE' } },
        { OR: this.postAccess.publicOrOwnerAuthorConditions(viewerId) },
      ],
    };
    const skip = (query.page - 1) * query.limit;
    const [data, total] = await this.prisma.$transaction([
      this.prisma.post.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        skip,
        take: query.limit,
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
          community: {
            select: {
              id: true,
              name: true,
              slug: true,
              visibility: true,
            },
          },
        },
      }),
      this.prisma.post.count({ where }),
    ]);

    return {
      ...community,
      memberCount: community._count.members,
      posts: {
        data: data.map((post) => this.postAccess.serializePostResponse(post, viewerId)),
        total,
        page: query.page,
        limit: query.limit,
      },
    };
  }

  async join(userId: string, communityId: string) {
    const community = await this.ensureCommunity(communityId);
    if (community.visibility === 'PRIVATE') {
      throw new ForbiddenException('Private communities are not open for direct joining');
    }

    return this.prisma.communityMember.upsert({
      where: { userId_communityId: { userId, communityId } },
      create: { userId, communityId, role: 'MEMBER' },
      update: {},
    });
  }

  async leave(userId: string, communityId: string) {
    await this.ensureCommunity(communityId);

    await this.prisma.communityMember.deleteMany({
      where: { userId, communityId },
    });
  }

  async update(userId: string, communityId: string, dto: UpdateCommunityDto) {
    const community = await this.prisma.community.findUnique({
      where: { id: communityId },
      select: { id: true, creatorId: true, name: true, slug: true },
    });
    if (!community) throw new NotFoundException('Community not found');

    const membership = await this.prisma.communityMember.findUnique({
      where: {
        userId_communityId: {
          userId,
          communityId,
        },
      },
      select: { role: true },
    });
    if (community.creatorId !== userId && membership?.role !== 'ADMIN') {
      throw new ForbiddenException('Only the community owner or admin can update this community');
    }
    if (dto.name && dto.name !== community.name) {
      const existing = await this.prisma.community.findFirst({
        where: { name: dto.name, NOT: { id: communityId } },
        select: { id: true },
      });
      if (existing) throw new ConflictException('Community name already exists');
    }
    if (dto.slug && dto.slug !== community.slug) {
      const existing = await this.prisma.community.findFirst({
        where: { slug: dto.slug, NOT: { id: communityId } },
        select: { id: true },
      });
      if (existing) throw new ConflictException('Community slug already exists');
    }
    return this.prisma.community.update({
      where: { id: communityId },
      data: dto,
    });
  }

  private async ensureCommunity(id: string) {
    const community = await this.prisma.community.findUnique({ where: { id } });

    if (!community) {
      throw new NotFoundException('Community not found');
    }
    return community;
  }
}
