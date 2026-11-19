import './lib/load-env.js';
import 'reflect-metadata';
import { randomUUID } from 'node:crypto';
import express from 'express';
import helmet from 'helmet';
import { HttpAdapterHost, NestFactory } from '@nestjs/core';
import { logger } from '@lms/logger';
import { shutdownTelemetry } from '@lms/logger/telemetry';
import { createDrainMiddleware, DrainInterceptor, DrainTracker } from '@lms/nestjs-common';
import { validateCourseServiceEnv } from '@lms/env-validator';
import { initCache, closeCache } from '@lms/cache';
import { drainKafkaConsumers, startKafkaConsumers, stopAcceptingKafkaWork, stopKafkaConsumers } from './lib/kafka-consumer.js';
import { isCourseEmbeddedWorkersEnabled } from './lib/process-mode.js';
import { startCourseNotificationOutboxWorker, stopCourseNotificationOutboxWorker } from './infrastructure/messaging/notification-outbox/notification-outbox.js';
import { AppModule } from './app.module.js';
import { CourseExceptionFilter } from './common/filters/course-exception.filter.js';
import { ResponseStatusInterceptor } from './common/http.js';
import { PrismaService } from './infrastructure/database/prisma.service.js';
import { TranscriptionWorker } from './modules/transcription/transcription.worker.js';
import { TechnologyIngestionService } from './modules/technology/technology-ingestion.service.js';
import { TechnologyRetentionService } from './modules/technology/technology-retention.service.js';

validateCourseServiceEnv();

const PORT = process.env.PORT || 3002;

/**
 * Optional background work inside the HTTP process (local DX / COURSE_EMBEDDED_WORKERS=true).
 * Production should set COURSE_EMBEDDED_WORKERS=false and run:
 *   - start:enrollment-consumer
 */
function startEmbeddedBackgroundServices(prisma: PrismaService): () => void {
  if (!isCourseEmbeddedWorkersEnabled()) {
    logger.info(
      {
        enrollment: 'pnpm --filter @lms/catalog-service start:enrollment-consumer',
      },
      '[COURSE-SERVICE] HTTP-only mode — background workers run as separate processes',
    );
    return () => undefined;
  }

  logger.warn(
    '[COURSE-SERVICE] COURSE_EMBEDDED_WORKERS enabled — kafka enrollment consumer may run in HTTP process',
  );

  let stopping = false;
  let retryTimer: NodeJS.Timeout | null = null;
  const start = () => {
    if (stopping) return;
    void startKafkaConsumers(prisma).catch((error: unknown) => {
      logger.error({ errorCode: 'CATALOG_KAFKA_START_FAILED', traceId: randomUUID() }, 'Catalog Kafka consumer start failed');
      if (!stopping && !(error instanceof Error && error.message === 'KAFKA_START_CLEANUP_FAILED')) {
        retryTimer = setTimeout(() => {
          retryTimer = null;
          start();
        }, 10_000);
      }
    });
  };

  if (process.env.KAFKA_BROKER) {
    start();
  } else {
    logger.warn('KAFKA_BROKER chưa set - bỏ qua enrollment consumer (enrollmentCount sẽ không cập nhật)');
  }

  return () => {
    stopping = true;
    if (retryTimer) clearTimeout(retryTimer);
    retryTimer = null;
  };
}

