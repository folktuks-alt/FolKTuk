import { Injectable } from '@nestjs/common';
import type { MediaProcessingEventSource } from '../provider-contracts';

@Injectable()
export class InMemoryMediaProcessingEventSource implements MediaProcessingEventSource {
  readonly acknowledged: string[] = [];
  readonly rejected: Array<{ eventId: string; retry: boolean }> = [];

  async start(handler: (event: import('../provider-contracts').MediaProcessingEvent) => Promise<void>): Promise<void> {
    void handler;
  }

  async acknowledge(eventId: string): Promise<void> {
    this.acknowledged.push(eventId);
  }

  async reject(eventId: string, retry: boolean): Promise<void> {
    this.rejected.push({ eventId, retry });
  }

}
