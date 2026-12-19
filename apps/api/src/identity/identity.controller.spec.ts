import { ConfigService } from '@nestjs/config';
import { GUARDS_METADATA } from '@nestjs/common/constants';
import { describe, expect, it, jest } from '@jest/globals';
import { ForbiddenException } from '@nestjs/common';
import { IdentityController } from './identity.controller';
import { JwtAuthGuard } from './guards/jwt-auth.guard';

function createController(config: Record<string, unknown> = {}) {
  const identityService = {
    login: jest.fn<(...args: unknown[]) => Promise<unknown>>().mockResolvedValue({
      accessToken: 'access-token',
      refreshToken: 'refresh-token',
      user: { id: 'user-1' },
    }),
    verifyMfaLogin: jest.fn<(...args: unknown[]) => Promise<unknown>>().mockResolvedValue({
      accessToken: 'mfa-access-token',
      refreshToken: 'mfa-refresh-token',
      user: { id: 'user-1' },
    }),
    getAuthenticatedUser: jest.fn<(...args: unknown[]) => Promise<unknown>>().mockResolvedValue({
      id: 'user-1',
      email: 'person@example.test',
      createdAt: new Date('2026-01-01T00:00:00.000Z'),
      profile: { username: 'f@person', displayName: 'Person' },
    }),
    getReviewerRoles: jest.fn<(...args: unknown[]) => Promise<unknown>>().mockResolvedValue([
      'INVESTIGATOR',
      'REVIEWER_ADMINISTRATOR',
    ]),
    updateProfileWithStepUp: jest.fn<(...args: unknown[]) => Promise<unknown>>().mockResolvedValue({ id: 'user-1' }),
    changePassword: jest.fn<(...args: unknown[]) => Promise<unknown>>().mockResolvedValue({ changed: true }),
    getVerificationStatus: jest.fn<(...args: unknown[]) => Promise<unknown>>().mockResolvedValue({
      email: { verified: true, verifiedAt: new Date() },
      emailChange: {
        pending: false,
        requestedAt: null,
        expiresAt: null,
        currentAddressConfirmed: false,
        proposedAddressConfirmed: false,
      },
    }),
    requestEmailChange: jest.fn<(...args: unknown[]) => Promise<unknown>>().mockResolvedValue({ requested: true }),
    confirmEmailChange: jest.fn<(...args: unknown[]) => Promise<unknown>>().mockResolvedValue({
      confirmed: true,
      completed: true,
      notificationsSent: true,
    }),
  };
  const authSessionService = {
    refresh: jest.fn<(...args: unknown[]) => Promise<unknown>>().mockResolvedValue({
      accessToken: 'refreshed-access-token',
      refreshToken: 'rotated-refresh-token',
    }),
  };
  const recoveryService = {
    requestPasswordReset: jest.fn<(...args: unknown[]) => Promise<unknown>>().mockResolvedValue({ requested: true }),
    completePasswordReset: jest.fn<(...args: unknown[]) => Promise<unknown>>().mockResolvedValue({ completed: true, signInRequired: true }),
    submitCase: jest.fn<(...args: unknown[]) => Promise<unknown>>().mockResolvedValue({ submitted: true, caseReference: 'case-1' }),
    getCaseStatus: jest.fn<(...args: unknown[]) => Promise<unknown>>().mockResolvedValue({ caseReference: 'case-1', status: 'SUBMITTED' }),
    confirmLostEmail: jest.fn<(...args: unknown[]) => Promise<unknown>>().mockResolvedValue({ confirmed: true, reviewRequired: true }),
    submitAppeal: jest.fn<(...args: unknown[]) => Promise<unknown>>().mockResolvedValue({ submitted: true }),
  };
  const accountLifecycleService = {
    deactivate: jest.fn<(...args: unknown[]) => Promise<unknown>>().mockResolvedValue({ deactivated: true, notificationSent: true }),
    requestDeletion: jest.fn<(...args: unknown[]) => Promise<unknown>>().mockResolvedValue({
      deletionScheduled: true,
      deletionScheduledAt: new Date(),
      notificationSent: true,
    }),
  };
  const mfaService = {
    factorStatus: jest.fn<(...args: unknown[]) => Promise<unknown>>().mockResolvedValue({ enabled: false }),
    issueStepUp: jest.fn<(...args: unknown[]) => Promise<unknown>>().mockResolvedValue({ assertion: 'step-up', expiresAt: new Date() }),
    startEnrollment: jest.fn<(...args: unknown[]) => Promise<unknown>>().mockResolvedValue({ qrCodeDataUrl: 'data:image/png;base64,test' }),
    confirmEnrollment: jest.fn<(...args: unknown[]) => Promise<unknown>>().mockResolvedValue({ enabled: true, backupCodes: [] }),
    disable: jest.fn<(...args: unknown[]) => Promise<unknown>>().mockResolvedValue({ disabled: true }),
    regenerateBackupCodes: jest.fn<(...args: unknown[]) => Promise<unknown>>().mockResolvedValue({ backupCodes: [] }),
  };
  const personalDataExportService = {
    requestExport: jest.fn<(...args: unknown[]) => Promise<unknown>>().mockResolvedValue({
      id: 'export-1',
      status: 'READY',
      expiresAt: new Date(),
    }),
    listExports: jest.fn<(...args: unknown[]) => Promise<unknown>>().mockResolvedValue([]),
    getDownload: jest.fn<(...args: unknown[]) => Promise<unknown>>().mockResolvedValue(Buffer.from('export-zip')),
  };
  const controller = new IdentityController(
    identityService as never,
    authSessionService as never,
    new ConfigService(config),
    recoveryService as never,
    accountLifecycleService as never,
    mfaService as never,
    personalDataExportService as never,
  );
  return {
    controller,
    identityService,
    authSessionService,
    recoveryService,
    accountLifecycleService,
    mfaService,
    personalDataExportService,
  };
}

