import { createDrainMiddleware, DrainInterceptor, DrainTracker } from '@lms/nestjs-common';
import './lib/load-env.js';
import 'reflect-metadata';
import fs from 'node:fs/promises';
import helmet from 'helmet';
import { NestFactory } from '@nestjs/core';
import { logger, shutdownTelemetry } from '@lms/logger';
import { validateMediaServiceEnv } from '@lms/env-validator';
import { AppModule } from './app.module.js';
import { MediaExceptionFilter } from './common/filters/media-exception.filter.js';

async function bootstrap(): Promise<void> {
  validateMediaServiceEnv();
  const PORT = process.env.PORT || 3004;
  const uploadDir = process.env.LOCAL_UPLOAD_DIR || './uploads';
  await fs.mkdir(uploadDir, { recursive: true }).catch(() => undefined);

  const app = await NestFactory.create(AppModule, { logger: false });
  const drain = app.get(DrainTracker);
  app.use(createDrainMiddleware(drain));
  app.useGlobalInterceptors(app.get(DrainInterceptor));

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
        if (!await drain.waitForDrain(18_000)) throw new Error('DRAIN_TIMEOUT');
        await listenerClosed;
        await shutdownTelemetry();
        await app.close();
        clearTimeout(watchdog);
        logger.info({ signal }, 'Service closed');
        process.exit(0);
      } catch {
        clearTimeout(watchdog);
        logger.error({ errorCode: 'MEDIA_SHUTDOWN_FAILED' }, 'Service shutdown failed');
        process.exit(1);
      }
    })();
    return shutdownPromise;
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
