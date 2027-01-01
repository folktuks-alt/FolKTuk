import { Injectable, ServiceUnavailableException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';

const RESEND_API_HOST = 'api.resend.com';
const RESEND_API_PATH = '/emails';
const RESEND_API_URL = 'https://api.resend.com/emails';
const RESEND_USER_AGENT = 'FolkTuk-API/0.0.1';

const EMAIL_SUBJECTS: Record<string, string> = {
  activation: 'Verify your FolkTuk email',
  'email-change-confirmation': 'Confirm your FolkTuk email change',
  'email-change-completed': 'Your FolkTuk email address changed',
  'account-deactivated': 'Your FolkTuk account was deactivated',
  'account-deletion-scheduled': 'Your FolkTuk account deletion is scheduled',
  'account-deletion-completed': 'Your FolkTuk account was deleted',
  'password-reset': 'Reset your FolkTuk password',
  'case-access': 'Your FolkTuk recovery case',
  'lost-email-confirmation': 'Confirm your replacement email for FolkTuk',
  'recovery-report-received': 'FolkTuk received your recovery report',
  'appeal-received': 'FolkTuk received your appeal',
  'lost-email-recovered': 'Your FolkTuk email was recovered',
  'lost-email-recovery-approved': 'Your FolkTuk recovery was approved',
  'recovery-denied': 'An update about your FolkTuk recovery',
  'account-restricted': 'A security update about your FolkTuk account',
  'mfa-factor-reset': 'Your FolkTuk MFA settings changed',
  'password-changed': 'Your FolkTuk password changed',
  'mfa-enabled': 'MFA was enabled on your FolkTuk account',
  'mfa-disabled': 'MFA was disabled on your FolkTuk account',
  'mfa-backup-code-used': 'A FolkTuk MFA backup code was used',
  'mfa-backup-codes-regenerated': 'Your FolkTuk MFA backup codes changed',
};

const EMAIL_INTROS: Record<string, string> = {
  activation: 'Verify your email address to activate your FolkTuk account.',
  'email-change-confirmation': 'Confirm this email address to complete your FolkTuk email change.',
  'email-change-completed': 'This is a notice that your FolkTuk email address was changed.',
  'account-deactivated': 'This is a notice that your FolkTuk account was deactivated.',
  'account-deletion-scheduled': 'Your FolkTuk account is scheduled for deletion.',
  'account-deletion-completed': 'This is a notice that your FolkTuk account was deleted.',
  'password-reset': 'A password reset was requested for your FolkTuk account.',
  'case-access': 'Use the secure link to access your FolkTuk recovery case.',
  'lost-email-confirmation': 'Confirm this replacement email for your FolkTuk recovery case.',
  'recovery-report-received': 'FolkTuk received a recovery report associated with your account.',
  'appeal-received': 'FolkTuk received your recovery appeal.',
  'lost-email-recovered': 'This is a notice about email recovery for your FolkTuk account.',
  'lost-email-recovery-approved': 'Your FolkTuk account recovery was approved.',
  'recovery-denied': 'There is an update about your FolkTuk recovery request.',
  'account-restricted': 'There is a security update about your FolkTuk account.',
  'mfa-factor-reset': 'The multi-factor authentication settings for your FolkTuk account changed.',
  'password-changed': 'The password for your FolkTuk account changed.',
  'mfa-enabled': 'Multi-factor authentication was enabled on your FolkTuk account.',
  'mfa-disabled': 'Multi-factor authentication was disabled on your FolkTuk account.',
  'mfa-backup-code-used': 'A multi-factor authentication backup code was used.',
  'mfa-backup-codes-regenerated': 'The multi-factor authentication backup codes for your account changed.',
};

function escapeHtml(value: string) {
  return value.replace(/[&<>"']/g, (character) => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;',
  })[character]!);
}

