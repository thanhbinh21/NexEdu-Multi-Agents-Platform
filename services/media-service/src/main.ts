import './lib/load-env.js';
import 'reflect-metadata';
import fs from 'node:fs/promises';
import helmet from 'helmet';
import { NestFactory } from '@nestjs/core';
import { logger } from '@lms/logger';
import { validateMediaServiceEnv } from '@lms/env-validator';
import { AppModule } from './app.module.js';
import { MediaExceptionFilter } from './common/filters/media-exception.filter.js';

async function bootstrap(): Promise<void> {
  validateMediaServiceEnv();
  const PORT = process.env.PORT || 3004;
  const uploadDir = process.env.LOCAL_UPLOAD_DIR || './uploads';
  await fs.mkdir(uploadDir, { recursive: true }).catch(() => undefined);

  const app = await NestFactory.create(AppModule, { logger: false });

  app.use(
    helmet({
      crossOriginResourcePolicy: { policy: 'cross-origin' },
    }),
  );
  app.enableCors({ origin: process.env.CORS_ORIGIN || 'http://localhost:3000', credentials: true });
  app.useGlobalFilters(new MediaExceptionFilter());

  await app.listen(PORT);
  logger.info(
    { port: PORT, storage: process.env.STORAGE_PROVIDER || 'local' },
    `Media Service da khoi dong tren port ${PORT}`,
  );

  const shutdown = async (signal: string) => {
    logger.info(`${signal} - dang tat server`);
    const forceExitTimer = setTimeout(() => process.exit(1), 10_000);

    try {
      await app.close();
      clearTimeout(forceExitTimer);
      logger.info('Server closed');
      process.exit(0);
    } catch {
      logger.error({ errorCode: 'MEDIA_SHUTDOWN_FAILED' }, 'Media service shutdown failed');
      clearTimeout(forceExitTimer);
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
    logger.fatal({ errorCode: 'MEDIA_UNCAUGHT_EXCEPTION' }, 'Media service stopped after an unexpected failure');
    process.exit(1);
  });
  process.on('unhandledRejection', () => {
    logger.fatal({ errorCode: 'MEDIA_UNHANDLED_REJECTION' }, 'Media service stopped after an unexpected asynchronous failure');
    process.exit(1);
  });
}

void bootstrap().catch(() => {
  logger.error({ errorCode: 'MEDIA_STARTUP_FAILED' }, '[MEDIA-SERVICE] Failed to start');
  process.exit(1);
});
