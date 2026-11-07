import { ConfigService } from '@nestjs/config';
import { describe, expect, it, jest } from '@jest/globals';
import { ForbiddenException } from '@nestjs/common';
import { IdentityController } from './identity.controller';

function createController(config: Record<string, unknown> = {}) {
  const identityService = {
    login: jest.fn().mockResolvedValue({
      accessToken: 'access-token',
      refreshToken: 'refresh-token',
      user: { id: 'user-1' },
    }),
  };
  const authSessionService = {
    refresh: jest.fn().mockResolvedValue({
      accessToken: 'refreshed-access-token',
      refreshToken: 'rotated-refresh-token',
    }),
  };
  const controller = new IdentityController(
    identityService as never,
    authSessionService as never,
    new ConfigService(config),
  );
  return { controller, identityService, authSessionService };
}

function createCookieResponse() {
  return {
    cookie: jest.fn(),
    clearCookie: jest.fn(),
  };
}

describe('IdentityController authentication cookies and refresh origin', () => {
  it('sets production refresh cookies as HttpOnly, Secure, and SameSite=None', async () => {
    const { controller, identityService } = createController({ APP_ENV: 'production' });
    const response = createCookieResponse();

    await expect(controller.login(
      { identifier: 'person@example.test', password: 'password' } as never,
      { ip: '127.0.0.1' },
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
    expect(identityService.login).toHaveBeenCalled();
  });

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
        },
      },
      'refresh-request-key-1234',
      response,
    )).resolves.toEqual({ accessToken: 'refreshed-access-token' });

    expect(authSessionService.refresh).toHaveBeenCalledWith(
      'old-refresh-token',
      'refresh-request-key-1234',
      { ipAddress: '127.0.0.1' },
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
