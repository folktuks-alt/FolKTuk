import { NestFactory } from '@nestjs/core';
import { ValidationPipe } from '@nestjs/common';
import { AppModule } from './app.module';
import { listenForRequests } from './api-listener';

async function bootstrap() {
  const app = await NestFactory.create(AppModule);
  app.enableCors({
    origin: new URL(process.env.WEB_APP_URL ?? 'http://localhost:3001').origin,
    credentials: true,
  });
  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
    }),
  );
  const guardedLiveTest = process.env.FOLKTUK_GUARDED_LIVE_E2E === 'true';
  if (guardedLiveTest) {
    await app.listen(3000, '127.0.0.1');
  } else {
    const port = await listenForRequests(app);
    console.log(`FolkTuk API is running on port ${port}`);
    return;
  }
  console.log('FolkTuk API is running on http://localhost:3000');
}
bootstrap();
