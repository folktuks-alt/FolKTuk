import { randomUUID } from 'node:crypto';
import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { afterAll, beforeAll, describe, expect, it } from '@jest/globals';
import databaseTestGuard from '../../test/database-test-guard.cjs';
import { getRuntimeDatabaseUrl } from '../prisma/database-config';
import { PrismaService } from '../prisma/prisma.service';
import { UpdateProfileDto } from './dto/update-profile.dto';
import { IdentityService } from './identity.service';
import { UsersService } from '../users/users.service';
import { SearchService } from '../search/search.service';
import { PostAccessService } from '../posts/post-access.service';
import { CommentsService } from '../comments/comments.service';
import { ReactionsService } from '../reactions/reactions.service';
import { NotificationsService } from '../notifications/notifications.service';

const DATABASE_TEST_TIMEOUT_MS = 30_000;
const { verifyTestDatabaseTarget } = databaseTestGuard as {
  verifyTestDatabaseTarget: (configuration: NodeJS.ProcessEnv) => Promise<void>;
};

let prisma: PrismaService | undefined;
let usersService: UsersService;
let identityService: IdentityService;
let searchService: SearchService;
let commentsService: CommentsService;
let reactionsService: ReactionsService;
let notificationsService: NotificationsService;

const fixtureUserIds: string[] = [];
const fixtureCommunityIds: string[] = [];
const fixturePostIds: string[] = [];
const fixtureCommentIds: string[] = [];
const fixtureFollowIds: string[] = [];
const fixtureCommunityMemberIds: string[] = [];
const fixtureNotificationIds: string[] = [];

async function createFixtureUser(label: string) {
  if (!prisma) throw new Error('Integration database is not initialized.');
  const suffix = randomUUID();
  const user = await prisma.user.create({
    data: {
      email: `${label}-${suffix}@example.test`,
      emailVerifiedAt: new Date(),
      status: 'ACTIVE',
      profile: {
        create: {
          username: `f@${label}_${suffix.slice(0, 8)}`,
          displayName: `${label} ${suffix.slice(0, 8)}`,
          legalName: `Legal ${label}`,
          interests: [],
          visibility: 'PUBLIC',
        },
      },
    },
    select: { id: true, email: true },
  });
  fixtureUserIds.push(user.id);
  return user;
}

