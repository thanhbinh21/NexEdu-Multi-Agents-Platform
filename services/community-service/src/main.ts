import 'reflect-metadata';
import { NestFactory, HttpAdapterHost } from '@nestjs/core';
import helmet from 'helmet';
import { logger } from '@lms/logger';
import { AppModule } from './app.module';
import { CommunityExceptionFilter } from './common/filters/community-exception.filter';

const PORT = parseInt(process.env.PORT || '3007', 10);

const requiredEnvVars = ['DATABASE_URL', 'LEARNING_SERVICE_URL', 'INTERNAL_SERVICE_SECRET'] as const;
for (const key of requiredEnvVars) {
  if (!process.env[key]) {
    logger.error({ key }, '[community-service] Missing required env var');
    process.exit(1);
  }
}

async function bootstrap() {
  const app = await NestFactory.create(AppModule, { logger: false });

  app.use(helmet());
  app.enableCors({
    origin: process.env.CORS_ORIGIN || 'http://localhost:3000',
    credentials: true,
  });

  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const express = require('express');
  app.use(express.json({ limit: '1mb' }));

  app.useGlobalFilters(new CommunityExceptionFilter(app.get(HttpAdapterHost)));

  app.enableShutdownHooks();

  await app.listen(PORT);
  logger.info({ port: PORT }, `[COMMUNITY-SERVICE] Server started on port ${PORT}`);

  const shutdown = async (signal: string) => {
    logger.info(`${signal} - shutting down community-service`);
    await app.close();
    process.exit(0);
  };

  process.on('SIGTERM', () => { void shutdown('SIGTERM'); });
  process.on('SIGINT', () => { void shutdown('SIGINT'); });
  process.on('uncaughtException', (err) => { logger.fatal(err, 'Uncaught exception'); process.exit(1); });
  process.on('unhandledRejection', (err) => { logger.fatal(err, 'Unhandled rejection'); process.exit(1); });
}

bootstrap().catch((err) => {
  logger.error({ err }, '[community-service] Failed to start');
  process.exit(1);
});
