import './lib/load-env';
import '@lms/logger/telemetry';
import { createDrainMiddleware, DrainInterceptor, DrainTracker } from '@lms/nestjs-common';
import 'reflect-metadata';
import { NestFactory } from '@nestjs/core';
import { ValidationPipe } from '@nestjs/common';
import helmet from 'helmet';
import { AppModule } from './app.module';
import { HttpExceptionFilter } from '@lms/nestjs-common';
import { logger, shutdownTelemetry } from '@lms/logger';
import { initEnv } from './lib/env';
import { initRedis, closeRedis } from './lib/redis';
import { PrismaService } from './prisma/prisma.service';
import { startAuthNotificationOutboxWorker, stopAuthNotificationOutboxWorker } from './notification-outbox/notification-outbox';
import { startCreatorInvitationOutboxWorker, stopCreatorInvitationOutboxWorker } from './auth/creator-invitation-outbox';
import { AdminSyncService } from './auth/admin-sync.service';

async function bootstrap() {
  const env = initEnv();
  const app = await NestFactory.create(AppModule, { logger: false });
  const drain = app.get(DrainTracker);
  app.use(createDrainMiddleware(drain));
  app.useGlobalInterceptors(app.get(DrainInterceptor));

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
  await app.get(AdminSyncService).syncFromEnv();

  const port = process.env.PORT || 3001;
  if (process.env.NEXEDU_DEV_LOOPBACK_ONLY === 'true') await app.listen(port, '127.0.0.1');
  else await app.listen(port);

  startAuthNotificationOutboxWorker(app.get(PrismaService));
  startCreatorInvitationOutboxWorker(app.get(PrismaService));

  logger.info(`[AUTH-SERVICE] Da khoi dong tren port ${port}`);
  logger.info(`Moi truong: ${process.env.NODE_ENV}`);

  let shutdownPromise: Promise<void> | undefined;
  const shutdown = (signal: string): Promise<void> => {
    if (shutdownPromise) return shutdownPromise;
    shutdownPromise = (async () => {
      const watchdog = setTimeout(() => process.exit(1), 25_000);
      try {
        await drain.beginDrain();
        // Stop new connections while existing handlers retain their owner resources.
        const server = app.getHttpServer();
        const listenerClosed = new Promise<void>((resolve, reject) => {
          server.close((error?: Error) => error ? reject(error) : resolve());
        });
        void listenerClosed.catch(() => undefined);
        await Promise.all([stopAuthNotificationOutboxWorker(), stopCreatorInvitationOutboxWorker()]);
        if (!await drain.waitForDrain(18_000)) throw new Error('DRAIN_TIMEOUT');
        await listenerClosed;
        await shutdownTelemetry();
        await app.close();
        await closeRedis();
        clearTimeout(watchdog);
        logger.info({ signal }, 'Service closed');
        process.exit(0);
      } catch {
        clearTimeout(watchdog);
        logger.error({ errorCode: 'AUTH_SHUTDOWN_FAILED' }, 'Service shutdown failed');
        process.exit(1);
      }
    })();
    return shutdownPromise;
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
