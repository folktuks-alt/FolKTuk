import {
  BadRequestException,
  Body,
  Controller,
  Get,
  Param,
  Patch,
  Post,
  Query,
  Req,
  UseGuards,
} from '@nestjs/common';
import {
  AuthenticatedRequest,
  JwtAuthGuard,
} from '../identity/guards/jwt-auth.guard';
import { OptionalJwtAuthGuard } from '../identity/guards/optional-jwt-auth.guard';
import { CommunitiesService } from './communities.service';
import { CreateCommunityDto } from './dto/create-community.dto';
import { CommunityPostQueryDto } from './dto/community-post-query.dto';
import { UpdateCommunityDto } from './dto/update-community.dto';
import { MediaService } from '../media/media.service';
import { AttachMediaDto } from '../media/dto/attach-media.dto';

@Controller('communities')
export class CommunitiesController {
  constructor(
    private readonly communitiesService: CommunitiesService,
    private readonly mediaService: MediaService,
  ) {}

  @Post(':id/media')
  @UseGuards(JwtAuthGuard)
  attachMedia(
    @Req() request: AuthenticatedRequest,
    @Param('id') communityId: string,
    @Body() dto: AttachMediaDto,
  ) {
    if (dto.category !== 'COMMUNITY_IMAGE' || !dto.assetId) {
      throw new BadRequestException('A community image asset is required.');
    }
    return this.mediaService.attachResourceMedia(
      { userId: request.user.userId, sessionId: request.user.sid },
      dto.assetId,
      'COMMUNITY_IMAGE',
      communityId,
    );
  }

  @Post()
  @UseGuards(JwtAuthGuard)
  create(
    @Req() request: AuthenticatedRequest,
    @Body() dto: CreateCommunityDto,
  ) {
    return this.communitiesService.create(request.user.userId, dto);
  }

  @Get()
  findAll() {
    return this.communitiesService.findAll();
  }

  @Get('joined')
  @UseGuards(JwtAuthGuard)
  findJoined(@Req() request: AuthenticatedRequest) {
    return this.communitiesService.findJoined(request.user.userId);
  }

  @Get(':id')
  @UseGuards(OptionalJwtAuthGuard)
  findById(
    @Param('id') id: string,
    @Query() query: CommunityPostQueryDto,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.communitiesService.findByIdentifier(id, query, request.user?.userId);
  }

  @Patch(':id')
  @UseGuards(JwtAuthGuard)
  update(
    @Param('id') communityId: string,
    @Req() request: AuthenticatedRequest,
    @Body() dto: UpdateCommunityDto,
  ) {
    return this.communitiesService.update(
      request.user.userId,
      communityId,
      dto,
    );
  }

  @Post(':id/join')
  @UseGuards(JwtAuthGuard)
  join(@Param('id') id: string, @Req() request: AuthenticatedRequest) {
    return this.communitiesService.join(request.user.userId, id);
  }

  @Post(':id/leave')
  @UseGuards(JwtAuthGuard)
  leave(@Param('id') id: string, @Req() request: AuthenticatedRequest) {
    return this.communitiesService.leave(request.user.userId, id);
  }

}
