import { Body, Controller, Param, Post, UseGuards } from '@nestjs/common';
import { RecoveryReviewerRole } from '@prisma/client';
import { AccountLegalHoldDto } from './dto/account-legal-hold.dto';
import { AuthenticatedRequest } from './guards/jwt-auth.guard';
import { JwtAuthGuard } from './guards/jwt-auth.guard';
import {
  RecoveryReviewer,
  RecoveryReviewerGuard,
  RecoveryRoles,
} from './guards/recovery-reviewer.guard';
import { AccountLifecycleService } from './account-lifecycle.service';

@Controller('identity/account-management')
@UseGuards(JwtAuthGuard, RecoveryReviewerGuard)
export class AccountLegalHoldController {
  constructor(private readonly accountLifecycleService: AccountLifecycleService) {}

  @Post(':userId/legal-hold')
  @RecoveryRoles(RecoveryReviewerRole.LEGAL_PRIVACY_OFFICER)
  applyLegalHold(
    @Param('userId') userId: string,
    @RecoveryReviewer() reviewer: AuthenticatedRequest['user'],
    @Body() dto: AccountLegalHoldDto,
  ) {
    return this.accountLifecycleService.applyLegalHold(
      userId,
      reviewer.userId,
      dto.reason,
    );
  }

  @Post(':userId/legal-hold/release')
  @RecoveryRoles(RecoveryReviewerRole.LEGAL_PRIVACY_OFFICER)
  releaseLegalHold(
    @Param('userId') userId: string,
    @RecoveryReviewer() reviewer: AuthenticatedRequest['user'],
    @Body() dto: AccountLegalHoldDto,
  ) {
    return this.accountLifecycleService.releaseLegalHold(
      userId,
      reviewer.userId,
      dto.reason,
    );
  }
}
