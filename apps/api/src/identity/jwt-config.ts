import type { JwtModuleOptions } from '@nestjs/jwt';
import { validateMfaTotpKeyConfiguration } from './mfa-totp-keyring';
import { validateMediaEnvironment } from '../media/media-config';

export const JWT_ALGORITHM = 'HS256' as const;
export const MIN_JWT_SECRET_LENGTH = 32;

const KNOWN_JWT_PLACEHOLDERS = [
  'replace-with-a-minimum-32-character-secret',
  'local-development-secret',
  'folktuk-dev-secret-key-2026',
];

export function validateEnvironment(config: Record<string, unknown>) {
  const mfaRateLimitAttempts = config.MFA_RATE_LIMIT_MAX_ATTEMPTS;
  if (mfaRateLimitAttempts !== undefined) {
    const value = typeof mfaRateLimitAttempts === 'number'
      ? String(mfaRateLimitAttempts)
      : mfaRateLimitAttempts;
    if (
      typeof value !== 'string' ||
      !/^[1-9]\d*$/.test(value) ||
      Number(value) > 100
    ) {
      throw new Error('MFA_RATE_LIMIT_MAX_ATTEMPTS must be an integer from 1 to 100.');
    }
  }

  const jwtSecretValue = typeof config.JWT_SECRET === 'string'
    ? config.JWT_SECRET
    : '';
  const jwtSecret = jwtSecretValue.trim();

  if (
    jwtSecret.length < MIN_JWT_SECRET_LENGTH ||
    KNOWN_JWT_PLACEHOLDERS.includes(jwtSecret)
  ) {
    throw new Error(
      `JWT_SECRET must be configured with at least ${MIN_JWT_SECRET_LENGTH} characters`,
    );
  }

  const webAppUrl = typeof config.WEB_APP_URL === 'string'
    ? config.WEB_APP_URL.trim()
    : '';
  if (
    (config.APP_ENV === 'production' || config.APP_ENV === 'staging') &&
    !webAppUrl
  ) {
    throw new Error(`WEB_APP_URL must be configured for ${config.APP_ENV}.`);
  }
  if (webAppUrl) {
    let parsedWebAppUrl: URL;
    try {
      parsedWebAppUrl = new URL(webAppUrl);
    } catch {
      throw new Error('WEB_APP_URL must be a valid web origin.');
    }
    const isLocalHttp =
      parsedWebAppUrl.protocol === 'http:' &&
      ['localhost', '127.0.0.1'].includes(parsedWebAppUrl.hostname);
    if (
      !['https:', 'http:'].includes(parsedWebAppUrl.protocol) ||
      (parsedWebAppUrl.protocol !== 'https:' && !isLocalHttp) ||
      parsedWebAppUrl.username ||
      parsedWebAppUrl.password ||
      parsedWebAppUrl.pathname !== '/' ||
      parsedWebAppUrl.search ||
      parsedWebAppUrl.hash
    ) {
      throw new Error('WEB_APP_URL must be an HTTPS origin (HTTP is allowed only for localhost).');
    }
  }

  if (config.APP_ENV === 'staging') {
    const apiOrigin = typeof config.NEXT_PUBLIC_API_URL === 'string'
      ? config.NEXT_PUBLIC_API_URL.trim()
      : '';
    if (apiOrigin !== 'https://api-staging.folktuk.com') {
      throw new Error(
        'NEXT_PUBLIC_API_URL must be https://api-staging.folktuk.com for Staging.',
      );
    }
    if (webAppUrl !== 'https://staging.folktuk.com') {
      throw new Error(
        'WEB_APP_URL must be https://staging.folktuk.com for Staging.',
      );
    }
    if (config.STAGING_COOKIE_SITE !== 'folktuk.com') {
      throw new Error(
        'STAGING_COOKIE_SITE must be folktuk.com for Staging.',
      );
    }
  }

  const webhookUrl = typeof config.EMAIL_VERIFICATION_WEBHOOK_URL === 'string'
    ? config.EMAIL_VERIFICATION_WEBHOOK_URL.trim()
    : '';
  const webhookSecret = typeof config.EMAIL_VERIFICATION_WEBHOOK_SECRET === 'string'
    ? config.EMAIL_VERIFICATION_WEBHOOK_SECRET.trim()
    : '';
  if (Boolean(webhookUrl) !== Boolean(webhookSecret)) {
    throw new Error(
      'EMAIL_VERIFICATION_WEBHOOK_URL and EMAIL_VERIFICATION_WEBHOOK_SECRET must be configured together.',
    );
  }
  if (webhookUrl) {
    let parsedWebhookUrl: URL;
    try {
      parsedWebhookUrl = new URL(webhookUrl);
    } catch {
      throw new Error('EMAIL_VERIFICATION_WEBHOOK_URL must be a valid HTTPS URL.');
    }
    if (
      parsedWebhookUrl.protocol !== 'https:' ||
      parsedWebhookUrl.username ||
      parsedWebhookUrl.password
    ) {
      throw new Error('EMAIL_VERIFICATION_WEBHOOK_URL must be HTTPS without embedded credentials.');
    }
    if (!webAppUrl) {
      throw new Error('WEB_APP_URL must be configured when email verification delivery is enabled.');
    }
    if (parsedWebhookUrl.hostname.toLowerCase() === 'api.resend.com') {
      if (config.APP_ENV !== 'development') {
        throw new Error('Resend email delivery is restricted to APP_ENV=development.');
      }
      const sender = typeof config.EMAIL_VERIFICATION_FROM === 'string'
        ? config.EMAIL_VERIFICATION_FROM.trim()
        : '';
      if (
        webhookUrl !== 'https://api.resend.com/emails' ||
        parsedWebhookUrl.pathname !== '/emails' ||
        parsedWebhookUrl.search ||
        parsedWebhookUrl.hash
      ) {
        throw new Error(
          'Resend EMAIL_VERIFICATION_WEBHOOK_URL must be exactly https://api.resend.com/emails.',
        );
      }
      if (!sender || sender.length > 320 || /[\r\n]/.test(sender)) {
        throw new Error(
          'EMAIL_VERIFICATION_FROM must be a valid Resend sender identity.',
        );
      }
    }
  }

  validateMfaTotpKeyConfiguration(config, jwtSecretValue);
  validateMediaEnvironment(config);
  return config;
}

export function jwtModuleOptions(secret: string): JwtModuleOptions {
  return {
    secret,
    signOptions: { algorithm: JWT_ALGORITHM },
    verifyOptions: { algorithms: [JWT_ALGORITHM] },
  };
}