describe('profile and privacy database integration', () => {
  beforeAll(async () => {
    await verifyTestDatabaseTarget(process.env);
    getRuntimeDatabaseUrl();
    prisma = new PrismaService();
    await prisma.$connect();

    const interestsColumn = await prisma.$queryRaw<Array<{ exists: boolean }>>`
      SELECT EXISTS (
        SELECT 1
        FROM information_schema.columns
        WHERE table_schema = 'public'
          AND table_name = 'Profile'
          AND column_name = 'interests'
      ) AS exists
    `;
    if (!interestsColumn[0]?.exists) {
      throw new Error(
        'The profile interests migration must be applied to the Neon Test branch before this integration suite runs.',
      );
    }

    notificationsService = new NotificationsService(prisma);
    identityService = new IdentityService(
      prisma,
      {} as never,
      {} as never,
      {} as never,
      {} as never,
      {} as never,
      {} as never,
    );
    const postsGateway = {
      emitPostCreated: () => undefined,
      emitPostLiked: () => undefined,
      emitPostCommented: () => undefined,
      emitNotification: async () => undefined,
    };
    usersService = new UsersService(
      prisma,
      postsGateway as never,
      notificationsService,
      identityService,
      {} as never,
    );
    searchService = new SearchService(prisma, new PostAccessService(prisma));
    commentsService = new CommentsService(prisma, postsGateway as never, notificationsService);
    reactionsService = new ReactionsService(prisma, postsGateway as never, notificationsService);
  }, DATABASE_TEST_TIMEOUT_MS);

  afterAll(async () => {
    if (!prisma) return;
    if (fixtureCommentIds.length > 0) {
      await prisma.commentLike.deleteMany({
        where: { commentId: { in: fixtureCommentIds } },
      });
    }
    if (fixturePostIds.length > 0) {
      await prisma.postLike.deleteMany({
        where: { postId: { in: fixturePostIds } },
      });
      await prisma.postReaction.deleteMany({
        where: { postId: { in: fixturePostIds } },
      });
      await prisma.comment.deleteMany({
        where: { postId: { in: fixturePostIds } },
      });
      await prisma.post.deleteMany({
        where: { id: { in: fixturePostIds } },
      });
    } else if (fixtureCommentIds.length > 0) {
      await prisma.comment.deleteMany({
        where: { id: { in: fixtureCommentIds } },
      });
    }
    if (fixtureFollowIds.length > 0) {
      await prisma.follow.deleteMany({
        where: { id: { in: fixtureFollowIds } },
      });
    }
    if (fixtureCommunityMemberIds.length > 0) {
      await prisma.communityMember.deleteMany({
        where: { id: { in: fixtureCommunityMemberIds } },
      });
    }
    if (fixtureNotificationIds.length > 0) {
      await prisma.notification.deleteMany({
        where: { id: { in: fixtureNotificationIds } },
      });
    }
    if (fixtureUserIds.length > 0) {
      await prisma.authAuditEvent.deleteMany({
        where: { userId: { in: fixtureUserIds } },
      });
      await prisma.notification.deleteMany({
        where: {
          OR: [
            { recipientId: { in: fixtureUserIds } },
            { actorId: { in: fixtureUserIds } },
          ],
        },
      });
    }
    if (fixtureCommunityIds.length > 0) {
      await prisma.community.deleteMany({
        where: { id: { in: fixtureCommunityIds } },
      });
    }
    if (fixtureUserIds.length > 0) {
      await prisma.user.deleteMany({
        where: { id: { in: fixtureUserIds } },
      });
    }
    await prisma.$disconnect();
  });

  it('persists interests, deduplicates values and enforces DTO validation', async () => {
    const owner = await createFixtureUser('interests');
    const dto = plainToInstance(UpdateProfileDto, {
      legalName: 'Legal Interests',
      interests: [' Music ', 'Photography', 'Music', 'Reading'],
      visibility: 'PUBLIC',
    });

    expect(dto.interests).toEqual(['Music', 'Photography', 'Reading']);
    await expect(validate(dto)).resolves.toEqual([]);

    await identityService.updateProfile(owner.id, dto);

    const profile = await prisma!.profile.findUnique({
      where: { userId: owner.id },
      select: { interests: true, visibility: true },
    });
    expect(profile).toEqual({
      interests: ['Music', 'Photography', 'Reading'],
      visibility: 'PUBLIC',
    });

    await identityService.updateProfile(owner.id, plainToInstance(UpdateProfileDto, {
      legalName: 'Legal Interests',
      interests: ['Reading'],
      visibility: 'PRIVATE',
    }));
    await expect(prisma!.profile.findUnique({
      where: { userId: owner.id },
      select: { interests: true, visibility: true },
    })).resolves.toEqual({
      interests: ['Reading'],
      visibility: 'PRIVATE',
    });
    await identityService.updateProfile(owner.id, plainToInstance(UpdateProfileDto, {
      legalName: 'Legal Interests',
      interests: [],
      visibility: 'PRIVATE',
    }));
    await expect(prisma!.profile.findUnique({
      where: { userId: owner.id },
      select: { interests: true, visibility: true },
    })).resolves.toEqual({
      interests: [],
      visibility: 'PRIVATE',
    });

    const invalid = plainToInstance(UpdateProfileDto, {
      legalName: 'Legal Interests',
      interests: [''],
      visibility: 'INVALID',
    });
    const errors = await validate(invalid);
    expect(errors.map((error) => error.property)).toEqual(
      expect.arrayContaining(['interests', 'visibility']),
    );
  }, DATABASE_TEST_TIMEOUT_MS);

  it('enforces PUBLIC, CONNECTIONS and PRIVATE profile transitions', async () => {
    const owner = await createFixtureUser('visibility');
    const viewer = await createFixtureUser('viewer');
    const mutual = await createFixtureUser('mutual');

    const followViewerOwner = await prisma!.follow.create({
      data: { followerId: viewer.id, followingId: owner.id },
    });
    fixtureFollowIds.push(followViewerOwner.id);
    const followOwnerViewer = await prisma!.follow.create({
      data: { followerId: owner.id, followingId: viewer.id },
    });
    fixtureFollowIds.push(followOwnerViewer.id);

    await identityService.updateProfile(owner.id, {
      legalName: 'Legal Visibility',
      visibility: 'CONNECTIONS',
    });
    await expect(usersService.getPublicProfile(owner.id, { page: 1, limit: 10 }, viewer.id))
      .resolves.toMatchObject({ id: owner.id });
    await expect(usersService.getPublicProfile(owner.id, { page: 1, limit: 10 }, mutual.id))
      .rejects.toThrow();

    await identityService.updateProfile(owner.id, {
      legalName: 'Legal Visibility',
      visibility: 'PRIVATE',
    });
    await expect(usersService.getPublicProfile(owner.id, { page: 1, limit: 10 }, viewer.id))
      .rejects.toThrow();

    await identityService.updateProfile(owner.id, {
      legalName: 'Legal Visibility',
      visibility: 'PUBLIC',
    });
    await expect(usersService.getPublicProfile(owner.id, { page: 1, limit: 10 }, mutual.id))
      .resolves.toMatchObject({ id: owner.id });
    const publicProfile = await usersService.getPublicProfile(
      owner.id,
      { page: 1, limit: 10 },
      mutual.id,
    );
    expect(publicProfile).not.toHaveProperty('email');
    expect(publicProfile.profile).not.toHaveProperty('visibility');
    expect(publicProfile.profile).not.toHaveProperty('legalName');
  }, DATABASE_TEST_TIMEOUT_MS);

  it('uses profile visibility for profile search and excludes protected fields', async () => {
    const owner = await createFixtureUser('search');
    const outsider = await createFixtureUser('search-outsider');

    await identityService.updateProfile(owner.id, {
      legalName: 'Private Search Legal Name',
      visibility: 'PRIVATE',
    });

    const ownerProfile = await prisma!.profile.findUnique({
      where: { userId: owner.id },
      select: { username: true, displayName: true },
    });
    const publicSearch = await searchService.search(ownerProfile!.displayName, 'all', outsider.id);
    expect(publicSearch.users).toEqual([]);

    await identityService.updateProfile(owner.id, {
      legalName: 'Private Search Legal Name',
      visibility: 'PUBLIC',
    });
    const visibleSearch = await searchService.search(ownerProfile!.displayName, 'all', outsider.id);
    expect(visibleSearch.users.map((user) => user.id)).toContain(owner.id);
  }, DATABASE_TEST_TIMEOUT_MS);

  it('distinguishes one-way follows from mutual connections', async () => {
    const owner = await createFixtureUser('follow');
    const oneWay = await createFixtureUser('one-way');
    const mutual = await createFixtureUser('follow-mutual');

    const oneWayFollow = await prisma!.follow.create({
      data: { followerId: oneWay.id, followingId: owner.id },
    });
    fixtureFollowIds.push(oneWayFollow.id);
    await identityService.updateProfile(owner.id, {
      legalName: 'Legal Follow',
      visibility: 'CONNECTIONS',
    });
    await expect(usersService.getPublicProfile(owner.id, { page: 1, limit: 10 }, oneWay.id))
      .rejects.toThrow();

    const mutualIncoming = await prisma!.follow.create({
      data: { followerId: mutual.id, followingId: owner.id },
    });
    fixtureFollowIds.push(mutualIncoming.id);
    const mutualOutgoing = await prisma!.follow.create({
      data: { followerId: owner.id, followingId: mutual.id },
    });
    fixtureFollowIds.push(mutualOutgoing.id);
    await expect(usersService.getPublicProfile(owner.id, { page: 1, limit: 10 }, mutual.id))
      .resolves.toMatchObject({ id: owner.id });
  }, DATABASE_TEST_TIMEOUT_MS);

  it('filters private-community profile activity and comments', async () => {
    const owner = await createFixtureUser('activity');
    const member = await createFixtureUser('activity-member');
    const outsider = await createFixtureUser('activity-outsider');

    const privateCommunity = await prisma!.community.create({
      data: {
        name: `Activity Community ${randomUUID()}`,
        slug: `activity-${randomUUID()}`,
        visibility: 'PRIVATE',
        creatorId: owner.id,
      },
    });
    fixtureCommunityIds.push(privateCommunity.id);
    const communityMember = await prisma!.communityMember.create({
      data: { userId: member.id, communityId: privateCommunity.id, role: 'MEMBER' },
    });
    fixtureCommunityMemberIds.push(communityMember.id);

    const privatePost = await prisma!.post.create({
      data: {
        title: `private-${randomUUID()}`,
        content: 'private community fixture',
        authorId: owner.id,
        communityId: privateCommunity.id,
        published: true,
      },
    });
    fixturePostIds.push(privatePost.id);
    const fixtureComment = await prisma!.comment.create({
      data: { content: 'fixture comment', postId: privatePost.id, authorId: owner.id },
    });
    fixtureCommentIds.push(fixtureComment.id);
    fixtureCommentIds.push(fixtureComment.id);

    const memberActivity = await usersService.getPublicProfile(
      owner.id,
      { page: 1, limit: 20 },
      member.id,
    );
    expect(memberActivity.posts.data.map((post) => post.id)).toContain(privatePost.id);

    const outsiderActivity = await usersService.getPublicProfile(
      owner.id,
      { page: 1, limit: 20 },
      outsider.id,
    );
    expect(outsiderActivity.posts.data.map((post) => post.id)).not.toContain(privatePost.id);
    await expect(commentsService.findByPost(privatePost.id, member.id)).resolves.toEqual(
      expect.arrayContaining([
        expect.objectContaining({ id: fixtureComment.id }),
      ]),
    );
    await expect(commentsService.findByPost(privatePost.id, outsider.id)).rejects.toThrow();

    await expect(commentsService.create(privatePost.id, outsider.id, { content: 'blocked' }))
      .rejects.toThrow();
    const memberComment = await commentsService.create(
      privatePost.id,
      member.id,
      { content: 'authorized member comment' },
    );
    fixtureCommentIds.push(memberComment.id);
  }, DATABASE_TEST_TIMEOUT_MS);

  it('filters nested follower profiles, notification actors and public account fields', async () => {
    const owner = await createFixtureUser('nested');
    const oneWay = await createFixtureUser('nested-one-way');
    const mutual = await createFixtureUser('nested-mutual');

    await identityService.updateProfile(owner.id, {
      legalName: 'Private Nested Legal Name',
      visibility: 'CONNECTIONS',
    });
    await identityService.updateProfile(oneWay.id, {
      legalName: 'Private Nested One Way',
      visibility: 'PRIVATE',
    });
    await identityService.updateProfile(mutual.id, {
      legalName: 'Connections Nested Mutual',
      visibility: 'CONNECTIONS',
    });
    const nestedOneWayFollow = await prisma!.follow.create({
      data: { followerId: oneWay.id, followingId: owner.id },
    });
    fixtureFollowIds.push(nestedOneWayFollow.id);
    const nestedMutualIncoming = await prisma!.follow.create({
      data: { followerId: mutual.id, followingId: owner.id },
    });
    fixtureFollowIds.push(nestedMutualIncoming.id);
    const nestedMutualOutgoing = await prisma!.follow.create({
      data: { followerId: owner.id, followingId: mutual.id },
    });
    fixtureFollowIds.push(nestedMutualOutgoing.id);

    const followers = await usersService.getFollowers(owner.id, mutual.id);
    expect(followers.map((item) => item.follower.id)).toContain(mutual.id);
    expect(followers.map((item) => item.follower.id)).not.toContain(oneWay.id);
    const following = await usersService.getFollowing(owner.id, mutual.id);
    expect(following.map((item) => item.following.id)).toContain(mutual.id);

    const visibleNotification = await prisma!.notification.create({
      data: {
        recipientId: mutual.id,
        actorId: owner.id,
        type: 'FOLLOW',
        targetId: owner.id,
      },
    });
    fixtureNotificationIds.push(visibleNotification.id);
    const notifications = await notificationsService.findForUser(mutual.id);
    expect(notifications.data).toHaveLength(1);
    expect(notifications.data[0].actor.profile).not.toBeNull();

    await identityService.updateProfile(owner.id, {
      legalName: 'Private Nested Legal Name',
      visibility: 'PRIVATE',
    });
    await prisma!.notification.deleteMany({
      where: { recipientId: mutual.id },
    });
    const privateNotification = await prisma!.notification.create({
      data: {
        recipientId: mutual.id,
        actorId: owner.id,
        type: 'COMMENT',
        targetId: randomUUID(),
      },
    });
    fixtureNotificationIds.push(privateNotification.id);
    const privateNotifications = await notificationsService.findForUser(mutual.id);
    expect(privateNotifications.data.every((item) =>
      item.actor.profile === null,
    )).toBe(true);

    const publicProfile = await usersService.getPublicProfile(
      owner.id,
      { page: 1, limit: 10 },
      oneWay.id,
    ).catch(() => null);
    expect(publicProfile).toBeNull();
  }, DATABASE_TEST_TIMEOUT_MS);

  it('applies post access rules across reaction operations', async () => {
    const owner = await createFixtureUser('reactions');
    const outsider = await createFixtureUser('reaction-outsider');
    const mutual = await createFixtureUser('reaction-mutual');

    await identityService.updateProfile(owner.id, {
      legalName: 'Legal Reaction',
      visibility: 'CONNECTIONS',
    });
    const reactionMutualIncoming = await prisma!.follow.create({
      data: { followerId: mutual.id, followingId: owner.id },
    });
    fixtureFollowIds.push(reactionMutualIncoming.id);
    const reactionMutualOutgoing = await prisma!.follow.create({
      data: { followerId: owner.id, followingId: mutual.id },
    });
    fixtureFollowIds.push(reactionMutualOutgoing.id);

    const post = await prisma!.post.create({
      data: {
        title: `reaction-${randomUUID()}`,
        content: 'reaction fixture',
        authorId: owner.id,
        published: true,
      },
    });
    fixturePostIds.push(post.id);
    const comment = await prisma!.comment.create({
      data: {
        content: `comment-${randomUUID()}`,
        postId: post.id,
        authorId: owner.id,
      },
    });
    fixtureCommentIds.push(comment.id);

    await expect(reactionsService.likePost(outsider.id, post.id)).rejects.toThrow();
    await expect(reactionsService.unlikePost(outsider.id, post.id)).rejects.toThrow();
    await expect(reactionsService.unlikePost(mutual.id, post.id)).resolves.toBeUndefined();
    await expect(reactionsService.dislikePost(outsider.id, post.id)).rejects.toThrow();
    await expect(reactionsService.undislikePost(outsider.id, post.id)).rejects.toThrow();

    await expect(reactionsService.likePost(mutual.id, post.id)).resolves.toBeDefined();
    await expect(reactionsService.dislikePost(mutual.id, post.id)).resolves.toBeDefined();
    await expect(reactionsService.undislikePost(mutual.id, post.id)).resolves.toBeUndefined();
    await expect(reactionsService.likeComment(mutual.id, comment.id)).resolves.toBeDefined();
    await expect(reactionsService.unlikeComment(mutual.id, comment.id)).resolves.toBeUndefined();
    await expect(reactionsService.likeComment(outsider.id, comment.id)).rejects.toThrow();
    await expect(reactionsService.unlikeComment(outsider.id, comment.id)).rejects.toThrow();
  }, DATABASE_TEST_TIMEOUT_MS);
});
