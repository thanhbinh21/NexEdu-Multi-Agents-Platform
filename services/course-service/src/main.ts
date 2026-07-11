import './lib/load-env.js';
import 'reflect-metadata';
import helmet from 'helmet';
import { HttpAdapterHost, NestFactory } from '@nestjs/core';
import { logger } from '@lms/logger';
import { validateCourseServiceEnv } from '@lms/env-validator';
import { initCache, closeCache } from '@lms/cache';
import prisma from './lib/prisma.js';
import { disconnectProducer } from './lib/kafka-producer.js';
import { startKafkaConsumers } from './lib/kafka-consumer.js';
import { startReadModelConsumer } from './lib/read-model-consumer.js';
import {
  isCourseEmbeddedWorkersEnabled,
  isTranscriptWorkerEnabled,
} from './lib/process-mode.js';
import { startTranscriptWorker } from './workers/transcript.worker.js';
import { AppModule } from './app.module.js';
import { CourseExceptionFilter } from './common/filters/course-exception.filter.js';
import { ResponseStatusInterceptor } from './common/http.js';

validateCourseServiceEnv();

const PORT = process.env.PORT || 3002;
let transcriptWorker: ReturnType<typeof startTranscriptWorker> | null = null;

/**
 * Optional background work inside the HTTP process (local DX / COURSE_EMBEDDED_WORKERS=true).
 * Production should set COURSE_EMBEDDED_WORKERS=false and run:
 *   - start:enrollment-consumer
 *   - start:read-model-consumer
 *   - start:transcript-worker (when STT enabled)
 */
function startEmbeddedBackgroundServices(): void {
  if (!isCourseEmbeddedWorkersEnabled()) {
    logger.info(
      {
        enrollment: 'pnpm --filter @lms/course-service start:enrollment-consumer',
        readModel: 'pnpm --filter @lms/course-service start:read-model-consumer',
        transcript: 'pnpm --filter @lms/course-service start:transcript-worker',
      },
      '[COURSE-SERVICE] HTTP-only mode — background workers run as separate processes',
    );
    return;
  }

  logger.warn(
    '[COURSE-SERVICE] COURSE_EMBEDDED_WORKERS enabled — kafka/read-model/transcript may run in HTTP process',
  );

  if (isTranscriptWorkerEnabled()) {
    transcriptWorker = startTranscriptWorker();
  } else {
    logger.warn(
      {
        provider: process.env.TRANSCRIPT_STT_PROVIDER || 'disabled',
        enabled: process.env.TRANSCRIPT_WORKER_ENABLED,
      },
      '[COURSE-SERVICE] Bo qua embedded transcript worker',
    );
  }

  if (process.env.KAFKA_BROKER) {
    startKafkaConsumers().catch((err) => {
      logger.error({ err }, '[COURSE-SERVICE] Kafka consumer start failed - se thu lai sau 10s');
      setTimeout(() => {
        startKafkaConsumers().catch((retryErr) =>
          logger.error({ err: retryErr }, '[COURSE-SERVICE] Kafka consumer retry failed'),
        );
      }, 10_000);
    });
  } else {
    logger.warn('KAFKA_BROKER chua set - bo qua enrollment consumer (enrollmentCount se khong cap nhat)');
  }

  if (process.env.KAFKA_BROKER && process.env.CACHE_REDIS_URL) {
    setTimeout(() => {
      startReadModelConsumer().catch((err) => {
        logger.error({ err }, '[COURSE-SERVICE] Read model consumer start failed - se thu lai sau 10s');
        setTimeout(() => {
          startReadModelConsumer().catch((retryErr) =>
            logger.error({ err: retryErr }, '[COURSE-SERVICE] Read model consumer retry failed'),
          );
        }, 10_000);
      });
    }, 2_000);
  } else if (process.env.KAFKA_BROKER) {
    logger.warn('[COURSE-SERVICE] CACHE_REDIS_URL chua set - bo qua course read model consumer');
  }
}

async function bootstrap(): Promise<void> {
  const app = await NestFactory.create(AppModule, { logger: false });

  app.use(helmet());
  app.enableCors({ origin: process.env.CORS_ORIGIN || 'http://localhost:3000', credentials: true });
  app.useGlobalFilters(new CourseExceptionFilter(app.get(HttpAdapterHost)));
  app.useGlobalInterceptors(new ResponseStatusInterceptor(app.get(HttpAdapterHost)));

  // Cache is part of HTTP read path (course discovery), not a Kafka worker.
  if (process.env.CACHE_REDIS_URL) {
    initCache(process.env.CACHE_REDIS_URL).catch((err) => {
      logger.warn({ err }, '[COURSE-SERVICE] Cache Redis init failed - se chay khong co cache');
    });
  } else {
    logger.warn('CACHE_REDIS_URL chua set - bo qua cache layer');
  }

  await app.listen(PORT);
  logger.info(`[COURSE-SERVICE] Da khoi dong tren port ${PORT}`);
  logger.info(`Moi truong: ${process.env.NODE_ENV}`);

  startEmbeddedBackgroundServices();

  const shutdown = async (signal: string) => {
    logger.info(`${signal} - dang tat server`);
    const forceExitTimer = setTimeout(() => process.exit(1), 10_000);

    try {
      await app.close();
      await transcriptWorker?.stop(signal);
      await disconnectProducer();
      await prisma.$disconnect();
      await closeCache();
      clearTimeout(forceExitTimer);
      logger.info('Server closed');
      process.exit(0);
    } catch (error) {
      logger.error({ error }, 'Loi khi dong Prisma luc shutdown');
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
  logger.error({ err }, '[COURSE-SERVICE] Failed to start HTTP server');
  process.exit(1);
});
