import {
  Body,
  Controller,
  Delete,
  ForbiddenException,
  Get,
  Headers,
  Header,
  Optional,
  Param,
  Patch,
  Post,
  Req,
  Res,
  UseGuards,
  ServiceUnavailableException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { IdentityService } from './identity.service';
import { AuthSessionService } from './auth-session.service';
import { CreateUserDto } from './dto/create-user.dto';
import { LoginDto } from './dto/login.dto';
import { ChangePasswordDto } from './dto/change-password.dto';
import { UpdateProfileDto } from './dto/update-profile.dto';
import { ResendVerificationDto } from './dto/resend-verification.dto';
import { VerifyEmailDto } from './dto/verify-email.dto';
import { MarketingConsentDto } from './dto/marketing-consent.dto';
import { AcceptPoliciesDto } from './dto/accept-policies.dto';
import { RequestEmailChangeDto } from './dto/request-email-change.dto';
import { ConfirmEmailChangeDto } from './dto/confirm-email-change.dto';
import { RequestPasswordRecoveryDto } from './dto/request-password-recovery.dto';
import { CompletePasswordRecoveryDto } from './dto/complete-password-recovery.dto';
import { SubmitRecoveryCaseDto } from './dto/submit-recovery-case.dto';
import { RecoveryCaseTokenDto } from './dto/recovery-case-token.dto';
import { SubmitRecoveryAppealDto } from './dto/submit-recovery-appeal.dto';
import { DeactivateAccountDto } from './dto/deactivate-account.dto';
import { RequestAccountDeletionDto } from './dto/request-account-deletion.dto';
import { RecoveryService } from './recovery.service';
import { AccountLifecycleService } from './account-lifecycle.service';
import { MfaService } from './mfa.service';
import { ConfirmMfaEnrollmentDto } from './dto/confirm-mfa-enrollment.dto';
import { IssueStepUpDto } from './dto/issue-step-up.dto';
import { VerifyMfaLoginDto } from './dto/verify-mfa-login.dto';
import { UpdateSessionLabelDto } from './dto/update-session-label.dto';
import { PersonalDataExportService } from './personal-data-export.service';
import {
  ConfirmPhoneVerificationDto,
  RequestPhoneVerificationDto,
} from './dto/phone-verification.dto';
import { PhoneVerificationService } from './phone-verification.service';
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
    private readonly recoveryService: RecoveryService,
    private readonly accountLifecycleService: AccountLifecycleService,
    private readonly mfaService: MfaService,
    private readonly personalDataExportService: PersonalDataExportService,
    @Optional() private readonly phoneVerificationService?: PhoneVerificationService,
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
    @Req() request: { ip: string; headers?: { 'user-agent'?: string } },
    @Res({ passthrough: true }) response: CookieResponse,
  ) {
    const result = await this.identityService.login(
      dto,
      request.ip,
      request.headers?.['user-agent'],
    );
    if ('mfaRequired' in result) return result;
    const { refreshToken, ...body } = result;
    this.setRefreshCookie(response, refreshToken);
    return body;
  }

  @Post('mfa/login/verify')
  async verifyMfaLogin(
    @Body() dto: VerifyMfaLoginDto,
    @Req() request: { ip: string; headers?: { 'user-agent'?: string } },
    @Res({ passthrough: true }) response: CookieResponse,
  ) {
    const result = await this.identityService.verifyMfaLogin(
      dto.challenge,
      dto.code,
      request.ip,
      request.headers?.['user-agent'],
    );
    const { refreshToken, ...body } = result;
    this.setRefreshCookie(response, refreshToken);
    return body;
  }

  @Get('mfa/status')
  @UseGuards(JwtAuthGuard)
  getMfaStatus(@Req() request: AuthenticatedRequest) {
    return this.mfaService.factorStatus(request.user.userId);
  }

  @Post('mfa/step-up')
  @UseGuards(JwtAuthGuard)
  issueMfaStepUp(
    @Req() request: AuthenticatedRequest & { ip: string },
    @Body() dto: IssueStepUpDto,
  ) {
    return this.mfaService.issueStepUp(
      request.user.userId,
      request.user.sid,
      dto.action,
      dto.password,
      dto.code,
      { ipAddress: request.ip },
    );
  }

  @Post('mfa/enrollment')
  @UseGuards(JwtAuthGuard)
  startMfaEnrollment(
    @Req() request: AuthenticatedRequest & { ip: string },
    @Headers('x-step-up-assertion') assertion: string | undefined,
  ) {
    return this.mfaService.startEnrollment(
      request.user.userId,
      request.user.sid,
      assertion,
      request.user.email,
      { ipAddress: request.ip },
    );
  }

  @Post('mfa/enrollment/confirm')
  @UseGuards(JwtAuthGuard)
  confirmMfaEnrollment(
    @Req() request: AuthenticatedRequest & { ip: string },
    @Headers('x-step-up-assertion') assertion: string | undefined,
    @Body() dto: ConfirmMfaEnrollmentDto,
  ) {
    return this.mfaService.confirmEnrollment(
      request.user.userId,
      request.user.sid,
      assertion,
      dto.code,
      { ipAddress: request.ip },
    );
  }

  @Post('mfa/disable')
  @UseGuards(JwtAuthGuard)
  disableMfa(
    @Req() request: AuthenticatedRequest & { ip: string },
    @Headers('x-step-up-assertion') assertion: string | undefined,
  ) {
    return this.mfaService.disable(
      request.user.userId,
      request.user.sid,
      assertion,
      { ipAddress: request.ip },
    );
  }

  @Post('mfa/backup-codes/regenerate')
  @UseGuards(JwtAuthGuard)
  regenerateMfaBackupCodes(
    @Req() request: AuthenticatedRequest & { ip: string },
    @Headers('x-step-up-assertion') assertion: string | undefined,
  ) {
    return this.mfaService.regenerateBackupCodes(
      request.user.userId,
      request.user.sid,
      assertion,
      { ipAddress: request.ip },
    );
  }

  @Post('password-recovery')
  requestPasswordRecovery(
    @Body() dto: RequestPasswordRecoveryDto,
    @Req() request: { ip: string },
  ) {
    return this.recoveryService.requestPasswordReset(dto, request.ip);
  }

  @Post('password-recovery/complete')
  async completePasswordRecovery(
    @Body() dto: CompletePasswordRecoveryDto,
    @Req() request: { ip: string },
    @Res({ passthrough: true }) response: CookieResponse,
  ) {
    const result = await this.recoveryService.completePasswordReset(dto, request.ip);
    this.clearRefreshCookie(response);
    return result;
  }

  @Post('recovery-cases')
  submitRecoveryCase(
    @Body() dto: SubmitRecoveryCaseDto,
    @Req() request: { ip: string },
  ) {
    return this.recoveryService.submitCase(dto, request.ip);
  }

  @Post('recovery-cases/:caseId/access')
  getRecoveryCaseStatus(
    @Param('caseId') caseId: string,
    @Body() dto: RecoveryCaseTokenDto,
    @Req() request: { ip: string },
  ) {
    return this.recoveryService.getCaseStatus(caseId, dto.token, request.ip);
  }

  @Post('recovery-cases/:caseId/confirm-email')
  confirmRecoveryEmail(
    @Param('caseId') caseId: string,
    @Body() dto: RecoveryCaseTokenDto,
    @Req() request: { ip: string },
  ) {
    return this.recoveryService.confirmLostEmail(caseId, dto.token, request.ip);
  }

  @Post('recovery-cases/:caseId/appeals')
  submitRecoveryAppeal(
    @Param('caseId') caseId: string,
    @Body() dto: SubmitRecoveryAppealDto,
    @Req() request: { ip: string },
  ) {
    return this.recoveryService.submitAppeal(caseId, dto, request.ip);
  }

  @Post('refresh')
  async refresh(
    @Req() request: {
      ip: string;
      headers: { cookie?: string; origin?: string; 'user-agent'?: string };
    },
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
      {
        ipAddress: request.ip,
        ...(request.headers['user-agent']
          ? { userAgent: request.headers['user-agent'] }
          : {}),
      },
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

  @Patch('password')
  @UseGuards(JwtAuthGuard)
  changePassword(
    @Req() request: AuthenticatedRequest,
    @Body() dto: ChangePasswordDto,
    @Headers('x-step-up-assertion') assertion: string | undefined,
  ) {
    return this.identityService.changePassword(
      request.user.userId,
      dto.currentPassword,
      dto.newPassword,
      request.user.sid,
      assertion,
    );
  }

  @Get('sessions')
  @UseGuards(JwtAuthGuard)
  listSessions(@Req() request: AuthenticatedRequest) {
    return this.authSessionService.listSessions(
      request.user.userId,
      request.user.sid,
    );
  }

  @Patch('sessions/:sessionId')
  @UseGuards(JwtAuthGuard)
  updateSessionLabel(
    @Req() request: AuthenticatedRequest,
    @Param('sessionId') sessionId: string,
    @Body() dto: UpdateSessionLabelDto,
  ) {
    return this.authSessionService.updateSessionLabel(
      request.user.userId,
      sessionId,
      dto.label,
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

  @Post('account/deactivation')
  @UseGuards(JwtAuthGuard)
  async deactivateAccount(
    @Req() request: AuthenticatedRequest,
    @Body() dto: DeactivateAccountDto,
    @Res({ passthrough: true }) response: CookieResponse,
  ) {
    const result = await this.accountLifecycleService.deactivate(
      request.user.userId,
      dto.currentPassword,
    );
    this.clearRefreshCookie(response);
    return result;
  }

  @Post('account/deletion')
  @UseGuards(JwtAuthGuard)
  async requestAccountDeletion(
    @Req() request: AuthenticatedRequest,
    @Body() dto: RequestAccountDeletionDto,
    @Res({ passthrough: true }) response: CookieResponse,
  ) {
    const result = await this.accountLifecycleService.requestDeletion(
      request.user.userId,
      dto.currentPassword,
    );
    this.clearRefreshCookie(response);
    return result;
  }

  @Post('verify-email')
  verifyEmail(@Body() dto: VerifyEmailDto, @Req() request: { ip: string }) {
    return this.identityService.verifyEmail(dto.token, request.ip);
  }

  @Post('resend-verification')
  resendVerification(@Body() dto: ResendVerificationDto, @Req() request: { ip: string }) {
    return this.identityService.resendVerification(dto.email, request.ip);
  }

  @Get('verification-status')
  @UseGuards(JwtAuthGuard)
  getVerificationStatus(@Req() request: AuthenticatedRequest) {
    return this.identityService.getVerificationStatus(request.user.userId);
  }

  @Post('email-change')
  @UseGuards(JwtAuthGuard)
  requestEmailChange(
    @Req() request: AuthenticatedRequest & { ip: string },
    @Body() dto: RequestEmailChangeDto,
    @Headers('x-step-up-assertion') assertion: string | undefined,
  ) {
    return this.identityService.requestEmailChange(
      request.user.userId,
      dto.email,
      request.ip,
      request.user.sid,
      assertion,
    );
  }

  @Delete('email-change')
  @UseGuards(JwtAuthGuard)
  cancelEmailChange(@Req() request: AuthenticatedRequest) {
    return this.identityService.cancelEmailChange(request.user.userId);
  }

  @Post('email-change/confirm')
  async confirmEmailChange(
    @Body() dto: ConfirmEmailChangeDto,
    @Req() request: { ip: string },
    @Res({ passthrough: true }) response: CookieResponse,
  ) {
    const result = await this.identityService.confirmEmailChange(dto.token, request.ip);
    if (result.completed) this.clearRefreshCookie(response);
    return result;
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
    return this.identityService.getAuthenticatedUser(request.user.userId);
  }

  @Get('me/reviewer-roles')
  @UseGuards(JwtAuthGuard)
  @Header('Cache-Control', 'no-store')
  getReviewerRoles(@Req() request: AuthenticatedRequest) {
    return this.identityService
      .getReviewerRoles(request.user.userId)
      .then((roles) => ({ roles }));
  }

  @Post('data-export/request')
  @UseGuards(JwtAuthGuard)
  requestPersonalDataExport(@Req() request: AuthenticatedRequest) {
    return this.personalDataExportService.requestExport(request.user.userId);
  }

  @Get('data-export')
  @UseGuards(JwtAuthGuard)
  listPersonalDataExports(@Req() request: AuthenticatedRequest) {
    return this.personalDataExportService.listExports(request.user.userId);
  }

  @Get('data-export/:id/download')
  @UseGuards(JwtAuthGuard)
  async downloadPersonalDataExport(
    @Req() request: AuthenticatedRequest,
    @Param('id') exportId: string,
    @Res() response: {
      setHeader(name: string, value: string): void;
      send(value: Buffer): void;
    },
  ) {
    const archive = await this.personalDataExportService.getDownload(
      request.user.userId,
      exportId,
    );
    response.setHeader('Content-Type', 'application/zip');
    response.setHeader(
      'Content-Disposition',
      `attachment; filename="folktuk-data-export-${exportId}.zip"`,
    );
    response.setHeader('Cache-Control', 'no-store');
    response.send(archive);
  }

  @Patch('profile')
  @UseGuards(JwtAuthGuard)
  updateProfile(
    @Req() request: AuthenticatedRequest,
    @Body() dto: UpdateProfileDto,
    @Headers('x-step-up-assertion') assertion: string | undefined,
  ) {
    return this.identityService.updateProfileWithStepUp(
      request.user.userId,
      request.user.sid,
      assertion,
      dto,
    );
  }

  @Get('profile/phone')
  @UseGuards(JwtAuthGuard)
  getProfilePhone(@Req() request: AuthenticatedRequest) {
    if (!this.phoneVerificationService) {
      throw new ServiceUnavailableException('Phone verification is unavailable.');
    }
    return this.phoneVerificationService.status(request.user.userId);
  }

  @Post('profile/phone/request')
  @UseGuards(JwtAuthGuard)
  requestProfilePhoneVerification(
    @Req() request: AuthenticatedRequest,
    @Body() dto: RequestPhoneVerificationDto,
  ) {
    if (!this.phoneVerificationService) {
      throw new ServiceUnavailableException('Phone verification is unavailable.');
    }
    return this.phoneVerificationService.request(request.user.userId, dto.phoneNumber);
  }

  @Post('profile/phone/confirm')
  @UseGuards(JwtAuthGuard)
  confirmProfilePhoneVerification(
    @Req() request: AuthenticatedRequest,
    @Body() dto: ConfirmPhoneVerificationDto,
  ) {
    if (!this.phoneVerificationService) {
      throw new ServiceUnavailableException('Phone verification is unavailable.');
    }
    return this.phoneVerificationService.confirm(request.user.userId, dto.code);
  }

  @Delete('profile/phone')
  @UseGuards(JwtAuthGuard)
  removeProfilePhone(@Req() request: AuthenticatedRequest) {
    if (!this.phoneVerificationService) {
      throw new ServiceUnavailableException('Phone verification is unavailable.');
    }
    return this.phoneVerificationService.remove(request.user.userId);
  }

  private refreshCookieName() {
    return this.isSecureEnvironment()
      ? '__Host-folktuk_refresh'
      : 'folktuk_refresh';
  }

  private isSecureEnvironment() {
    const appEnvironment = this.configService.get<string>('APP_ENV');
    return appEnvironment === 'production' || appEnvironment === 'staging';
  }

  private cookieOptions() {
    const secure = this.isSecureEnvironment();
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
