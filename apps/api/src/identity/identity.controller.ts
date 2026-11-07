import {
  Body,
  Controller,
  Delete,
  ForbiddenException,
  Get,
  Headers,
  Param,
  Patch,
  Post,
  Req,
  Res,
  UseGuards,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { IdentityService } from './identity.service';
import { AuthSessionService } from './auth-session.service';
import { CreateUserDto } from './dto/create-user.dto';
import { LoginDto } from './dto/login.dto';
import { UpdateProfileDto } from './dto/update-profile.dto';
import { ResendVerificationDto } from './dto/resend-verification.dto';
import { VerifyEmailDto } from './dto/verify-email.dto';
import { MarketingConsentDto } from './dto/marketing-consent.dto';
import { AcceptPoliciesDto } from './dto/accept-policies.dto';
import {
  AuthenticatedRequest,
  JwtAuthGuard,
} from './guards/jwt-auth.guard';

@Controller('identity')
export class IdentityController {
  constructor(
    private readonly identityService: IdentityService,
    private readonly authSessionService: AuthSessionService,
    private readonly configService: ConfigService,
  ) {}

  @Post('register')
  async createUser(@Body() dto: CreateUserDto, @Req() request: { ip: string }) {
    return this.identityService.createUser(dto, request.ip);
  }

  @Post('signup')
  async signup(@Body() dto: CreateUserDto, @Req() request: { ip: string }) {
    return this.identityService.createUser(dto, request.ip);
  }

  @Post('login')
  async login(
    @Body() dto: LoginDto,
    @Req() request: { ip: string },
    @Res({ passthrough: true }) response: CookieResponse,
  ) {
    const result = await this.identityService.login(dto, request.ip);
    const { refreshToken, ...body } = result;
    this.setRefreshCookie(response, refreshToken);
    return body;
  }

  @Post('refresh')
  async refresh(
    @Req() request: { ip: string; headers: { cookie?: string; origin?: string } },
    @Headers('idempotency-key') idempotencyKey: string | undefined,
    @Res({ passthrough: true }) response: CookieResponse,
  ) {
    this.assertAllowedOrigin(request.headers.origin);
    if (!idempotencyKey || idempotencyKey.length < 16 || idempotencyKey.length > 128) {
      throw new ForbiddenException('A valid refresh request key is required.');
    }
    const refreshToken = this.readRefreshCookie(request.headers.cookie);
    if (!refreshToken) {
      throw new ForbiddenException('A valid refresh session is required.');
    }
    const result = await this.authSessionService.refresh(
      refreshToken,
      idempotencyKey,
      { ipAddress: request.ip },
    );
    this.setRefreshCookie(response, result.refreshToken);
    return { accessToken: result.accessToken };
  }

  @Post('logout')
  @UseGuards(JwtAuthGuard)
  async logout(
    @Req() request: AuthenticatedRequest,
    @Res({ passthrough: true }) response: CookieResponse,
  ) {
    await this.authSessionService.revokeSession(
      request.user.sid,
      request.user.userId,
    );
    this.clearRefreshCookie(response);
    return { loggedOut: true };
  }

  @Get('sessions')
  @UseGuards(JwtAuthGuard)
  listSessions(@Req() request: AuthenticatedRequest) {
    return this.authSessionService.listSessions(
      request.user.userId,
      request.user.sid,
    );
  }

  @Delete('sessions/others')
  @UseGuards(JwtAuthGuard)
  revokeOtherSessions(@Req() request: AuthenticatedRequest) {
    return this.authSessionService.revokeOtherSessions(
      request.user.userId,
      request.user.sid,
    );
  }

  @Delete('sessions/:sessionId')
  @UseGuards(JwtAuthGuard)
  revokeSession(
    @Req() request: AuthenticatedRequest,
    @Param('sessionId') sessionId: string,
  ) {
    return this.authSessionService.revokeSession(
      sessionId,
      request.user.userId,
      'user_terminated_session',
    );
  }

  @Post('verify-email')
  verifyEmail(@Body() dto: VerifyEmailDto) {
    return this.identityService.verifyEmail(dto.token);
  }

  @Post('resend-verification')
  resendVerification(@Body() dto: ResendVerificationDto) {
    return this.identityService.resendVerification(dto.email);
  }

  @Patch('marketing-consent')
  @UseGuards(JwtAuthGuard)
  updateMarketingConsent(
    @Req() request: AuthenticatedRequest,
    @Body() dto: MarketingConsentDto,
  ) {
    return this.identityService.updateMarketingConsent(request.user.userId, dto.granted);
  }

  @Get('policies')
  @UseGuards(JwtAuthGuard)
  getPolicyStatus(@Req() request: AuthenticatedRequest) {
    return this.identityService.getPolicyStatus(request.user.userId);
  }

  @Post('policies/accept')
  @UseGuards(JwtAuthGuard)
  acceptPolicies(
    @Req() request: AuthenticatedRequest,
    @Body() dto: AcceptPoliciesDto,
  ) {
    return this.identityService.acceptPolicies(request.user.userId, dto);
  }

  @Get('me')
  @UseGuards(JwtAuthGuard)
  getMe(@Req() request: AuthenticatedRequest) {
    return request.user;
  }

  @Patch('profile')
  @UseGuards(JwtAuthGuard)
  updateProfile(
    @Req() request: AuthenticatedRequest,
    @Body() dto: UpdateProfileDto,
  ) {
    return this.identityService.updateProfile(request.user.userId, dto);
  }

  private refreshCookieName() {
    return this.configService.get<string>('APP_ENV') === 'production'
      ? '__Host-folktuk_refresh'
      : 'folktuk_refresh';
  }

  private cookieOptions() {
    const secure = this.configService.get<string>('APP_ENV') === 'production';
    return {
      httpOnly: true,
      secure,
      sameSite: secure ? ('none' as const) : ('lax' as const),
      path: '/',
      maxAge: 7 * 24 * 60 * 60 * 1000,
    };
  }

  private setRefreshCookie(response: CookieResponse, token: string) {
    response.cookie(this.refreshCookieName(), token, this.cookieOptions());
  }

  private clearRefreshCookie(response: CookieResponse) {
    const { maxAge: _maxAge, ...options } = this.cookieOptions();
    response.clearCookie(this.refreshCookieName(), options);
  }

  private readRefreshCookie(cookieHeader?: string) {
    const prefix = `${this.refreshCookieName()}=`;
    const value = cookieHeader
      ?.split(';')
      .map((part) => part.trim())
      .find((part) => part.startsWith(prefix))
      ?.slice(prefix.length);
    if (!value) return null;
    try {
      return decodeURIComponent(value);
    } catch {
      return null;
    }
  }

  private assertAllowedOrigin(origin?: string) {
    const configuredOrigin =
      this.configService.get<string>('WEB_APP_URL') ?? 'http://localhost:3001';
    let expected: string;
    let actual: string;
    try {
      expected = new URL(configuredOrigin).origin;
      actual = origin ? new URL(origin).origin : '';
    } catch {
      throw new ForbiddenException('Refresh request origin is not allowed.');
    }
    if (!origin || actual !== expected) {
      throw new ForbiddenException('Refresh request origin is not allowed.');
    }
  }
}

type CookieResponse = {
  cookie(
    name: string,
    value: string,
    options: {
      httpOnly: boolean;
      secure: boolean;
      sameSite: 'lax' | 'none';
      path: string;
      maxAge: number;
    },
  ): void;
  clearCookie(
    name: string,
    options: {
      httpOnly: boolean;
      secure: boolean;
      sameSite: 'lax' | 'none';
      path: string;
    },
  ): void;
};