async function bootstrap(): Promise<void> {
  const app = await NestFactory.create(AppModule, { logger: false, bodyParser: false });
  const prisma = app.get(PrismaService);
  const drain = app.get(DrainTracker);
  const transcription = app.get(TranscriptionWorker);
  const ingestion = app.get(TechnologyIngestionService);
  const retention = app.get(TechnologyRetentionService);

  app.use(createDrainMiddleware(drain));
  // Roadmap teaching bodies are bounded to 8 MB by the catalog validator; apply that finite limit only to draft replacement.
  app.use('/api/admin/roadmaps/draft', express.json({ limit: '8mb' }));
  // Other Source-backed Foundation drafts keep the existing service-wide bound.
  app.use(express.json({ limit: '512kb' }));
  app.use(express.urlencoded({ extended: true, limit: '100kb' }));
  app.use(helmet());
  app.enableCors({ origin: process.env.CORS_ORIGIN || 'http://localhost:3000', credentials: true });
  app.useGlobalFilters(new CourseExceptionFilter(app.get(HttpAdapterHost)));
  app.useGlobalInterceptors(app.get(DrainInterceptor), new ResponseStatusInterceptor(app.get(HttpAdapterHost)));

  // Cache is part of HTTP read path (course discovery), not a Kafka worker.
  if (process.env.CACHE_REDIS_URL) {
    initCache(process.env.CACHE_REDIS_URL).catch(() => {
      logger.warn({ errorCode: 'CATALOG_CACHE_INIT_FAILED', traceId: randomUUID() }, 'Catalog cache initialization failed');
    });
  } else {
    logger.warn('CACHE_REDIS_URL chưa set - bỏ qua cache layer');
  }

  if (process.env.NEXEDU_DEV_LOOPBACK_ONLY === 'true') await app.listen(PORT, '127.0.0.1');
  else await app.listen(PORT);
  logger.info(`[COURSE-SERVICE] Đã khởi động trên port ${PORT}`);
  logger.info(`Môi trường: ${process.env.NODE_ENV}`);

  startCourseNotificationOutboxWorker(prisma);
  const stopEmbeddedBackgroundServices = startEmbeddedBackgroundServices(prisma);

  let shutdownPromise: Promise<void> | null = null;
  const shutdown = (signal: string): Promise<void> => {
    if (shutdownPromise) return shutdownPromise;
    shutdownPromise = (async () => {
      logger.info({ signal }, 'Catalog service is shutting down');
      const forceExitTimer = setTimeout(() => process.exit(1), 25_000);
      const failedSteps: string[] = [];

      await drain.beginDrain();
      stopEmbeddedBackgroundServices();
      transcription.stopAcceptingWork();
      stopAcceptingKafkaWork();
      try {
        const workers = drain.track(Promise.all([
          stopCourseNotificationOutboxWorker(), drainKafkaConsumers(), transcription.drain(),
          ingestion.onModuleDestroy(), retention.onModuleDestroy(),
        ]));
        if (!await drain.waitForDrain(20_000)) throw new Error('CATALOG_DRAIN_TIMEOUT');
        await workers;
      } catch {
        logger.error({ errorCode: 'CATALOG_DRAIN_FAILED', traceId: randomUUID() }, 'Catalog work could not drain safely');
        clearTimeout(forceExitTimer);
        process.exit(1);
        return;
      }
      await shutdownTelemetry();
      try {
        await stopKafkaConsumers();
      } catch {
        failedSteps.push('KAFKA_DRAIN_FAILED');
      }
      try {
        // Nest drains module workers before PrismaService closes its owner pool in onApplicationShutdown.
        await app.close();
      } catch {
        failedSteps.push('NEST_APP_CLOSE_FAILED');
      }
      try {
        await closeCache();
      } catch {
        failedSteps.push('CACHE_CLOSE_FAILED');
      }

      clearTimeout(forceExitTimer);
      if (failedSteps.length) {
        logger.error({ errorCode: 'CATALOG_SHUTDOWN_FAILED', traceId: randomUUID(), failedSteps }, 'Catalog service shutdown failed');
        process.exit(1);
        return;
      }
      logger.info('Catalog service closed');
      process.exit(0);
    })();
    return shutdownPromise;
  };

  process.once('SIGTERM', () => { void shutdown('SIGTERM'); });
  process.once('SIGINT', () => { void shutdown('SIGINT'); });
  process.on('uncaughtException', () => {
    logger.fatal({ errorCode: 'CATALOG_UNCAUGHT_EXCEPTION', traceId: randomUUID() }, 'Catalog service encountered an uncaught exception');
    process.exit(1);
  });
  process.on('unhandledRejection', () => {
    logger.fatal({ errorCode: 'CATALOG_UNHANDLED_REJECTION', traceId: randomUUID() }, 'Catalog service encountered an unhandled rejection');
    process.exit(1);
  });
}

void bootstrap().catch(() => {
  logger.error({ errorCode: 'CATALOG_STARTUP_FAILED', traceId: randomUUID() }, 'Catalog service failed to start');
  process.exit(1);
});
