import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { ScheduleModule } from '@nestjs/schedule';
import { resolve } from 'node:path';
import { PrismaModule } from './prisma/prisma.module';
import { IdentityModule } from './identity/identity.module';
import { PostsModule } from './posts/posts.module';
import { CommentsModule } from './comments/comments.module';
import { ReactionsModule } from './reactions/reactions.module';
import { CommunitiesModule } from './communities/communities.module';
import { UsersModule } from './users/users.module';
import { NotificationsModule } from './notifications/notifications.module';
import { SearchModule } from './search/search.module';
import { validateEnvironment } from './identity/jwt-config';
import { getEnvironmentFileName } from './prisma/database-config';
import { HealthController } from './health.controller';

function getEnvironmentFiles() {
  const fileName = getEnvironmentFileName();
  return [
    resolve(process.cwd(), 'apps/api', fileName),
    resolve(process.cwd(), fileName),
  ];
}

@Module({
  imports: [
    ConfigModule.forRoot({
      envFilePath: getEnvironmentFiles(),
      validate: validateEnvironment,
    }),
    ScheduleModule.forRoot(),
    PrismaModule,
    IdentityModule,
    PostsModule,
    CommentsModule,
    ReactionsModule,
    CommunitiesModule,
    UsersModule,
    NotificationsModule,
    SearchModule,
  ],
  controllers: [HealthController],
  providers: [],
})
export class AppModule {}
