import { Injectable, Logger, ServiceUnavailableException } from '@nestjs/common';
import { PubSub } from '@google-cloud/pubsub';
import type {
  MediaProcessingEvent,
  MediaProcessingEventSource,
} from '../provider-contracts';

type GooglePubSubOptions = {
  projectId: string;
  subscriptionName: string;
};

@Injectable()
export class GooglePubSubMediaProcessingEventSource
  implements MediaProcessingEventSource
{
  private readonly pubsub: PubSub;
  private readonly subscription;
  private readonly messages = new Map<string, Set<{ ack(): void; nack(): void }>>();
  private readonly logger = new Logger(GooglePubSubMediaProcessingEventSource.name);

  constructor(options: GooglePubSubOptions, pubsub?: PubSub) {
    this.pubsub = pubsub ?? new PubSub({ projectId: options.projectId });
    this.subscription = this.pubsub.subscription(options.subscriptionName);
  }

  async start(
    handler: (event: MediaProcessingEvent) => Promise<void>,
  ): Promise<void> {
    this.subscription.on('error', (error: Error) => {
      this.logger.error('Pub/Sub subscription error', error.stack);
    });
    this.subscription.on('message', async (message) => {
      let eventId: string | undefined;
      try {
        const event = this.parseEvent(message.data);
        eventId = event.eventId;
        const deliveries = this.messages.get(event.eventId) ?? new Set();
        deliveries.add(message);
        this.messages.set(event.eventId, deliveries);
        await handler(event);
      } catch {
        if (eventId) {
          await this.reject(eventId, true);
        } else {
          message.nack();
        }
      }
    });
  }

  async acknowledge(eventId: string): Promise<void> {
    const deliveries = this.messages.get(eventId);
    if (!deliveries || deliveries.size === 0) {
      throw new ServiceUnavailableException('Pub/Sub message is no longer available.');
    }
    for (const message of deliveries) message.ack();
    this.messages.delete(eventId);
  }

  async reject(eventId: string, retry: boolean): Promise<void> {
    const deliveries = this.messages.get(eventId);
    if (!deliveries || deliveries.size === 0) {
      throw new ServiceUnavailableException('Pub/Sub message is no longer available.');
    }
    for (const message of deliveries) {
      if (retry) message.nack();
      else message.ack();
    }
    this.messages.delete(eventId);
  }

  async stop(): Promise<void> {
    await this.subscription.close();
  }

  private parseEvent(data: Buffer): MediaProcessingEvent {
    let event: unknown;
    try {
      event = JSON.parse(data.toString('utf8'));
    } catch {
      throw new Error('Malformed Pub/Sub media event.');
    }
    if (!event || typeof event !== 'object' || Array.isArray(event)) {
      throw new Error('Malformed Pub/Sub media event.');
    }
    const candidate = event as Record<string, unknown>;
    const stringFields = ['eventId', 'assetId', 'objectKey', 'generation', 'bucket'];
    if (
      candidate.eventType !== 'OBJECT_FINALIZE'
      || stringFields.some((field) =>
        typeof candidate[field] !== 'string'
        || (candidate[field] as string).length === 0
        || (candidate[field] as string).length > 1024,
      )
    ) {
      throw new Error('Malformed Pub/Sub media event.');
    }
    return candidate as unknown as MediaProcessingEvent;
  }
}
