import { describe, expect, it, jest } from '@jest/globals';
import { ServiceUnavailableException } from '@nestjs/common';
import { HealthController } from './health.controller';

describe('HealthController', () => {
  it('reports liveness without infrastructure data', () => {
    const controller = new HealthController({} as never);
    expect(controller.liveness()).toEqual({ status: 'ok' });
  });

  it('reports database readiness when the database responds', async () => {
    const prisma = {
      $queryRaw: jest.fn<(...args: unknown[]) => Promise<unknown>>().mockResolvedValue([{ '?column?': 1 }]),
    };
    const controller = new HealthController(prisma as never);

    await expect(controller.readiness()).resolves.toEqual({
      status: 'ok',
      database: 'ok',
      scanner: 'not-configured',
    });
  });

  it('reports unavailable when the configured scanner is unavailable', async () => {
    const prisma = {
      $queryRaw: jest.fn<(...args: unknown[]) => Promise<unknown>>().mockResolvedValue([{ '?column?': 1 }]),
    };
    const scanner = { healthCheck: jest.fn<() => Promise<boolean>>().mockResolvedValue(false) };
    const controller = new HealthController(prisma as never, scanner as never);

    await expect(controller.readiness()).rejects.toBeInstanceOf(
      ServiceUnavailableException,
    );
  });

  it('reports scanner readiness when scanner health succeeds', async () => {
    const prisma = {
      $queryRaw: jest.fn<(...args: unknown[]) => Promise<unknown>>().mockResolvedValue([{ '?column?': 1 }]),
    };
    const scanner = { healthCheck: jest.fn<() => Promise<boolean>>().mockResolvedValue(true) };
    const controller = new HealthController(prisma as never, scanner as never);

    await expect(controller.readiness()).resolves.toEqual({
      status: 'ok',
      database: 'ok',
      scanner: 'ok',
    });
  });

  it('returns a privacy-safe unavailable response when database readiness fails', async () => {
    const prisma = {
      $queryRaw: jest.fn<(...args: unknown[]) => Promise<unknown>>().mockRejectedValue(new Error('secret database details')),
    };
    const controller = new HealthController(prisma as never);

    await expect(controller.readiness()).rejects.toBeInstanceOf(
      ServiceUnavailableException,
    );
  });
});
