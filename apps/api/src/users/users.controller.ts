import {
  Controller,
  Get,
  Param,
  Patch,
  Body,
  Query,
  Req,
  UseGuards,
  Delete,
  Post,
  Headers,
} from '@nestjs/common';
import {
  AuthenticatedRequest,
  JwtAuthGuard,
} from '../identity/guards/jwt-auth.guard';
import { OptionalJwtAuthGuard } from '../identity/guards/optional-jwt-auth.guard';
import { UserActivityQueryDto } from './dto/user-activity-query.dto';
import { UsersService } from './users.service';
import { UpdateProfileDto } from '../identity/dto/update-profile.dto';

@Controller('users')
export class UsersController {
  constructor(private readonly usersService: UsersService) {}

  @Post(':id/follow')
  @UseGuards(JwtAuthGuard)
  follow(@Param('id') id: string, @Req() request: AuthenticatedRequest) {
    return this.usersService.follow(request.user.userId, id);
  }

  @Delete(':id/follow')
  @UseGuards(JwtAuthGuard)
  unfollow(@Param('id') id: string, @Req() request: AuthenticatedRequest) {
    return this.usersService.unfollow(request.user.userId, id);
  }

  @Get(':id/follow')
  @UseGuards(JwtAuthGuard)
  followStatus(@Param('id') id: string, @Req() request: AuthenticatedRequest) {
    return this.usersService.getFollowStatus(request.user.userId, id);
  }

  @Get(':id/followers')
  @UseGuards(OptionalJwtAuthGuard)
  getFollowers(@Param('id') id: string, @Req() request: AuthenticatedRequest) {
    return this.usersService.getFollowers(id, request.user?.userId);
  }

  @Get(':id/following')
  @UseGuards(OptionalJwtAuthGuard)
  getFollowing(@Param('id') id: string, @Req() request: AuthenticatedRequest) {
    return this.usersService.getFollowing(id, request.user?.userId);
  }

  @Patch('me')
  @UseGuards(JwtAuthGuard)
  updateMe(
    @Req() request: AuthenticatedRequest,
    @Body() dto: UpdateProfileDto,
    @Headers('x-step-up-assertion') assertion: string | undefined,
  ) {
    return this.usersService.updateProfile(request.user.userId, dto, request.user.sid, assertion);
  }

  @Get('me/activity')
  @UseGuards(JwtAuthGuard)
  getActivity(
    @Req() request: AuthenticatedRequest,
    @Query() query: UserActivityQueryDto,
    @Headers('x-step-up-assertion') assertion: string | undefined,
  ) {
    return this.usersService.getActivity(request.user.userId, query, request.user.sid, assertion);
  }

  @Get(':id')
  @UseGuards(OptionalJwtAuthGuard)
  getProfile(
    @Param('id') id: string,
    @Query() query: UserActivityQueryDto,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.usersService.getPublicProfile(id, query, request.user?.userId);
  }

  @Get(':id/profile')
  @UseGuards(OptionalJwtAuthGuard)
  getPublicProfile(
    @Param('id') id: string,
    @Query() query: UserActivityQueryDto,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.usersService.getPublicProfile(id, query, request.user?.userId);
  }
}
