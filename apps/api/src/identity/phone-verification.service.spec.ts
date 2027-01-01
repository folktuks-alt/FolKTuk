import { createHash } from 'node:crypto';
import { describe, expect, it, jest } from '@jest/globals';
import { ServiceUnavailableException, UnauthorizedException } from '@nestjs/common';
import { PhoneVerificationService } from './phone-verification.service';

function hashCode(code: string) {
  return createHash('sha256').update(code).digest('hex');
}

type PhoneProfileFixture = {
  id?: string;
  phoneVerificationPhoneNumber?: string;
  phoneVerificationCodeHash?: string;
  phoneVerificationExpiresAt?: Date;
  phoneVerificationAttempts?: number;
  phoneNumber?: string;
  phoneVerifiedAt?: Date | null;
};

describe('PhoneVerificationService', () => {
  it('requests a private verification challenge and stores only a hashed code', async () => {
    const profile = {
      findUnique: jest.fn<(...args: unknown[]) => Promise<PhoneProfileFixture | null>>().mockResolvedValue({ id: 'profile-1' }),
      update: jest.fn<(args: { data: Record<string, unknown> }) => Promise<{ id: string }>>().mockResolvedValue({ id: 'profile-1' }),
    };
    const provider = {
      sendVerificationCode: jest.fn<(phoneNumber: string, code: string, expiresAt: Date) => Promise<boolean>>().mockResolvedValue(true),
    };
    const service = new PhoneVerificationService(
      { profile } as never,
      provider,
    );

    const result = await service.request('user-1', '+971501234567');

    expect(result.requested).toBe(true);
    expect(provider.sendVerificationCode).toHaveBeenCalledWith(
      '+971501234567',
      expect.stringMatching(/^\d{6}$/),
      expect.any(Date),
    );
    const update = profile.update.mock.calls[0][0];
    expect(update.data.phoneVerificationPhoneNumber).toBe('+971501234567');
    expect(update.data.phoneVerificationCodeHash).toHaveLength(64);
    expect(update.data.phoneVerificationCodeHash).not.toMatch(/^\d{6}$/);
  });

  it('rejects delivery when no provider is available', async () => {
    const service = new PhoneVerificationService({
      profile: {
        findUnique: jest.fn<(...args: unknown[]) => Promise<unknown>>().mockResolvedValue({ id: 'profile-1' }),
      },
    } as never, undefined);

    await expect(service.request('user-1', '+971501234567'))
      .rejects.toBeInstanceOf(ServiceUnavailableException);
  });

  it('verifies the hashed code and clears the pending challenge', async () => {
    const profile = {
      findUnique: jest.fn<(...args: unknown[]) => Promise<unknown>>().mockResolvedValue({
        phoneVerificationPhoneNumber: '+971501234567',
        phoneVerificationCodeHash: hashCode('123456'),
        phoneVerificationExpiresAt: new Date(Date.now() + 60_000),
        phoneVerificationAttempts: 0,
      }),
      update: jest.fn<(...args: unknown[]) => Promise<unknown>>().mockResolvedValue({ id: 'profile-1' }),
    };
    const service = new PhoneVerificationService({ profile } as never, undefined);

    await expect(service.confirm('user-1', '123456')).resolves.toEqual({ verified: true });
    expect(profile.update).toHaveBeenCalledWith(expect.objectContaining({
      data: expect.objectContaining({
        phoneNumber: '+971501234567',
        phoneVerifiedAt: expect.any(Date),
        phoneVerificationCodeHash: null,
        phoneVerificationAttempts: 0,
      }),
    }));
  });

  it('rejects wrong codes and returns only a masked private status', async () => {
    const profile = {
      findUnique: jest
        .fn<(...args: unknown[]) => Promise<PhoneProfileFixture | null>>()
        .mockResolvedValueOnce({
          phoneVerificationPhoneNumber: '+971501234567',
          phoneVerificationCodeHash: hashCode('123456'),
          phoneVerificationExpiresAt: new Date(Date.now() + 60_000),
          phoneVerificationAttempts: 0,
        })
        .mockResolvedValueOnce({
          phoneNumber: '+971501234567',
          phoneVerifiedAt: new Date('2026-11-21T00:00:00.000Z'),
        }),
      update: jest.fn<(...args: unknown[]) => Promise<unknown>>().mockResolvedValue({ id: 'profile-1' }),
    };
    const service = new PhoneVerificationService({ profile } as never, undefined);

    await expect(service.confirm('user-1', '654321'))
      .rejects.toBeInstanceOf(UnauthorizedException);
    await expect(service.status('user-1')).resolves.toMatchObject({
      phoneNumber: expect.not.stringMatching(/234567$/),
      verified: true,
    });
  });
});
