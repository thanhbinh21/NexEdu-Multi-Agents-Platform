import '../lib/load-env.js';
import { logger } from '@lms/logger';
import { disconnectProducer } from '../lib/kafka-producer.js';
import { startKafkaConsumers, stopKafkaConsumers } from '../lib/kafka-consumer.js';
import prisma from '../lib/prisma.js';

/**
 * Dedicated process: learning.enrollment.created → enrollmentCount / enrollmentSignal.
 * Do not run this together with COURSE_EMBEDDED_WORKERS=true on the HTTP process
 * (duplicate consumer group members are ok, but prefer single ownership).
 */
async function bootstrap(): Promise<void> {
  if (!process.env.KAFKA_BROKER) {
    logger.error('[course-enrollment-worker] KAFKA_BROKER is required');
    process.exit(1);
  }

  await prisma.$connect();
  logger.info('[course-enrollment-worker] Database connected');

  const startWithRetry = (): void => {
    startKafkaConsumers().catch((err) => {
      logger.error({ err }, '[course-enrollment-worker] start failed — retry in 10s');
      setTimeout(startWithRetry, 10_000);
    });
  };
  startWithRetry();
  logger.info('[course-enrollment-worker] Running');

  const shutdown = async (signal: string) => {
    logger.info({ signal }, '[course-enrollment-worker] Shutting down');
    const forceExit = setTimeout(() => process.exit(1), 10_000);
    try {
      await stopKafkaConsumers();
      await disconnectProducer();
      await prisma.$disconnect();
      clearTimeout(forceExit);
      process.exit(0);
    } catch (err) {
      logger.error({ err }, '[course-enrollment-worker] Shutdown failed');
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
    logger.fatal(err, '[course-enrollment-worker] uncaughtException');
    process.exit(1);
  });
  process.on('unhandledRejection', (err) => {
    logger.fatal({ err }, '[course-enrollment-worker] unhandledRejection');
    process.exit(1);
  });
}

void bootstrap().catch((err) => {
  logger.error({ err }, '[course-enrollment-worker] Failed to start');
  process.exit(1);
});
