import { describe, expect, it, jest } from '@jest/globals';
import { GooglePubSubMediaProcessingEventSource } from './google-pubsub-media-processing-event-source';

describe('GooglePubSubMediaProcessingEventSource', () => {
  it('acknowledges a handled event and nack-retries a rejected event', async () => {
    let messageHandler: ((message: { data: Buffer; ack(): void; nack(): void }) => Promise<void>) | undefined;
    const ack = jest.fn();
    const nack = jest.fn();
    const subscription = {
      on: jest.fn((_event: string, handler: typeof messageHandler) => {
        messageHandler = handler;
      }),
      close: jest.fn(),
    };
    const pubsub = {
      subscription: jest.fn(() => subscription),
    };
    const source = new GooglePubSubMediaProcessingEventSource({
      projectId: 'project',
      subscriptionName: 'subscription',
    }, pubsub as never);

    await source.start(async (event) => {
      await source.acknowledge(event.eventId);
    });
    await messageHandler?.({
      data: Buffer.from(JSON.stringify({
        eventId: 'event-1',
        assetId: 'asset-1',
        objectKey: 'quarantine/key',
        generation: '1',
        bucket: 'quarantine',
        eventType: 'OBJECT_FINALIZE',
      })),
      ack,
      nack,
    });
    expect(ack).toHaveBeenCalled();

    await source.start(async (event) => {
      await source.reject(event.eventId, true);
    });
    await messageHandler?.({
      data: Buffer.from(JSON.stringify({
        eventId: 'event-2',
        assetId: 'asset-1',
        objectKey: 'quarantine/key',
        generation: '2',
        bucket: 'quarantine',
        eventType: 'OBJECT_FINALIZE',
      })),
      ack,
      nack,
    });
    expect(nack).toHaveBeenCalled();
  });

  it('fails closed when a message is no longer available', async () => {
    const subscription = {
      on: jest.fn(),
      close: jest.fn(),
    };
    const source = new GooglePubSubMediaProcessingEventSource({
      projectId: 'project',
      subscriptionName: 'subscription',
    }, { subscription: jest.fn(() => subscription) } as never);

    await expect(source.acknowledge('missing')).rejects.toMatchObject({ status: 503 });
  });

  it('nacks malformed events and preserves duplicate delivery identity', async () => {
    let messageHandler: ((message: { data: Buffer; ack(): void; nack(): void }) => Promise<void>) | undefined;
    const messages = [
      { data: Buffer.from('{'), ack: jest.fn(), nack: jest.fn() },
      {
        data: Buffer.from(JSON.stringify({
          eventId: 'event-duplicate',
          assetId: 'asset-1',
          objectKey: 'quarantine/key',
          generation: '1',
          bucket: 'quarantine',
          eventType: 'OBJECT_FINALIZE',
        })),
        ack: jest.fn(),
        nack: jest.fn(),
      },
      {
        data: Buffer.from(JSON.stringify({
          eventId: 'event-duplicate',
          assetId: 'asset-1',
          objectKey: 'quarantine/key',
          generation: '1',
          bucket: 'quarantine',
          eventType: 'OBJECT_FINALIZE',
        })),
        ack: jest.fn(),
        nack: jest.fn(),
      },
    ];
    const subscription = {
      on: jest.fn((_event: string, handler: typeof messageHandler) => {
        messageHandler = handler;
      }),
      close: jest.fn(),
    };
    const source = new GooglePubSubMediaProcessingEventSource({
      projectId: 'project',
      subscriptionName: 'subscription',
    }, { subscription: jest.fn(() => subscription) } as never);

    await source.start(async (event) => {
      await source.acknowledge(event.eventId);
    });
    await messageHandler?.(messages[0]);
    await messageHandler?.(messages[1]);
    await messageHandler?.(messages[2]);

    expect(messages[0].nack).toHaveBeenCalled();
    expect(messages[1].ack).toHaveBeenCalled();
    expect(messages[2].ack).toHaveBeenCalled();
  });
});
