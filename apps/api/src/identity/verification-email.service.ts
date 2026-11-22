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
    if (!this.config.get<string>('EMAIL_VERIFICATION_WEBHOOK_URL')) return false;
    return this.deliver({
      email,
      purpose: 'activation',
      verificationUrl: this.verificationUrl(token),
      expiresAt: expiresAt.toISOString(),
    });
  }

  async sendEmailChangeConfirmation(
    email: string,
    token: string,
    expiresAt: Date,
    side: 'current' | 'proposed',
  ) {
    return this.deliver({
      email,
      purpose: 'email-change-confirmation',
      confirmationFor: side,
      verificationUrl: this.verificationUrl(token, 'email-change'),
      expiresAt: expiresAt.toISOString(),
    });
  }

  async sendEmailChangeNotice(email: string, changedTo: string) {
    return this.deliver({
      email,
      purpose: 'email-change-completed',
      changedTo,
    });
  }

  async sendAccountLifecycleNotice(
    email: string,
    eventType: string,
    deletionScheduledAt?: Date,
  ) {
    return this.deliver({
      email,
      purpose: eventType,
      ...(deletionScheduledAt
        ? { deletionScheduledAt: deletionScheduledAt.toISOString() }
        : {}),
    });
  }

  async sendRecoveryNotice(input: {
    email: string;
    eventType: string;
    token?: string;
    caseId?: string;
    expiresAt?: Date;
  }) {
    const message: Record<string, string> = {
      email: input.email,
      purpose: input.eventType,
    };
    if (input.caseId) message.caseReference = input.caseId;
    if (input.expiresAt) message.expiresAt = input.expiresAt.toISOString();
    if (input.token) {
      const flow = input.eventType === 'lost-email-confirmation'
        ? 'lost-email-confirmation'
        : input.eventType === 'case-access'
          ? 'case-access'
          : 'password-reset';
      const path = flow === 'password-reset' ? '/recover/password' : '/recover/case';
      message.verificationUrl = this.recoveryUrl(path, {
        flow,
        ...(input.caseId ? { caseId: input.caseId } : {}),
        token: input.token,
      });
    }
    return this.deliver(message);
  }

  private verificationUrl(token: string, flow = 'activation') {
    const webAppUrl = this.config.get<string>('WEB_APP_URL');
    if (!webAppUrl) {
      throw new ServiceUnavailableException('Verification email delivery is unavailable.');
    }
    try {
      const webOrigin = new URL(webAppUrl);
      if (
        webOrigin.protocol !== 'https:' &&
        !(webOrigin.protocol === 'http:' && ['localhost', '127.0.0.1'].includes(webOrigin.hostname))
      ) {
        throw new Error('Invalid web application origin.');
      }
      const verificationUrl = new URL('/verify-email', webOrigin);
      verificationUrl.hash = new URLSearchParams(
        flow === 'activation' ? { token } : { flow, token },
      ).toString();
      return verificationUrl.toString();
    } catch {
      throw new ServiceUnavailableException('Verification email delivery is unavailable.');
    }
  }

  private recoveryUrl(path: string, fragment: Record<string, string>) {
    const webAppUrl = this.config.get<string>('WEB_APP_URL');
    if (!webAppUrl) {
      throw new ServiceUnavailableException('Recovery email delivery is unavailable.');
    }
    try {
      const webOrigin = new URL(webAppUrl);
      if (
        webOrigin.protocol !== 'https:' &&
        !(webOrigin.protocol === 'http:' && ['localhost', '127.0.0.1'].includes(webOrigin.hostname))
      ) {
        throw new Error('Invalid web application origin.');
      }
      const url = new URL(path, webOrigin);
      url.hash = new URLSearchParams(fragment).toString();
      return url.toString();
    } catch {
      throw new ServiceUnavailableException('Recovery email delivery is unavailable.');
    }
  }

  private async deliver(message: Record<string, string>) {
    const webhook = this.config.get<string>('EMAIL_VERIFICATION_WEBHOOK_URL');
    if (!webhook) return false;
    const webhookSecret = this.config.get<string>('EMAIL_VERIFICATION_WEBHOOK_SECRET');
    const webAppUrl = this.config.get<string>('WEB_APP_URL');
    if (!webhookSecret || !webAppUrl) {
      throw new ServiceUnavailableException('Verification email delivery is unavailable.');
    }

    let webhookUrl: URL;
    try {
      webhookUrl = new URL(webhook);
      if (webhookUrl.username || webhookUrl.password) {
        throw new Error('Webhook credentials must be configured as a secret.');
      }
      new URL(webAppUrl);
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
        body: JSON.stringify(message),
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
