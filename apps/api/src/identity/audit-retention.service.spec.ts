import { Logger } from '@nestjs/common';
import { afterEach, describe, expect, it, jest } from '@jest/globals';
import { AuditRetentionService } from './audit-retention.service';

const MILLISECONDS_PER_DAY = 24 * 60 * 60 * 1000;

describe('AuditRetentionService', () => {
  afterEach(() => {
    jest.useRealTimers();
    jest.restoreAllMocks();
  });

  it('deletes only audit events strictly older than 180 days', async () => {
    const now = new Date('2026-11-07T12:00:00.000Z');
    jest.useFakeTimers();
    jest.setSystemTime(now);
    const deleteMany = jest.fn().mockResolvedValue({ count: 2 });
    const logger = jest.spyOn(Logger.prototype, 'log').mockImplementation(() => undefined);
    const service = new AuditRetentionService({
      authAuditEvent: { deleteMany },
    } as never);

    await service.handleAuditCleanup();

    expect(deleteMany).toHaveBeenCalledWith({
      where: {
        createdAt: {
          lt: new Date(now.getTime() - 180 * MILLISECONDS_PER_DAY),
        },
      },
    });
    expect(logger).toHaveBeenCalledWith('Deleted 2 expired authentication audit events.');
  });

  it('logs and rethrows cleanup failures without logging success', async () => {
    const failure = new Error('database unavailable');
    const deleteMany = jest.fn().mockRejectedValue(failure);
    const errorLogger = jest.spyOn(Logger.prototype, 'error').mockImplementation(() => undefined);
    const successLogger = jest.spyOn(Logger.prototype, 'log').mockImplementation(() => undefined);
    const service = new AuditRetentionService({
      authAuditEvent: { deleteMany },
    } as never);

    await expect(service.handleAuditCleanup()).rejects.toBe(failure);

    expect(errorLogger).toHaveBeenCalledWith('Authentication audit-event cleanup failed.');
    expect(successLogger).not.toHaveBeenCalled();
  });
});
