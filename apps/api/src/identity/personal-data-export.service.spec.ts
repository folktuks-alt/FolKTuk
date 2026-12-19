import { describe, expect, it, jest } from '@jest/globals';
import { GoneException, NotFoundException, ServiceUnavailableException } from '@nestjs/common';
import { strFromU8, unzipSync } from 'fflate';
import { PersonalDataExportService } from './personal-data-export.service';

type ExportRow = Record<string, unknown>;
type ExportRequestFixture = {
  id: string;
  status: string;
  expiresAt: Date;
  createdAt?: Date;
};

function createService() {
  const prisma = {
    user: {
      findUnique: jest.fn<(...args: unknown[]) => Promise<ExportRow | null>>(),
    },
    personalDataExport: {
      create: jest.fn<(...args: unknown[]) => Promise<ExportRequestFixture>>(),
      findMany: jest.fn<(...args: unknown[]) => Promise<ExportRequestFixture[]>>(),
      findFirst: jest.fn<(...args: unknown[]) => Promise<ExportRequestFixture | null>>(),
      updateMany: jest.fn<(...args: unknown[]) => Promise<{ count: number }>>(),
    },
    authAuditEvent: { create: jest.fn<(...args: unknown[]) => Promise<unknown>>() },
    post: { findMany: jest.fn<(...args: unknown[]) => Promise<ExportRow[]>>() },
    comment: { findMany: jest.fn<(...args: unknown[]) => Promise<ExportRow[]>>() },
    postLike: { findMany: jest.fn<(...args: unknown[]) => Promise<ExportRow[]>>() },
    postReaction: { findMany: jest.fn<(...args: unknown[]) => Promise<ExportRow[]>>() },
    commentLike: { findMany: jest.fn<(...args: unknown[]) => Promise<ExportRow[]>>() },
    communityMember: { findMany: jest.fn<(...args: unknown[]) => Promise<ExportRow[]>>() },
    community: { findMany: jest.fn<(...args: unknown[]) => Promise<ExportRow[]>>() },
    notification: { findMany: jest.fn<(...args: unknown[]) => Promise<ExportRow[]>>() },
  };
  return {
    prisma,
    service: new PersonalDataExportService(prisma as never),
  };
}

function mockArchiveCollections(prisma: ReturnType<typeof createService>['prisma']) {
  prisma.user.findUnique.mockResolvedValue({
    id: 'user-1',
    status: 'ACTIVE',
    email: 'owner@example.test',
    emailVerifiedAt: new Date(),
    dateOfBirth: new Date('1990-01-01'),
    createdAt: new Date(),
    updatedAt: new Date(),
    profile: {
      username: 'f@owner',
      displayName: 'Owner',
      bio: 'Owner bio',
      interests: ['Music'],
      visibility: 'PUBLIC',
      passwordHash: 'must-not-be-exported',
    },
  });
  prisma.post.findMany.mockResolvedValue([{
    id: 'post-1',
    title: 'Post',
    content: 'Content',
    authorId: 'user-1',
    passwordHash: 'must-not-be-exported',
  }]);
  prisma.comment.findMany.mockResolvedValue([{
    id: 'comment-1',
    postId: 'post-1',
    content: 'Comment',
    authorId: 'user-1',
    securityToken: 'must-not-be-exported',
  }]);
  prisma.postLike.findMany.mockResolvedValue([{
    postId: 'post-1',
    userId: 'user-1',
    createdAt: new Date(),
  }]);
  prisma.postReaction.findMany.mockResolvedValue([{
    postId: 'post-1',
    type: 'LIKE',
    userId: 'other-user',
  }]);
  prisma.commentLike.findMany.mockResolvedValue([{
    commentId: 'comment-1',
    userId: 'user-1',
    createdAt: new Date(),
  }]);
  prisma.communityMember.findMany.mockResolvedValue([{
    role: 'MEMBER',
    createdAt: new Date(),
    userId: 'user-1',
    community: {
      id: 'community-1',
      name: 'Community',
      slug: 'community',
      description: 'Community description',
      topics: ['Folk'],
      visibility: 'PUBLIC',
      creatorId: 'community-owner',
      bannerUrl: 'must-not-be-exported',
    },
  }]);
  prisma.community.findMany.mockResolvedValue([{
    id: 'community-1',
    name: 'Community',
    slug: 'community',
    description: 'Community description',
    topics: ['Folk'],
    rules: ['Be kind'],
    visibility: 'PUBLIC',
    creatorId: 'user-1',
    bannerUrl: 'must-not-be-exported',
  }]);
  prisma.notification.findMany.mockResolvedValue([
    {
      id: 'notice-1',
      recipientId: 'user-1',
      actorId: 'user-2',
      actor: { id: 'user-2', email: 'other@example.test' },
      type: 'FOLLOW',
      targetId: 'user-2',
      read: false,
      createdAt: new Date(),
      ciphertext: 'must-not-be-exported',
    },
  ]);
}

