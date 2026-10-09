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
import { AppModule } from './app.module.js';
import { PaymentExceptionFilter } from './common/filters/payment-exception.filter.js';

validatePaymentServiceEnv();
loadSePayConfig();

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
  } else {
    logger.info('[PAYMENT-SERVICE] Embedded workers disabled for this process');
  }

  if (embeddedWorkersEnabled && process.env.KAFKA_BROKER) {
    await startPaymentOutboxWorker();
    startKafkaConsumers().catch((err) => {
      logger.error({ err }, '[PAYMENT-SERVICE] Kafka consumer failed to start');
    });
  }

  const shutdown = async (signal: string) => {
    logger.info(`${signal} - shutting down payment-service`);
    const forceExit = setTimeout(() => process.exit(1), 10_000);

    try {
      await app.close();
      stopPaymentNotificationOutboxWorker();
      await stopPaymentOutboxWorker();
      await stopKafkaConsumers();
      await prisma.$disconnect();
      clearTimeout(forceExit);
      logger.info('payment-service closed');
      process.exit(0);
    } catch (err) {
      logger.error({ err }, 'Error during shutdown');
      clearTimeout(forceExit);
      process.exit(1);
    }
  };

  process.on('SIGTERM', () => void shutdown('SIGTERM'));
  process.on('SIGINT', () => void shutdown('SIGINT'));
  process.on('uncaughtException', (err) => {
    logger.fatal(err, 'uncaughtException');
    process.exit(1);
  });
  process.on('unhandledRejection', (err) => {
    logger.fatal({ err }, 'unhandledRejection');
    process.exit(1);
  });
}

void bootstrap().catch((err) => {
  logger.error({ err }, '[PAYMENT-SERVICE] Failed to start');
  process.exit(1);
});
