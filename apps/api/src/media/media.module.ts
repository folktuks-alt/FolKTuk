import { Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { IdentityModule } from '../identity/identity.module';
import { PrismaModule } from '../prisma/prisma.module';
import { MediaController } from './media.controller';
import { MediaService } from './media.service';
import { MediaValidationService } from './media-validation.service';
import { SharpMediaImageProcessor } from './adapters/sharp-media-image.processor';
import { InMemoryMediaStorageProvider } from './adapters/in-memory-media-storage.provider';
import { InMemoryMediaMalwareScanner } from './adapters/in-memory-media-malware-scanner';
import { GcsMediaStorageProvider } from './adapters/gcs-media-storage.provider';
import { ClamAvMediaScanner } from './adapters/clamav-media-scanner';
import { GooglePubSubMediaProcessingEventSource } from './adapters/google-pubsub-media-processing-event-source';
import { InMemoryMediaProcessingEventSource } from './adapters/in-memory-media-processing-event-source';
import { FailClosedMediaProcessingEventSource } from './adapters/fail-closed-media-processing-event-source';
import { MediaProcessingEventBootstrap } from './media-processing-event-bootstrap';
import {
  FailClosedMediaImageProcessor,
  FailClosedMediaMalwareScanner,
  FailClosedMediaStorageProvider,
} from './fail-closed-providers';
import {
  MEDIA_IMAGE_PROCESSOR,
  MEDIA_MALWARE_SCANNER,
  MEDIA_PROCESSING_EVENT_SOURCE,
  MEDIA_STORAGE_PROVIDER,
  MEDIA_VALIDATION_PROVIDER,
} from './provider-tokens';

@Module({
  imports: [ConfigModule, PrismaModule, IdentityModule],
  controllers: [MediaController],
  providers: [
    MediaService,
    MediaValidationService,
    SharpMediaImageProcessor,
    MediaProcessingEventBootstrap,
    FailClosedMediaStorageProvider,
    FailClosedMediaImageProcessor,
    FailClosedMediaMalwareScanner,
    { provide: MEDIA_VALIDATION_PROVIDER, useExisting: MediaValidationService },
    {
      provide: MEDIA_STORAGE_PROVIDER,
      inject: [ConfigService],
      useFactory: (configService: ConfigService) => {
        if (configService.get('APP_ENV') === 'test') {
          return new InMemoryMediaStorageProvider();
        }
        const projectId = configService.get<string>('GCP_PROJECT_ID');
        const quarantineBucket = configService.get<string>('GCS_QUARANTINE_BUCKET');
        const approvedBucket = configService.get<string>('GCS_APPROVED_BUCKET');
        if (!projectId || !quarantineBucket || !approvedBucket) {
          return new FailClosedMediaStorageProvider();
        }
        return new GcsMediaStorageProvider({
          projectId,
          quarantineBucket,
          approvedBucket,
          signedUrlExpirySeconds: Number(
            configService.get('GCS_SIGNED_URL_EXPIRY_SECONDS') ?? '300',
          ),
        });
      },
    },
    { provide: MEDIA_IMAGE_PROCESSOR, useExisting: SharpMediaImageProcessor },
    {
      provide: MEDIA_MALWARE_SCANNER,
      inject: [ConfigService],
      useFactory: (configService: ConfigService) => {
        if (configService.get('APP_ENV') === 'test') {
          return new InMemoryMediaMalwareScanner('FRESH');
        }
        const scannerUrl = configService.get<string>('MEDIA_SCANNER_URL');
        const audience = configService.get<string>('MEDIA_SCANNER_AUDIENCE');
        if (!scannerUrl || !audience) {
          return new FailClosedMediaMalwareScanner();
        }
        return new ClamAvMediaScanner({
          scannerUrl,
          audience,
          timeoutMs: Number(
            configService.get('MEDIA_SCANNER_TIMEOUT_MS') ?? '15000',
          ),
        });
      },
    },
    {
      provide: MEDIA_PROCESSING_EVENT_SOURCE,
      inject: [ConfigService],
      useFactory: (configService: ConfigService) => {
        if (configService.get('APP_ENV') === 'test') {
          return new InMemoryMediaProcessingEventSource();
        }
        const projectId = configService.get<string>('GCP_PROJECT_ID');
        const subscriptionName = configService.get<string>(
          'PUBSUB_MEDIA_SUBSCRIPTION',
        );
        if (!projectId || !subscriptionName) {
          return new FailClosedMediaProcessingEventSource();
        }
        return new GooglePubSubMediaProcessingEventSource({
          projectId,
          subscriptionName,
        });
      },
    },
  ],
  exports: [MediaService, MEDIA_MALWARE_SCANNER],
})
export class MediaModule {}
