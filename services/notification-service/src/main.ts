import './lib/load-env.js';
import 'reflect-metadata';
import helmet from 'helmet';
import { NestFactory } from '@nestjs/core';
import { logger } from '@lms/logger';
import { validateNotificationServiceEnv } from '@lms/env-validator';
import { AppModule } from './app.module.js';
import { NotificationExceptionFilter } from './common/filters/notification-exception.filter.js';
import { EmailDeliveryService } from './notification/email-delivery.service.js';

validateNotificationServiceEnv();

const PORT = process.env.PORT || 3005;

async function bootstrap(): Promise<void> {
  const app = await NestFactory.create(AppModule, { logger: false });
  const emailDelivery = app.get(EmailDeliveryService);

  app.use(helmet());
  app.enableCors({
    origin: process.env.CORS_ORIGIN || 'http://localhost:3000',
    credentials: true,
  });
  app.useGlobalFilters(new NotificationExceptionFilter());

  await app.listen(PORT);
  logger.info(`[NOTIFICATION-SERVICE] Listening on port ${PORT}`);

  const shutdown = async (signal: string) => {
    logger.info(`${signal} - shutting down notification-service`);
    const forceExit = setTimeout(() => process.exit(1), 10_000);
    try {
      await app.close();
      emailDelivery.close();
      clearTimeout(forceExit);
      process.exit(0);
    } catch {
      logger.error({ errorCode: 'NOTIFICATION_SHUTDOWN_FAILED' }, 'notification-service shutdown failed');
      clearTimeout(forceExit);
      process.exit(1);
    }
  };

  process.on('SIGTERM', () => {
    void shutdown('SIGTERM');
  });
  process.on('SIGINT', () => {
    void shutdown('SIGINT');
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
