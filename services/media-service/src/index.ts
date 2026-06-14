import 'reflect-metadata';
import fs from 'node:fs/promises';
import express from 'express';
import helmet from 'helmet';
import { NestFactory } from '@nestjs/core';
import { logger } from '@lms/logger';
import { validateMediaServiceEnv } from '@lms/env-validator';
import { closeCache, initCache } from '@lms/cache';
import prisma from './lib/prisma.js';
import { AppModule } from './app.module.js';
import { MediaExceptionFilter } from './common/filters/media-exception.filter.js';

validateMediaServiceEnv();

const PORT = process.env.PORT || 3004;

async function bootstrap(): Promise<void> {
  const uploadDir = process.env.LOCAL_UPLOAD_DIR || './uploads';
  await fs.mkdir(uploadDir, { recursive: true }).catch(() => undefined);

  const app = await NestFactory.create(AppModule, { logger: false });

  app.use(
    helmet({
      crossOriginResourcePolicy: { policy: 'cross-origin' },
    }),
  );
  app.enableCors({ origin: process.env.CORS_ORIGIN || 'http://localhost:3000', credentials: true });
  app.use(express.json({ limit: '1mb' }));
  app.useGlobalFilters(new MediaExceptionFilter());

  if (process.env.CACHE_REDIS_URL) {
    initCache(process.env.CACHE_REDIS_URL).catch((err) => {
      logger.warn({ err }, '[MEDIA-SERVICE] Cache Redis init failed - se chay khong co cache');
    });
  } else {
    logger.warn('CACHE_REDIS_URL chua set - bo qua cache layer');
  }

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
      await prisma.$disconnect();
      await closeCache();
      clearTimeout(forceExitTimer);
      logger.info('Server closed');
      process.exit(0);
    } catch (error) {
      logger.error({ error }, 'Loi khi dong service');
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
  process.on('uncaughtException', (err) => {
    logger.fatal(err, 'Uncaught exception');
    process.exit(1);
  });
  process.on('unhandledRejection', (err) => {
    logger.fatal(err, 'Unhandled rejection');
    process.exit(1);
  });
}

void bootstrap().catch((err) => {
  logger.error({ err }, '[MEDIA-SERVICE] Failed to start');
  process.exit(1);
});