function createCookieResponse() {
  return {
    cookie: jest.fn(),
    clearCookie: jest.fn(),
  };
}

describe('IdentityController authentication cookies and refresh origin', () => {
  it('returns reviewer roles only from the authenticated server principal', async () => {
    const { controller, identityService } = createController();
    const request = {
      user: { userId: 'user-1', sid: 'session-1', email: 'person@example.test' },
    };

    await expect(
      controller.getReviewerRoles(request as never),
    ).resolves.toEqual({
      roles: ['INVESTIGATOR', 'REVIEWER_ADMINISTRATOR'],
    });
    expect(identityService.getReviewerRoles).toHaveBeenCalledWith('user-1');
    expect(Reflect.getMetadata(GUARDS_METADATA, IdentityController.prototype.getReviewerRoles))
      .toContain(JwtAuthGuard);
  });

  it('returns the authenticated user profile from the identity service', async () => {
    const { controller, identityService } = createController();
    const request = {
      user: { userId: 'user-1', sid: 'session-1', email: 'person@example.test' },
    };

    await expect(controller.getMe(request as never)).resolves.toMatchObject({
      id: 'user-1',
      profile: { username: 'f@person', displayName: 'Person' },
    });
    expect(identityService.getAuthenticatedUser).toHaveBeenCalledWith('user-1');
    expect(Reflect.getMetadata(GUARDS_METADATA, IdentityController.prototype.getMe))
      .toContain(JwtAuthGuard);
  });

  it('protects personal data export with the authenticated owner route', async () => {
    const { controller, personalDataExportService } = createController();
    const request = {
      user: { userId: 'user-1', sid: 'session-1', email: 'person@example.test' },
    };

    await expect(controller.requestPersonalDataExport(request as never))
      .resolves.toMatchObject({ id: 'export-1', status: 'READY' });
    expect(personalDataExportService.requestExport).toHaveBeenCalledWith('user-1');
    expect(Reflect.getMetadata(
      GUARDS_METADATA,
      IdentityController.prototype.requestPersonalDataExport,
    )).toContain(JwtAuthGuard);

    await expect(controller.listPersonalDataExports(request as never))
      .resolves.toEqual([]);
    expect(personalDataExportService.listExports).toHaveBeenCalledWith('user-1');
  });
  it('exposes public recovery entry points and clears the refresh cookie after reset', async () => {
    const { controller, recoveryService } = createController();
    const response = createCookieResponse();

    await expect(controller.requestPasswordRecovery(
      { email: 'person@example.test' },
      { ip: '203.0.113.20' },
    )).resolves.toEqual({ requested: true });
    await expect(controller.completePasswordRecovery(
      { token: 't'.repeat(43), newPassword: 'a-new-password' },
      { ip: '203.0.113.20' },
      response,
    )).resolves.toMatchObject({ completed: true, signInRequired: true });

    expect(recoveryService.requestPasswordReset).toHaveBeenCalledWith(
      { email: 'person@example.test' },
      '203.0.113.20',
    );
    expect(recoveryService.completePasswordReset).toHaveBeenCalled();
    expect(response.clearCookie).toHaveBeenCalled();
  });

  it('protects verification status and email-change requests with the current session', async () => {
    const { controller, identityService } = createController();
    const request = {
      ip: '203.0.113.11',
      user: { userId: 'user-1', sid: 'session-1', email: 'person@example.test' },
    };

    await expect(controller.getVerificationStatus(request as never))
      .resolves.toMatchObject({ email: { verified: true } });
    await expect(controller.requestEmailChange(
      request as never,
      { email: 'new@example.test' },
      'step-up-assertion',
    )).resolves.toEqual({ requested: true });

    expect(identityService.getVerificationStatus).toHaveBeenCalledWith('user-1');
    expect(identityService.requestEmailChange).toHaveBeenCalledWith(
      'user-1',
      'new@example.test',
      '203.0.113.11',
      'session-1',
      'step-up-assertion',
    );
    expect(Reflect.getMetadata(
      GUARDS_METADATA,
      IdentityController.prototype.getVerificationStatus,
    )).toContain(JwtAuthGuard);
    expect(Reflect.getMetadata(
      GUARDS_METADATA,
      IdentityController.prototype.requestEmailChange,
    )).toContain(JwtAuthGuard);
  });

  it('clears the refresh cookie after a completed email change only', async () => {
    const { controller, identityService } = createController();
    const response = createCookieResponse();

    await expect(controller.confirmEmailChange(
      { token: 'high-entropy-email-change-token' },
      { ip: '203.0.113.12' },
      response,
    )).resolves.toMatchObject({ completed: true });

    expect(identityService.confirmEmailChange).toHaveBeenCalledWith(
      'high-entropy-email-change-token',
      '203.0.113.12',
    );
    expect(response.clearCookie).toHaveBeenCalled();
  });

  it('requires the profile step-up assertion on the compatibility profile update route', async () => {
    const { controller, identityService } = createController();
    const request = {
      user: {
        userId: 'user-1',
        sid: 'session-1',
        email: 'person@example.test',
      },
    };

    await expect(controller.updateProfile(
      request as never,
      { displayName: 'Updated name' },
      'profile-step-up',
    )).resolves.toEqual({ id: 'user-1' });

    expect(identityService.updateProfileWithStepUp).toHaveBeenCalledWith(
      'user-1',
      'session-1',
      'profile-step-up',
      { displayName: 'Updated name' },
    );
  });

  it('exposes password change only through the authenticated route', async () => {
    const { controller, identityService } = createController();
    const request = {
      user: {
        userId: 'user-1',
        sid: 'session-1',
        email: 'person@example.test',
      },
    };

    await expect(controller.changePassword(
      request as never,
      { currentPassword: 'old-password', newPassword: 'new-password' },
      'step-up-assertion',
    )).resolves.toEqual({ changed: true });

    expect(identityService.changePassword).toHaveBeenCalledWith(
      'user-1',
      'old-password',
      'new-password',
      'session-1',
      'step-up-assertion',
    );
    expect(Reflect.getMetadata(GUARDS_METADATA, IdentityController.prototype.changePassword))
      .toContain(JwtAuthGuard);
  });

  it('requires the authenticated lifecycle route and clears the refresh cookie', async () => {
    const { controller, accountLifecycleService } = createController();
    const response = createCookieResponse();
    const request = {
      user: { userId: 'user-1', sid: 'session-1', email: 'person@example.test' },
    };

    await expect(controller.deactivateAccount(
      request as never,
      { currentPassword: 'correct-password', confirmation: 'DEACTIVATE' },
      response,
    )).resolves.toMatchObject({ deactivated: true });

    expect(accountLifecycleService.deactivate).toHaveBeenCalledWith(
      'user-1',
      'correct-password',
    );
    expect(response.clearCookie).toHaveBeenCalled();
    expect(Reflect.getMetadata(
      GUARDS_METADATA,
      IdentityController.prototype.deactivateAccount,
    )).toContain(JwtAuthGuard);
  });

  it.each(['production', 'staging'])(
    'sets %s refresh cookies as HttpOnly, Secure, and SameSite=None',
    async (appEnvironment) => {
      const { controller, identityService } = createController({
        APP_ENV: appEnvironment,
      });
      const response = createCookieResponse();

      await expect(controller.login(
        { identifier: 'person@example.test', password: 'password' } as never,
        { ip: '127.0.0.1', headers: { 'user-agent': 'Chrome/142 Windows NT 10.0' } },
        response,
      )).resolves.toEqual({
        accessToken: 'access-token',
        user: { id: 'user-1' },
      });

      expect(response.cookie).toHaveBeenCalledWith(
        '__Host-folktuk_refresh',
        'refresh-token',
        expect.objectContaining({
          httpOnly: true,
          secure: true,
          sameSite: 'none',
          path: '/',
        }),
      );
      expect(identityService.login).toHaveBeenCalledWith(
        { identifier: 'person@example.test', password: 'password' },
        '127.0.0.1',
        'Chrome/142 Windows NT 10.0',
      );
    },
  );

  it('sets a local refresh cookie as HttpOnly and SameSite=Lax', async () => {
    const { controller } = createController({ APP_ENV: 'development' });
    const response = createCookieResponse();

    await controller.login(
      { identifier: 'person@example.test', password: 'password' } as never,
      { ip: '127.0.0.1' },
      response,
    );

    expect(response.cookie).toHaveBeenCalledWith(
      'folktuk_refresh',
      'refresh-token',
      expect.objectContaining({
        httpOnly: true,
        secure: false,
        sameSite: 'lax',
      }),
    );
  });

  it('does not set an authenticated refresh cookie for an MFA challenge', async () => {
    const { controller, identityService } = createController();
    identityService.login.mockResolvedValue({
      mfaRequired: true,
      challenge: 'pre-authentication-challenge',
      expiresAt: new Date(),
    } as never);
    const response = createCookieResponse();

    await expect(controller.login(
      { identifier: 'person@example.test', password: 'password' } as never,
      { ip: '127.0.0.1' },
      response,
    )).resolves.toMatchObject({ mfaRequired: true });

    expect(response.cookie).not.toHaveBeenCalled();
  });

  it('rejects refresh requests unless their origin matches the configured web origin', async () => {
    const { controller, authSessionService } = createController({
      APP_ENV: 'production',
      WEB_APP_URL: 'https://app.example.test',
    });
    const response = createCookieResponse();

    await expect(controller.refresh(
      { ip: '127.0.0.1', headers: { origin: 'https://attacker.example.test' } },
      'refresh-request-key-1234',
      response,
    )).rejects.toBeInstanceOf(ForbiddenException);

    expect(authSessionService.refresh).not.toHaveBeenCalled();
    expect(response.cookie).not.toHaveBeenCalled();
  });

  it('rotates refresh cookies for requests from the configured web origin', async () => {
    const { controller, authSessionService } = createController({
      APP_ENV: 'production',
      WEB_APP_URL: 'https://app.example.test',
    });
    const response = createCookieResponse();

    await expect(controller.refresh(
      {
        ip: '127.0.0.1',
        headers: {
          origin: 'https://app.example.test',
          cookie: 'other=value; __Host-folktuk_refresh=old-refresh-token',
          'user-agent': 'Chrome/142 Windows NT 10.0',
        },
      },
      'refresh-request-key-1234',
      response,
    )).resolves.toEqual({ accessToken: 'refreshed-access-token' });

    expect(authSessionService.refresh).toHaveBeenCalledWith(
      'old-refresh-token',
      'refresh-request-key-1234',
      {
        ipAddress: '127.0.0.1',
        userAgent: 'Chrome/142 Windows NT 10.0',
      },
    );
    expect(response.cookie).toHaveBeenCalledWith(
      '__Host-folktuk_refresh',
      'rotated-refresh-token',
      expect.objectContaining({
        httpOnly: true,
        secure: true,
        sameSite: 'none',
      }),
    );
  });
});
