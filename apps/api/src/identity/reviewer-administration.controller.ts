import {
  Body,
  Controller,
  Delete,
  Param,
  ParseEnumPipe,
  Post,
  Req,
  UseGuards,
} from '@nestjs/common';
import { RecoveryReviewerRole, ReviewerAdministratorChangeAction } from '@prisma/client';
import { AuthenticatedRequest, JwtAuthGuard } from './guards/jwt-auth.guard';
import { ReviewerAdministratorGuard } from './reviewer-administrator.guard';
import { ReviewerAdministrationService } from './reviewer-administration.service';
import { ReviewerRoleGrantDto } from './dto/reviewer-role-grant.dto';
import { ReviewerAdministratorChangeDto } from './dto/reviewer-administrator-change.dto';
import { ReviewerRoleRevokeDto } from './dto/reviewer-role-revoke.dto';

@Controller('identity/reviewer-administration')
@UseGuards(JwtAuthGuard, ReviewerAdministratorGuard)
export class ReviewerAdministrationController {
  constructor(private readonly administrationService: ReviewerAdministrationService) {}

  @Post('ordinary-grants')
  grantOrdinaryRole(
    @Req() request: AuthenticatedRequest,
    @Body() dto: ReviewerRoleGrantDto,
  ) {
    return this.administrationService.grantOrdinaryRole(
      request.user.userId,
      dto.recipientUserId,
      dto.role as RecoveryReviewerRole,
      dto.reason.trim(),
    );
  }

  @Delete('ordinary-grants/:recipientUserId/:role')
  revokeOrdinaryRole(
    @Req() request: AuthenticatedRequest,
    @Param('recipientUserId') recipientUserId: string,
    @Param('role', new ParseEnumPipe(RecoveryReviewerRole)) role: RecoveryReviewerRole,
    @Body() dto: ReviewerRoleRevokeDto,
  ) {
    return this.administrationService.revokeOrdinaryRole(
      request.user.userId,
      recipientUserId,
      role,
      dto.reason.trim(),
    );
  }

  @Post('administrator-change-requests')
  requestAdministratorChange(
    @Req() request: AuthenticatedRequest,
    @Body() dto: ReviewerAdministratorChangeDto,
  ) {
    return this.administrationService.requestAdministratorChange(
      request.user.userId,
      dto.recipientUserId,
      dto.action === 'GRANT'
        ? ReviewerAdministratorChangeAction.GRANT
        : ReviewerAdministratorChangeAction.REVOKE,
      dto.reason.trim(),
    );
  }

  @Post('administrator-change-requests/:changeId/approve')
  approveAdministratorChange(
    @Req() request: AuthenticatedRequest,
    @Param('changeId') changeId: string,
  ) {
    return this.administrationService.approveAdministratorChange(
      request.user.userId,
      changeId,
    );
  }
}
