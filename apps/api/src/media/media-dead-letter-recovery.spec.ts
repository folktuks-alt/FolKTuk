import {
  ConflictException,
  ServiceUnavailableException,
} from '@nestjs/common';
import { describe, expect, it, jest } from '@jest/globals';
import { MediaService } from './media.service';
import type { MediaProcessingEvent } from './provider-contracts';

const event: MediaProcessingEvent = {
  eventId: 'event-1',
  assetId: 'asset-1',
  objectKey: 'quarantine/profile/user-1/asset-1/avatar',
  generation: 'generation-1',
  bucket: 'quarantine-bucket',
  eventType: 'OBJECT_FINALIZE',
};

function createService(options: {
  asset?: Record<string, unknown> | null;
  claimCount?: number;
  verifyObject?: () => Promise<void>;
} = {}) {
  const asset = {
    id: event.assetId,
    objectKey: event.objectKey,
    state: 'FAILED',
    scanStatus: 'FAILED',
    processingEventId: event.eventId,
    sourceBucket: event.bucket,
    sourceGeneration: event.generation,
    processingAttemptCount: 2,
    lastErrorCode: 'SCANNER_OR_PROCESSOR_UNAVAILABLE',
    ...options.asset,
  };
  const prisma = {
    mediaAsset: {
      findUnique: jest.fn().mockResolvedValue(options.asset === null ? null : asset),
      updateMany: jest.fn().mockResolvedValue({ count: options.claimCount ?? 1 }),
    },
  };
  const storage = {
    completeUpload: jest.fn(options.verifyObject ?? (() => Promise.resolve())),
  };
  const service = new MediaService(
    prisma as never,
    { consumeInTransaction: jest.fn() } as never,
    storage as never,
    { validate: jest.fn() } as never,
    { process: jest.fn() } as never,
    { scan: jest.fn() } as never,
  );
  return { service, prisma, storage, asset };
}

describe('Managed media dead-letter recovery', () => {
  it('reprocesses only a matching transient failure and acknowledges approved work', async () => {
    const { service, prisma, storage } = createService();
    const processEvent = jest.spyOn(service, 'processEvent').mockImplementation(
      async (received, source) => {
        expect(received).toEqual(event);
        await source.acknowledge(received.eventId);
        return { state: 'APPROVED' } as never;
      },
    );

    await expect(service.recoverDeadLetterEvent(event, event.bucket))
      .resolves.toBe('APPROVED');

    expect(storage.completeUpload).toHaveBeenCalledWith(
      event.assetId,
      event.objectKey,
      event.generation,
    );
    expect(prisma.mediaAsset.updateMany).toHaveBeenCalledWith(expect.objectContaining({
      where: expect.objectContaining({
        processingEventId: event.eventId,
        sourceBucket: event.bucket,
        sourceGeneration: event.generation,
        state: 'FAILED',
      }),
      data: expect.objectContaining({ state: 'UPLOAD_PENDING' }),
    }));
    expect(processEvent).toHaveBeenCalledTimes(1);
  });

  it('rejects malformed or unrelated work before mutating media state', async () => {
    const { service, prisma } = createService();

    await expect(service.recoverDeadLetterEvent(
      { ...event, eventType: 'OBJECT_DELETE' } as never,
      event.bucket,
    )).rejects.toMatchObject({ status: 400 });
    await expect(service.recoverDeadLetterEvent(event, 'another-bucket'))
      .rejects.toMatchObject({ status: 400 });

    expect(prisma.mediaAsset.findUnique).not.toHaveBeenCalled();
    expect(prisma.mediaAsset.updateMany).not.toHaveBeenCalled();
  });

  it('rejects event identity and generation mismatches', async () => {
    const { service, prisma } = createService();

    await expect(service.recoverDeadLetterEvent(
      { ...event, generation: 'other-generation' },
      event.bucket,
    )).rejects.toBeInstanceOf(ConflictException);
    await expect(service.recoverDeadLetterEvent(
      { ...event, objectKey: 'quarantine/other-object' },
      event.bucket,
    )).rejects.toBeInstanceOf(ConflictException);

    expect(prisma.mediaAsset.updateMany).not.toHaveBeenCalled();
  });

  it('leaves work untouched when the exact quarantine source is unavailable', async () => {
    const { service, prisma } = createService({
      verifyObject: () => Promise.reject(new Error('source missing or generation differs')),
    });

    await expect(service.recoverDeadLetterEvent(event, event.bucket))
      .rejects.toBeInstanceOf(ServiceUnavailableException);
    expect(prisma.mediaAsset.updateMany).not.toHaveBeenCalled();
  });

  it('uses a conditional state claim to prevent concurrent duplicate recovery', async () => {
    const { service } = createService({ claimCount: 0 });
    const processEvent = jest.spyOn(service, 'processEvent');

    await expect(service.recoverDeadLetterEvent(event, event.bucket))
      .rejects.toBeInstanceOf(ConflictException);
    expect(processEvent).not.toHaveBeenCalled();
  });

  it('acknowledges an already completed matching result without rescanning', async () => {
    const { service, prisma } = createService({
      asset: { state: 'APPROVED', scanStatus: 'APPROVED' },
    });
    const processEvent = jest.spyOn(service, 'processEvent');

    await expect(service.recoverDeadLetterEvent(event, event.bucket))
      .resolves.toBe('ALREADY_COMPLETED');
    expect(prisma.mediaAsset.updateMany).not.toHaveBeenCalled();
    expect(processEvent).not.toHaveBeenCalled();
  });

  it('keeps retryable and permanent failures unacknowledged', async () => {
    const retryable = createService();
    jest.spyOn(retryable.service, 'processEvent').mockImplementation(
      async (received, source) => {
        await source.reject(received.eventId, true);
        return null;
      },
    );
    await expect(retryable.service.recoverDeadLetterEvent(event, event.bucket))
      .rejects.toBeInstanceOf(ServiceUnavailableException);

    const permanent = createService();
    jest.spyOn(permanent.service, 'processEvent').mockImplementation(
      async (received, source) => {
        await source.reject(received.eventId, false);
        throw new Error('permanent validation failure');
      },
    );
    await expect(permanent.service.recoverDeadLetterEvent(event, event.bucket))
      .rejects.toBeInstanceOf(ConflictException);
  });

  it('does not recover terminal or non-retryable failures', async () => {
    const { service, prisma } = createService({
      asset: { lastErrorCode: 'VALIDATION_REJECTED' },
    });

    await expect(service.recoverDeadLetterEvent(event, event.bucket))
      .rejects.toBeInstanceOf(ConflictException);
    expect(prisma.mediaAsset.updateMany).not.toHaveBeenCalled();
  });
});
