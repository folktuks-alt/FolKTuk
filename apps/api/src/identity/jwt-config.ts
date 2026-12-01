import type { JwtModuleOptions } from '@nestjs/jwt';
import { validateMfaTotpKeyConfiguration } from './mfa-totp-keyring';

export const JWT_ALGORITHM = 'HS256' as const;
export const MIN_JWT_SECRET_LENGTH = 32;

const KNOWN_JWT_PLACEHOLDERS = [
  'replace-with-a-minimum-32-character-secret',
  'local-development-secret',
  'folktuk-dev-secret-key-2026',
];

export function validateEnvironment(config: Record<string, unknown>) {
  const secret =
    typeof config.JWT_SECRET === 'string' ? config.JWT_SECRET.trim() : '';
  if (
    secret.length < MIN_JWT_SECRET_LENGTH ||
    KNOWN_JWT_PLACEHOLDERS.includes(secret)
  ) {
    throw new Error(
      `JWT_SECRET must be configured with at least ${MIN_JWT_SECRET_LENGTH} characters.`,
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
    let parsedUrl: URL;
    try {
      parsedUrl = new URL(webAppUrl);
    } catch {
      throw new Error('WEB_APP_URL must be a valid web origin.');
    }
    const isLocalHttp =
      parsedUrl.protocol === 'http:' &&
      ['localhost', '127.0.0.1'].includes(parsedUrl.hostname);
    if (
      !['https:', 'http:'].includes(parsedUrl.protocol) ||
      (parsedUrl.protocol !== 'https:' && !isLocalHttp) ||
      parsedUrl.username ||
      parsedUrl.password ||
      parsedUrl.pathname !== '/' ||
      parsedUrl.search ||
      parsedUrl.hash
    ) {
      throw new Error(
        'WEB_APP_URL must be an HTTPS origin (HTTP is allowed only for localhost).',
      );
    }
  }

  validateMfaTotpKeyConfiguration(config, secret);
  return config;
}

export function jwtModuleOptions(secret: string): JwtModuleOptions {
  return {
    secret,
    signOptions: { algorithm: JWT_ALGORITHM },
    verifyOptions: { algorithms: [JWT_ALGORITHM] },
  };
}
