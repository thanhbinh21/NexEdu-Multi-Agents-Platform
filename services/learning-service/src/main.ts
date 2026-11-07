import './lib/load-env.js';
import 'reflect-metadata';
import helmet from 'helmet';
import { json as expressJson } from 'express';
import { HttpAdapterHost, NestFactory } from '@nestjs/core';
import { logger } from '@lms/logger';
import { startKafkaConsumers, stopKafkaConsumers } from './lib/kafka-consumer.js';
import { startDlqProcessor, stopDlqProcessor } from './lib/dlq-processor.js';
import { startLearningOutboxWorker, stopLearningOutboxWorker } from './lib/outbox.js';
import prisma from './lib/prisma.js';
import { AppModule } from './app.module.js';
import { LearningExceptionFilter } from './common/filters/learning-exception.filter.js';
import { ResponseStatusInterceptor } from './common/http.js';

const requiredEnvVars = ['DATABASE_URL', 'COURSE_SERVICE_URL', 'INTERNAL_SERVICE_SECRET'] as const;
for (const key of requiredEnvVars) {
  if (!process.env[key]) {
    process.stderr.write(`${JSON.stringify({ code: 'LEARNING_REQUIRED_CONFIGURATION_MISSING', key })}\n`);
    process.exit(1);
  }
}

const PORT = parseInt(process.env.PORT || '3006', 10);
type StartupPhase = 'create_app' | 'listen_http';
let startupPhase: StartupPhase = 'create_app';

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
  const app = await NestFactory.create(AppModule, { logger: false, abortOnError: false });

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

  // Bind HTTP before any database connection. `/readyz` checks the database;
  // Prisma connects lazily on requests so a slow Neon handshake cannot hide the service.

  startupPhase = 'listen_http';
  await app.listen(PORT);
  logger.info({ port: PORT }, '[learning-service] Server started');

  // Keep health and API routes available even when database/Kafka background
  // workers are slow to initialize. Readiness remains responsible for reporting
  // dependencies that are not available yet.
  if (process.env.KAFKA_BROKER) {
    startLearningOutboxWorker().catch(() => {
      logger.error({ code: 'LEARNING_OUTBOX_START_FAILED' }, '[learning-service] Failed to start outbox worker');
    });
    startKafkaConsumers().catch(() => {
      logger.error({ code: 'LEARNING_KAFKA_CONSUMERS_START_FAILED' }, '[learning-service] Failed to start Kafka consumers');
    });
    startDlqProcessor().catch(() => {
      logger.error({ code: 'LEARNING_DLQ_PROCESSOR_START_FAILED' }, '[learning-service] Failed to start DLQ processor');
    });
  } else {
    logger.warn('[learning-service] KAFKA_BROKER not set - skipping Kafka consumers');
  }

  const gracefulShutdown = async (signal: string) => {
    logger.info({ signal }, '[learning-service] Shutting down...');
    await app.close();
    await stopLearningOutboxWorker();
    await stopKafkaConsumers();
    await stopDlqProcessor();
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
  process.stderr.write(`${JSON.stringify({ code: 'LEARNING_STARTUP_FAILED', phase: startupPhase, errorType: err instanceof Error ? err.name : 'unknown' })}\n`);
  process.exit(1);
});
