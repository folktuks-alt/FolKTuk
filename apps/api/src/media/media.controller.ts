import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  ForbiddenException,
  Get,
  Header,
  Headers,
  Logger,
  Param,
  Post,
  Req,
  UseGuards,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import {
  AuthenticatedRequest,
  JwtAuthGuard,
  JwtPayload,
} from '../identity/guards/jwt-auth.guard';
import { PlatformOwnerGuard } from '../identity/platform-owner.guard';
import { OptionalJwtAuthGuard } from '../identity/guards/optional-jwt-auth.guard';
import { InitiateMediaUploadDto } from './dto/initiate-media-upload.dto';
import { AttachMediaDto } from './dto/attach-media.dto';
import { RecoverDeadLetterEventDto } from './dto/recover-dead-letter-event.dto';
import { MediaService } from './media.service';

@Controller('media')
export class MediaController {
  private readonly logger = new Logger(MediaController.name);

  constructor(
    private readonly mediaService: MediaService,
    private readonly configService: ConfigService,
  ) {}

  @Post('upload-sessions')
  @UseGuards(JwtAuthGuard)
  initiate(
    @Req() request: AuthenticatedRequest,
    @Headers('x-step-up-assertion') assertion: string | undefined,
    @Body() dto: InitiateMediaUploadDto,
  ) {
    return this.mediaService.initiateUpload(
      { userId: request.user.userId, sessionId: request.user.sid },
      dto,
      assertion,
    );
  }

  @Get(':assetId/delivery')
  @UseGuards(OptionalJwtAuthGuard)
  @Header('Cache-Control', 'private, no-store')
  delivery(
    @Req() request: { user?: JwtPayload },
    @Param('assetId') assetId: string,
  ) {
    return this.mediaService.getAuthorizedMedia(
      request.user?.userId,
      assetId,
    );
  }

  @Post(':assetId/complete')
  @UseGuards(JwtAuthGuard)
  complete(
    @Req() request: AuthenticatedRequest,
    @Param('assetId') assetId: string,
  ) {
    return this.mediaService.completeAuthorized(
      { userId: request.user.userId, sessionId: request.user.sid },
      assetId,
    );
  }

  @Delete(':assetId')
  @UseGuards(JwtAuthGuard)
  delete(
    @Req() request: AuthenticatedRequest,
    @Headers('x-step-up-assertion') assertion: string | undefined,
    @Param('assetId') assetId: string,
  ) {
    return this.mediaService.deleteAuthorized(
      { userId: request.user.userId, sessionId: request.user.sid },
      assetId,
      assertion,
    );
  }

  @Post('operations/dead-letter-recovery')
  @UseGuards(JwtAuthGuard, PlatformOwnerGuard)
  async recoverDeadLetter(
    @Req() request: AuthenticatedRequest,
    @Body() dto: RecoverDeadLetterEventDto,
  ) {
    if (this.configService.get<string>('APP_ENV') !== 'staging') {
      throw new ForbiddenException('Dead-letter recovery is enabled only for Staging.');
    }

    const bucket = this.configService.getOrThrow<string>('GCS_QUARANTINE_BUCKET');
    const outcome = await this.mediaService.recoverDeadLetterEvent(dto, bucket);
    this.logger.log(JSON.stringify({
      action: 'managed_media_dead_letter_recovery',
      actorUserId: request.user.userId,
      eventId: dto.eventId,
      assetId: dto.assetId,
      outcome,
    }));
    return {
      outcome,
      acknowledge: true,
    };
  }

  @Post(':assetId/publish-profile')
  @UseGuards(JwtAuthGuard)
  publishProfile(
    @Req() request: AuthenticatedRequest,
    @Headers('x-step-up-assertion') assertion: string | undefined,
    @Param('assetId') assetId: string,
    @Body() dto: AttachMediaDto,
  ) {
    if (dto.category !== 'PROFILE_PICTURE' && dto.category !== 'PROFILE_BANNER') {
      throw new BadRequestException('Profile media category is required.');
    }
    return this.mediaService.publishProfileMedia(
      { userId: request.user.userId, sessionId: request.user.sid },
      assetId,
      dto.category,
      assertion,
    );
  }
}
