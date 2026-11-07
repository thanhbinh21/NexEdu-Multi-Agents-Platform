import './lib/load-env.js';
import 'reflect-metadata';
import express from 'express';
import helmet from 'helmet';
import { NestFactory } from '@nestjs/core';
import { logger } from '@lms/logger';
import { validatePaymentServiceEnv } from '@lms/env-validator';
import { loadSePayConfig } from './lib/sepay.js';
import prisma from './lib/prisma.js';
import { startPaymentOutboxWorker, stopPaymentOutboxWorker } from './lib/outbox.js';
import { startPaymentNotificationOutboxWorker, stopPaymentNotificationOutboxWorker } from './lib/notification-outbox.js';
import { startKafkaConsumers, stopKafkaConsumers } from './lib/kafka-consumer.js';
import { startEarningReleaseWorker, stopEarningReleaseWorker } from './lib/earnings-service.js';
import { AppModule } from './app.module.js';
import { PaymentExceptionFilter } from './common/filters/payment-exception.filter.js';

validatePaymentServiceEnv();
try {
  loadSePayConfig();
} catch {
  logger.warn({ errorCode: 'SEPAY_CONFIGURATION_UNAVAILABLE' }, 'SePay checkout is unavailable until a valid environment is configured');
}

const PORT = process.env.PORT || 3003;
const embeddedWorkersEnabled = process.env.PAYMENT_EMBEDDED_WORKERS !== 'false';

async function bootstrap(): Promise<void> {
  // SePay signs the exact raw webhook bytes. Mount its parser before the JSON
  // parser so signature verification is never performed over re-serialized JSON.
  const app = await NestFactory.create(AppModule, { logger: false, bodyParser: false });

  app.use(helmet());
  app.enableCors({
    origin: process.env.CORS_ORIGIN || 'http://localhost:3000',
    credentials: true,
  });
  app.use('/api/sepay/webhook', express.raw({ type: 'application/json', limit: '512kb' }));
  app.use(express.json({ limit: '512kb' }));
  app.use(express.urlencoded({ extended: true, limit: '512kb' }));
  app.useGlobalFilters(new PaymentExceptionFilter());

  await app.listen(PORT);
  logger.info(`[PAYMENT-SERVICE] Listening on port ${PORT}`);
  logger.info(`NODE_ENV: ${process.env.NODE_ENV}`);

  if (embeddedWorkersEnabled) {
    startPaymentNotificationOutboxWorker();
    startEarningReleaseWorker();
  } else {
    logger.info('[PAYMENT-SERVICE] Embedded workers disabled for this process');
  }

  if (embeddedWorkersEnabled && process.env.KAFKA_BROKER) {
    await startPaymentOutboxWorker();
    startKafkaConsumers().catch(() => {
      logger.error({ errorCode: 'KAFKA_CONSUMER_START_FAILED' }, '[PAYMENT-SERVICE] Kafka consumer failed to start');
    });
  }

  const shutdown = async (signal: string) => {
    logger.info(`${signal} - shutting down payment-service`);
    const forceExit = setTimeout(() => process.exit(1), 10_000);

    try {
      await app.close();
      stopPaymentNotificationOutboxWorker();
      stopEarningReleaseWorker();
      await stopPaymentOutboxWorker();
      await stopKafkaConsumers();
      await prisma.$disconnect();
      clearTimeout(forceExit);
      logger.info('payment-service closed');
      process.exit(0);
    } catch {
      logger.error({ errorCode: 'PAYMENT_SHUTDOWN_FAILED' }, 'Payment service shutdown failed');
      clearTimeout(forceExit);
      process.exit(1);
    }
  };

  process.on('SIGTERM', () => void shutdown('SIGTERM'));
  process.on('SIGINT', () => void shutdown('SIGINT'));
  process.on('uncaughtException', () => {
    logger.fatal({ errorCode: 'PAYMENT_UNCAUGHT_EXCEPTION' }, 'Payment service stopped after an unexpected failure');
    process.exit(1);
  });
  process.on('unhandledRejection', () => {
    logger.fatal({ errorCode: 'PAYMENT_UNHANDLED_REJECTION' }, 'Payment service stopped after an unexpected asynchronous failure');
    process.exit(1);
  });
}

void bootstrap().catch(() => {
  logger.error({ errorCode: 'PAYMENT_START_FAILED' }, '[PAYMENT-SERVICE] Failed to start');
  process.exit(1);
});