describe('PersonalDataExportService', () => {
  it('creates an authorized ZIP with account-owned data and protected exclusions', async () => {
    const { prisma, service } = createService();
    mockArchiveCollections(prisma);
    prisma.personalDataExport.create.mockResolvedValue({
      id: 'export-1',
      status: 'PENDING',
      expiresAt: new Date(Date.now() + 24 * 60 * 60 * 1000),
      createdAt: new Date(),
    });
    prisma.personalDataExport.findFirst.mockResolvedValue({
      id: 'export-1',
      status: 'READY',
      expiresAt: new Date(Date.now() + 24 * 60 * 60 * 1000),
    });

    const result = await service.requestExport('user-1');

    expect(result.status).toBe('READY');
    expect(prisma.personalDataExport.create).toHaveBeenCalledWith(expect.objectContaining({
      data: expect.objectContaining({ userId: 'user-1', status: 'PENDING' }),
    }));

    const archive = await service.getDownload('user-1', 'export-1');
    const files = unzipSync(archive);
    const account = JSON.parse(strFromU8(files['account.json']));
    const profile = JSON.parse(strFromU8(files['profile.json']));
    const posts = JSON.parse(strFromU8(files['posts.json']));
    const comments = JSON.parse(strFromU8(files['comments.json']));
    const reactions = JSON.parse(strFromU8(files['reactions.json']));
    const communities = JSON.parse(strFromU8(files['communities.json']));
    const notifications = JSON.parse(strFromU8(files['notifications.json']));
    const manifest = strFromU8(files['README.txt']);

    expect(account).toEqual(expect.objectContaining({
      id: 'user-1',
      email: 'owner@example.test',
    }));
    expect(account).not.toHaveProperty('passwordHash');
    expect(profile).not.toHaveProperty('passwordHash');
    expect(posts[0]).not.toHaveProperty('authorId');
    expect(posts[0]).not.toHaveProperty('passwordHash');
    expect(comments[0]).not.toHaveProperty('authorId');
    expect(comments[0]).not.toHaveProperty('securityToken');
    expect(reactions.postLikes[0]).not.toHaveProperty('userId');
    expect(reactions.postReactions[0]).not.toHaveProperty('userId');
    expect(reactions.commentLikes[0]).not.toHaveProperty('userId');
    expect(communities.memberships[0]).not.toHaveProperty('userId');
    expect(communities.memberships[0].community).not.toHaveProperty('creatorId');
    expect(communities.memberships[0].community).not.toHaveProperty('bannerUrl');
    expect(communities.created[0]).not.toHaveProperty('creatorId');
    expect(communities.created[0]).not.toHaveProperty('bannerUrl');
    expect(notifications[0]).not.toHaveProperty('recipientId');
    expect(notifications[0]).not.toHaveProperty('actorId');
    expect(notifications[0]).not.toHaveProperty('actor');
    expect(notifications[0]).not.toHaveProperty('targetId');
    expect(notifications[0]).not.toHaveProperty('ciphertext');
    expect(manifest).toContain('Password hashes and credential material');
    expect(manifest).toContain('Refresh/access/recovery/verification tokens');
    expect(manifest).toContain('MFA secrets and backup codes');
    expect(manifest).toContain('Authentication, security, recovery and verification audit records');
    expect(manifest).toContain('Other users protected profile/contact information');
    expect(manifest).toContain('notification actor identity and target/security-sensitive relations are omitted');
    expect(files['account.json']).toBeDefined();
    expect(files['profile.json']).toBeDefined();
    expect(files['posts.json']).toBeDefined();
    expect(files['comments.json']).toBeDefined();
    expect(files['reactions.json']).toBeDefined();
    expect(files['communities.json']).toBeDefined();
    expect(files['notifications.json']).toBeDefined();
    expect(files['README.txt']).toBeDefined();
    expect(manifest).toContain('- Account identity/profile');
    expect(manifest).toContain('- Posts');
    expect(manifest).toContain('- Comments');
    expect(manifest).toContain('- Reactions');
    expect(manifest).toContain('- Communities');
    expect(manifest).toContain('- Notifications');
  });

  it('denies cross-account download by owner-scoping the export lookup', async () => {
    const { prisma, service } = createService();
    prisma.personalDataExport.findFirst.mockResolvedValue(null);

    await expect(service.getDownload('user-2', 'export-1'))
      .rejects.toBeInstanceOf(NotFoundException);
  });

  it('rejects expired exports', async () => {
    const { prisma, service } = createService();
    prisma.personalDataExport.findFirst.mockResolvedValue({
      id: 'export-1',
      status: 'READY',
      expiresAt: new Date(Date.now() - 1000),
    });

    await expect(service.getDownload('user-1', 'export-1'))
      .rejects.toBeInstanceOf(GoneException);
  });

  it('rejects deleted-account exports', async () => {
    const { prisma, service } = createService();
    prisma.user.findUnique.mockResolvedValue({ id: 'user-1', status: 'DELETED' });

    await expect(service.requestExport('user-1'))
      .rejects.toBeInstanceOf(NotFoundException);
  });

  it('rejects exports for every non-active account status', async () => {
    const { prisma, service } = createService();

    for (const status of ['PENDING_VERIFICATION', 'DEACTIVATED', 'PENDING_DELETION']) {
      prisma.user.findUnique.mockResolvedValueOnce({ id: 'user-1', status });
      await expect(service.requestExport('user-1'))
        .rejects.toBeInstanceOf(NotFoundException);
    }
    expect(prisma.personalDataExport.create).not.toHaveBeenCalled();
  });

  it('records processing failure and returns a privacy-safe unavailable error', async () => {
    const { prisma, service } = createService();
    mockArchiveCollections(prisma);
    prisma.personalDataExport.create.mockResolvedValue({
      id: 'export-1',
      status: 'PENDING',
      expiresAt: new Date(Date.now() + 24 * 60 * 60 * 1000),
      createdAt: new Date(),
    });
    prisma.post.findMany.mockRejectedValue(new Error('database details'));

    await expect(service.requestExport('user-1'))
      .rejects.toBeInstanceOf(ServiceUnavailableException);
    expect(prisma.personalDataExport.updateMany).toHaveBeenCalledWith(expect.objectContaining({
      data: expect.objectContaining({ status: 'FAILED', failureReason: 'processing_failed' }),
    }));
  });
});
