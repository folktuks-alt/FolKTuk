import { Injectable, ServiceUnavailableException } from '@nestjs/common';
import type {
  MediaProcessingEvent,
  MediaProcessingEventSource,
} from '../provider-contracts';

@Injectable()
export class FailClosedMediaProcessingEventSource
  implements MediaProcessingEventSource
{
  async start(): Promise<void> {
    throw new ServiceUnavailableException('Media event source is not configured.');
  }

  async acknowledge(): Promise<void> {
    throw new ServiceUnavailableException('Media event source is not configured.');
  }

  async reject(): Promise<void> {
    throw new ServiceUnavailableException('Media event source is not configured.');
  }

}
