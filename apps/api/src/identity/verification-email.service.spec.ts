import { describe, expect, it, jest } from '@jest/globals';
import { ConfigService } from '@nestjs/config';
import { ServiceUnavailableException } from '@nestjs/common';
import { VerificationEmailService } from './verification-email.service';

describe('VerificationEmailService', () => {
  it('does not send verification tokens to a non-HTTPS webhook', async () => {
    const fetch = jest.spyOn(globalThis, 'fetch');
    const service = new VerificationEmailService(
      new ConfigService({ EMAIL_VERIFICATION_WEBHOOK_URL: 'http://mailer.example.test' }),
    );

    await expect(service.send('user@example.test', 'raw-token', new Date()))
      .rejects.toBeInstanceOf(ServiceUnavailableException);
    expect(fetch).not.toHaveBeenCalled();
    fetch.mockRestore();
  });

  it('reports an unconfigured delivery webhook without sending', async () => {
    const fetch = jest.spyOn(globalThis, 'fetch');
    const service = new VerificationEmailService(new ConfigService({}));

    await expect(service.send('user@example.test', 'raw-token', new Date()))
      .resolves.toBe(false);
    expect(fetch).not.toHaveBeenCalled();
    fetch.mockRestore();
  });

  it('sends a generated verification link without a standalone token field', async () => {
    const fetch = jest.spyOn(globalThis, 'fetch').mockResolvedValue(
      new Response(null, { status: 202 }),
    );
    const service = new VerificationEmailService(new ConfigService({
      EMAIL_VERIFICATION_WEBHOOK_URL: 'https://mailer.example.test/hooks/verify',
      EMAIL_VERIFICATION_WEBHOOK_SECRET: 'test-webhook-secret',
      WEB_APP_URL: 'https://app.example.test',
    }));
    const expiresAt = new Date('2026-11-07T12:00:00.000Z');

    await expect(service.send('user@example.test', 'raw-token', expiresAt))
      .resolves.toBe(true);

    const [, options] = fetch.mock.calls[0];
    const body = JSON.parse(String(options?.body)) as Record<string, unknown>;
    expect(body).toEqual({
      email: 'user@example.test',
      purpose: 'activation',
      verificationUrl: 'https://app.example.test/verify-email#token=raw-token',
      expiresAt: expiresAt.toISOString(),
    });
    expect(body).not.toHaveProperty('token');
    expect(options).toMatchObject({
      redirect: 'error',
      headers: { Authorization: 'Bearer test-webhook-secret' },
    });
    fetch.mockRestore();
  });

  it('marks both-address confirmation links as email-change challenges in the fragment', async () => {
    const fetch = jest.spyOn(globalThis, 'fetch').mockResolvedValue(
      new Response(null, { status: 202 }),
    );
    const service = new VerificationEmailService(new ConfigService({
      EMAIL_VERIFICATION_WEBHOOK_URL: 'https://mailer.example.test/hooks/verify',
      EMAIL_VERIFICATION_WEBHOOK_SECRET: 'test-webhook-secret',
      WEB_APP_URL: 'https://app.example.test',
    }));

    await service.sendEmailChangeConfirmation(
      'person@example.test',
      'high-entropy-token',
      new Date('2026-11-07T12:00:00.000Z'),
      'current',
    );

    const [, options] = fetch.mock.calls[0];
    const body = JSON.parse(String(options?.body)) as Record<string, unknown>;
    expect(body).toMatchObject({
      email: 'person@example.test',
      purpose: 'email-change-confirmation',
      confirmationFor: 'current',
      verificationUrl: 'https://app.example.test/verify-email#flow=email-change&token=high-entropy-token',
    });
    expect(body).not.toHaveProperty('token');
    fetch.mockRestore();
  });

  it('places recovery challenges only in a purpose-specific URL fragment', async () => {
    const fetch = jest.spyOn(globalThis, 'fetch').mockResolvedValue(
      new Response(null, { status: 202 }),
    );
    const service = new VerificationEmailService(new ConfigService({
      EMAIL_VERIFICATION_WEBHOOK_URL: 'https://mailer.example.test/hooks/recovery',
      EMAIL_VERIFICATION_WEBHOOK_SECRET: 'test-webhook-secret',
      WEB_APP_URL: 'https://app.example.test',
    }));

    await service.sendRecoveryNotice({
      email: 'person@example.test',
      eventType: 'password-reset',
      token: 'recovery-token',
      caseId: 'case-1',
      expiresAt: new Date('2026-11-07T12:00:00.000Z'),
    });

    const [, options] = fetch.mock.calls[0];
    const message = JSON.parse(String(options?.body)) as Record<string, unknown>;
    expect(message).toMatchObject({
      email: 'person@example.test',
      purpose: 'password-reset',
      verificationUrl: 'https://app.example.test/recover/password#flow=password-reset&caseId=case-1&token=recovery-token',
    });
    expect(message).not.toHaveProperty('token');
    expect(String(message.verificationUrl)).not.toContain('?');
    fetch.mockRestore();
  });

  it('reports a rejected provider request as unavailable', async () => {
    const fetch = jest.spyOn(globalThis, 'fetch').mockRejectedValue(new Error('provider failure'));
    const service = new VerificationEmailService(
      new ConfigService({
        EMAIL_VERIFICATION_WEBHOOK_URL: 'https://mailer.example.test',
        EMAIL_VERIFICATION_WEBHOOK_SECRET: 'test-webhook-secret',
        WEB_APP_URL: 'https://app.example.test',
      }),
    );

    await expect(service.send('user@example.test', 'raw-token', new Date()))
      .rejects.toBeInstanceOf(ServiceUnavailableException);
    expect(fetch).toHaveBeenCalledWith(
      new URL('https://mailer.example.test'),
      expect.objectContaining({ redirect: 'error' }),
    );
    fetch.mockRestore();
  });
});
