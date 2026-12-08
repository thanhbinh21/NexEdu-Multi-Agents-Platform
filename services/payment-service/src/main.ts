import './lib/load-env.js';
import '@lms/logger/telemetry';
import { createDrainMiddleware, DrainInterceptor, DrainTracker } from '@lms/nestjs-common';
import 'reflect-metadata';
import express from 'express';
import helmet from 'helmet';
import { NestFactory } from '@nestjs/core';
import { logger, shutdownTelemetry } from '@lms/logger';
import { validatePaymentServiceEnv } from '@lms/env-validator';
import { loadSePayConfig } from './lib/sepay.js';
import { startPaymentOutboxWorker, stopPaymentOutboxWorker } from './lib/outbox.js';
import { startPaymentNotificationOutboxWorker, stopPaymentNotificationOutboxWorker } from './lib/notification-outbox.js';
import { startKafkaConsumers, stopKafkaConsumers } from './lib/kafka-consumer.js';
import { startEarningReleaseWorker, stopEarningReleaseWorker } from './lib/earnings-service.js';
import { startOrderExpiryWorker, stopOrderExpiryWorker } from './lib/order-expiry.js';
import { AppModule } from './app.module.js';
import { PrismaService } from './prisma/prisma.service.js';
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
  const prisma = app.get(PrismaService);
  const drain = app.get(DrainTracker);
  app.use(createDrainMiddleware(drain));
  app.useGlobalInterceptors(app.get(DrainInterceptor));

  app.use(helmet());
  app.enableCors({
    origin: process.env.CORS_ORIGIN || 'http://localhost:3000',
    credentials: true,
  });
  app.use('/api/sepay/webhook', express.raw({ type: 'application/json', limit: '512kb' }));
  app.use(express.json({ limit: '512kb' }));
  app.use(express.urlencoded({ extended: true, limit: '512kb' }));
  app.useGlobalFilters(new PaymentExceptionFilter());

  if (process.env.NEXEDU_DEV_LOOPBACK_ONLY === 'true') await app.listen(PORT, '127.0.0.1');
  else await app.listen(PORT);
  logger.info(`[PAYMENT-SERVICE] Listening on port ${PORT}`);
  logger.info(`NODE_ENV: ${process.env.NODE_ENV}`);

  if (embeddedWorkersEnabled) {
    startPaymentNotificationOutboxWorker(prisma);
    startEarningReleaseWorker(prisma);
    startOrderExpiryWorker(prisma);
  } else {
    logger.info('[PAYMENT-SERVICE] Embedded workers disabled for this process');
  }

  if (embeddedWorkersEnabled && process.env.KAFKA_BROKER) {
    await startPaymentOutboxWorker(prisma);
    startKafkaConsumers(prisma).catch(() => {
      logger.error({ errorCode: 'KAFKA_CONSUMER_START_FAILED' }, '[PAYMENT-SERVICE] Kafka consumer failed to start');
    });
  }

  let shutdownPromise: Promise<void> | undefined;
  const shutdown = (signal: string): Promise<void> => {
    if (shutdownPromise) return shutdownPromise;
    shutdownPromise = (async () => {
      const watchdog = setTimeout(() => process.exit(1), 25_000);
      try {
        await drain.beginDrain();
        const listenerClosed = new Promise<void>((resolve, reject) => {
          app.getHttpServer().close((error?: Error) => error ? reject(error) : resolve());
        });
        void listenerClosed.catch(() => undefined);
        const workers = drain.track(Promise.allSettled([
          stopKafkaConsumers, stopEarningReleaseWorker, stopOrderExpiryWorker, stopPaymentOutboxWorker, stopPaymentNotificationOutboxWorker
        ].map(stop => stop())));
        if (!await drain.waitForDrain(18_000)) throw new Error('DRAIN_TIMEOUT');
        if ((await workers).some(result => result.status === 'rejected')) throw new Error('WORKER_DRAIN_FAILED');
        await listenerClosed;
        await shutdownTelemetry();
        await app.close();
        clearTimeout(watchdog);
        logger.info({ signal }, 'Service closed');
        process.exit(0);
      } catch {
        clearTimeout(watchdog);
        logger.error({ errorCode: 'PAYMENT_SHUTDOWN_FAILED' }, 'Service shutdown failed');
        process.exit(1);
      }
    })();
    return shutdownPromise;
  };

  process.on('SIGTERM', () => { void shutdown('SIGTERM'); });
  process.on('SIGINT', () => { void shutdown('SIGINT'); });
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
