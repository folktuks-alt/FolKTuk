import { Module } from '@nestjs/common';
import { IdentityModule } from '../identity/identity.module';
import { PostsModule } from '../posts/posts.module';
import { SearchController } from './search.controller';
import { SearchService } from './search.service';

@Module({
  imports: [IdentityModule, PostsModule],
  controllers: [SearchController],
  providers: [SearchService],
})
export class SearchModule {}
