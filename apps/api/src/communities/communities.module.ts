import { Module } from '@nestjs/common';
import { IdentityModule } from '../identity/identity.module';
import { PostsModule } from '../posts/posts.module';
import { CommunitiesController } from './communities.controller';
import { CommunitiesService } from './communities.service';
import { MediaModule } from '../media/media.module';

@Module({
  imports: [IdentityModule, PostsModule, MediaModule],
  controllers: [CommunitiesController],
  providers: [CommunitiesService],
  exports: [CommunitiesService],
})
export class CommunitiesModule {}
