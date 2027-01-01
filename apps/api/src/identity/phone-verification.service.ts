import {
  Injectable,
  ServiceUnavailableException,
  UnauthorizedException,
  BadRequestException,
  NotFoundException,
  Inject,
  Optional,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { createHash, randomInt } from 'node:crypto';
import { PrismaService } from '../prisma/prisma.service';

export interface PhoneVerificationProvider {
  sendVerificationCode(phoneNumber: string, code: string, expiresAt: Date): Promise<boolean>;
}

export const PHONE_VERIFICATION_PROVIDER = 'PHONE_VERIFICATION_PROVIDER';

@Injectable()
export class WebhookPhoneVerificationProvider implements PhoneVerificationProvider {
  constructor(private readonly config: ConfigService) {}

  async sendVerificationCode(phoneNumber: string, code: string, expiresAt: Date) {
    const url = this.config.get<string>('PHONE_VERIFICATION_WEBHOOK_URL');
    const secret = this.config.get<string>('PHONE_VERIFICATION_WEBHOOK_SECRET');
    if (!url || !secret) return false;
    try {
      const response = await fetch(url, {
        method: 'POST',
        redirect: 'error',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${secret}`,
        },
        body: JSON.stringify({
          phoneNumber,
          purpose: 'phone-verification',
          code,
          expiresAt: expiresAt.toISOString(),
        }),
      });
      return response.ok;
    } catch {
      return false;
    }
  }
}

@Injectable()
export class PhoneVerificationService {
  constructor(
    private readonly prisma: PrismaService,
    @Optional()
    @Inject(PHONE_VERIFICATION_PROVIDER)
    private readonly provider: PhoneVerificationProvider | undefined,
  ) {}

  async request(userId: string, phoneNumber: string) {
    const profile = await this.prisma.profile.findUnique({
      where: { userId },
      select: { id: true },
    });
    if (!profile) throw new NotFoundException('Profile was not found.');

    const code = String(randomInt(0, 1_000_000)).padStart(6, '0');
    const expiresAt = new Date(Date.now() + 10 * 60 * 1000);
    if (!this.provider) {
      throw new ServiceUnavailableException('Phone verification delivery is unavailable.');
    }
    const delivered = await this.provider.sendVerificationCode(phoneNumber, code, expiresAt);
    if (!delivered) {
      throw new ServiceUnavailableException('Phone verification delivery is unavailable.');
    }

    await this.prisma.profile.update({
      where: { userId },
      data: {
        phoneVerificationPhoneNumber: phoneNumber,
        phoneVerificationCodeHash: this.hashCode(code),
        phoneVerificationExpiresAt: expiresAt,
        phoneVerificationAttempts: 0,
      },
    });
    return { requested: true, expiresAt };
  }

  async confirm(userId: string, code: string) {
    const profile = await this.prisma.profile.findUnique({
      where: { userId },
      select: {
        phoneVerificationPhoneNumber: true,
        phoneVerificationCodeHash: true,
        phoneVerificationExpiresAt: true,
        phoneVerificationAttempts: true,
      },
    });
    if (
      !profile?.phoneVerificationPhoneNumber ||
      !profile.phoneVerificationCodeHash ||
      !profile.phoneVerificationExpiresAt
    ) {
      throw new BadRequestException('A phone verification request was not found.');
    }
    if (profile.phoneVerificationExpiresAt <= new Date()) {
      throw new UnauthorizedException('Phone verification code is invalid or expired.');
    }
    if (profile.phoneVerificationAttempts >= 5) {
      throw new UnauthorizedException('Phone verification code attempts are exhausted.');
    }
    if (profile.phoneVerificationCodeHash !== this.hashCode(code)) {
      await this.prisma.profile.update({
        where: { userId },
        data: { phoneVerificationAttempts: profile.phoneVerificationAttempts + 1 },
      });
      throw new UnauthorizedException('Phone verification code is invalid.');
    }

    await this.prisma.profile.update({
      where: { userId },
      data: {
        phoneNumber: profile.phoneVerificationPhoneNumber,
        phoneVerifiedAt: new Date(),
        phoneVerificationPhoneNumber: null,
        phoneVerificationCodeHash: null,
        phoneVerificationExpiresAt: null,
        phoneVerificationAttempts: 0,
      },
    });
    return { verified: true };
  }

  async status(userId: string) {
    const profile = await this.prisma.profile.findUnique({
      where: { userId },
      select: { phoneNumber: true, phoneVerifiedAt: true },
    });
    if (!profile) throw new NotFoundException('Profile was not found.');
    return {
      phoneNumber: profile.phoneNumber
        ? this.maskPhoneNumber(profile.phoneNumber)
        : null,
      verified: Boolean(profile.phoneNumber && profile.phoneVerifiedAt),
      verifiedAt: profile.phoneVerifiedAt,
    };
  }

  async remove(userId: string) {
    const profile = await this.prisma.profile.findUnique({
      where: { userId },
      select: { id: true },
    });
    if (!profile) throw new NotFoundException('Profile was not found.');
    await this.prisma.profile.update({
      where: { userId },
      data: {
        phoneNumber: null,
        phoneVerifiedAt: null,
        phoneVerificationPhoneNumber: null,
        phoneVerificationCodeHash: null,
        phoneVerificationExpiresAt: null,
        phoneVerificationAttempts: 0,
      },
    });
    return { removed: true };
  }

  private hashCode(code: string) {
    return createHash('sha256').update(code).digest('hex');
  }

  private maskPhoneNumber(phoneNumber: string) {
    const visible = phoneNumber.slice(-4);
    return `${phoneNumber.slice(0, -4).replace(/\d/g, '*')}${visible}`;
  }
}
