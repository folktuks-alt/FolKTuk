import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Inject,
  Injectable,
  Logger,
  NotFoundException,
  ServiceUnavailableException,
} from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import type { Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { StepUpService } from '../identity/step-up.service';
import { InitiateMediaUploadDto } from './dto/initiate-media-upload.dto';
import { MediaCategory } from './media-category';
import { assertMediaTransition, MediaState } from './media-lifecycle';
import type {
  MediaImageProcessor,
  MediaMalwareScanner,
  MediaProcessingEvent,
  MediaProcessingEventSource,
  MediaStorageProvider,
  MediaValidationProvider,
} from './provider-contracts';
import {
  MEDIA_IMAGE_PROCESSOR,
  MEDIA_MALWARE_SCANNER,
  MEDIA_STORAGE_PROVIDER,
  MEDIA_VALIDATION_PROVIDER,
} from './provider-tokens';

type Actor = {
  userId: string;
  sessionId: string;
};

type MediaEventAcknowledgement = Pick<
  MediaProcessingEventSource,
  'acknowledge' | 'reject'
>;

const RECOVERABLE_MEDIA_FAILURES = [
  'PROCESSING_FAILED',
  'SCANNER_OR_PROCESSOR_UNAVAILABLE',
  'APPROVED_PROMOTION_FAILED',
] as const;

@Injectable()
export class MediaService {
  private readonly logger = new Logger(MediaService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly stepUpService: StepUpService,
    @Inject(MEDIA_STORAGE_PROVIDER)
    private readonly storage: MediaStorageProvider,
    @Inject(MEDIA_VALIDATION_PROVIDER)
    private readonly validation: MediaValidationProvider,
    @Inject(MEDIA_IMAGE_PROCESSOR)
    private readonly processor: MediaImageProcessor,
    @Inject(MEDIA_MALWARE_SCANNER)
    private readonly scanner: MediaMalwareScanner,
  ) {}

  async initiateUpload(
    actor: Actor,
    dto: InitiateMediaUploadDto,
    stepUpAssertion?: string,
  ) {
    if (dto.category === 'PROFILE_PICTURE' || dto.category === 'PROFILE_BANNER') {
      return this.initiateProfileUpload(actor, dto, stepUpAssertion);
    }
    if (dto.category === 'POST_IMAGE') {
      return this.initiatePostUpload(actor, dto);
    }
    if (dto.category === 'COMMUNITY_IMAGE') {
      return this.initiateCommunityUpload(actor, dto);
    }
    throw new BadRequestException('Invalid media category.');
  }

  private async initiateProfileUpload(
    actor: Actor,
    dto: InitiateMediaUploadDto,
    stepUpAssertion?: string,
  ) {
    if (dto.resourceId && dto.resourceId !== actor.userId) {
      throw new ForbiddenException('Only the profile owner may upload profile media.');
    }

    const profile = await this.prisma.profile.findUnique({
      where: { userId: actor.userId },
      select: { id: true, userId: true },
    });
    if (!profile) throw new NotFoundException('Profile not found.');

    const assetId = randomUUID();
    const objectKey = `quarantine/profile/${actor.userId}/${assetId}/${dto.category === 'PROFILE_PICTURE' ? 'avatar' : 'banner'}`;

    await this.validateReplacement(
      actor.userId,
      dto.replacementAssetId,
      dto.category,
      profile.id,
      'PROFILE',
    );

    const asset = await this.prisma.$transaction(async (transaction) => {
      await this.stepUpService.consumeInTransaction(
        transaction,
        stepUpAssertion,
        actor.userId,
        actor.sessionId,
        'profile.settings.access',
      );
      return transaction.mediaAsset.create({
        data: {
          id: assetId,
          category: dto.category as never,
          ownerId: actor.userId,
          profileId: profile.id,
          objectKey,
          declaredMimeType: dto.declaredMimeType,
          sizeBytes: dto.declaredSizeBytes,
          state: 'INITIATED' as never,
        },
      });
    });

    return this.startStoragePolicy(asset, dto, actor.userId);
  }

  private async initiatePostUpload(actor: Actor, dto: InitiateMediaUploadDto) {
    if (!dto.resourceId) throw new BadRequestException('Post resourceId is required.');
    const post = await this.prisma.post.findUnique({
      where: { id: dto.resourceId },
      select: { id: true, authorId: true },
    });
    if (!post) throw new NotFoundException('Post not found.');
    if (post.authorId !== actor.userId) {
      throw new ForbiddenException('Only the post owner may upload post media.');
    }
    await this.validateReplacement(
      actor.userId,
      dto.replacementAssetId,
      dto.category,
      dto.resourceId,
      'POST',
    );

    return this.createAssetAndStartStorage(actor.userId, dto, dto.resourceId, 'post');
  }

  private async initiateCommunityUpload(actor: Actor, dto: InitiateMediaUploadDto) {
    if (!dto.resourceId) throw new BadRequestException('Community resourceId is required.');
    const community = await this.prisma.community.findUnique({
      where: { id: dto.resourceId },
      select: {
        id: true,
        creatorId: true,
      },
    });
    if (!community) throw new NotFoundException('Community not found.');

    const membership = await this.prisma.communityMember.findUnique({
      where: {
        userId_communityId: {
          userId: actor.userId,
          communityId: community.id,
        },
      },
      select: { role: true },
    });
    if (community.creatorId !== actor.userId && membership?.role !== 'ADMIN') {
      throw new ForbiddenException('Only a community owner or admin may upload community media.');
    }
    await this.validateReplacement(
      actor.userId,
      dto.replacementAssetId,
      dto.category,
      dto.resourceId,
      'COMMUNITY',
    );

    return this.createAssetAndStartStorage(actor.userId, dto, dto.resourceId, 'community');
  }

  private async validateReplacement(
    ownerId: string,
    replacementAssetId: string | undefined,
    category: MediaCategory,
    resourceId: string,
    resourceKind: 'PROFILE' | 'POST' | 'COMMUNITY',
  ) {
    if (!replacementAssetId) return;
    const previous = await this.prisma.mediaAsset.findUnique({
      where: { id: replacementAssetId },
      select: {
        id: true,
        ownerId: true,
        category: true,
        state: true,
        profileId: true,
        postId: true,
        communityId: true,
      },
    });
    if (
      !previous ||
      previous.ownerId !== ownerId ||
      previous.category !== category ||
      previous.state !== 'APPROVED' ||
      (resourceKind === 'PROFILE' && previous.profileId !== resourceId) ||
      (resourceKind === 'POST' && previous.postId !== resourceId) ||
      (resourceKind === 'COMMUNITY' && previous.communityId !== resourceId)
    ) {
      throw new ForbiddenException('The replacement asset is not an approved owned asset.');
    }
  }

  private async createAssetAndStartStorage(
    ownerId: string,
    dto: InitiateMediaUploadDto,
    resourceId: string,
    resourceKind: 'post' | 'community',
  ) {
    const assetId = randomUUID();
    const objectKey = `quarantine/${resourceKind}/${resourceId}/${assetId}/attachment`;
    const data: Prisma.MediaAssetCreateInput = {
      id: assetId,
      category: dto.category as never,
      owner: { connect: { id: ownerId } },
      objectKey,
      declaredMimeType: dto.declaredMimeType,
      sizeBytes: dto.declaredSizeBytes,
      state: 'INITIATED' as never,
      ...(resourceKind === 'post'
        ? { post: { connect: { id: resourceId } } }
        : { community: { connect: { id: resourceId } } }),
    };
    const asset = await this.prisma.mediaAsset.create({ data });
    return this.startStoragePolicy(asset, dto, ownerId);
  }

  private async startStoragePolicy(
    asset: { id: string; ownerId: string; category: unknown; objectKey: string; declaredMimeType: string; sizeBytes: number | null },
    dto: InitiateMediaUploadDto,
    ownerId: string,
  ) {
    try {
      const policy = await this.storage.initiateUpload({
        assetId: asset.id,
        ownerId,
        category: String(asset.category),
        objectKey: asset.objectKey,
        declaredMimeType: dto.declaredMimeType,
        declaredSizeBytes: dto.declaredSizeBytes,
      });
      assertMediaTransition('INITIATED', 'UPLOAD_PENDING');
      const uploadExpiresAt = policy.expiresAt;
      await this.prisma.mediaAsset.update({
        where: { id: asset.id },
        data: {
          state: 'UPLOAD_PENDING' as never,
          uploadExpiresAt,
        },
      });
      if (dto.replacementAssetId) {
        await this.prisma.mediaAsset.update({
          where: { id: dto.replacementAssetId },
          data: { replacedById: asset.id },
        });
      }
      return {
        assetId: asset.id,
        state: 'UPLOAD_PENDING',
        uploadUrl: policy.uploadUrl,
        uploadFields: policy.uploadFields,
        uploadHeaders: policy.uploadHeaders,
        expiresAt: policy.expiresAt,
      };
    } catch (error) {
      await this.prisma.mediaAsset.update({
        where: { id: asset.id },
        data: {
          state: 'FAILED' as never,
          lastErrorCode: 'STORAGE_PROVIDER_UNAVAILABLE',
        },
      }).catch(() => undefined);
      if (error instanceof ServiceUnavailableException) throw error;
      throw new ServiceUnavailableException('Managed media storage initiation failed.');
    }
  }

  async getAuthorizedMedia(viewerId: string | undefined, assetId: string) {
    const asset = await this.prisma.mediaAsset.findUnique({ where: { id: assetId } });
    if (!asset) throw new NotFoundException('Media asset not found.');
    await this.authorizeDelivery(viewerId, asset);
    if (asset.state !== 'APPROVED') throw new ConflictException('Media asset is not approved.');

    let delivery;
    try {
      delivery = await this.storage.issueDeliveryUrl(asset.id, asset.objectKey);
    } catch (error) {
      throw new ServiceUnavailableException('Managed media delivery is unavailable.');
    }
    return { assetId: asset.id, state: asset.state, url: delivery.url, expiresAt: delivery.expiresAt };
  }

  private async authorizeDelivery(viewerId: string | undefined, asset: { ownerId: string; category: string; state: string; profileId: string | null; postId: string | null; communityId: string | null }) {
    if (asset.ownerId === viewerId) return;
    if (asset.category === 'PROFILE_PICTURE' || asset.category === 'PROFILE_BANNER') {
      const profile = asset.profileId
        ? await this.prisma.profile.findUnique({
            where: { id: asset.profileId },
            select: {
              visibility: true,
              userId: true,
              user: { select: { status: true } },
            },
          })
        : null;
      if (!profile) throw new ForbiddenException('Media asset is not available.');
      if (profile.user.status !== 'ACTIVE') {
        throw new ForbiddenException('Media asset is not available.');
      }
      if (profile.visibility === 'PUBLIC') return;
      if (profile.visibility === 'CONNECTIONS' && viewerId) {
        const connection = await this.prisma.follow.findFirst({
          where: {
            followerId: viewerId,
            followingId: profile.userId,
            following: { following: { some: { followingId: viewerId } } },
          },
          select: { id: true },
        });
        if (connection) return;
      }
      throw new ForbiddenException('Media asset is not available.');
    }
    if (asset.category === 'POST_IMAGE' && asset.postId) {
      const post = await this.prisma.post.findUnique({
        where: { id: asset.postId },
        select: {
          published: true,
          communityId: true,
          author: {
            select: {
              status: true,
              profile: { select: { visibility: true } },
            },
          },
          community: {
            select: {
              id: true,
              visibility: true,
            },
          },
        },
      });
      if (!post?.published) throw new ForbiddenException('Media asset is not available.');
      if (post.community?.visibility === 'PRIVATE') {
        if (!viewerId) throw new ForbiddenException('Media asset is not available.');
        const membership = await this.prisma.communityMember.findUnique({
          where: {
            userId_communityId: {
              userId: viewerId,
              communityId: post.communityId ?? '__missing__',
            },
          },
          select: { id: true },
        });
        if (!membership) throw new ForbiddenException('Media asset is not available.');
      }
      if (
        post.author.status === 'ACTIVE'
        && post.author.profile?.visibility === 'PUBLIC'
      ) return;
      if (
        post.author.status === 'ACTIVE'
        && post.author.profile?.visibility === 'CONNECTIONS'
        && viewerId
      ) {
        const connection = await this.prisma.follow.findFirst({
          where: {
            followerId: viewerId,
            followingId: asset.ownerId,
            following: {
              following: { some: { followingId: viewerId } },
            },
          },
          select: { id: true },
        });
        if (connection) return;
      }
      throw new ForbiddenException('Media asset is not available.');
    }
    if (asset.category === 'COMMUNITY_IMAGE' && asset.communityId) {
      const community = await this.prisma.community.findUnique({
        where: { id: asset.communityId },
        select: { visibility: true },
      });
      if (community?.visibility === 'PUBLIC') return;
      if (!viewerId) throw new ForbiddenException('Media asset is not available.');
      const membership = await this.prisma.communityMember.findUnique({
        where: { userId_communityId: { userId: viewerId, communityId: asset.communityId } },
        select: { id: true },
      });
      if (membership) return;
      throw new ForbiddenException('Media asset is not available.');
    }
    throw new ForbiddenException('Media asset is not available.');
  }

  async completeUpload(
    assetId: string,
    objectKey: string,
    processingEventId?: string,
    sourceBucket?: string,
    sourceGeneration?: string,
  ) {
    const asset = await this.prisma.mediaAsset.findUnique({ where: { id: assetId } });
    if (!asset) throw new NotFoundException('Media asset not found.');
    if (asset.objectKey !== objectKey) throw new ForbiddenException('Invalid media object key.');
    if (asset.state === 'APPROVED' || asset.state === 'REJECTED' || asset.state === 'FAILED') {
      return asset;
    }
    if (asset.state !== 'UPLOAD_PENDING') {
      return asset;
    }

    assertMediaTransition('UPLOAD_PENDING', 'QUARANTINED');
    const claimed = await this.prisma.mediaAsset.updateMany({
      where: { id: assetId, state: 'UPLOAD_PENDING' as never },
      data: {
        state: 'QUARANTINED' as never,
        ...(processingEventId ? { processingEventId } : {}),
        ...(sourceBucket ? { sourceBucket } : {}),
        ...(sourceGeneration ? { sourceGeneration } : {}),
        processingAttemptCount: { increment: 1 },
        lastProcessingAt: new Date(),
      },
    });
    if (claimed.count !== 1) {
      return this.prisma.mediaAsset.findUnique({ where: { id: assetId } });
    }
    assertMediaTransition('QUARANTINED', 'PROCESSING');
    await this.prisma.mediaAsset.update({
      where: { id: assetId },
      data: { state: 'PROCESSING' as never },
    });

    let bytes: Buffer;
    let validated;
    try {
      if (typeof this.storage.completeUpload === 'function') {
        await this.storage.completeUpload(
          assetId,
          objectKey,
          sourceGeneration,
        );
      }
      bytes = await this.storage.readObject(objectKey, sourceGeneration);
      validated = await this.validation.validate({
        bytes,
        declaredMimeType: asset.declaredMimeType,
        declaredSizeBytes: asset.sizeBytes ?? undefined,
      });
      assertMediaTransition('PROCESSING', 'SCANNING');
      await this.prisma.mediaAsset.update({
        where: { id: assetId },
        data: {
          state: 'SCANNING' as never,
          detectedMimeType: validated.detectedMimeType,
          sizeBytes: validated.sizeBytes,
          width: validated.width,
          height: validated.height,
          sha256: validated.sha256,
        },
      });
    } catch (error) {
      const targetState = error instanceof BadRequestException
        ? 'REJECTED'
        : 'FAILED';
      assertMediaTransition('PROCESSING', targetState as MediaState);
      await this.prisma.mediaAsset.update({
        where: { id: assetId },
        data: {
          state: targetState as never,
          scanStatus: targetState as never,
          lastErrorCode: error instanceof BadRequestException
            ? 'VALIDATION_REJECTED'
            : 'PROCESSING_FAILED',
        },
      }).catch(() => undefined);
      if (error instanceof BadRequestException) throw error;
      throw new ServiceUnavailableException('Managed media processing failed.');
    }

    let processed;
    let scan;
    try {
      processed = await this.processor.process({ assetId, bytes });
      scan = await this.scanner.scan({
        assetId,
        objectKey,
        bytes: processed.bytes,
      });
    } catch {
      assertMediaTransition('SCANNING', 'FAILED');
      await this.prisma.mediaAsset.update({
        where: { id: assetId },
        data: {
          state: 'FAILED' as never,
          scanStatus: 'FAILED' as never,
          lastErrorCode: 'SCANNER_OR_PROCESSOR_UNAVAILABLE',
        },
      }).catch(() => undefined);
      throw new ServiceUnavailableException('Managed media processing or scanning failed.');
    }
    if (scan.status !== 'APPROVED') {
      const state = scan.status === 'REJECTED' ? 'REJECTED' : 'FAILED';
      assertMediaTransition('SCANNING', state as MediaState);
      await this.prisma.mediaAsset.update({
        where: { id: assetId },
        data: {
          state: state as never,
          scanStatus: state as never,
          scanReference: scan.reference,
          rejectedAt: state === 'REJECTED' ? new Date() : undefined,
        },
      });
      this.logger.log(JSON.stringify({
        action: 'managed_media_scan_result',
        assetId,
        scanStatus: scan.status,
        scanReference: scan.reference,
        signatureDatabaseDigest: scan.signatureDatabaseDigest ?? null,
      }));
      return this.prisma.mediaAsset.findUnique({ where: { id: assetId } });
    }

    this.logger.log(JSON.stringify({
      action: 'managed_media_scan_result',
      assetId,
      scanStatus: scan.status,
      scanReference: scan.reference,
      signatureDatabaseDigest: scan.signatureDatabaseDigest ?? null,
    }));

    let approvedObjectKey: string;
    try {
      approvedObjectKey = await this.storage.promoteApprovedObject(
        assetId,
        objectKey,
        processed.bytes,
        processed.contentType,
        sourceGeneration,
      );
    } catch {
      assertMediaTransition('SCANNING', 'FAILED');
      await this.prisma.mediaAsset.update({
        where: { id: assetId },
        data: {
          state: 'FAILED' as never,
          scanStatus: 'FAILED' as never,
          lastErrorCode: 'APPROVED_PROMOTION_FAILED',
        },
      }).catch(() => undefined);
      throw new ServiceUnavailableException('Managed media promotion failed.');
    }
    assertMediaTransition('SCANNING', 'APPROVED');
    const approved = await this.prisma.mediaAsset.update({
      where: { id: assetId },
      data: {
        state: 'APPROVED' as never,
        scanStatus: 'APPROVED' as never,
        scanReference: scan.reference,
        objectKey: approvedObjectKey,
        sha256: processed.sha256,
        approvedAt: new Date(),
      },
    });
    return approved;
  }

  async completeAuthorized(
    actor: Actor,
    assetId: string,
  ) {
    const asset = await this.prisma.mediaAsset.findUnique({
      where: { id: assetId },
    });
    if (!asset) throw new NotFoundException('Media asset not found.');
    if (asset.ownerId !== actor.userId) {
      throw new ForbiddenException('Only the media owner can complete this upload.');
    }
    if (
      asset.category !== 'PROFILE_PICTURE'
      && asset.category !== 'PROFILE_BANNER'
      && asset.category !== 'POST_IMAGE'
      && asset.category !== 'COMMUNITY_IMAGE'
    ) {
      throw new ForbiddenException('Invalid media category.');
    }
    if (
      asset.category === 'POST_IMAGE'
    ) {
      if (!asset.postId) {
        throw new ForbiddenException('Post media has no post resource.');
      }
      const post = await this.prisma.post.findUnique({
        where: { id: asset.postId },
        select: { authorId: true },
      });
      if (!post || post.authorId !== actor.userId) {
        throw new ForbiddenException('Only the post owner can complete this upload.');
      }
    }
    if (
      asset.category === 'COMMUNITY_IMAGE'
    ) {
      if (!asset.communityId) {
        throw new ForbiddenException('Community media has no community resource.');
      }
      const community = await this.prisma.community.findUnique({
        where: { id: asset.communityId },
        select: { creatorId: true },
      });
      if (!community) throw new NotFoundException('Community not found.');
      const membership = await this.prisma.communityMember.findUnique({
        where: {
          userId_communityId: {
            userId: actor.userId,
            communityId: asset.communityId,
          },
        },
        select: { role: true },
      });
      if (
        community.creatorId !== actor.userId
        && membership?.role !== 'ADMIN'
      ) {
        throw new ForbiddenException('Only a community owner or admin can complete this upload.');
      }
    }
    if (
      (asset.category === 'PROFILE_PICTURE'
        || asset.category === 'PROFILE_BANNER')
      && !asset.profileId
    ) {
      throw new ForbiddenException('Profile media has no profile resource.');
    }
    return this.completeUpload(assetId, asset.objectKey);
  }

  async processEvent(
    event: MediaProcessingEvent,
    source: MediaEventAcknowledgement,
    expectedBucket: string,
  ) {
    if (
      event.eventType !== 'OBJECT_FINALIZE'
      || event.bucket !== expectedBucket
      || !event.generation
    ) {
      await source.reject(event.eventId, false);
      return null;
    }

    const asset = await this.prisma.mediaAsset.findUnique({
      where: { id: event.assetId },
      select: {
        id: true,
        objectKey: true,
        state: true,
        processingEventId: true,
      },
    });
    if (!asset || asset.objectKey !== event.objectKey) {
      await source.reject(event.eventId, false);
      return null;
    }

    try {
      const result = await this.completeUpload(
        event.assetId,
        event.objectKey,
        event.eventId,
        event.bucket,
        event.generation,
      );
      if (!result) {
        await source.reject(event.eventId, true);
        return null;
      }
      if (result?.state === 'FAILED') {
        await source.reject(event.eventId, true);
      } else {
        await source.acknowledge(event.eventId);
      }
      return result;
    } catch (error) {
      await source.reject(
        event.eventId,
        !(error instanceof BadRequestException),
      );
      throw error;
    }
  }

  async recoverDeadLetterEvent(
    event: MediaProcessingEvent,
    expectedBucket: string,
  ): Promise<'APPROVED' | 'REJECTED' | 'ALREADY_COMPLETED'> {
    if (
      !event
      || typeof event.eventId !== 'string'
      || !event.eventId
      || typeof event.assetId !== 'string'
      || !event.assetId
      || typeof event.objectKey !== 'string'
      || !event.objectKey
      || typeof event.generation !== 'string'
      || !event.generation
      || event.eventType !== 'OBJECT_FINALIZE'
      || event.bucket !== expectedBucket
    ) {
      throw new BadRequestException('Dead-letter event is invalid for this media environment.');
    }

    const asset = await this.prisma.mediaAsset.findUnique({
      where: { id: event.assetId },
      select: {
        id: true,
        objectKey: true,
        state: true,
        scanStatus: true,
        processingEventId: true,
        sourceBucket: true,
        sourceGeneration: true,
        processingAttemptCount: true,
        lastErrorCode: true,
      },
    });
    if (
      !asset
      || asset.objectKey !== event.objectKey
      || asset.processingEventId !== event.eventId
      || asset.sourceBucket !== event.bucket
      || asset.sourceGeneration !== event.generation
    ) {
      throw new ConflictException('Dead-letter event does not match the recorded media work.');
    }

    if (
      (asset.state === 'APPROVED' && asset.scanStatus === 'APPROVED')
      || (asset.state === 'REJECTED' && asset.scanStatus === 'REJECTED')
    ) {
      return 'ALREADY_COMPLETED';
    }
    if (
      asset.state !== 'FAILED'
      || !RECOVERABLE_MEDIA_FAILURES.includes(
        asset.lastErrorCode as (typeof RECOVERABLE_MEDIA_FAILURES)[number],
      )
    ) {
      throw new ConflictException('Media work is not eligible for dead-letter recovery.');
    }

    try {
      await this.storage.completeUpload(
        event.assetId,
        event.objectKey,
        event.generation,
      );
    } catch {
      throw new ServiceUnavailableException(
        'The original quarantine object or generation could not be verified.',
      );
    }

    const claim = await this.prisma.mediaAsset.updateMany({
      where: {
        id: asset.id,
        objectKey: event.objectKey,
        state: 'FAILED' as never,
        processingEventId: event.eventId,
        sourceBucket: event.bucket,
        sourceGeneration: event.generation,
        processingAttemptCount: asset.processingAttemptCount,
        lastErrorCode: asset.lastErrorCode,
      },
      data: {
        state: 'UPLOAD_PENDING' as never,
        scanStatus: 'PENDING' as never,
        lastErrorCode: null,
      },
    });
    if (claim.count !== 1) {
      throw new ConflictException('Media work is already being recovered or has changed.');
    }

    let disposition: 'ACKNOWLEDGED' | 'RETRY' | 'PERMANENT_FAILURE' | undefined;
    const recoverySource: MediaEventAcknowledgement = {
      acknowledge: async (eventId) => {
        if (eventId !== event.eventId) {
          throw new ConflictException('Recovery acknowledgement does not match the event.');
        }
        disposition = 'ACKNOWLEDGED';
      },
      reject: async (eventId, retry) => {
        if (eventId !== event.eventId) {
          throw new ConflictException('Recovery rejection does not match the event.');
        }
        disposition = retry ? 'RETRY' : 'PERMANENT_FAILURE';
      },
    };

    let result: Awaited<ReturnType<MediaService['completeUpload']>> | null;
    try {
      result = await this.processEvent(event, recoverySource, expectedBucket);
    } catch {
      if (disposition === 'PERMANENT_FAILURE') {
        throw new ConflictException(
          'Dead-letter media recovery was permanently rejected; leave the message unacknowledged.',
        );
      }
      throw new ServiceUnavailableException(
        'Dead-letter media recovery did not complete; leave the message unacknowledged.',
      );
    }
    if (disposition === 'ACKNOWLEDGED' && result?.state === 'APPROVED') {
      return 'APPROVED';
    }
    if (disposition === 'ACKNOWLEDGED' && result?.state === 'REJECTED') {
      return 'REJECTED';
    }
    if (disposition === 'RETRY' || !disposition) {
      throw new ServiceUnavailableException(
        'Dead-letter media recovery is retryable; leave the message unacknowledged.',
      );
    }
    throw new ConflictException(
      'Dead-letter media recovery was not completed; leave the message unacknowledged.',
    );
  }

  async deleteAuthorized(actor: Actor, assetId: string, stepUpAssertion?: string) {
    const asset = await this.prisma.mediaAsset.findUnique({ where: { id: assetId } });
    if (!asset) throw new NotFoundException('Media asset not found.');
    await this.authorizeMutation(actor, asset, stepUpAssertion);
    if (!['APPROVED', 'REJECTED', 'FAILED'].includes(asset.state)) {
      throw new ConflictException('Only terminal media assets can be deleted.');
    }

    assertMediaTransition(asset.state as MediaState, 'DELETION_PENDING');
    await this.prisma.$transaction(async (transaction) => {
      await transaction.mediaAsset.update({
        where: { id: assetId },
        data: { state: 'DELETION_PENDING' as never, deletionScheduledAt: new Date() },
      });
      if (
        asset.category === 'PROFILE_PICTURE'
        && asset.profileId
      ) {
        await transaction.profile.updateMany({
          where: { id: asset.profileId, avatarMediaId: assetId },
          data: { avatarMediaId: null },
        });
      }
      if (
        asset.category === 'PROFILE_BANNER'
        && asset.profileId
      ) {
        await transaction.profile.updateMany({
          where: { id: asset.profileId, bannerMediaId: assetId },
          data: { bannerMediaId: null },
        });
      }
    });
    try {
      await this.storage.deleteObject(asset.objectKey);
    } catch {
      await this.prisma.mediaAsset.update({
        where: { id: assetId },
        data: { state: 'FAILED' as never, lastErrorCode: 'DELETION_RETRY_REQUIRED' },
      }).catch(() => undefined);
      throw new ServiceUnavailableException('Managed media deletion failed.');
    }
    assertMediaTransition('DELETION_PENDING', 'DELETED');
    return this.prisma.mediaAsset.update({
      where: { id: assetId },
      data: { state: 'DELETED' as never, deletedAt: new Date() },
    });
  }

  async recoverStuck(now = new Date(), stuckOlderThanMs = 15 * 60 * 1000) {
    const cutoff = new Date(now.getTime() - stuckOlderThanMs);
    const stuck = await this.prisma.mediaAsset.findMany({
      where: {
        state: { in: ['QUARANTINED', 'PROCESSING', 'SCANNING'] as never },
        updatedAt: { lt: cutoff },
      },
      select: { id: true, state: true },
    });
    await Promise.all(stuck.map(({ id, state }) => {
      assertMediaTransition(state as MediaState, 'FAILED');
      return this.prisma.mediaAsset.update({
        where: { id },
        data: {
          state: 'FAILED' as never,
          scanStatus: 'FAILED' as never,
          lastErrorCode: 'STUCK_PROCESSING',
          lastProcessingAt: now,
        },
      });
    }));
    return { recovered: stuck.length };
  }

  async cleanupAbandonedUploads(now = new Date()) {
    const abandoned = await this.prisma.mediaAsset.findMany({
      where: {
        state: 'UPLOAD_PENDING' as never,
        uploadExpiresAt: { lte: now },
      },
      select: { id: true },
    });
    await Promise.all(abandoned.map(({ id }) =>
      this.prisma.mediaAsset.update({
        where: { id },
        data: {
          state: 'DELETION_PENDING' as never,
          deletionScheduledAt: now,
          lastErrorCode: 'UPLOAD_EXPIRED',
        },
      }),
    ));
    return { cleaned: abandoned.length };
  }

  async publishProfileMedia(
    actor: Actor,
    assetId: string,
    category: 'PROFILE_PICTURE' | 'PROFILE_BANNER',
    stepUpAssertion?: string,
  ) {
    const asset = await this.prisma.mediaAsset.findUnique({ where: { id: assetId } });
    if (!asset) throw new NotFoundException('Media asset not found.');
    if (asset.ownerId !== actor.userId) {
      throw new ForbiddenException('Only the profile owner may publish this media.');
    }
    if (asset.category !== category) {
      throw new ForbiddenException('Media category does not match the profile asset purpose.');
    }
    if (asset.state !== 'APPROVED') {
      throw new ConflictException('Only approved media can be published.');
    }

    await this.authorizeMutation(actor, asset, stepUpAssertion);
    const profile = await this.prisma.profile.findUnique({
      where: { userId: actor.userId },
      select: {
        id: true,
        avatarMediaId: true,
        bannerMediaId: true,
      },
    });
    if (!profile) throw new NotFoundException('Profile not found.');
    if (asset.profileId !== profile.id) {
      throw new ForbiddenException('Media asset belongs to a different profile.');
    }

    const previousAssetId = category === 'PROFILE_PICTURE'
      ? profile.avatarMediaId
      : profile.bannerMediaId;
    const previousAsset = previousAssetId
      ? await this.prisma.mediaAsset.findUnique({
          where: { id: previousAssetId },
          select: { id: true, objectKey: true, state: true },
        })
      : null;
    await this.prisma.$transaction(async (transaction) => {
      await transaction.profile.update({
        where: { id: profile.id },
        data: category === 'PROFILE_PICTURE'
          ? { avatarMediaId: asset.id }
          : { bannerMediaId: asset.id },
      });
      if (previousAssetId && previousAssetId !== asset.id) {
        await transaction.mediaAsset.update({
          where: { id: previousAssetId },
          data: {
            state: 'DELETION_PENDING' as never,
            deletionScheduledAt: new Date(),
          },
        });
      }
    });
    if (previousAsset && previousAsset.state === 'APPROVED') {
      try {
        await this.storage.deleteObject(previousAsset.objectKey);
      } catch {
        throw new ServiceUnavailableException('Previous managed media cleanup failed.');
      }
    }
    return { assetId: asset.id, category, published: true };
  }

  async attachResourceMedia(
    actor: Actor,
    assetId: string,
    category: 'POST_IMAGE' | 'COMMUNITY_IMAGE',
    resourceId: string,
  ) {
    const asset = await this.prisma.mediaAsset.findUnique({ where: { id: assetId } });
    if (!asset) throw new NotFoundException('Media asset not found.');
    if (asset.ownerId !== actor.userId) {
      throw new ForbiddenException('Only the resource owner may attach this media.');
    }
    if (asset.category !== category) {
      throw new ForbiddenException('Media category does not match the resource purpose.');
    }
    if (asset.state !== 'APPROVED') {
      throw new ConflictException('Only approved media can be attached.');
    }
    if (category === 'POST_IMAGE' && asset.postId !== resourceId) {
      throw new ForbiddenException('Post media cannot be attached to a different post.');
    }
    if (category === 'COMMUNITY_IMAGE' && asset.communityId !== resourceId) {
      throw new ForbiddenException('Community media cannot be attached to a different community.');
    }
    await this.authorizeMutation(actor, asset);

    if (category === 'POST_IMAGE') {
      if (asset.postId !== resourceId) {
        throw new ForbiddenException('Post media cannot be attached to a different post.');
      }
      const post = await this.prisma.post.findUnique({
        where: { id: resourceId },
        select: { authorId: true },
      });
      if (!post || post.authorId !== actor.userId) {
        throw new ForbiddenException('Only the post owner may attach post media.');
      }
      await this.prisma.mediaAsset.update({
        where: { id: assetId },
        data: { postId: resourceId },
      });
    } else {
      if (asset.communityId !== resourceId) {
        throw new ForbiddenException('Community media cannot be attached to a different community.');
      }
      const community = await this.prisma.community.findUnique({
        where: { id: resourceId },
        select: { creatorId: true },
      });
      if (!community) throw new NotFoundException('Community not found.');
      await this.prisma.mediaAsset.update({
        where: { id: assetId },
        data: { communityId: resourceId },
      });
    }
    return { assetId: asset.id, category, resourceId, attached: true };
  }

  private async authorizeMutation(
    actor: Actor,
    asset: { ownerId: string; category: string; postId: string | null; communityId: string | null },
    stepUpAssertion?: string,
  ) {
    if (asset.ownerId !== actor.userId) {
      throw new ForbiddenException('Only the resource owner may mutate this media.');
    }
    if (asset.category === 'PROFILE_PICTURE' || asset.category === 'PROFILE_BANNER') {
      await this.prisma.$transaction((transaction) =>
        this.stepUpService.consumeInTransaction(
          transaction,
          stepUpAssertion,
          actor.userId,
          actor.sessionId,
          'profile.settings.access',
        ),
      );
      return;
    }
    if (asset.category === 'POST_IMAGE') {
      if (!asset.postId) throw new ForbiddenException('Post media has no resource.');
      const post = await this.prisma.post.findUnique({
        where: { id: asset.postId },
        select: { authorId: true },
      });
      if (!post || post.authorId !== actor.userId) {
        throw new ForbiddenException('Only the post owner may mutate this media.');
      }
      return;
    }
    if (asset.category === 'COMMUNITY_IMAGE') {
      if (!asset.communityId) throw new ForbiddenException('Community media has no resource.');
      const community = await this.prisma.community.findUnique({
        where: { id: asset.communityId },
        select: { creatorId: true },
      });
      if (!community) throw new NotFoundException('Community not found.');
      const membership = await this.prisma.communityMember.findUnique({
        where: {
          userId_communityId: {
            userId: actor.userId,
            communityId: asset.communityId,
          },
        },
        select: { role: true },
      });
      if (community.creatorId !== actor.userId && membership?.role !== 'ADMIN') {
        throw new ForbiddenException('Only a community owner or admin may mutate this media.');
      }
      return;
    }
    throw new ForbiddenException('Invalid media category.');
  }
}
