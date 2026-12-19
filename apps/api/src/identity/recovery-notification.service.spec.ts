import { ConfigService } from '@nestjs/config';
import { Logger } from '@nestjs/common';
import { afterEach, describe, expect, it, jest } from '@jest/globals';
import { AuthCryptoService } from './auth-crypto.service';
import { RecoveryNotificationService } from './recovery-notification.service';

type StoredNotification = {
  recipientHash: string;
  ciphertext: string;
  nonce: string;
  authTag: string;
  keyVersion: string;
  eventType?: string;
};

describe('RecoveryNotificationService', () => {
  const originalNodeEnv = process.env.NODE_ENV;
  const originalAppEnv = process.env.APP_ENV;

  afterEach(() => {
    if (originalNodeEnv === undefined) delete process.env.NODE_ENV;
    else process.env.NODE_ENV = originalNodeEnv;
    if (originalAppEnv === undefined) delete process.env.APP_ENV;
    else process.env.APP_ENV = originalAppEnv;
    jest.useRealTimers();
    jest.restoreAllMocks();
  });

  function createDispatcher(
    payload: Record<string, unknown> = {
      email: 'person@example.test',
      eventType: 'password-changed',
    },
    attempts = 1,
  ) {
    const updateMany = jest.fn<(...args: unknown[]) => Promise<unknown>>().mockResolvedValue({ count: 1 });
    const update = jest.fn<(...args: unknown[]) => Promise<unknown>>().mockResolvedValue({});
    const sendRecoveryNotice = jest.fn<(...args: unknown[]) => Promise<unknown>>().mockResolvedValue(true);
    const prisma = {
      recoveryNotification: {
        updateMany,
        update,
        findMany: jest.fn<(...args: unknown[]) => Promise<unknown>>().mockResolvedValue([{ id: 'notice-1' }]),
        findUniqueOrThrow: jest.fn<(...args: unknown[]) => Promise<unknown>>().mockResolvedValue({
          ciphertext: 'encrypted-payload',
          nonce: 'nonce',
          authTag: 'tag',
          attempts,
        }),
      },
      recoveryToken: { findFirst: jest.fn() },
    };
    const authCrypto = {
      decryptRecoveryPayload: jest.fn().mockReturnValue(JSON.stringify(payload)),
    };
    const service = new RecoveryNotificationService(
      prisma as never,
      authCrypto as never,
      { sendRecoveryNotice } as never,
    );
    return { service, prisma, authCrypto, sendRecoveryNotice };
  }

  it('encrypts recovery notification contents and HMACs the recipient', async () => {
    const crypto = new AuthCryptoService(new ConfigService({
      JWT_SECRET: 'recovery-notification-test-secret-that-is-long-enough',
    }));
    const create = jest.fn<(args: { data: StoredNotification }) => Promise<unknown>>()
      .mockResolvedValue({ id: 'notice-1' });
    const service = new RecoveryNotificationService(
      { recoveryNotification: { create } } as never,
      crypto,
      { sendRecoveryNotice: jest.fn() } as never,
    );
    const transaction = { recoveryNotification: { create } };

    await service.enqueue(transaction as never, {
      requestId: 'request-1',
      email: 'person@example.test',
      eventType: 'password-reset',
      token: 'raw-recovery-token',
      expiresAt: new Date('2026-11-07T12:00:00.000Z'),
    });

    const stored = create.mock.calls[0][0].data;
    expect(stored.recipientHash).not.toContain('person@example.test');
    expect(stored.ciphertext).not.toContain('raw-recovery-token');
    expect(stored.ciphertext).not.toContain('person@example.test');
    expect(crypto.decryptRecoveryPayload({
      ciphertext: stored.ciphertext,
      nonce: stored.nonce,
      authTag: stored.authTag,
      keyVersion: 'v1',
    })).toContain('raw-recovery-token');
  });

  it('queues secret-free security notices through the encrypted outbox', async () => {
    const crypto = new AuthCryptoService(new ConfigService({
      JWT_SECRET: 'recovery-notification-test-secret-that-is-long-enough',
    }));
    const create = jest.fn<(args: { data: StoredNotification }) => Promise<unknown>>()
      .mockResolvedValue({ id: 'notice-2' });
    const service = new RecoveryNotificationService(
      { recoveryNotification: { create } } as never,
      crypto,
      { sendRecoveryNotice: jest.fn() } as never,
    );
    const transaction = { recoveryNotification: { create } };

    await service.enqueueSecurityNotice(transaction as never, {
      email: 'person@example.test',
      eventType: 'mfa-backup-code-used',
    });

    const stored = create.mock.calls[0][0].data;
    expect(stored.recipientHash).not.toContain('person@example.test');
    expect(stored.eventType).toBe('mfa-backup-code-used');
    expect(crypto.decryptRecoveryPayload({
      ciphertext: stored.ciphertext,
      nonce: stored.nonce,
      authTag: stored.authTag,
      keyVersion: 'v1',
    })).toBe(JSON.stringify({
      email: 'person@example.test',
      eventType: 'mfa-backup-code-used',
      expiresAt: undefined,
    }));
  });

  it('does not send or mutate recovery notifications in test environments', async () => {
    const findMany = jest.fn();
    const updateMany = jest.fn();
    const service = new RecoveryNotificationService(
      {
        recoveryNotification: { findMany, updateMany },
      } as never,
      {} as never,
      { sendRecoveryNotice: jest.fn() } as never,
    );

    await service.dispatchPending();

    expect(findMany).not.toHaveBeenCalled();
    expect(updateMany).not.toHaveBeenCalled();
  });

  it('marks successfully delivered notices as delivered', async () => {
    process.env.NODE_ENV = 'production';
    process.env.APP_ENV = 'production';
    jest.useFakeTimers();
    jest.setSystemTime(new Date('2026-11-19T08:00:00.000Z'));
    const { service, prisma, sendRecoveryNotice } = createDispatcher({
      email: 'person@example.test',
      eventType: 'mfa-enabled',
    });

    await service.dispatchPending();

    expect(sendRecoveryNotice).toHaveBeenCalledWith({
      email: 'person@example.test',
      eventType: 'mfa-enabled',
      expiresAt: undefined,
    });
    expect(prisma.recoveryNotification.update).toHaveBeenCalledWith({
      where: { id: 'notice-1' },
      data: {
        status: 'DELIVERED',
        deliveredAt: new Date('2026-11-19T08:00:00.000Z'),
        lastFailureCode: null,
      },
    });
  });

  it('retries a failed delivery and transitions the notice to delivered on success', async () => {
    process.env.NODE_ENV = 'production';
    process.env.APP_ENV = 'production';
    jest.useFakeTimers();
    const now = new Date('2026-11-19T08:00:00.000Z');
    jest.setSystemTime(now);
    const { service, prisma, sendRecoveryNotice } = createDispatcher({
      email: 'person@example.test',
      eventType: 'password-changed',
    });
    prisma.recoveryNotification.findUniqueOrThrow
      .mockResolvedValueOnce({
        ciphertext: 'encrypted-payload',
        nonce: 'nonce',
        authTag: 'tag',
        attempts: 1,
      })
      .mockResolvedValueOnce({
        ciphertext: 'encrypted-payload',
        nonce: 'nonce',
        authTag: 'tag',
        attempts: 2,
      });
    sendRecoveryNotice.mockResolvedValueOnce(false).mockResolvedValueOnce(true);

    await service.dispatchPending();

    expect(prisma.recoveryNotification.update).toHaveBeenNthCalledWith(1, {
      where: { id: 'notice-1' },
      data: {
        status: 'PENDING',
        availableAt: new Date(now.getTime() + 120_000),
        lastFailureCode: 'delivery_failed',
      },
    });

    await service.dispatchPending();

    expect(sendRecoveryNotice).toHaveBeenCalledTimes(2);
    expect(prisma.recoveryNotification.update).toHaveBeenNthCalledWith(2, {
      where: { id: 'notice-1' },
      data: {
        status: 'DELIVERED',
        deliveredAt: now,
        lastFailureCode: null,
      },
    });
  });

  it('marks the final failed attempt without logging delivery error details', async () => {
    process.env.NODE_ENV = 'production';
    process.env.APP_ENV = 'production';
    const { service, prisma, sendRecoveryNotice } = createDispatcher(
      { email: 'person@example.test', eventType: 'mfa-backup-code-used' },
      5,
    );
    const warning = jest.spyOn(Logger.prototype, 'warn').mockImplementation(() => undefined);
    sendRecoveryNotice.mockRejectedValue(new Error('raw password and TOTP secret'));

    await service.dispatchPending();

    expect(prisma.recoveryNotification.update).toHaveBeenCalledWith({
      where: { id: 'notice-1' },
      data: {
        status: 'FAILED',
        availableAt: expect.any(Date),
        lastFailureCode: 'delivery_failed',
      },
    });
    expect(warning).toHaveBeenCalledWith(
      'Recovery notification notice-1 delivery attempt failed.',
    );
    expect(JSON.stringify(warning.mock.calls)).not.toContain('raw password');
    expect(JSON.stringify(warning.mock.calls)).not.toContain('TOTP secret');
  });
});
