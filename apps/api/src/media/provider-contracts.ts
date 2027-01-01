export type MediaUploadPolicy = {
  assetId: string;
  uploadUrl?: string;
  uploadFields?: Record<string, string>;
  uploadHeaders?: Record<string, string>;
  expiresAt: Date;
};

export type MediaDelivery = {
  url: string;
  expiresAt: Date;
};

export type MediaValidationResult = {
  detectedMimeType: string;
  sizeBytes: number;
  width: number;
  height: number;
  sha256: string;
};

export type MediaScanResult = {
  status: 'APPROVED' | 'REJECTED' | 'FAILED';
  reference?: string;
  signatureDatabaseDigest?: string;
};

export interface MediaStorageProvider {
  initiateUpload(input: {
    assetId: string;
    ownerId: string;
    category: string;
    objectKey: string;
    declaredMimeType: string;
    declaredSizeBytes: number;
  }): Promise<MediaUploadPolicy>;
  completeUpload(
    assetId: string,
    objectKey: string,
    generation?: string,
  ): Promise<void>;
  readObject(objectKey: string, generation?: string): Promise<Buffer>;
  promoteApprovedObject(
    assetId: string,
    objectKey: string,
    bytes: Buffer,
    contentType: string,
    generation?: string,
  ): Promise<string>;
  issueDeliveryUrl(assetId: string, objectKey: string): Promise<MediaDelivery>;
  deleteObject(objectKey: string): Promise<void>;
}

export interface MediaValidationProvider {
  validate(input: {
    bytes: Buffer;
    declaredMimeType: string;
    declaredSizeBytes?: number;
  }): Promise<MediaValidationResult>;
}

export interface MediaImageProcessor {
  process(input: {
    assetId: string;
    bytes: Buffer;
  }): Promise<{ bytes: Buffer; sha256: string; contentType: string }>;
}

export interface MediaMalwareScanner {
  scan(input: {
    assetId: string;
    objectKey: string;
    bytes: Buffer;
    signatureStatus?: 'FRESH' | 'STALE' | 'UNKNOWN';
  }): Promise<MediaScanResult>;
  healthCheck?(): Promise<boolean>;
}

export type MediaProcessingEvent = {
  eventId: string;
  assetId: string;
  objectKey: string;
  generation: string;
  bucket: string;
  eventType: 'OBJECT_FINALIZE';
};

export interface MediaProcessingEventSource {
  start(handler: (event: MediaProcessingEvent) => Promise<void>): Promise<void>;
  acknowledge(eventId: string): Promise<void>;
  reject(eventId: string, retry: boolean): Promise<void>;
  stop?(): Promise<void>;
}
