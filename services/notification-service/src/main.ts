import './lib/load-env.js';
import 'reflect-metadata';
import helmet from 'helmet';
import { NestFactory } from '@nestjs/core';
import { logger } from '@lms/logger';
import { shutdownTelemetry } from '@lms/logger/telemetry';
import { createDrainMiddleware, DrainInterceptor, DrainTracker } from '@lms/nestjs-common';
import { validateNotificationServiceEnv } from '@lms/env-validator';
import { AppModule } from './app.module.js';
import { NotificationExceptionFilter } from './common/filters/notification-exception.filter.js';
import { EmailDeliveryService } from './notification/email-delivery.service.js';
import { NotificationEventsService } from './notification/notification-events.service.js';
import { NotificationBroadcastService } from './notification/notification-broadcast.service.js';

validateNotificationServiceEnv();

const PORT = process.env.PORT || 3005;

async function bootstrap(): Promise<void> {
  const app = await NestFactory.create(AppModule, { logger: false });
  const emailDelivery = app.get(EmailDeliveryService);
  const events = app.get(NotificationEventsService);
  const broadcast = app.get(NotificationBroadcastService);
  const drain = app.get(DrainTracker);

  app.use(createDrainMiddleware(drain));
  app.useGlobalInterceptors(app.get(DrainInterceptor));
  app.use(helmet());
  app.enableCors({
    origin: process.env.CORS_ORIGIN || 'http://localhost:3000',
    credentials: true,
  });
  app.useGlobalFilters(new NotificationExceptionFilter());

  await app.listen(PORT);
  logger.info(`[NOTIFICATION-SERVICE] Listening on port ${PORT}`);

  let shuttingDown: Promise<void> | undefined;
  const shutdown = (): Promise<void> => shuttingDown ??= (async () => {
    logger.info({ event: 'notification.shutdown' }, 'Notification shutdown started');
    const forceExit = setTimeout(() => {
      logger.error({ errorCode: 'NOTIFICATION_DRAIN_TIMEOUT' }, 'Notification shutdown deadline exceeded');
      process.exit(1);
    }, 25_000);
    try {
      await drain.beginDrain();
      events.stopAcceptingWork();
      broadcast.stopAcceptingWork();
      const workers = drain.track(Promise.all([events.drain(), broadcast.drain()]));
      if (!await drain.waitForDrain(20_000)) throw new Error('NOTIFICATION_DRAIN_TIMEOUT');
      await workers;
      await shutdownTelemetry();
      await app.close();
      emailDelivery.close();
      clearTimeout(forceExit);
      process.exit(0);
    } catch {
      logger.error({ errorCode: 'NOTIFICATION_SHUTDOWN_FAILED' }, 'notification-service shutdown failed');
      clearTimeout(forceExit);
      process.exit(1);
    }
  })();

  process.on('SIGTERM', () => {
    void shutdown();
  });
  process.on('SIGINT', () => {
    void shutdown();
  });
  process.on('uncaughtException', () => {
    logger.fatal({ errorCode: 'NOTIFICATION_UNCAUGHT_EXCEPTION' }, 'notification-service received an uncaught exception');
    process.exit(1);
  });
  process.on('unhandledRejection', () => {
    logger.fatal({ errorCode: 'NOTIFICATION_UNHANDLED_REJECTION' }, 'notification-service received an unhandled rejection');
    process.exit(1);
  });
}

void bootstrap().catch(() => {
  logger.error({ errorCode: 'NOTIFICATION_BOOTSTRAP_FAILED' }, '[NOTIFICATION-SERVICE] Failed to start HTTP server');
  process.exit(1);
});
