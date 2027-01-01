import { Module } from '@nestjs/common';
import { IdentityModule } from '../identity/identity.module';
import { PostsController } from './posts.controller';
import { PostsGateway } from './posts.gateway';
import { PostsService } from './posts.service';
import { PostAccessService } from './post-access.service';
import { MediaModule } from '../media/media.module';

@Module({
  imports: [IdentityModule, MediaModule],
  controllers: [PostsController],
  providers: [PostsService, PostsGateway, PostAccessService],
  exports: [PostsGateway, PostAccessService],
})
export class PostsModule {}
