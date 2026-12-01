import { ServiceUnavailableException } from '@nestjs/common';
import { jest } from '@jest/globals';
import { Test } from '@nestjs/testing';
import { HealthController } from './health.controller';
import { PrismaService } from './prisma/prisma.service';

describe('HealthController', () => {
  it('reports readiness only after the database probe succeeds', async () => {
    const queryRaw = jest.fn().mockResolvedValue(1);
    const moduleRef = await Test.createTestingModule({
      controllers: [HealthController],
      providers: [{ provide: PrismaService, useValue: { $queryRaw: queryRaw } }],
    }).compile();
    const controller = moduleRef.get(HealthController);

    await expect(controller.readiness()).resolves.toEqual({
      status: 'ok',
      database: 'ok',
    });
    expect(queryRaw).toHaveBeenCalledTimes(1);
    await moduleRef.close();
  });

  it('returns an unavailable response when the database probe fails', async () => {
    const moduleRef = await Test.createTestingModule({
      controllers: [HealthController],
      providers: [
        {
          provide: PrismaService,
          useValue: { $queryRaw: jest.fn().mockRejectedValue(new Error('offline')) },
        },
      ],
    }).compile();
    const controller = moduleRef.get(HealthController);

    await expect(controller.readiness()).rejects.toBeInstanceOf(
      ServiceUnavailableException,
    );
    await moduleRef.close();
  });
});
