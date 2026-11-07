import { Injectable, ServiceUnavailableException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';

@Injectable()
export class VerificationEmailService {
  constructor(private readonly config: ConfigService) {}

  isConfigured() {
    return Boolean(
      this.config.get<string>('EMAIL_VERIFICATION_WEBHOOK_URL') &&
      this.config.get<string>('EMAIL_VERIFICATION_WEBHOOK_SECRET') &&
      this.config.get<string>('WEB_APP_URL'),
    );
  }

  async send(email: string, token: string, expiresAt: Date) {
    const webhook = this.config.get<string>('EMAIL_VERIFICATION_WEBHOOK_URL');
    if (!webhook) return false;
    const webhookSecret = this.config.get<string>('EMAIL_VERIFICATION_WEBHOOK_SECRET');
    const webAppUrl = this.config.get<string>('WEB_APP_URL');
    if (!webhookSecret || !webAppUrl) {
      throw new ServiceUnavailableException('Verification email delivery is unavailable.');
    }

    let webhookUrl: URL;
    let verificationUrl: URL;
    try {
      webhookUrl = new URL(webhook);
      if (webhookUrl.username || webhookUrl.password) {
        throw new Error('Webhook credentials must be configured as a secret.');
      }
      const webOrigin = new URL(webAppUrl);
      if (
        webOrigin.protocol !== 'https:' &&
        !(webOrigin.protocol === 'http:' && ['localhost', '127.0.0.1'].includes(webOrigin.hostname))
      ) {
        throw new Error('Invalid web application origin.');
      }
      verificationUrl = new URL('/verify-email', webOrigin);
      verificationUrl.hash = new URLSearchParams({ token }).toString();
    } catch {
      throw new ServiceUnavailableException('Verification email delivery is unavailable.');
    }
    if (webhookUrl.protocol !== 'https:') {
      throw new ServiceUnavailableException('Verification email delivery is unavailable.');
    }

    let response: Response;
    try {
      response = await fetch(webhookUrl, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${webhookSecret}`,
        },
        body: JSON.stringify({
          email,
          verificationUrl: verificationUrl.toString(),
          expiresAt: expiresAt.toISOString(),
        }),
        redirect: 'error',
        signal: AbortSignal.timeout(10_000),
      });
    } catch {
      throw new ServiceUnavailableException('Verification email delivery is unavailable.');
    }
    if (!response.ok) {
      throw new ServiceUnavailableException('Verification email delivery is unavailable.');
    }
    return true;
  }
}
