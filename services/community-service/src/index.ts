import 'reflect-metadata';
import helmet from 'helmet';
import { HttpAdapterHost, NestFactory } from '@nestjs/core';
import { logger } from '@lms/logger';
import prisma from './lib/prisma.js';
import { AppModule } from './app.module.js';
import { CommunityExceptionFilter } from './common/filters/community-exception.filter.js';

const PORT = parseInt(process.env.PORT || '3007', 10);

const requiredEnvVars = ['DATABASE_URL', 'LEARNING_SERVICE_URL', 'INTERNAL_SERVICE_SECRET'] as const;
for (const key of requiredEnvVars) {
  if (!process.env[key]) {
    logger.error({ key }, '[community-service] Missing required env var');
    process.exit(1);
  }
}

async function bootstrap(): Promise<void> {
  const app = await NestFactory.create(AppModule, { logger: false });

  app.use(helmet());
  app.enableCors({
    origin: process.env.CORS_ORIGIN || 'http://localhost:3000',
    credentials: true,
  });
  app.useGlobalFilters(new CommunityExceptionFilter(app.get(HttpAdapterHost)));

  await prisma.$connect();
  logger.info('[community-service] Database connected');

  await app.listen(PORT);
  logger.info({ port: PORT }, '[community-service] Server started');

  const gracefulShutdown = async (signal: string): Promise<void> => {
    logger.info({ signal }, '[community-service] Shutting down');
    await app.close();
    await prisma.$disconnect().catch(() => undefined);
    process.exit(0);
  };

  process.on('SIGTERM', () => {
    void gracefulShutdown('SIGTERM');
  });
  process.on('SIGINT', () => {
    void gracefulShutdown('SIGINT');
  });
}

void bootstrap().catch((err) => {
  logger.error({ err }, '[community-service] Failed to start');
  process.exit(1);
});
