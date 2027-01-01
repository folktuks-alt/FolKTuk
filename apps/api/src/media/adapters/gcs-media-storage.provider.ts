import { Injectable, ServiceUnavailableException } from '@nestjs/common';
import { Storage } from '@google-cloud/storage';
import type {
  MediaDelivery,
  MediaStorageProvider,
  MediaUploadPolicy,
} from '../provider-contracts';

type GcsMediaStorageOptions = {
  projectId: string;
  quarantineBucket: string;
  approvedBucket: string;
  signedUrlExpirySeconds: number;
};

@Injectable()
export class GcsMediaStorageProvider implements MediaStorageProvider {
  private readonly storage: Storage;

  constructor(
    private readonly options: GcsMediaStorageOptions,
    storage?: Storage,
  ) {
    this.storage = storage ?? new Storage({ projectId: options.projectId });
  }

  async initiateUpload(input: {
    assetId: string;
    ownerId: string;
    category: string;
    objectKey: string;
    declaredMimeType: string;
    declaredSizeBytes: number;
  }): Promise<MediaUploadPolicy> {
    const segments = input.objectKey.split('/');
    const categoryPath =
      input.category === 'PROFILE_PICTURE'
        ? ['profile', input.ownerId, input.assetId, 'avatar']
        : input.category === 'PROFILE_BANNER'
          ? ['profile', input.ownerId, input.assetId, 'banner']
          : input.category === 'POST_IMAGE'
            ? ['post', segments[2], input.assetId, 'attachment']
            : input.category === 'COMMUNITY_IMAGE'
              ? ['community', segments[2], input.assetId, 'attachment']
              : null;
    if (
      !input.objectKey.startsWith('quarantine/') ||
      input.objectKey.includes('..') ||
      segments.length !== 5 ||
      segments[0] !== 'quarantine' ||
      !categoryPath ||
      segments.slice(1).join('/') !== categoryPath.join('/') ||
      !['image/jpeg', 'image/png', 'image/webp'].includes(input.declaredMimeType) ||
      input.declaredSizeBytes < 1 ||
      input.declaredSizeBytes > 10 * 1024 * 1024
    ) {
      throw new ServiceUnavailableException('Invalid media upload policy.');
    }

    const expiresAt = new Date(
      Date.now() + this.options.signedUrlExpirySeconds * 1000,
    );
    const file = this.storage
      .bucket(this.options.quarantineBucket)
      .file(input.objectKey);
    const [uploadUrl] = await file.getSignedUrl({
      version: 'v4',
      action: 'write',
      expires: expiresAt,
      contentType: input.declaredMimeType,
      extensionHeaders: {
        'x-goog-content-length-range': `1,${input.declaredSizeBytes}`,
        'x-goog-meta-assetid': input.assetId,
        'x-goog-meta-state': 'quarantine',
      },
    });
    return {
      assetId: input.assetId,
      uploadUrl,
      uploadHeaders: {
        'Content-Type': input.declaredMimeType,
        'x-goog-meta-assetid': input.assetId,
        'x-goog-meta-state': 'quarantine',
      },
      expiresAt,
    };
  }

  async completeUpload(
    assetId: string,
    objectKey: string,
    generation?: string,
  ): Promise<void> {
    const file = this.storage
      .bucket(this.options.quarantineBucket)
      .file(objectKey);
    const [metadata] = await file.getMetadata();
    if (
      (metadata.metadata?.assetId ?? metadata.metadata?.assetid) !== assetId ||
      (metadata.metadata?.state ?? metadata.metadata?.STATE) !== 'quarantine' ||
      (generation && String(metadata.generation) !== generation)
    ) {
      throw new ServiceUnavailableException('Media upload ownership could not be verified.');
    }
  }

  async readObject(objectKey: string, generation?: string): Promise<Buffer> {
    const [bytes] = await this.storage
      .bucket(this.options.quarantineBucket)
      .file(objectKey, generation ? { generation } : undefined)
      .download();
    return bytes;
  }

  async promoteApprovedObject(
    assetId: string,
    objectKey: string,
    bytes: Buffer,
    contentType: string,
    generation?: string,
  ): Promise<string> {
    if (
      !['image/jpeg', 'image/png', 'image/webp'].includes(contentType)
      || !objectKey.startsWith('quarantine/')
    ) {
      throw new ServiceUnavailableException('Invalid approved media promotion.');
    }
    const approvedKey = objectKey.replace(/^quarantine\//, 'approved/');
    const approvedFile = this.storage
      .bucket(this.options.approvedBucket)
      .file(approvedKey);
    await approvedFile.save(bytes, {
      resumable: false,
      metadata: {
        contentType,
        metadata: {
          assetId,
          state: 'approved',
        },
      },
    });
    try {
      await this.storage
        .bucket(this.options.quarantineBucket)
        .file(objectKey, generation ? { generation } : undefined)
        .delete({ ignoreNotFound: true });
    } catch (error) {
      await approvedFile.delete({ ignoreNotFound: true }).catch(() => undefined);
      throw error;
    }
    return approvedKey;
  }

  async issueDeliveryUrl(assetId: string, objectKey: string): Promise<MediaDelivery> {
    if (!objectKey.startsWith('approved/')) {
      throw new ServiceUnavailableException('Only approved media can be delivered.');
    }
    const file = this.storage
      .bucket(this.options.approvedBucket)
      .file(objectKey);
    const [metadata] = await file.getMetadata();
    if (
      (metadata.metadata?.assetId ?? metadata.metadata?.assetid) !== assetId ||
      (metadata.metadata?.state ?? metadata.metadata?.STATE) !== 'approved'
    ) {
      throw new ServiceUnavailableException('Approved media ownership could not be verified.');
    }
    if (!metadata.contentType || !metadata.contentType.startsWith('image/')) {
      throw new ServiceUnavailableException('Approved media content type is unavailable.');
    }
    const expiresAt = new Date(
      Date.now() + this.options.signedUrlExpirySeconds * 1000,
    );
    const [url] = await file.getSignedUrl({
        version: 'v4',
        action: 'read',
        expires: expiresAt,
        responseDisposition: `inline; filename="${assetId}"`,
        responseType: metadata.contentType,
      });
    return { url, expiresAt };
  }

  async deleteObject(objectKey: string): Promise<void> {
    const bucket = objectKey.startsWith('approved/')
      ? this.options.approvedBucket
      : this.options.quarantineBucket;
    await this.storage.bucket(bucket).file(objectKey).delete({ ignoreNotFound: true });
  }
}
