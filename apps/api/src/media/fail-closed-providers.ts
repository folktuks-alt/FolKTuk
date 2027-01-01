import { Injectable, ServiceUnavailableException } from '@nestjs/common';
import type {
  MediaDelivery,
  MediaImageProcessor,
  MediaMalwareScanner,
  MediaScanResult,
  MediaStorageProvider,
  MediaUploadPolicy,
} from './provider-contracts';

@Injectable()
export class FailClosedMediaStorageProvider implements MediaStorageProvider {
  async initiateUpload(): Promise<MediaUploadPolicy> {
    throw new ServiceUnavailableException('Managed media storage is not configured.');
  }

  async completeUpload(): Promise<void> {
    throw new ServiceUnavailableException('Managed media storage is not configured.');
  }

  async readObject(): Promise<Buffer> {
    throw new ServiceUnavailableException('Managed media storage is not configured.');
  }

  async promoteApprovedObject(): Promise<string> {
    throw new ServiceUnavailableException('Managed media storage is not configured.');
  }

  async issueDeliveryUrl(): Promise<MediaDelivery> {
    throw new ServiceUnavailableException('Managed media storage is not configured.');
  }

  async deleteObject(): Promise<void> {
    throw new ServiceUnavailableException('Managed media storage is not configured.');
  }
}

@Injectable()
export class FailClosedMediaImageProcessor implements MediaImageProcessor {
  async process(): Promise<{ bytes: Buffer; sha256: string; contentType: string }> {
    throw new ServiceUnavailableException('Managed image processing is not configured.');
  }
}

@Injectable()
export class FailClosedMediaMalwareScanner implements MediaMalwareScanner {
  async scan(): Promise<MediaScanResult> {
    throw new ServiceUnavailableException('Managed malware scanning is not configured.');
  }
}
