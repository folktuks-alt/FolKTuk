import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
  Post,
  Query,
  Req,
  UseGuards,
} from '@nestjs/common';
import { AuthenticatedRequest, JwtAuthGuard } from '../identity/guards/jwt-auth.guard';
import { OptionalJwtAuthGuard } from '../identity/guards/optional-jwt-auth.guard';
import { CreatePostDto } from './dto/create-post.dto';
import { UpdatePostDto } from './dto/update-post.dto';
import { PostQueryDto } from './dto/post-query.dto';
import { PostsService } from './posts.service';
import { MediaService } from '../media/media.service';
import { AttachMediaDto } from '../media/dto/attach-media.dto';

@Controller('posts')
export class PostsController {
  constructor(
    private readonly postsService: PostsService,
    private readonly mediaService: MediaService,
  ) {}

  @Post(':id/media')
  @UseGuards(JwtAuthGuard)
  attachMedia(
    @Req() request: AuthenticatedRequest,
    @Param('id') postId: string,
    @Body() dto: AttachMediaDto,
  ) {
    if (dto.category !== 'POST_IMAGE' || !dto.assetId) {
      throw new BadRequestException('A post image asset is required.');
    }
    return this.mediaService.attachResourceMedia(
      { userId: request.user.userId, sessionId: request.user.sid },
      dto.assetId,
      'POST_IMAGE',
      postId,
    );
  }

  @Post()
  @UseGuards(JwtAuthGuard)
  create(
    @Req() request: AuthenticatedRequest,
    @Body() dto: CreatePostDto,
  ) {
    return this.postsService.create(request.user.userId, dto);
  }

  @Get()
  @UseGuards(OptionalJwtAuthGuard)
  findPublished(@Query() query: PostQueryDto, @Req() request: AuthenticatedRequest) {
    return this.postsService.findPublished(query, request.user?.userId);
  }

  @Get('trending')
  trending() {
    return this.postsService.trending();
  }

  @Get(':id')
  @UseGuards(OptionalJwtAuthGuard)
  findOne(@Param('id') id: string, @Req() request: AuthenticatedRequest) {
    return this.postsService.findOne(id, request.user?.userId);
  }

  @Patch(':id')
  @UseGuards(JwtAuthGuard)
  update(
    @Param('id') id: string,
    @Req() request: AuthenticatedRequest,
    @Body() dto: UpdatePostDto,
  ) {
    return this.postsService.update(id, request.user.userId, dto);
  }

  @Delete(':id')
  @UseGuards(JwtAuthGuard)
  remove(@Param('id') id: string, @Req() request: AuthenticatedRequest) {
    return this.postsService.remove(id, request.user.userId);
  }
}
