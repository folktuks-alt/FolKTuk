import { Injectable } from '@nestjs/common';
import type { Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { PostAccessService } from '../posts/post-access.service';

type SearchType = 'all' | 'posts' | 'communities' | 'tags';

@Injectable()
export class SearchService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly postAccess: PostAccessService,
  ) {}

  async search(query: string, type: SearchType, viewerId?: string) {
    const q = query.trim();
    if (!q) return { query: q, type, posts: [], communities: [], users: [], tags: [] };

    const [posts, communities, users, tags] = await Promise.all([
      type === 'communities' || type === 'tags' ? [] : this.prisma.post.findMany({
        where: {
          published: true,
          AND: [
            { author: { status: 'ACTIVE' } },
            {
              OR: [
                { community: null },
                { community: { visibility: 'PUBLIC' } },
                ...(viewerId
                  ? [{ community: { members: { some: { userId: viewerId } } } }]
                  : []),
              ],
            },
            { OR: this.postAccess.publicOrOwnerAuthorConditions(viewerId) },
          ],
          OR: [
            { title: { contains: q, mode: 'insensitive' } },
            { content: { contains: q, mode: 'insensitive' } },
          ],
        } as Prisma.PostWhereInput,
        orderBy: { createdAt: 'desc' },
        take: 25,
        include: {
          author: {
            select: {
              id: true,
              status: true,
              profile: {
                select: {
                  username: true,
                  displayName: true,
                  visibility: true,
                  representationType: true,
                  organizationName: true,
                  bio: true,
                  avatarUrl: true,
                  bannerUrl: true,
                  interests: true,
                },
              },
            },
          },
          community: { select: { id: true, name: true, slug: true, visibility: true } },
          likes: { select: { id: true, userId: true } },
        },
      }),
      type === 'posts' || type === 'tags' ? [] : this.prisma.community.findMany({
        where: {
          visibility: 'PUBLIC',
          OR: [
            { name: { contains: q, mode: 'insensitive' } },
            { description: { contains: q, mode: 'insensitive' } },
            { topics: { has: q.toLowerCase() } },
          ],
        } as Prisma.CommunityWhereInput,
        orderBy: { createdAt: 'desc' },
        take: 25,
        select: {
          id: true,
          name: true,
          slug: true,
          description: true,
          bannerUrl: true,
          avatarUrl: true,
          createdAt: true,
        },
      }),
      type === 'posts' || type === 'communities' || type === 'tags' ? [] : this.prisma.user.findMany({
        where: {
          status: 'ACTIVE',
          profile: {
            OR: [
              { displayName: { contains: q, mode: 'insensitive' } },
              { organizationName: { contains: q, mode: 'insensitive' } },
              { username: { contains: q, mode: 'insensitive' } },
            ],
            AND: [{
              OR: [
                { visibility: 'PUBLIC' },
                ...(viewerId
                  ? [
                      { userId: viewerId },
                      {
                        visibility: 'CONNECTIONS',
                        user: {
                          followers: { some: { followerId: viewerId } },
                          following: { some: { followingId: viewerId } },
                        },
                      },
                    ]
                  : []),
              ],
            }],
          },
        } as Prisma.UserWhereInput,
        take: 10,
        select: {
          id: true,
          profile: {
            select: {
              username: true,
              displayName: true,
              representationType: true,
              organizationName: true,
              bio: true,
              avatarUrl: true,
              bannerUrl: true,
              interests: true,
            },
          },
        },
      }),
      this.extractTags(q),
    ]);

    const visiblePosts = posts.map((post) => {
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

    return { query: q, type, posts: visiblePosts, communities, users, tags };
  }

  async trendingTags() {
    const [posts, communities] = await Promise.all([
      this.prisma.post.findMany({
        where: {
          published: true,
          createdAt: { gte: new Date(Date.now() - 30 * 24 * 60 * 60 * 1000) },
          OR: [
            { communityId: null },
            { community: { visibility: 'PUBLIC' } },
          ],
          author: { status: 'ACTIVE', profile: { visibility: 'PUBLIC' } },
        },
        select: { title: true, content: true },
        take: 1000,
      }),
      this.prisma.community.findMany({
        where: { visibility: 'PUBLIC' },
        select: { topics: true },
        take: 500,
      }),
    ]);
    const counts = new Map<string, number>();
    for (const post of posts) {
      for (const tag of this.tagsFromText(`${post.title} ${post.content}`)) {
        counts.set(tag, (counts.get(tag) ?? 0) + 1);
      }
    }
    for (const community of communities) {
      for (const topic of community.topics) {
        const tag = this.normalizeTag(topic);
        if (tag) counts.set(tag, (counts.get(tag) ?? 0) + 1);
      }
    }
    return [...counts.entries()]
      .sort(([, first], [, second]) => second - first)
      .slice(0, 20)
      .map(([tag, count]) => ({ tag, count }));
  }

  private async extractTags(query: string) {
    const normalized = this.normalizeTag(query);
    if (!normalized) return [];
    const trending = await this.trendingTags();
    return trending.filter(({ tag }) => tag.includes(normalized));
  }

  private tagsFromText(text: string) {
    return [...new Set((text.match(/#[a-z0-9_]+/gi) ?? []).map((tag) => this.normalizeTag(tag)).filter(Boolean))];
  }

  private normalizeTag(value: string) {
    const tag = value.trim().toLowerCase().replace(/^#/, '').replace(/[^a-z0-9_]/g, '');
    return tag ? `#${tag}` : '';
  }
}
