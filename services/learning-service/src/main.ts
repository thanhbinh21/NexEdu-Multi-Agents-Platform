import './lib/load-env.js';
import 'reflect-metadata';
import helmet from 'helmet';
import { json as expressJson } from 'express';
import { HttpAdapterHost, NestFactory } from '@nestjs/core';
import { closeCache, initCache } from '@lms/cache';
import { logger } from '@lms/logger';
import { startKafkaConsumers, stopKafkaConsumers } from './lib/kafka-consumer.js';
import { startDlqProcessor, stopDlqProcessor } from './lib/dlq-processor.js';
import { startLearningOutboxWorker, stopLearningOutboxWorker } from './lib/outbox.js';
import prisma from './lib/prisma.js';
import { AppModule } from './app.module.js';
import { loadOperatorPolicy } from './learning-operator/operator-policy.js';
import { loadCompanionConfig } from './learning-companion/companion.module.js';
import { LearningExceptionFilter } from './common/filters/learning-exception.filter.js';
import { ResponseStatusInterceptor } from './common/http.js';

const requiredEnvVars = ['DATABASE_URL', 'COURSE_SERVICE_URL', 'INTERNAL_SERVICE_SECRET'] as const;
for (const key of requiredEnvVars) {
  if (!process.env[key]) {
    logger.error({ key }, '[learning-service] Missing required env var');
    process.exit(1);
  }
}

const PORT = parseInt(process.env.PORT || '3006', 10);

function boundedJson(limit: string, label: string) {
  return (req: any, res: any, next: (error?: unknown) => void): void => {
    expressJson({ limit, strict: true })(req, res, (error?: any) => {
      if (!error) { next(); return; }
      const traceHeader = req.headers?.['x-trace-id'];
      const trace = Array.isArray(traceHeader) ? traceHeader[0] || '' : typeof traceHeader === 'string' ? traceHeader : '';
      const status = error.type === 'entity.too.large' ? 413 : error.type === 'entity.parse.failed' ? 400 : 0;
      if (!status) { next(error); return; }
      res.status(status).json({ success: false, code: status, message: status === 413 ? `REQUEST_TOO_LARGE: ${label}` : 'INVALID_INPUT: Malformed JSON request body', data: null, trace_id: trace });
    });
  };
}

async function bootstrap(): Promise<void> {
  const app = await NestFactory.create(AppModule, { logger: false });

  // Redis quota storage is initialized only for an explicitly enabled Gemini lane; failures keep that lane fail-closed.
  const operatorPolicy = loadOperatorPolicy();
  const companionConfig = loadCompanionConfig();
  const operatorGemini = operatorPolicy.enabled && operatorPolicy.providerEnabled && operatorPolicy.provider.id === 'gemini';
  const companionGemini = companionConfig.runtime.mode === 'GEMINI';
  if (operatorGemini || companionGemini) {
    if (process.env.CACHE_REDIS_URL) {
      try {
        await initCache(process.env.CACHE_REDIS_URL);
      } catch (err) {
        logger.warn({ err }, '[learning-service] Cache Redis init failed - Gemini dispatch will fail closed');
      }
    } else {
      logger.warn('[learning-service] CACHE_REDIS_URL not set - Gemini dispatch will fail closed');
    }
  }

  app.use('/api/my-roadmaps', boundedJson('512kb', 'My Roadmap JSON body exceeds 512 KB'));
  app.use('/api/roadmap-intelligence', boundedJson('128kb', 'Intelligence JSON body exceeds 128 KB'));
  app.use('/api/learning-operator', boundedJson('16kb', 'Operator JSON body exceeds 16 KB'));
  app.use('/api/learning-companion', boundedJson('16kb', 'Companion JSON body exceeds 16 KB'));
  app.use(helmet());
  app.enableCors({
    origin: process.env.CORS_ORIGIN || 'http://localhost:3000',
    credentials: true,
  });
  app.useGlobalFilters(new LearningExceptionFilter(app.get(HttpAdapterHost)));
  app.useGlobalInterceptors(new ResponseStatusInterceptor(app.get(HttpAdapterHost)));

  // Neon may defer the first TLS connection on Windows until the first query.
  // Keep the HTTP process available and let Prisma retry lazily, matching the
  // Auth/Course service startup behavior.
  try {
    await prisma.$connect();
    logger.info('[learning-service] Database connected');
  } catch (err) {
    logger.warn({ err }, '[learning-service] Database connection deferred; will retry on first query');
  }

  if (process.env.KAFKA_BROKER) {
    await startLearningOutboxWorker();
    startKafkaConsumers().catch((err) => {
      logger.error({ err }, '[learning-service] Failed to start Kafka consumers');
    });
    startDlqProcessor().catch((err) => {
      logger.error({ err }, '[learning-service] Failed to start DLQ processor');
    });
  } else {
    logger.warn('[learning-service] KAFKA_BROKER not set - skipping Kafka consumers');
  }

  await app.listen(PORT);
  logger.info({ port: PORT }, '[learning-service] Server started');

  const gracefulShutdown = async (signal: string) => {
    logger.info({ signal }, '[learning-service] Shutting down...');
    await app.close();
    await stopLearningOutboxWorker();
    await stopKafkaConsumers();
    await stopDlqProcessor();
    await closeCache();
    await prisma.$disconnect();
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
  logger.error({ err }, '[learning-service] Failed to start');
  process.exit(1);
});
