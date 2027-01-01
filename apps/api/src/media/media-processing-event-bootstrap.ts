import { Inject, Injectable, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { MediaService } from './media.service';
import type { MediaProcessingEventSource } from './provider-contracts';
import { MEDIA_PROCESSING_EVENT_SOURCE } from './provider-tokens';

@Injectable()
export class MediaProcessingEventBootstrap implements OnModuleInit, OnModuleDestroy {
  constructor(
    private readonly configService: ConfigService,
    private readonly mediaService: MediaService,
    @Inject(MEDIA_PROCESSING_EVENT_SOURCE)
    private readonly eventSource: MediaProcessingEventSource,
  ) {}

  async onModuleInit(): Promise<void> {
    const appEnv = this.configService.get<string>('APP_ENV');
    if (appEnv !== 'staging' && appEnv !== 'production') return;
    const bucket = this.configService.getOrThrow<string>('GCS_QUARANTINE_BUCKET');
    await this.eventSource.start(async (event) => {
      await this.mediaService.processEvent(event, this.eventSource, bucket);
    });
  }

  async onModuleDestroy(): Promise<void> {
    await this.eventSource.stop?.();
  }
}
