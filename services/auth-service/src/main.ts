import 'reflect-metadata';
import { NestFactory } from '@nestjs/core';
import { ValidationPipe } from '@nestjs/common';
import helmet from 'helmet';
import { AppModule } from './app.module';
import { HttpExceptionFilter } from './common/filters/http-exception.filter';
import { logger } from '@lms/logger';
import { initEnv } from './lib/env';
import { initRedis, closeRedis } from './lib/redis';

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

  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const express = require('express');
  app.use(express.json({ limit: '1mb' }));

  await initRedis(env.REDIS_URL);

  const port = process.env.PORT || 3101;
  await app.listen(port);

  logger.info(`[AUTH-SERVICE] Da khoi dong tren port ${port}`);
  logger.info(`Moi truong: ${process.env.NODE_ENV}`);

  const shutdown = async (signal: string) => {
    logger.info(`${signal} — dang tat auth-service`);
    await app.close();
    await closeRedis();
    logger.info('Auth service closed');
    process.exit(0);
  };

  process.on('SIGTERM', () => { void shutdown('SIGTERM'); });
  process.on('SIGINT', () => { void shutdown('SIGINT'); });
  process.on('uncaughtException', (err) => { logger.fatal(err, 'Uncaught exception'); process.exit(1); });
  process.on('unhandledRejection', (err) => { logger.fatal(err, 'Unhandled rejection'); process.exit(1); });
}

bootstrap(); // Reloaded for new .env settings
