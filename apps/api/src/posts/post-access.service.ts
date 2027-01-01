import { Injectable, NotFoundException } from '@nestjs/common';
import { Prisma, ProfileVisibility } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { toPublicProfile } from '../users/dto/public-profile.dto';

export type AuthorizedPost = {
  id: string;
  title: string;
  content: string;
  authorId: string;
  communityId: string | null;
  published: boolean;
  createdAt: Date;
  updatedAt: Date;
  author: {
    id: string;
    status: string;
    profile: {
      username: string;
      displayName: string;
      bio: string | null;
      avatarUrl: string | null;
      bannerUrl: string | null;
      visibility: ProfileVisibility;
    } | null;
  };
  community: {
    id: string;
    name: string;
    slug: string;
    visibility: 'PUBLIC' | 'PRIVATE';
    members?: { userId: string; role: string }[];
  } | null;
};

export type PostResponse = {
  id: string;
  title: string;
  content: string;
  authorId?: string;
  communityId: string | null;
  published: boolean;
  createdAt: Date;
  updatedAt: Date;
  author:
    | { id: string; profile: ReturnType<typeof toPublicProfile> }
    | { displayName: 'Community member' };
  community: { id: string; name: string; slug: string } | null;
};

@Injectable()
export class PostAccessService {
  constructor(private readonly prisma: PrismaService) {}

  async getAuthorizedPost(postId: string, viewerId?: string) {
    const post = await this.prisma.post.findUnique({
      where: { id: postId },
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
            members: {
              where: { userId: viewerId ?? '__anonymous__' },
              select: { userId: true, role: true },
              take: 1,
            },
          },
        },
      },
    });

    if (!post) {
      throw new NotFoundException('Post not found');
    }

    if (!post.published) {
      if (post.authorId !== viewerId) {
        throw new NotFoundException('Post not found');
      }
      return post;
    }

    const authorVisibility = post.author.profile?.visibility;
    const isOwner = post.authorId === viewerId;
    const mutualConnection = viewerId
      && !isOwner
      && post.author.status === 'ACTIVE'
      && authorVisibility === 'CONNECTIONS'
      ? await this.prisma.follow.findFirst({
          where: {
            followerId: viewerId,
            followingId: post.authorId,
            following: { following: { some: { followingId: viewerId } } },
          },
          select: { id: true },
        })
      : null;
    const authorVisible = post.author.status === 'ACTIVE' && (
      authorVisibility === 'PUBLIC'
      || isOwner
      || Boolean(mutualConnection)
    );
    if (!authorVisible) {
      throw new NotFoundException('Post not found');
    }

    if (
      post.community?.visibility === 'PRIVATE'
      && !post.community.members[0]
    ) {
      throw new NotFoundException('Post not found');
    }

    return post;
  }

  serializePostResponse(post: AuthorizedPost, viewerId?: string): PostResponse {
    const visibility = post.author.profile?.visibility;
    const canIdentifyAuthor = visibility === 'PUBLIC'
      || (
        post.community?.visibility !== 'PRIVATE'
        && (post.authorId === viewerId || (visibility === 'CONNECTIONS' && Boolean(viewerId)))
      );
    return post.published
      ? {
          id: post.id,
          title: post.title,
          content: post.content,
          ...(canIdentifyAuthor ? { authorId: post.authorId } : {}),
          communityId: post.communityId,
          published: post.published,
          createdAt: post.createdAt,
          updatedAt: post.updatedAt,
          author: canIdentifyAuthor
            ? {
                id: post.author.id,
                profile: toPublicProfile(post.author.profile),
              }
            : { displayName: 'Community member' },
          community: post.community
            ? {
                id: post.community.id,
                name: post.community.name,
                slug: post.community.slug,
              }
            : null,
        }
      : {
          id: post.id,
          title: post.title,
          content: post.content,
          authorId: post.authorId,
          communityId: post.communityId,
          published: post.published,
          createdAt: post.createdAt,
          updatedAt: post.updatedAt,
          author: {
            id: post.author.id,
            profile: toPublicProfile(post.author.profile),
          },
          community: post.community
            ? {
                id: post.community.id,
                name: post.community.name,
                slug: post.community.slug,
              }
            : null,
        };
  }

  isPublicPost(post: {
    published: boolean;
    author?: { profile?: { visibility?: ProfileVisibility } | null };
    community?: { visibility?: 'PUBLIC' | 'PRIVATE' } | null;
  }) {
    return post.published
      && post.author?.profile?.visibility === 'PUBLIC'
      && (!post.community || post.community.visibility === 'PUBLIC');
  }

  publicOrOwnerAuthorConditions(viewerId?: string): Prisma.PostWhereInput[] {
    const conditions: Prisma.PostWhereInput[] = [
      {
        author: {
          is: {
            status: 'ACTIVE',
            profile: { is: { visibility: 'PUBLIC' } },
          },
        },
      },
    ];
    if (viewerId) {
      conditions.push({ authorId: viewerId });
      conditions.push({
        author: {
          is: {
            status: 'ACTIVE',
            profile: {
              is: {
                visibility: 'CONNECTIONS',
                user: {
                  followers: { some: { followerId: viewerId } },
                  following: { some: { followingId: viewerId } },
                },
              },
            },
          },
        },
      });
    }
    return conditions;
  }
}
