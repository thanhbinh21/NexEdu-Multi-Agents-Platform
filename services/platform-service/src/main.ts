import './lib/load-env.js';
import 'reflect-metadata';
import fs from 'node:fs/promises';
import helmet from 'helmet';
import { NestFactory } from '@nestjs/core';
import { logger } from '@lms/logger';
import { shutdownTelemetry } from '@lms/logger/telemetry';
import { validatePlatformMediaEnv, validatePlatformNotificationEnv, validatePlatformServiceEnv } from '@lms/env-validator';
import { createDrainMiddleware, DrainInterceptor, DrainTracker } from '@lms/nestjs-common';
import { AppModule } from './app.module.js';
import { MediaExceptionFilter } from './common/filters/media-exception.filter.js';
import { CompanionAttachmentService } from './media/companion-attachment.service.js';
import { EmailDeliveryService } from './notification/email-delivery.service.js';
import { NotificationBroadcastService } from './notification/notification-broadcast.service.js';
import { NotificationEventsService } from './notification/notification-events.service.js';

async function bootstrap(): Promise<void> {
  validatePlatformServiceEnv();
  validatePlatformMediaEnv();
  validatePlatformNotificationEnv();
  const port = process.env.PORT || 3004;
  const uploadDir = process.env.LOCAL_UPLOAD_DIR || './uploads';
  await fs.mkdir(uploadDir, { recursive: true }).catch(() => undefined);

  const app = await NestFactory.create(AppModule, { logger: false });
  const drain = app.get(DrainTracker);
  const events = app.get(NotificationEventsService);
  const broadcasts = app.get(NotificationBroadcastService);
  const mediaCleanup = app.get(CompanionAttachmentService);
  const emailDelivery = app.get(EmailDeliveryService);

  app.use(createDrainMiddleware(drain));
  app.useGlobalInterceptors(app.get(DrainInterceptor));
  app.use(helmet());
  app.use((req: { path?: string }, res: { setHeader(name: string, value: string): void }, next: () => void) => {
    if (req.path?.startsWith('/media/')) res.setHeader('Cross-Origin-Resource-Policy', 'cross-origin');
    next();
  });
  app.enableCors({ origin: process.env.CORS_ORIGIN || 'http://localhost:3000', credentials: true });
  app.useGlobalFilters(new MediaExceptionFilter());

  if (process.env.NEXEDU_DEV_LOOPBACK_ONLY === 'true') await app.listen(port, '127.0.0.1');
  else await app.listen(port);
  logger.info({ port }, '[PLATFORM-SERVICE] Listening');

  let shutdownPromise: Promise<void> | undefined;
  const shutdown = (signal: string): Promise<void> => {
    if (shutdownPromise) return shutdownPromise;
    shutdownPromise = (async () => {
      const watchdog = setTimeout(() => process.exit(1), 25_000);
      try {
        await drain.beginDrain();
        events.stopAcceptingWork();
        broadcasts.stopAcceptingWork();
        mediaCleanup.stopAcceptingWork();

        const server = app.getHttpServer();
        const listenerClosed = new Promise<void>((resolve, reject) => {
          server.close((error?: Error) => error ? reject(error) : resolve());
        });
        void listenerClosed.catch(() => undefined);
        const backgroundWork = drain.track(Promise.all([
          events.drain(),
          broadcasts.drain(),
          mediaCleanup.drain(),
        ]).then(() => undefined));
        if (!await drain.waitForDrain(18_000)) throw new Error('PLATFORM_DRAIN_TIMEOUT');
        await backgroundWork;
        await listenerClosed;
        await shutdownTelemetry();
        await app.close();
        emailDelivery.close();
        clearTimeout(watchdog);
        logger.info({ signal }, 'Platform service closed');
        process.exit(0);
      } catch {
        clearTimeout(watchdog);
        logger.error({ errorCode: 'PLATFORM_SHUTDOWN_FAILED' }, 'Platform service shutdown failed');
        process.exit(1);
      }
    })();
    return shutdownPromise;
  };

  process.on('SIGTERM', () => { void shutdown('SIGTERM'); });
  process.on('SIGINT', () => { void shutdown('SIGINT'); });
  process.on('uncaughtException', () => {
    logger.fatal({ errorCode: 'PLATFORM_UNCAUGHT_EXCEPTION' }, 'Platform service stopped after an unexpected failure');
    process.exit(1);
  });
  process.on('unhandledRejection', () => {
    logger.fatal({ errorCode: 'PLATFORM_UNHANDLED_REJECTION' }, 'Platform service stopped after an unexpected asynchronous failure');
    process.exit(1);
  });
}

void bootstrap().catch(() => {
  logger.error({ errorCode: 'PLATFORM_STARTUP_FAILED' }, '[PLATFORM-SERVICE] Failed to start');
  process.exit(1);
});
