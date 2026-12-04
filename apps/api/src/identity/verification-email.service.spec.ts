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

  it('does not use the Development Resend endpoint outside Development', async () => {
    const fetch = jest.spyOn(globalThis, 'fetch');
    const service = new VerificationEmailService(new ConfigService({
      APP_ENV: 'test',
      EMAIL_VERIFICATION_WEBHOOK_URL: 'https://api.resend.com/emails',
      EMAIL_VERIFICATION_WEBHOOK_SECRET: 'test-only-placeholder',
      EMAIL_VERIFICATION_FROM: 'FolkTuk Development <noreply@example.test>',
      WEB_APP_URL: 'https://app.example.test',
    }));

    await expect(service.send('person@example.test', 'token', new Date()))
      .rejects.toBeInstanceOf(ServiceUnavailableException);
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
    expect(options?.headers).not.toHaveProperty('User-Agent');
    fetch.mockRestore();
  });

  it('formats activation mail for Resend and keeps the token in the URL fragment', async () => {
    const fetch = jest.spyOn(globalThis, 'fetch').mockResolvedValue(
      new Response(null, { status: 200 }),
    );
    const service = new VerificationEmailService(new ConfigService({
      APP_ENV: 'development',
      EMAIL_VERIFICATION_WEBHOOK_URL: 'https://api.resend.com/emails',
      EMAIL_VERIFICATION_WEBHOOK_SECRET: 'test-only-placeholder',
      EMAIL_VERIFICATION_FROM: 'FolkTuk Development <noreply@example.test>',
      WEB_APP_URL: 'http://localhost:3001',
    }));

    await expect(service.send(
      'person@example.test',
      'activation-token',
      new Date('2026-11-27T15:00:00.000Z'),
    )).resolves.toBe(true);

    const [url, options] = fetch.mock.calls[0];
    expect(url).toEqual(new URL('https://api.resend.com/emails'));
    expect(options).toMatchObject({
      method: 'POST',
      redirect: 'error',
      headers: {
        Authorization: 'Bearer test-only-placeholder',
        'User-Agent': 'FolkTuk-API/0.0.1',
      },
    });
    const body = JSON.parse(String(options?.body)) as Record<string, unknown>;
    expect(body).toMatchObject({
      from: 'FolkTuk Development <noreply@example.test>',
      to: ['person@example.test'],
      subject: 'Verify your FolkTuk email',
      text: expect.stringContaining(
        'http://localhost:3001/verify-email#token=activation-token',
      ),
      html: expect.stringContaining(
        'href="http://localhost:3001/verify-email#token=activation-token"',
      ),
    });
    expect(body).not.toHaveProperty('token');
    fetch.mockRestore();
  });

  it('formats recovery mail and escapes content for Resend HTML', async () => {
    const fetch = jest.spyOn(globalThis, 'fetch').mockResolvedValue(
      new Response(null, { status: 200 }),
    );
    const service = new VerificationEmailService(new ConfigService({
      APP_ENV: 'development',
      EMAIL_VERIFICATION_WEBHOOK_URL: 'https://api.resend.com/emails',
      EMAIL_VERIFICATION_WEBHOOK_SECRET: 'test-only-placeholder',
      EMAIL_VERIFICATION_FROM: 'FolkTuk <noreply@example.test>',
      WEB_APP_URL: 'https://app.example.test',
    }));

    await service.sendRecoveryNotice({
      email: 'person@example.test',
      eventType: 'case-access',
      token: 'case-token',
      caseId: '<case&1>',
      expiresAt: new Date('2026-11-27T15:00:00.000Z'),
    });

    const body = JSON.parse(String(fetch.mock.calls[0][1]?.body)) as {
      subject: string;
      text: string;
      html: string;
      to: string[];
    };
    expect(body.subject).toBe('Your FolkTuk recovery case');
    expect(body.to).toEqual(['person@example.test']);
    expect(body.text).toContain(
      'https://app.example.test/recover/case#flow=case-access&caseId=%3Ccase%261%3E&token=case-token',
    );
    expect(body.html).toContain('&amp;');
    expect(body.html).toContain('&lt;case&amp;1&gt;');
    expect(body).not.toHaveProperty('token');
    fetch.mockRestore();
  });

  it('formats both email-change confirmations for Resend without changing fragment links', async () => {
    const fetch = jest.spyOn(globalThis, 'fetch').mockResolvedValue(
      new Response(null, { status: 200 }),
    );
    const service = new VerificationEmailService(new ConfigService({
      APP_ENV: 'development',
      EMAIL_VERIFICATION_WEBHOOK_URL: 'https://api.resend.com/emails',
      EMAIL_VERIFICATION_WEBHOOK_SECRET: 'test-only-placeholder',
      EMAIL_VERIFICATION_FROM: 'FolkTuk Development <noreply@example.test>',
      WEB_APP_URL: 'http://localhost:3001',
    }));
    const expiresAt = new Date('2026-11-27T15:00:00.000Z');

    await Promise.all([
      service.sendEmailChangeConfirmation(
        'current@example.test',
        'current-token',
        expiresAt,
        'current',
      ),
      service.sendEmailChangeConfirmation(
        'proposed@example.test',
        'proposed-token',
        expiresAt,
        'proposed',
      ),
    ]);

    const messages = fetch.mock.calls.map(([, options]) =>
      JSON.parse(String(options?.body)) as {
        to: string[];
        subject: string;
        text: string;
      },
    );
    expect(messages.map((message) => message.to[0])).toEqual([
      'current@example.test',
      'proposed@example.test',
    ]);
    expect(messages[0].subject).toBe('Confirm your FolkTuk email change');
    expect(messages[0].text).toContain('current email address');
    expect(messages[0].text).toContain(
      'http://localhost:3001/verify-email#flow=email-change&token=current-token',
    );
    expect(messages[1].text).toContain('proposed email address');
    expect(messages[1].text).toContain(
      'http://localhost:3001/verify-email#flow=email-change&token=proposed-token',
    );
    expect(messages[0]).not.toHaveProperty('token');
    expect(messages[1]).not.toHaveProperty('token');
    fetch.mockRestore();
  });

  it('formats account-lifecycle notices for Resend', async () => {
    const fetch = jest.spyOn(globalThis, 'fetch').mockResolvedValue(
      new Response(null, { status: 200 }),
    );
    const service = new VerificationEmailService(new ConfigService({
      APP_ENV: 'development',
      EMAIL_VERIFICATION_WEBHOOK_URL: 'https://api.resend.com/emails',
      EMAIL_VERIFICATION_WEBHOOK_SECRET: 'test-only-placeholder',
      EMAIL_VERIFICATION_FROM: 'FolkTuk Development <noreply@example.test>',
      WEB_APP_URL: 'http://localhost:3001',
    }));

    await service.sendAccountLifecycleNotice(
      'person@example.test',
      'account-deletion-scheduled',
      new Date('2026-12-27T15:00:00.000Z'),
    );

    const message = JSON.parse(String(fetch.mock.calls[0][1]?.body)) as {
      subject: string;
      text: string;
      html: string;
    };
    expect(message.subject).toBe('Your FolkTuk account deletion is scheduled');
    expect(message.text).toContain('2026-12-27T15:00:00.000Z');
    expect(message.html).toContain('2026-12-27T15:00:00.000Z');
    fetch.mockRestore();
  });

  it('formats email-change notices and escapes recipient data', async () => {
    const fetch = jest.spyOn(globalThis, 'fetch').mockResolvedValue(
      new Response(null, { status: 200 }),
    );
    const service = new VerificationEmailService(new ConfigService({
      APP_ENV: 'development',
      EMAIL_VERIFICATION_WEBHOOK_URL: 'https://api.resend.com/emails',
      EMAIL_VERIFICATION_WEBHOOK_SECRET: 'test-only-placeholder',
      EMAIL_VERIFICATION_FROM: 'FolkTuk <noreply@example.test>',
      WEB_APP_URL: 'https://app.example.test',
    }));

    await service.sendEmailChangeNotice(
      'person@example.test',
      'new&<address>@example.test',
    );

    const body = JSON.parse(String(fetch.mock.calls[0][1]?.body)) as {
      subject: string;
      text: string;
      html: string;
    };
    expect(body.subject).toBe('Your FolkTuk email address changed');
    expect(body.text).toContain('new&<address>@example.test');
    expect(body.html).toContain('new&amp;&lt;address&gt;@example.test');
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
