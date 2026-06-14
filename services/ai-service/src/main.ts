import 'reflect-metadata';
import { NestFactory } from '@nestjs/core';
import { ValidationPipe } from '@nestjs/common';
import helmet from 'helmet';
import { AppModule } from './app.module';
import { HttpExceptionFilter } from './common/filters/http-exception.filter';
import { PrismaExceptionFilter } from './common/filters/prisma-exception.filter';
import { logger } from './lib/logger';
import { validateAiServiceEnv } from './lib/env';
import { initRedis, closeRedis } from './lib/cache';

async function bootstrap() {
  validateAiServiceEnv();
  const app = await NestFactory.create(AppModule, { logger: false });

  // Security middleware
  app.use(helmet());
  app.enableCors({
    origin: process.env.CORS_ORIGIN || 'http://localhost:3000',
    credentials: true,
  });

  // Global validation pipe
  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      transform: true,
      forbidNonWhitelisted: false,
    }),
  );

  // Global exception filters (order matters — last registered = first executed)
  app.useGlobalFilters(
    new HttpExceptionFilter(),
    new PrismaExceptionFilter(),
  );

  // Body parser limit
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const express = require('express');
  app.use(express.json({ limit: '1mb' }));

  await initRedis();

  const port = process.env.PORT || 3008;
  await app.listen(port);

  logger.info(`[AI-SERVICE] Da khoi dong tren port ${port}`);
  logger.info(`Moi truong: ${process.env.NODE_ENV}`);

  // Graceful shutdown
  const shutdown = async (signal: string) => {
    logger.info(`${signal} — dang tat ai-service`);
    await app.close();
    await closeRedis();
    logger.info('AI service closed');
    process.exit(0);
  };

  process.on('SIGTERM', () => { void shutdown('SIGTERM'); });
  process.on('SIGINT', () => { void shutdown('SIGINT'); });
  process.on('uncaughtException', (err) => { logger.fatal(err, 'Uncaught exception'); process.exit(1); });
  process.on('unhandledRejection', (err) => { logger.fatal(err, 'Unhandled rejection'); process.exit(1); });
}

bootstrap();
