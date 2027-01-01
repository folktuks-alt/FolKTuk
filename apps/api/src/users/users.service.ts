import { ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { UserActivityQueryDto } from './dto/user-activity-query.dto';
import { UpdateProfileDto } from '../identity/dto/update-profile.dto';
import { PostsGateway } from '../posts/posts.gateway';
import { NotificationsService } from '../notifications/notifications.service';
import { IdentityService } from '../identity/identity.service';
import type { Prisma } from '@prisma/client';
import { StepUpService } from '../identity/step-up.service';

@Injectable()
export class UsersService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly postsGateway: PostsGateway,
    private readonly notificationsService: NotificationsService,
    private readonly identityService: IdentityService,
    private readonly stepUpService: StepUpService,
  ) {}

  async getPublicProfile(userId: string, query: UserActivityQueryDto, viewerId?: string) {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: {
        id: true,
        createdAt: true,
        status: true,
        _count: { select: { followers: true, following: true } },
        profile: {
          select: {
            username: true,
            displayName: true,
            representationType: true,
            organizationName: true,
            legalName: true,
            bio: true,
            avatarUrl: true,
            bannerUrl: true,
            avatarMediaId: true,
            bannerMediaId: true,
            interests: true,
            visibility: true,
          },
        },
        comments: {
          orderBy: { createdAt: 'desc' },
          select: {
            id: true,
            content: true,
            postId: true,
            authorId: true,
            createdAt: true,
            post: {
              select: {
                published: true,
                community: { select: { id: true, visibility: true } },
                author: {
                  select: {
                    id: true,
                    status: true,
                    profile: { select: { visibility: true } },
                  },
                },
              },
            },
          },
        },
        communityMemberships: {
          include: {
            community: {
              select: {
                id: true,
                name: true,
                slug: true,
                description: true,
                bannerUrl: true,
                avatarUrl: true,
                visibility: true,
              },
            },
          },
          orderBy: { createdAt: 'desc' },
        },
      },
    });

    if (!user || user.status !== 'ACTIVE') {
      throw new NotFoundException('User not found');
    }
    await this.ensureProfileAccess(userId, user.profile?.visibility, viewerId);

    const postPage = await this.getPosts(userId, query, true, viewerId);
    const comments = await this.filterProfileComments(user.comments, viewerId);

    return {
      id: user.id,
      createdAt: user.createdAt,
      profile: user.profile
        ? {
            username: user.profile.username,
            displayName: user.profile.displayName,
            representationType: user.profile.representationType,
            organizationName: user.profile.organizationName,
            ...(viewerId === userId ? { legalName: user.profile.legalName } : {}),
            bio: user.profile.bio,
            avatarUrl: user.profile.avatarUrl,
            bannerUrl: user.profile.bannerUrl,
            avatarMediaId: user.profile.avatarMediaId,
            bannerMediaId: user.profile.bannerMediaId,
            interests: user.profile.interests,
          }
        : null,
      comments: comments.map(({ id, content, postId, authorId, createdAt }) => ({
        id,
        content,
        postId,
        authorId,
        createdAt,
      })),
      communityMemberships: user.communityMemberships
        .filter(({ community }) => viewerId === userId || community.visibility === 'PUBLIC')
        .map(({ createdAt, community }) => ({
        createdAt,
        community: {
          id: community.id,
          name: community.name,
          slug: community.slug,
          description: community.description,
          bannerUrl: community.bannerUrl,
          avatarUrl: community.avatarUrl,
        },
      })),
      followerCount: user._count.followers,
      followingCount: user._count.following,
      posts: postPage,
    };
  }

  async follow(followerId: string, followingId: string) {
    if (followerId === followingId) {
      throw new NotFoundException('You cannot follow yourself');
    }
    const target = await this.prisma.user.findUnique({
      where: { id: followingId },
      select: { id: true, status: true },
    });
    if (!target || target.status !== 'ACTIVE') throw new NotFoundException('User not found');
    const existing = await this.prisma.follow.findUnique({
      where: { followerId_followingId: { followerId, followingId } },
    });
    await this.prisma.follow.upsert({
      where: { followerId_followingId: { followerId, followingId } },
      create: { followerId, followingId },
      update: {},
    });
    if (!existing) {
      const notification = await this.notificationsService.create(followingId, followerId, 'FOLLOW', followerId);
      await this.postsGateway.emitNotification(followingId, notification);
    }
    return this.followStatus(followerId, followingId);
  }

  async unfollow(followerId: string, followingId: string) {
    await this.prisma.follow.deleteMany({ where: { followerId, followingId } });
    return this.followStatus(followerId, followingId);
  }

  async getFollowStatus(followerId: string, followingId: string) {
    await this.ensureUser(followingId);
    return this.followStatus(followerId, followingId);
  }

  private async followStatus(followerId: string, followingId: string) {
    const [following, followerCount] = await this.prisma.$transaction([
      this.prisma.follow.findUnique({ where: { followerId_followingId: { followerId, followingId } } }),
      this.prisma.follow.count({ where: { followingId } }),
    ]);
    return { following: Boolean(following), followerCount };
  }

  async getFollowers(userId: string, viewerId?: string) {
    await this.ensureUser(userId);
    await this.ensureProfileAccess(userId, undefined, viewerId);
    return this.prisma.follow.findMany({
      where: { followingId: userId },
      orderBy: { createdAt: 'desc' },
      select: {
        createdAt: true,
        follower: {
          select: {
            id: true,
            status: true,
            profile: {
              select: {
                username: true,
                displayName: true,
                representationType: true,
                organizationName: true,
                bio: true,
                avatarUrl: true,
                bannerUrl: true,
                avatarMediaId: true,
                bannerMediaId: true,
                interests: true,
                visibility: true,
              },
            },
          },
        },
      },
    }).then(async (items) => {
      const visibleItems = await Promise.all(items.map(async (item) => {
        if (item.follower.status !== 'ACTIVE') return null;
        if (!await this.canViewNestedProfile(viewerId, item.follower.id, item.follower.profile?.visibility)) return null;
        return item;
      }));
      return visibleItems.filter((item): item is typeof items[number] => item !== null)
      .map(({ createdAt, follower }) => ({
        createdAt,
        follower: {
          ...follower,
          profile: follower.profile
            ? {
                username: follower.profile.username,
                displayName: follower.profile.displayName,
                representationType: follower.profile.representationType,
                organizationName: follower.profile.organizationName,
                bio: follower.profile.bio,
                avatarUrl: follower.profile.avatarUrl,
                bannerUrl: follower.profile.bannerUrl,
                interests: follower.profile.interests,
              }
            : null,
        },
      }));
    });
  }

  async getFollowing(userId: string, viewerId?: string) {
    await this.ensureUser(userId);
    await this.ensureProfileAccess(userId, undefined, viewerId);
    return this.prisma.follow.findMany({
      where: { followerId: userId },
      orderBy: { createdAt: 'desc' },
      select: {
        createdAt: true,
        following: {
          select: {
            id: true,
            status: true,
            profile: {
              select: {
                username: true,
                displayName: true,
                representationType: true,
                organizationName: true,
                bio: true,
                avatarUrl: true,
                bannerUrl: true,
                avatarMediaId: true,
                bannerMediaId: true,
                interests: true,
                visibility: true,
              },
            },
          },
        },
      },
    }).then(async (items) => {
      const visibleItems = await Promise.all(items.map(async (item) => {
        if (item.following.status !== 'ACTIVE') return null;
        if (!await this.canViewNestedProfile(viewerId, item.following.id, item.following.profile?.visibility)) return null;
        return item;
      }));
      return visibleItems.filter((item): item is typeof items[number] => item !== null)
      .map(({ createdAt, following }) => ({
        createdAt,
        following: {
          ...following,
          profile: following.profile
            ? {
                username: following.profile.username,
                displayName: following.profile.displayName,
                representationType: following.profile.representationType,
                organizationName: following.profile.organizationName,
                bio: following.profile.bio,
                avatarUrl: following.profile.avatarUrl,
                bannerUrl: following.profile.bannerUrl,
                interests: following.profile.interests,
              }
            : null,
        },
      }));
    });
  }

  private async ensureUser(userId: string) {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: { id: true, status: true },
    });
    if (!user || user.status !== 'ACTIVE') throw new NotFoundException('User not found');
  }

  async updateProfile(userId: string, dto: UpdateProfileDto, sessionId: string, assertion?: string) {
    await this.prisma.$transaction((transaction) =>
      this.stepUpService.consumeInTransaction(
        transaction,
        assertion,
        userId,
        sessionId,
        'profile.settings.access',
      ),
    );
    return this.identityService.updateProfile(userId, dto);
  }

  async getActivity(userId: string, query: UserActivityQueryDto, sessionId: string, assertion?: string) {
    await this.prisma.$transaction((transaction) =>
      this.stepUpService.consumeInTransaction(
        transaction,
        assertion,
        userId,
        sessionId,
        'profile.settings.access',
      ),
    );
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: {
        id: true,
        email: true,
        createdAt: true,
        profile: {
          select: {
            username: true,
            displayName: true,
            representationType: true,
            organizationName: true,
            legalName: true,
            bio: true,
            avatarUrl: true,
            bannerUrl: true,
            avatarMediaId: true,
            bannerMediaId: true,
            interests: true,
            visibility: true,
          },
        },
        comments: {
          orderBy: { createdAt: 'desc' },
        },
        communityMemberships: {
          include: { community: true },
          orderBy: { createdAt: 'desc' },
        },
        postLikes: {
          include: { post: true },
          orderBy: { createdAt: 'desc' },
        },
        commentLikes: {
          include: { comment: true },
          orderBy: { createdAt: 'desc' },
        },
      },
    });

    if (!user) {
      throw new NotFoundException('User not found');
    }

    return {
      ...user,
      posts: await this.getPosts(userId, query, false),
    };
  }

  private async getPosts(
    authorId: string,
    query: UserActivityQueryDto,
    publishedOnly: boolean,
    viewerId?: string,
  ) {
    const where: Prisma.PostWhereInput = {
      authorId,
      ...(publishedOnly ? { published: true } : {}),
      ...(publishedOnly
        ? {
            AND: [
              {
                OR: [
                  { communityId: null },
                  { community: { visibility: 'PUBLIC' } },
                  ...(viewerId
                    ? [{ community: { members: { some: { userId: viewerId } } } }]
                    : []),
                ],
              },
            ],
          }
        : {}),
    };
    const skip = (query.page - 1) * query.limit;
    const [data, total] = await this.prisma.$transaction([
      this.prisma.post.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        skip,
        take: query.limit,
      }),
      this.prisma.post.count({ where }),
    ]);

    return {
      data,
      total,
      page: query.page,
      limit: query.limit,
    };
  }

  private async ensureProfileAccess(
    profileUserId: string,
    visibility: 'PUBLIC' | 'CONNECTIONS' | 'PRIVATE' | undefined,
    viewerId?: string,
  ) {
    let profileVisibility = visibility;
    if (!profileVisibility) {
      const profile = await this.prisma.profile.findUnique({
        where: { userId: profileUserId },
        select: { visibility: true },
      });
      profileVisibility = profile?.visibility;
    }

    if (profileVisibility === 'PUBLIC' || profileUserId === viewerId) return;
    if (profileVisibility === 'CONNECTIONS' && viewerId) {
      const connection = await this.prisma.follow.findFirst({
        where: {
          followerId: viewerId,
          followingId: profileUserId,
          following: { following: { some: { followingId: viewerId } } },
        },
      });
      if (connection) return;
    }

    throw new ForbiddenException('Profile is not available to this viewer');
  }

  private async canViewNestedProfile(
    viewerId: string | undefined,
    profileUserId: string,
    visibility: 'PUBLIC' | 'CONNECTIONS' | 'PRIVATE' | undefined,
  ) {
    if (visibility === 'PUBLIC' || viewerId === profileUserId) return true;
    if (visibility === 'CONNECTIONS' && viewerId) {
      const connection = await this.prisma.follow.findFirst({
        where: {
          followerId: viewerId,
          followingId: profileUserId,
          following: { following: { some: { followingId: viewerId } } },
        },
        select: { id: true },
      });
      if (connection) return true;
    }
    return false;
  }

  private async filterProfileComments(
    comments: Array<{
      id: string;
      content: string;
      postId: string;
      authorId: string;
      createdAt: Date;
      post: {
        published: boolean;
        community: { id: string; visibility: 'PUBLIC' | 'PRIVATE' } | null;
        author: {
          id: string;
          status: string;
          profile: { visibility: 'PUBLIC' | 'CONNECTIONS' | 'PRIVATE' } | null;
        };
      };
    }>,
    viewerId?: string,
  ) {
    const visible = await Promise.all(comments.map(async (comment) => {
      if (!comment.post.published || comment.post.author.status !== 'ACTIVE') return null;
      if (comment.post.community?.visibility === 'PRIVATE') {
        if (!viewerId) return null;
        const membership = await this.prisma.communityMember.findUnique({
          where: {
            userId_communityId: {
              userId: viewerId,
              communityId: comment.post.community.id,
            },
          },
          select: { id: true },
        });
        if (!membership) return null;
      }
      if (!await this.canViewNestedProfile(
        viewerId,
        comment.post.author.id,
        comment.post.author.profile?.visibility,
      )) return null;
      return comment;
    }));
    return visible.filter((comment): comment is typeof comments[number] => comment !== null);
  }
}