function createResendPayload(
  message: Record<string, string>,
  sender: string,
) {
  const purpose = message.purpose ?? 'account-notice';
  const subject = EMAIL_SUBJECTS[purpose] ??
    `FolkTuk account notice: ${purpose.replace(/-/g, ' ')}`;
  const intro = EMAIL_INTROS[purpose] ??
    'This is a message about your FolkTuk account.';
  const textParts = [
    intro,
  ];

  if (message.confirmationFor) {
    textParts.push(
      `This confirmation is for the ${message.confirmationFor} email address.`,
    );
  }
  if (message.changedTo) textParts.push(`The new email address is ${message.changedTo}.`);
  if (message.deletionScheduledAt) {
    textParts.push(`Scheduled date: ${message.deletionScheduledAt}.`);
  }
  if (message.caseReference) {
    textParts.push(`Case reference: ${message.caseReference}.`);
  }
  if (message.verificationUrl) {
    textParts.push(`Continue securely: ${message.verificationUrl}`);
  }
  if (message.expiresAt) textParts.push(`This link expires at ${message.expiresAt}.`);
  textParts.push('If you did not request this, you can ignore this message.');

  const htmlParts = [
    `<p>${escapeHtml(intro)}</p>`,
  ];
  if (message.confirmationFor) {
    htmlParts.push(
      `<p>This confirmation is for the ${escapeHtml(message.confirmationFor)} email address.</p>`,
    );
  }
  if (message.changedTo) {
    htmlParts.push(`<p>The new email address is ${escapeHtml(message.changedTo)}.</p>`);
  }
  if (message.deletionScheduledAt) {
    htmlParts.push(
      `<p>Scheduled date: ${escapeHtml(message.deletionScheduledAt)}.</p>`,
    );
  }
  if (message.caseReference) {
    htmlParts.push(`<p>Case reference: ${escapeHtml(message.caseReference)}.</p>`);
  }
  if (message.verificationUrl) {
    const safeUrl = escapeHtml(message.verificationUrl);
    htmlParts.push(
      `<p><a href="${safeUrl}">Continue securely</a></p><p>If the button does not work, open this link:<br>${safeUrl}</p>`,
    );
  }
  if (message.expiresAt) {
    htmlParts.push(`<p>This link expires at ${escapeHtml(message.expiresAt)}.</p>`);
  }
  htmlParts.push('<p>If you did not request this, you can ignore this message.</p>');

  return {
    from: sender,
    to: [message.email],
    subject,
    text: textParts.join('\n\n'),
    html: htmlParts.join('\n'),
  };
}

@Injectable()
export class VerificationEmailService {
  constructor(private readonly config: ConfigService) {}

  isConfigured() {
    const webhook = this.config.get<string>('EMAIL_VERIFICATION_WEBHOOK_URL');
    return Boolean(
      webhook &&
      this.config.get<string>('EMAIL_VERIFICATION_WEBHOOK_SECRET') &&
      this.config.get<string>('WEB_APP_URL') &&
      (webhook !== RESEND_API_URL ||
        (this.config.get<string>('APP_ENV') === 'development' &&
          this.config.get<string>('EMAIL_VERIFICATION_FROM'))),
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
    if (
      webhookUrl.hostname.toLowerCase() === RESEND_API_HOST &&
      this.config.get<string>('APP_ENV') !== 'development'
    ) {
      throw new ServiceUnavailableException('Verification email delivery is unavailable.');
    }

    const requestBody = JSON.stringify(
      webhookUrl.hostname === RESEND_API_HOST
        ? this.resendRequestBody(webhookUrl, message)
        : message,
    );
    let response: Response;
    try {
      response = await fetch(webhookUrl, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${webhookSecret}`,
          ...(webhookUrl.hostname.toLowerCase() === RESEND_API_HOST
            ? { 'User-Agent': RESEND_USER_AGENT }
            : {}),
        },
        body: requestBody,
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

  private resendRequestBody(
    webhookUrl: URL,
    message: Record<string, string>,
  ) {
    if (
      webhookUrl.pathname !== RESEND_API_PATH ||
      webhookUrl.search ||
      webhookUrl.hash
    ) {
      throw new ServiceUnavailableException(
        'Verification email delivery is unavailable.',
      );
    }
    const sender = this.config.get<string>('EMAIL_VERIFICATION_FROM')?.trim();
    if (!sender || /[\r\n]/.test(sender)) {
      throw new ServiceUnavailableException(
        'Verification email delivery is unavailable.',
      );
    }
    return createResendPayload(message, sender);
  }
}
