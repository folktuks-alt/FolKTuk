import { Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { JwtModule } from '@nestjs/jwt';
import { IdentityService } from './identity.service';
import { IdentityController } from './identity.controller';
import { JwtAuthGuard } from './guards/jwt-auth.guard';
import { OptionalJwtAuthGuard } from './guards/optional-jwt-auth.guard';
import { jwtModuleOptions } from './jwt-config';
import { VerificationEmailService } from './verification-email.service';
import { AuthCryptoService } from './auth-crypto.service';
import { AuthSessionService } from './auth-session.service';
import { AuditRetentionService } from './audit-retention.service';
import { RecoveryNotificationService } from './recovery-notification.service';
import { RecoveryService } from './recovery.service';
import { RecoveryReviewController } from './recovery-review.controller';
import { RecoveryReviewerGuard } from './guards/recovery-reviewer.guard';
import { RecoveryRetentionService } from './recovery-retention.service';
import { AccountLifecycleService } from './account-lifecycle.service';
import { AccountLegalHoldController } from './account-legal-hold.controller';
import { MfaCryptoService } from './mfa-crypto.service';
import { MfaService } from './mfa.service';
import { StepUpService } from './step-up.service';
import { PersonalDataExportService } from './personal-data-export.service';
import { ReviewerAdministrationController } from './reviewer-administration.controller';
import { ReviewerAdministrationService } from './reviewer-administration.service';
import { ReviewerAdministratorGuard } from './reviewer-administrator.guard';
import { PlatformOwnerGuard } from './platform-owner.guard';
import {
  PHONE_VERIFICATION_PROVIDER,
  PhoneVerificationService,
  WebhookPhoneVerificationProvider,
} from './phone-verification.service';

@Module({
  imports: [
    ConfigModule,
    JwtModule.registerAsync({
      imports: [ConfigModule],
      inject: [ConfigService],
      useFactory: (configService: ConfigService) =>
        jwtModuleOptions(configService.getOrThrow<string>('JWT_SECRET')),
    }),
  ],
  controllers: [
    IdentityController,
    RecoveryReviewController,
    AccountLegalHoldController,
    ReviewerAdministrationController,
  ],
  providers: [
    IdentityService,
    AuthCryptoService,
    AuthSessionService,
    AuditRetentionService,
    JwtAuthGuard,
    OptionalJwtAuthGuard,
    VerificationEmailService,
    RecoveryNotificationService,
    RecoveryService,
    RecoveryReviewerGuard,
    RecoveryRetentionService,
    AccountLifecycleService,
    MfaCryptoService,
    MfaService,
    StepUpService,
    PersonalDataExportService,
    ReviewerAdministrationService,
    ReviewerAdministratorGuard,
    PlatformOwnerGuard,
    PhoneVerificationService,
    WebhookPhoneVerificationProvider,
    {
      provide: PHONE_VERIFICATION_PROVIDER,
      useExisting: WebhookPhoneVerificationProvider,
    },
  ],
  exports: [
    IdentityService,
    JwtAuthGuard,
    OptionalJwtAuthGuard,
    PlatformOwnerGuard,
    StepUpService,
    ConfigModule,
    JwtModule,
  ],
})
export class IdentityModule {}
