import { ForbiddenException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { describe, expect, it, jest } from '@jest/globals';
import { PostsGateway } from '../posts/posts.gateway';
import { JwtAuthGuard } from './guards/jwt-auth.guard';
import { jwtModuleOptions, validateEnvironment } from './jwt-config';

const validSecret = 'a'.repeat(32);
const validMediaConfig = {
  GCP_PROJECT_ID: 'test-media-project',
  GCS_QUARANTINE_BUCKET: 'test-quarantine',
  GCS_APPROVED_BUCKET: 'test-approved',
  PUBSUB_MEDIA_SUBSCRIPTION: 'test-media-subscription',
  MEDIA_SCANNER_URL: 'https://scanner.example.test',
  MEDIA_SCANNER_AUDIENCE: 'test-scanner',
};

describe('JWT security configuration', () => {
  it.each([
    ['missing', {}],
    ['empty', { JWT_SECRET: '' }],
    ['short', { JWT_SECRET: 'too-short' }],
    ['example placeholder', { JWT_SECRET: 'replace-with-a-minimum-32-character-secret' }],
    ['development placeholder', { JWT_SECRET: 'folktuk-dev-secret-key-2026' }],
  ])('rejects a %s secret', (_label, config) => {
    expect(() => validateEnvironment(config)).toThrow();
  });

  it('accepts a configured secret', () => {
    expect(validateEnvironment({ JWT_SECRET: validSecret }).JWT_SECRET).toBe(validSecret);
  });

  it('accepts bounded MFA failure thresholds and rejects invalid values', () => {
    expect(validateEnvironment({
      JWT_SECRET: validSecret,
      MFA_RATE_LIMIT_MAX_ATTEMPTS: '12',
    }).MFA_RATE_LIMIT_MAX_ATTEMPTS).toBe('12');
    for (const value of ['0', '-1', '1.5', '101', 'unlimited']) {
      expect(() => validateEnvironment({
        JWT_SECRET: validSecret,
        MFA_RATE_LIMIT_MAX_ATTEMPTS: value,
      })).toThrow('MFA_RATE_LIMIT_MAX_ATTEMPTS');
    }
  });

  it('requires a valid HTTPS web origin in production', () => {
    const productionTotpConfiguration = {
      MFA_TOTP_ACTIVE_KEY_VERSION: 'v1',
      MFA_TOTP_KEYRING_JSON: JSON.stringify({
        v1: Buffer.alloc(32, 0x31).toString('base64url'),
      }),
    };

    expect(() => validateEnvironment({
      JWT_SECRET: validSecret,
      APP_ENV: 'production',
    })).toThrow('WEB_APP_URL must be configured for production.');
    expect(() => validateEnvironment({
      JWT_SECRET: validSecret,
      APP_ENV: 'production',
      WEB_APP_URL: 'http://app.example.com',
    })).toThrow('HTTPS origin');
    expect(validateEnvironment({
      JWT_SECRET: validSecret,
      APP_ENV: 'production',
      WEB_APP_URL: 'https://app.example.com',
      ...productionTotpConfiguration,
      ...validMediaConfig,
    }).WEB_APP_URL).toBe('https://app.example.com');
  });

  it('requires a valid HTTPS web origin and independent TOTP key ring in Staging', () => {
    const stagingConfig = {
      JWT_SECRET: validSecret,
      APP_ENV: 'staging',
      NODE_ENV: 'production',
      WEB_APP_URL: 'https://staging.folktuk.com',
      NEXT_PUBLIC_API_URL: 'https://api-staging.folktuk.com',
      STAGING_COOKIE_SITE: 'folktuk.com',
      ...validMediaConfig,
    };
    const stagingTotpConfiguration = {
      MFA_TOTP_ACTIVE_KEY_VERSION: 'staging-v1',
      MFA_TOTP_KEYRING_JSON: JSON.stringify({
        'staging-v1': Buffer.alloc(32, 0x32).toString('base64url'),
      }),
    };

    expect(() => validateEnvironment({
      JWT_SECRET: validSecret,
      APP_ENV: 'staging',
    })).toThrow('WEB_APP_URL must be configured for staging.');
    expect(() => validateEnvironment({
      ...stagingConfig,
      WEB_APP_URL: 'http://staging.folktuk.com',
      ...stagingTotpConfiguration,
    })).toThrow('HTTPS origin');
    expect(() => validateEnvironment(stagingConfig))
      .toThrow('MFA_TOTP_KEYRING_JSON must contain');
    expect(validateEnvironment({
      ...stagingConfig,
      ...stagingTotpConfiguration,
    }).WEB_APP_URL).toBe('https://staging.folktuk.com');
  });

  it('requires an independent versioned TOTP key ring in production', () => {
    const productionConfig = {
      JWT_SECRET: validSecret,
      APP_ENV: 'production',
      WEB_APP_URL: 'https://app.example.com',
      ...validMediaConfig,
    };

    expect(() => validateEnvironment(productionConfig))
      .toThrow('MFA_TOTP_KEYRING_JSON must contain');

    const validKeyRing = {
      ...productionConfig,
      MFA_TOTP_ACTIVE_KEY_VERSION: 'v1',
      MFA_TOTP_KEYRING_JSON: JSON.stringify({
        v1: Buffer.alloc(32, 0x31).toString('base64url'),
      }),
    };
    expect(validateEnvironment(validKeyRing)).toMatchObject({
      MFA_TOTP_ACTIVE_KEY_VERSION: 'v1',
    });

    expect(() => validateEnvironment({
      ...productionConfig,
      MFA_TOTP_ACTIVE_KEY_VERSION: 'v1',
      MFA_TOTP_KEYRING_JSON: JSON.stringify({
        v1: Buffer.from(validSecret, 'utf8').toString('base64url'),
      }),
    })).toThrow('independent of JWT');
  });

  it('requires a complete secure verification webhook configuration', () => {
    expect(() => validateEnvironment({
      JWT_SECRET: validSecret,
      EMAIL_VERIFICATION_WEBHOOK_URL: 'https://mailer.example.test/hook',
    })).toThrow('must be configured together');
    expect(() => validateEnvironment({
      JWT_SECRET: validSecret,
      EMAIL_VERIFICATION_WEBHOOK_URL: 'http://mailer.example.test/hook',
      EMAIL_VERIFICATION_WEBHOOK_SECRET: 'webhook-secret',
      WEB_APP_URL: 'http://localhost:3001',
    })).toThrow('must be HTTPS');
    expect(validateEnvironment({
      JWT_SECRET: validSecret,
      EMAIL_VERIFICATION_WEBHOOK_URL: 'https://mailer.example.test/hook',
      EMAIL_VERIFICATION_WEBHOOK_SECRET: 'webhook-secret',
      WEB_APP_URL: 'http://localhost:3001',
    }).EMAIL_VERIFICATION_WEBHOOK_URL).toBe('https://mailer.example.test/hook');
  });

  it('requires a configured sender and exact Resend API endpoint when using Resend', () => {
    const config = {
      APP_ENV: 'development',
      JWT_SECRET: validSecret,
      EMAIL_VERIFICATION_WEBHOOK_URL: 'https://api.resend.com/emails',
      EMAIL_VERIFICATION_WEBHOOK_SECRET: 'test-only-placeholder',
      WEB_APP_URL: 'http://localhost:3001',
      ...validMediaConfig,
    };

    expect(() => validateEnvironment(config)).toThrow(
      'EMAIL_VERIFICATION_FROM must be a valid Resend sender identity.',
    );
    expect(validateEnvironment({
      ...config,
      EMAIL_VERIFICATION_FROM: 'FolkTuk Development <noreply@example.test>',
    }).EMAIL_VERIFICATION_WEBHOOK_URL).toBe('https://api.resend.com/emails');
    expect(() => validateEnvironment({
      ...config,
      APP_ENV: 'production',
    })).toThrow('Resend email delivery is restricted to APP_ENV=development.');
    expect(() => validateEnvironment({
      ...config,
      EMAIL_VERIFICATION_WEBHOOK_URL: 'https://api.resend.com/other',
      EMAIL_VERIFICATION_FROM: 'noreply@example.test',
    })).toThrow('must be exactly https://api.resend.com/emails');
  });

  it('configures HS256 for signing and verification', () => {
    expect(jwtModuleOptions(validSecret)).toEqual({
      secret: validSecret,
      signOptions: { algorithm: 'HS256' },
      verifyOptions: { algorithms: ['HS256'] },
    });
  });

  it('verifies a signed token consistently through HTTP and WebSocket authentication', async () => {
    const jwtService = new JwtService(jwtModuleOptions(validSecret));
    const token = await jwtService.signAsync({
      userId: 'user-1',
      email: 'user@example.com',
      sid: 'session-1',
    });
    const request = {
      headers: { authorization: ['Bearer ', token].join('') },
      url: '/posts',
      user: undefined,
    };
    let handshakeMiddleware: ((socket: never, next: (error?: Error) => void) => void) | undefined;
    const socket = {
      id: 'socket-1',
      data: {},
      handshake: { auth: { token } },
      join: jest.fn(),
      disconnect: jest.fn(),
      use: jest.fn(),
      once: jest.fn(),
    };
    const prisma = {
      authSession: { findFirst: jest.fn<(...args: unknown[]) => Promise<unknown>>().mockResolvedValue({ id: 'session-1' }) },
      policyAcceptance: {
        findMany: jest.fn<(...args: unknown[]) => Promise<unknown>>().mockResolvedValue([
          { policyId: 'terms-of-use', version: '1.0' },
          { policyId: 'privacy-policy', version: '1.0' },
        ]),
      },
    };
    const authGuard = new JwtAuthGuard(jwtService, prisma as never);
    const gateway = new PostsGateway(authGuard);
    gateway.afterInit({
      use: (middleware: typeof handshakeMiddleware) => {
        handshakeMiddleware = middleware;
      },
    } as never);

    await expect(authGuard.canActivate({
      switchToHttp: () => ({ getRequest: () => request }),
    } as never)).resolves.toBe(true);
    await new Promise<void>((resolve, reject) => {
      handshakeMiddleware!(socket as never, (error) => error ? reject(error) : resolve());
    });
    await gateway.handleConnection(socket as never);

    expect(request.user).toMatchObject({ userId: 'user-1', email: 'user@example.com' });
    expect(socket.join).toHaveBeenCalledWith('session:session-1');
    expect(socket.disconnect).not.toHaveBeenCalled();
  });

  it('disconnects WebSocket sessions without current policy acceptance', async () => {
    const jwtService = new JwtService(jwtModuleOptions(validSecret));
    const token = await jwtService.signAsync({
      userId: 'user-1',
      email: 'user@example.com',
      sid: 'session-1',
    });
    let handshakeMiddleware: ((socket: never, next: (error?: Error) => void) => void) | undefined;
    const socket = {
      id: 'socket-1',
      data: {},
      handshake: { auth: { token } },
      join: jest.fn(),
      disconnect: jest.fn(),
      use: jest.fn(),
      once: jest.fn(),
    };
    const gateway = new PostsGateway(new JwtAuthGuard(jwtService, {
      authSession: { findFirst: jest.fn<(...args: unknown[]) => Promise<unknown>>().mockResolvedValue({ id: 'session-1' }) },
      policyAcceptance: {
        findMany: jest.fn<(...args: unknown[]) => Promise<unknown>>().mockResolvedValue([
          { policyId: 'terms-of-use', version: '0.9' },
        ]),
      },
    } as never));
    gateway.afterInit({
      use: (middleware: typeof handshakeMiddleware) => {
        handshakeMiddleware = middleware;
      },
    } as never);
    const error = await new Promise<Error | undefined>((resolve) => {
      handshakeMiddleware!(socket as never, resolve);
    });

    expect(error).toBeInstanceOf(Error);
    expect(socket.join).not.toHaveBeenCalled();
  });

  it('blocks restricted routes until current policies are accepted', async () => {
    const jwtService = new JwtService(jwtModuleOptions(validSecret));
    const token = await jwtService.signAsync({
      userId: 'user-1',
      email: 'user@example.com',
      sid: 'session-1',
    });
    const prisma = {
      authSession: { findFirst: jest.fn<(...args: unknown[]) => Promise<unknown>>().mockResolvedValue({ id: 'session-1' }) },
      policyAcceptance: {
        findMany: jest.fn<(...args: unknown[]) => Promise<unknown>>().mockResolvedValue([
          { policyId: 'terms-of-use', version: '0.9' },
        ]),
      },
    };
    const request = {
      url: '/posts',
      headers: { authorization: ['Bearer ', token].join('') },
      user: undefined,
    };

    await expect(new JwtAuthGuard(jwtService, prisma as never).canActivate({
      switchToHttp: () => ({ getRequest: () => request }),
    } as never)).rejects.toBeInstanceOf(ForbiddenException);
  });
});
