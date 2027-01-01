import { Injectable } from '@nestjs/common';
import type {
  MediaDelivery,
  MediaStorageProvider,
  MediaUploadPolicy,
} from '../provider-contracts';

@Injectable()
export class InMemoryMediaStorageProvider implements MediaStorageProvider {
  private readonly objects = new Map<string, Buffer>();

  async initiateUpload(input: {
    assetId: string;
    ownerId: string;
    category: string;
    objectKey: string;
    declaredMimeType: string;
    declaredSizeBytes: number;
  }): Promise<MediaUploadPolicy> {
    return {
      assetId: input.assetId,
      uploadFields: {
        objectKey: input.objectKey,
        ownerId: input.ownerId,
        category: input.category,
        declaredMimeType: input.declaredMimeType,
      },
      uploadHeaders: {
        'Content-Type': input.declaredMimeType,
      },
      expiresAt: new Date(Date.now() + 15 * 60 * 1000),
    };
  }

  async putObject(objectKey: string, bytes: Buffer): Promise<void> {
    this.objects.set(objectKey, bytes);
  }

  async completeUpload(
    _assetId: string,
    _objectKey: string,
    _generation?: string,
  ): Promise<void> {}

  async readObject(objectKey: string, _generation?: string): Promise<Buffer> {
    const bytes = this.objects.get(objectKey);
    if (!bytes) throw new Error('Object not found.');
    return bytes;
  }

  async promoteApprovedObject(
    assetId: string,
    objectKey: string,
    bytes: Buffer,
    _contentType: string,
    _generation?: string,
  ): Promise<string> {
    const approvedKey = `approved/${objectKey.replace(/^quarantine\/|^post\/|^community\/|^profile\//, '')}`;
    const sourceBytes = this.objects.get(objectKey);
    if (!sourceBytes) throw new Error('Approved object source not found.');
    this.objects.set(approvedKey, bytes);
    this.objects.delete(objectKey);
    return approvedKey;
  }

  async issueDeliveryUrl(assetId: string, objectKey: string): Promise<MediaDelivery> {
    return {
      url: `urn:folktuk-media:${encodeURIComponent(assetId)}:${encodeURIComponent(objectKey)}`,
      expiresAt: new Date(Date.now() + 5 * 60 * 1000),
    };
  }

  async deleteObject(objectKey: string): Promise<void> {
    this.objects.delete(objectKey);
  }
}
