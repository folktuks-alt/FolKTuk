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
  controllers: [IdentityController],
  providers: [
    IdentityService,
    AuthCryptoService,
    AuthSessionService,
    AuditRetentionService,
    JwtAuthGuard,
    OptionalJwtAuthGuard,
    VerificationEmailService,
  ],
  exports: [IdentityService, JwtAuthGuard, OptionalJwtAuthGuard, ConfigModule, JwtModule],
})
export class IdentityModule {}
