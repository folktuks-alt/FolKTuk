import { Logger } from '@nestjs/common';
import { afterEach, beforeEach, describe, expect, it, jest } from '@jest/globals';
import { ScheduleModule, CronExpression } from '@nestjs/schedule';
import { MODULE_METADATA } from '@nestjs/common/constants';
import { IdentityModule } from './identity.module';
import { AuditRetentionService } from './audit-retention.service';

const MILLISECONDS_PER_DAY = 24 * 60 * 60 * 1000;

describe('AuditRetentionService', () => {
  const originalNodeEnv = process.env.NODE_ENV;
  const originalAppEnv = process.env.APP_ENV;
  const originalWebAppUrl = process.env.WEB_APP_URL;

  beforeEach(() => {
    process.env.NODE_ENV = 'production';
    process.env.APP_ENV = 'production';
    process.env.WEB_APP_URL = 'https://folktuk.example.test';
  });

  afterEach(() => {
    if (originalNodeEnv === undefined) delete process.env.NODE_ENV;
    else process.env.NODE_ENV = originalNodeEnv;
    if (originalAppEnv === undefined) delete process.env.APP_ENV;
    else process.env.APP_ENV = originalAppEnv;
    if (originalWebAppUrl === undefined) delete process.env.WEB_APP_URL;
    else process.env.WEB_APP_URL = originalWebAppUrl;
    jest.useRealTimers();
    jest.restoreAllMocks();
  });

  it('does not execute global cleanup in test environments', async () => {
    process.env.NODE_ENV = 'test';
    const deleteMany = jest.fn();
    const service = new AuditRetentionService({
      authAuditEvent: { deleteMany },
      verificationAuditEvent: { deleteMany },
    } as never);

    await service.handleAuditCleanup();

    expect(deleteMany).not.toHaveBeenCalled();
  });

  it('is scheduled daily and registered once in the application modules', async () => {
    const cronOptions = Reflect.getMetadataKeys(AuditRetentionService.prototype.handleAuditCleanup)
      .map((key) => Reflect.getMetadata(key, AuditRetentionService.prototype.handleAuditCleanup))
      .find((metadata) => metadata?.cronTime === CronExpression.EVERY_DAY_AT_MIDNIGHT);
    const originalJwtSecret = process.env.JWT_SECRET;
    const originalMfaActiveKeyVersion = process.env.MFA_TOTP_ACTIVE_KEY_VERSION;
    const originalMfaKeyring = process.env.MFA_TOTP_KEYRING_JSON;
    const originalMediaEnvironment = {
      GCP_PROJECT_ID: process.env.GCP_PROJECT_ID,
      GCS_QUARANTINE_BUCKET: process.env.GCS_QUARANTINE_BUCKET,
      GCS_APPROVED_BUCKET: process.env.GCS_APPROVED_BUCKET,
      PUBSUB_MEDIA_SUBSCRIPTION: process.env.PUBSUB_MEDIA_SUBSCRIPTION,
      MEDIA_SCANNER_URL: process.env.MEDIA_SCANNER_URL,
      MEDIA_SCANNER_AUDIENCE: process.env.MEDIA_SCANNER_AUDIENCE,
    };
    process.env.JWT_SECRET = originalJwtSecret ?? 'test-only-scheduler-metadata-secret-32';
    process.env.MFA_TOTP_ACTIVE_KEY_VERSION = 'test-scheduler-v1';
    process.env.MFA_TOTP_KEYRING_JSON = JSON.stringify({
      'test-scheduler-v1': Buffer.alloc(32, 1).toString('base64url'),
    });
    process.env.GCP_PROJECT_ID = 'test-media-project';
    process.env.GCS_QUARANTINE_BUCKET = 'test-quarantine';
    process.env.GCS_APPROVED_BUCKET = 'test-approved';
    process.env.PUBSUB_MEDIA_SUBSCRIPTION = 'test-media-subscription';
    process.env.MEDIA_SCANNER_URL = 'https://scanner.example.test';
    process.env.MEDIA_SCANNER_AUDIENCE = 'test-scanner';
    let AppModule: typeof import('../app.module').AppModule;
    try {
      ({ AppModule } = await import('../app.module'));
    } finally {
      if (originalJwtSecret === undefined) delete process.env.JWT_SECRET;
      else process.env.JWT_SECRET = originalJwtSecret;
      if (originalMfaActiveKeyVersion === undefined) {
        delete process.env.MFA_TOTP_ACTIVE_KEY_VERSION;
      } else {
        process.env.MFA_TOTP_ACTIVE_KEY_VERSION = originalMfaActiveKeyVersion;
      }
      if (originalMfaKeyring === undefined) delete process.env.MFA_TOTP_KEYRING_JSON;
      else process.env.MFA_TOTP_KEYRING_JSON = originalMfaKeyring;
      for (const [key, value] of Object.entries(originalMediaEnvironment)) {
        if (value === undefined) delete process.env[key];
        else process.env[key] = value;
      }
    }
    const applicationImports = Reflect.getMetadata(MODULE_METADATA.IMPORTS, AppModule) as Array<{
      module?: unknown;
    }>;
    const identityProviders = Reflect.getMetadata(
      MODULE_METADATA.PROVIDERS,
      IdentityModule,
    ) as unknown[];

    expect(cronOptions).toMatchObject({
      cronTime: CronExpression.EVERY_DAY_AT_MIDNIGHT,
    });
    expect(applicationImports.filter((entry) => entry?.module === ScheduleModule)).toHaveLength(1);
    expect(identityProviders).toContain(AuditRetentionService);
  });

  it('deletes only audit events strictly older than 180 days', async () => {
    const now = new Date('2026-11-07T12:00:00.000Z');
    jest.useFakeTimers();
    jest.setSystemTime(now);
    const deleteMany = jest.fn<(...args: unknown[]) => Promise<unknown>>().mockResolvedValue({ count: 2 });
    const deleteVerification = jest.fn<(...args: unknown[]) => Promise<unknown>>().mockResolvedValue({ count: 3 });
    const logger = jest.spyOn(Logger.prototype, 'log').mockImplementation(() => undefined);
    const service = new AuditRetentionService({
      authAuditEvent: { deleteMany },
      verificationAuditEvent: { deleteMany: deleteVerification },
    } as never);

    await service.handleAuditCleanup();

    expect(deleteMany).toHaveBeenCalledWith({
      where: {
        createdAt: {
          lt: new Date(now.getTime() - 180 * MILLISECONDS_PER_DAY),
        },
      },
    });
    expect(deleteVerification).toHaveBeenCalledWith({
      where: {
        createdAt: {
          lt: new Date(now.getTime() - 180 * MILLISECONDS_PER_DAY),
        },
      },
    });
    expect(logger).toHaveBeenCalledWith(
      'Deleted 5 expired authentication and verification audit events.',
    );
  });

  it('retains an event exactly at the 180-day cutoff', async () => {
    const now = new Date('2026-11-07T12:00:00.000Z');
    const cutoff = new Date(now.getTime() - 180 * MILLISECONDS_PER_DAY);
    jest.useFakeTimers();
    jest.setSystemTime(now);
    const cutoffEvent = { createdAt: cutoff };
    const deleteMany = jest.fn<(args: {
      where: { createdAt: { lt: Date } };
    }) => { count: number }>().mockImplementation(({ where }) => ({
      count: [cutoffEvent].filter((event) => event.createdAt < where.createdAt.lt).length,
    }));
    const service = new AuditRetentionService({
      authAuditEvent: { deleteMany },
      verificationAuditEvent: { deleteMany: jest.fn<(...args: unknown[]) => Promise<unknown>>().mockResolvedValue({ count: 0 }) },
    } as never);

    await service.handleAuditCleanup();

    expect(deleteMany).toHaveBeenCalledWith({
      where: { createdAt: { lt: cutoff } },
    });
    await expect(Promise.resolve(cutoffEvent.createdAt < cutoff)).resolves.toBe(false);
  });

  it('logs and rethrows cleanup failures without logging success', async () => {
    const failure = new Error('database unavailable');
    const deleteMany = jest.fn<(...args: unknown[]) => Promise<unknown>>().mockRejectedValue(failure);
    const errorLogger = jest.spyOn(Logger.prototype, 'error').mockImplementation(() => undefined);
    const successLogger = jest.spyOn(Logger.prototype, 'log').mockImplementation(() => undefined);
    const service = new AuditRetentionService({
      authAuditEvent: { deleteMany },
      verificationAuditEvent: { deleteMany: jest.fn<(...args: unknown[]) => Promise<unknown>>().mockResolvedValue({ count: 0 }) },
    } as never);

    await expect(service.handleAuditCleanup()).rejects.toBe(failure);

    expect(errorLogger).toHaveBeenCalledWith(
      'Authentication and verification audit-event cleanup failed.',
    );
    expect(successLogger).not.toHaveBeenCalled();
  });
});
