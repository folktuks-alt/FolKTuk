import {
  Body,
  Controller,
  Get,
  Param,
  ParseEnumPipe,
  Patch,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import { AccountRecoveryCaseStatus, RecoveryReviewerRole } from '@prisma/client';
import { RecoveryEvidenceReviewDto } from './dto/recovery-evidence-review.dto';
import { RecoveryLegalHoldDto } from './dto/recovery-legal-hold.dto';
import { RecoveryRestrictionDto } from './dto/recovery-restriction.dto';
import { RecoveryReviewDecisionDto } from './dto/recovery-review-decision.dto';
import { AuthenticatedRequest } from './guards/jwt-auth.guard';
import {
  RecoveryReviewer,
  RecoveryReviewerGuard,
  RecoveryRoles,
  RecoveryReviewerRoles,
} from './guards/recovery-reviewer.guard';
import { JwtAuthGuard } from './guards/jwt-auth.guard';
import { RecoveryService } from './recovery.service';
import { RecoveryCaseQueueQueryDto } from './dto/recovery-case-queue-query.dto';

@Controller('identity/recovery-review')
@UseGuards(JwtAuthGuard, RecoveryReviewerGuard)
export class RecoveryReviewController {
  constructor(private readonly recoveryService: RecoveryService) {}

  @Get('cases')
  @RecoveryRoles(RecoveryReviewerRole.INVESTIGATOR)
  listCases(
    @RecoveryReviewer() reviewer: AuthenticatedRequest['user'],
    @Query('status', new ParseEnumPipe(AccountRecoveryCaseStatus, { optional: true }))
    status?: AccountRecoveryCaseStatus,
  ) {
    return this.recoveryService.listReviewQueue(status, reviewer.userId);
  }

  @Get('case-queue')
  @RecoveryRoles(RecoveryReviewerRole.INVESTIGATOR)
  listCaseQueue(
    @RecoveryReviewer() reviewer: AuthenticatedRequest['user'],
    @Query() query: RecoveryCaseQueueQueryDto,
  ) {
    return this.recoveryService.listReviewQueuePaginated(
      query,
      reviewer.userId,
    );
  }

  @Get('cases/:caseId')
  @RecoveryRoles(
    RecoveryReviewerRole.INVESTIGATOR,
    RecoveryReviewerRole.EVIDENCE_REVIEWER,
    RecoveryReviewerRole.DECISION_MAKER,
    RecoveryReviewerRole.APPEAL_REVIEWER,
  )
  getCase(
    @Param('caseId') caseId: string,
    @RecoveryReviewer() reviewer: AuthenticatedRequest['user'],
    @RecoveryReviewerRoles() roles: RecoveryReviewerRole[],
  ) {
    return this.recoveryService.getReviewCase(caseId, reviewer.userId, roles);
  }

  @Post('cases/:caseId/assign')
  @RecoveryRoles(RecoveryReviewerRole.INVESTIGATOR)
  assignCase(
    @Param('caseId') caseId: string,
    @RecoveryReviewer() reviewer: AuthenticatedRequest['user'],
  ) {
    return this.recoveryService.assignCase(caseId, reviewer.userId);
  }

  @Post('cases/:caseId/restrict')
  @RecoveryRoles(RecoveryReviewerRole.INVESTIGATOR)
  restrictAccount(
    @Param('caseId') caseId: string,
    @RecoveryReviewer() reviewer: AuthenticatedRequest['user'],
    @Body() dto: RecoveryRestrictionDto,
  ) {
    return this.recoveryService.restrictAccount(caseId, reviewer.userId, dto);
  }

  @Post('cases/:caseId/evidence/:evidenceId/review')
  @RecoveryRoles(
    RecoveryReviewerRole.INVESTIGATOR,
    RecoveryReviewerRole.EVIDENCE_REVIEWER,
  )
  reviewEvidence(
    @Param('caseId') caseId: string,
    @Param('evidenceId') evidenceId: string,
    @RecoveryReviewer() reviewer: AuthenticatedRequest['user'],
    @Body() dto: RecoveryEvidenceReviewDto,
  ) {
    return this.recoveryService.reviewEvidence(caseId, evidenceId, reviewer.userId, dto);
  }

  @Post('cases/:caseId/decision')
  @RecoveryRoles(RecoveryReviewerRole.DECISION_MAKER)
  decideCase(
    @Param('caseId') caseId: string,
    @RecoveryReviewer() reviewer: AuthenticatedRequest['user'],
    @Body() dto: RecoveryReviewDecisionDto,
  ) {
    return this.recoveryService.decideCase(caseId, reviewer.userId, dto);
  }

  @Post('cases/:caseId/appeals/:appealId/decision')
  @RecoveryRoles(RecoveryReviewerRole.APPEAL_REVIEWER)
  decideAppeal(
    @Param('caseId') caseId: string,
    @Param('appealId') appealId: string,
    @RecoveryReviewer() reviewer: AuthenticatedRequest['user'],
    @Body() dto: RecoveryReviewDecisionDto,
  ) {
    return this.recoveryService.decideAppeal(caseId, appealId, reviewer.userId, dto);
  }

  @Patch('cases/:caseId/legal-hold')
  @RecoveryRoles(RecoveryReviewerRole.LEGAL_PRIVACY_OFFICER)
  setLegalHold(
    @Param('caseId') caseId: string,
    @RecoveryReviewer() reviewer: AuthenticatedRequest['user'],
    @Body() dto: RecoveryLegalHoldDto,
  ) {
    return this.recoveryService.setLegalHold(caseId, reviewer.userId, dto);
  }
}
