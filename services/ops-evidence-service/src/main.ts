import './lib/load-env.js';
import 'reflect-metadata';
import helmet from 'helmet';
import { NestFactory } from '@nestjs/core';
import { logger } from '@lms/logger';
import { AppModule } from './app.module.js';

const requiredEnvVars = ['DATABASE_URL', 'INTERNAL_SERVICE_SECRET'] as const;
for (const key of requiredEnvVars) {
  if (!process.env[key]) {
    logger.error({ key }, '[ops-evidence-service] Missing required env var');
    process.exit(1);
  }
}

async function bootstrap(): Promise<void> {
  const app = await NestFactory.create(AppModule, { logger: false });
  app.use(helmet());
  app.enableCors({ origin: process.env.CORS_ORIGIN || 'http://localhost:3000', credentials: true });
  await app.listen(Number(process.env.PORT || 3008));
  logger.info({ port: Number(process.env.PORT || 3008) }, '[ops-evidence-service] Started');
}

void bootstrap().catch((error) => {
  logger.error({ error }, '[ops-evidence-service] Failed to start');
  process.exit(1);
});
