import 'reflect-metadata';
import helmet from 'helmet';
import { NestFactory } from '@nestjs/core';
import { logger } from '@lms/logger';
import { validateNotificationServiceEnv } from '@lms/env-validator';
import prisma from './lib/prisma.js';
import { AppModule } from './app.module.js';

validateNotificationServiceEnv();

const PORT = process.env.PORT || 3005;

async function bootstrap(): Promise<void> {
  const app = await NestFactory.create(AppModule, { logger: false });

  app.use(helmet());
  app.enableCors({
    origin: process.env.CORS_ORIGIN || 'http://localhost:3000',
    credentials: true,
  });

  await app.listen(PORT);
  logger.info(`[NOTIFICATION-SERVICE] Listening on port ${PORT}`);

  const shutdown = async (signal: string) => {
    logger.info(`${signal} - shutting down notification-service`);
    const forceExit = setTimeout(() => process.exit(1), 10_000);
    try {
      await app.close();
      await prisma.$disconnect().catch(() => undefined);
      clearTimeout(forceExit);
      process.exit(0);
    } catch (err) {
      logger.error({ err }, 'notification-service shutdown failed');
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
  process.on('uncaughtException', (err) => {
    logger.fatal(err, 'uncaughtException');
    process.exit(1);
  });
  process.on('unhandledRejection', (err) => {
    logger.fatal({ err }, 'unhandledRejection');
    process.exit(1);
  });
}

void bootstrap().catch((err) => {
  logger.error({ err }, '[NOTIFICATION-SERVICE] Failed to start HTTP server');
  process.exit(1);
});
