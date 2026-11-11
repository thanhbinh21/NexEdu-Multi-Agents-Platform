import '../../lib/load-env.js';
import 'reflect-metadata';
import { NestFactory } from '@nestjs/core';
import { DrainTracker } from '@lms/nestjs-common';
import { logger } from '@lms/logger';
import { shutdownTelemetry } from '@lms/logger/telemetry';
import { TranscriptionModule } from '../../modules/transcription/transcription.module.js';
import { TranscriptionWorker } from '../../modules/transcription/transcription.worker.js';
process.env.COURSE_TRANSCRIPTION_WORKER_MODE = 'standalone';

async function bootstrap(): Promise<void> {
  const app = await NestFactory.createApplicationContext(TranscriptionModule, { logger: false });
  const drain = app.get(DrainTracker);
  const worker = app.get(TranscriptionWorker);
  const keepAlive = setInterval(() => {}, 60_000);
  let shutdownPromise: Promise<void> | undefined;
  const shutdown = (): Promise<void> => shutdownPromise ??= (async () => {
    const forceExit = setTimeout(() => process.exit(1), 25_000);
    try {
      await drain.beginDrain();
      clearInterval(keepAlive);
      worker.stopAcceptingWork();
      const active = drain.track(worker.drain());
      if (!await drain.waitForDrain(20_000)) throw new Error('CATALOG_DRAIN_TIMEOUT');
      await active;
      await shutdownTelemetry();
      await app.close();
      clearTimeout(forceExit);
      process.exit(0);
    } catch {
      logger.error({ errorCode: 'CATALOG_TRANSCRIPTION_SHUTDOWN_FAILED' }, 'Catalog transcription worker could not close safely');
      clearTimeout(forceExit);
      process.exit(1);
    }
  })();
  process.once('SIGTERM', () => { void shutdown(); });
  process.once('SIGINT', () => { void shutdown(); });
}

void bootstrap().catch(() => {
  logger.error({ errorCode: 'CATALOG_TRANSCRIPTION_STARTUP_FAILED' }, 'Catalog transcription worker could not start');
  process.exit(1);
});
