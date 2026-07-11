import '../lib/load-env.js';
import { closeCache, initCache } from '@lms/cache';
import { logger } from '@lms/logger';
import { disconnectProducer } from '../lib/kafka-producer.js';
import { startReadModelConsumer } from '../lib/read-model-consumer.js';
import prisma from '../lib/prisma.js';

/**
 * Dedicated process: course.catalog.* → Redis course read model.
 * Requires KAFKA_BROKER + CACHE_REDIS_URL.
 */
async function bootstrap(): Promise<void> {
  if (!process.env.KAFKA_BROKER) {
    logger.error('[course-read-model-worker] KAFKA_BROKER is required');
    process.exit(1);
  }
  if (!process.env.CACHE_REDIS_URL) {
    logger.error('[course-read-model-worker] CACHE_REDIS_URL is required');
    process.exit(1);
  }

  await prisma.$connect();
  await initCache(process.env.CACHE_REDIS_URL);
  logger.info('[course-read-model-worker] Database + cache connected');

  const startWithRetry = (): void => {
    startReadModelConsumer().catch((err) => {
      logger.error({ err }, '[course-read-model-worker] start failed — retry in 10s');
      setTimeout(startWithRetry, 10_000);
    });
  };
  startWithRetry();
  logger.info('[course-read-model-worker] Running');

  const shutdown = async (signal: string) => {
    logger.info({ signal }, '[course-read-model-worker] Shutting down');
    const forceExit = setTimeout(() => process.exit(1), 10_000);
    try {
      await disconnectProducer();
      await closeCache();
      await prisma.$disconnect();
      clearTimeout(forceExit);
      process.exit(0);
    } catch (err) {
      logger.error({ err }, '[course-read-model-worker] Shutdown failed');
      clearTimeout(forceExit);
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
    logger.fatal(err, '[course-read-model-worker] uncaughtException');
    process.exit(1);
  });
  process.on('unhandledRejection', (err) => {
    logger.fatal({ err }, '[course-read-model-worker] unhandledRejection');
    process.exit(1);
  });
}

void bootstrap().catch((err) => {
  logger.error({ err }, '[course-read-model-worker] Failed to start');
  process.exit(1);
});
