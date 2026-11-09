import './lib/load-env';
import 'reflect-metadata';
import { NestFactory } from '@nestjs/core';
import { ValidationPipe } from '@nestjs/common';
import helmet from 'helmet';
import { AppModule } from './app.module';
import { HttpExceptionFilter } from '@lms/nestjs-common';
import { logger } from '@lms/logger';
import { initEnv } from './lib/env';
import { initRedis, closeRedis } from './lib/redis';
import { PrismaService } from './prisma/prisma.service';
import { startAuthNotificationOutboxWorker, stopAuthNotificationOutboxWorker } from './notification-outbox/notification-outbox';
import { startCreatorInvitationOutboxWorker, stopCreatorInvitationOutboxWorker } from './auth/creator-invitation-outbox';

async function bootstrap() {
  const env = initEnv();
  const app = await NestFactory.create(AppModule, { logger: false });

  app.use(helmet());
  app.enableCors({
    origin: process.env.CORS_ORIGIN || 'http://localhost:3000',
    credentials: true,
  });

  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      transform: true,
      forbidNonWhitelisted: false,
    }),
  );

  app.useGlobalFilters(new HttpExceptionFilter());

  await initRedis(env.REDIS_URL);

  const port = process.env.PORT || 3001;
  await app.listen(port);

  startAuthNotificationOutboxWorker(app.get(PrismaService));
  startCreatorInvitationOutboxWorker(app.get(PrismaService));

  logger.info(`[AUTH-SERVICE] Da khoi dong tren port ${port}`);
  logger.info(`Moi truong: ${process.env.NODE_ENV}`);

  const shutdown = async (signal: string) => {
    logger.info(`${signal} — dang tat auth-service`);
    stopAuthNotificationOutboxWorker();
    stopCreatorInvitationOutboxWorker();
    await app.close();
    await closeRedis();
    logger.info('Auth service closed');
    process.exit(0);
  };

  process.on('SIGTERM', () => { void shutdown('SIGTERM'); });
  process.on('SIGINT', () => { void shutdown('SIGINT'); });
  process.on('uncaughtException', () => {
    logger.fatal({ errorCode: 'AUTH_UNCAUGHT_EXCEPTION' }, 'Auth service stopped after an unexpected failure');
    process.exit(1);
  });
  process.on('unhandledRejection', () => {
    logger.fatal({ errorCode: 'AUTH_UNHANDLED_REJECTION' }, 'Auth service stopped after an unexpected asynchronous failure');
    process.exit(1);
  });
}

void bootstrap().catch(() => {
  logger.error({ errorCode: 'AUTH_STARTUP_FAILED' }, 'Auth service failed to start');
  process.exit(1);
});
