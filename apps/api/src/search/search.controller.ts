import { Controller, Get, Query, Req, UseGuards } from '@nestjs/common';
import type { AuthenticatedRequest } from '../identity/guards/jwt-auth.guard';
import { OptionalJwtAuthGuard } from '../identity/guards/optional-jwt-auth.guard';
import { SearchService } from './search.service';

@Controller()
export class SearchController {
  constructor(private readonly searchService: SearchService) {}

  @Get('search')
  @UseGuards(OptionalJwtAuthGuard)
  search(
    @Query('q') query = '',
    @Query('type') type: 'all' | 'posts' | 'communities' | 'tags' = 'all',
    @Req() request: AuthenticatedRequest,
  ) {
    return this.searchService.search(query, type, request.user?.userId);
  }

  @Get('tags/trending')
  trendingTags() {
    return this.searchService.trendingTags();
  }
}
