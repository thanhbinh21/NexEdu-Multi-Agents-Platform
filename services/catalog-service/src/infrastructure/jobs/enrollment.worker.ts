import '../../lib/load-env.js';
import 'reflect-metadata';
import { randomUUID } from 'node:crypto';
import { NestFactory } from '@nestjs/core';
import { logger } from '@lms/logger';
import { shutdownTelemetry } from '@lms/logger/telemetry';
import { DrainTracker } from '@lms/nestjs-common';
import { drainKafkaConsumers, startKafkaConsumers, stopAcceptingKafkaWork, stopKafkaConsumers } from '../../lib/kafka-consumer.js';
import { PrismaModule } from '../database/prisma.module.js';
import { PrismaService } from '../database/prisma.service.js';

/**
 * Dedicated process: learning.enrollment.created → enrollmentCount / enrollmentSignal.
 * Do not run this together with COURSE_EMBEDDED_WORKERS=true on the HTTP process
 * (duplicate consumer group members are ok, but prefer single ownership).
 */
async function bootstrap(): Promise<void> {
  if (!process.env.KAFKA_BROKER) {
    logger.error({ errorCode: 'CATALOG_KAFKA_BROKER_REQUIRED', traceId: randomUUID() }, 'Catalog enrollment worker cannot start');
    process.exit(1);
    return;
  }

  const app = await NestFactory.createApplicationContext(PrismaModule, { logger: false });
  const prisma = app.get(PrismaService);
  const drain = app.get(DrainTracker);
  try {
    await prisma.$connect();
  } catch (error) {
    try {
      await app.close();
    } catch {
      logger.error({ errorCode: 'CATALOG_WORKER_STARTUP_CLEANUP_FAILED', traceId: randomUUID() }, 'Catalog enrollment worker startup cleanup failed');
    }
    throw error;
  }
  logger.info('Catalog enrollment worker database connected');

  let stopping = false;
  let retryTimer: NodeJS.Timeout | null = null;
  let shutdownPromise: Promise<void> | null = null;
  const startWithRetry = (): void => {
    if (stopping) return;
    void startKafkaConsumers(prisma).catch((error: unknown) => {
      logger.error({ errorCode: 'CATALOG_KAFKA_START_FAILED', traceId: randomUUID() }, 'Catalog enrollment consumer start failed');
      if (!stopping && !(error instanceof Error && error.message === 'KAFKA_START_CLEANUP_FAILED')) {
        retryTimer = setTimeout(() => {
          retryTimer = null;
          startWithRetry();
        }, 10_000);
      }
    });
  };
  startWithRetry();
  logger.info('Catalog enrollment worker is running');

  const shutdown = (signal: string): Promise<void> => {
    if (shutdownPromise) return shutdownPromise;
    shutdownPromise = (async () => {
      stopping = true;
      logger.info({ signal }, 'Catalog enrollment worker is shutting down');
      const forceExit = setTimeout(() => process.exit(1), 25_000);
      if (retryTimer) clearTimeout(retryTimer);
      retryTimer = null;
      const failedSteps: string[] = [];
      await drain.beginDrain();
      stopAcceptingKafkaWork();
      try {
        const active = drain.track(drainKafkaConsumers());
        if (!await drain.waitForDrain(20_000)) throw new Error('CATALOG_DRAIN_TIMEOUT');
        await active;
      } catch {
        logger.error({ errorCode: 'CATALOG_WORKER_DRAIN_FAILED', traceId: randomUUID() }, 'Catalog enrollment worker could not drain safely');
        clearTimeout(forceExit);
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
        // PrismaService owns disconnect when the Nest context closes.
        await app.close();
      } catch {
        failedSteps.push('NEST_APP_CLOSE_FAILED');
      }
      clearTimeout(forceExit);
      if (failedSteps.length) {
        logger.error({ errorCode: 'CATALOG_WORKER_SHUTDOWN_FAILED', traceId: randomUUID(), failedSteps }, 'Catalog enrollment worker shutdown failed');
        process.exit(1);
        return;
      }
      logger.info('Catalog enrollment worker closed');
      process.exit(0);
    })();
    return shutdownPromise;
  };

  process.once('SIGTERM', () => { void shutdown('SIGTERM'); });
  process.once('SIGINT', () => { void shutdown('SIGINT'); });
  process.on('uncaughtException', () => {
    logger.fatal({ errorCode: 'CATALOG_WORKER_UNCAUGHT_EXCEPTION', traceId: randomUUID() }, 'Catalog enrollment worker encountered an uncaught exception');
    process.exit(1);
  });
  process.on('unhandledRejection', () => {
    logger.fatal({ errorCode: 'CATALOG_WORKER_UNHANDLED_REJECTION', traceId: randomUUID() }, 'Catalog enrollment worker encountered an unhandled rejection');
    process.exit(1);
  });
}

void bootstrap().catch(() => {
  logger.error({ errorCode: 'CATALOG_WORKER_STARTUP_FAILED', traceId: randomUUID() }, 'Catalog enrollment worker failed to start');
  process.exit(1);
});
