import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import 'reflect-metadata';
import helmet from 'helmet';
import { NestFactory } from '@nestjs/core';
import { logger, shutdownTelemetry } from '@lms/logger';
import { createDrainMiddleware, DrainInterceptor, DrainTracker } from '@lms/nestjs-common';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { AppModule } from './app.module.js';
import { resolveAiServiceConfig } from './config.js';
import { OperatorRunnerService } from './learning-operator/operator-runner.service.js';
import { CompanionService } from './learning-companion/companion.service.js';

function loadLocalEnv(): void {
  const serviceDir = path.dirname(fileURLToPath(import.meta.url));
  const candidatePaths = [
    path.resolve(serviceDir, '../.env'),
    path.resolve(process.cwd(), 'services/ai-service/.env'),
    path.resolve(process.cwd(), '.env'),
  ];
  const envPath = candidatePaths.find((p) => fs.existsSync(p));
  if (!envPath) return;
  for (const line of fs.readFileSync(envPath, 'utf8').split(/\r?\n/)) {
    const entry = line.trim();
    if (!entry || entry.startsWith('#')) continue;
    const separator = entry.indexOf('=');
    if (separator <= 0) continue;
    const key = entry.slice(0, separator).trim();
    let value = entry.slice(separator + 1).trim();
    if ((value.startsWith('"') && value.endsWith('"')) || (value.startsWith("'") && value.endsWith("'"))) value = value.slice(1, -1);
    process.env[key] = value;
  }
}

async function bootstrap(): Promise<void> {
  loadLocalEnv();
  const config = resolveAiServiceConfig();
  const app = await NestFactory.create<NestExpressApplication>(AppModule, { logger: false });
  const drain = app.get(DrainTracker);
  app.use(createDrainMiddleware(drain));
  app.useGlobalInterceptors(app.get(DrainInterceptor));
  app.useBodyParser('json', { limit: '36mb' });
  app.use(helmet());
  await app.listen(config.port, '0.0.0.0');

  let shutdownPromise: Promise<void> | undefined;
  const shutdown = (signal: string): Promise<void> => shutdownPromise ??= (async () => {
    const watchdog = setTimeout(() => process.exit(1), 25_000);
    try {
      app.get(OperatorRunnerService, { strict: false }).beginDrain();
      app.get(CompanionService, { strict: false }).beginDrain();
      await drain.beginDrain();
      const listenerClosed = new Promise<void>((resolve, reject) => {
        app.getHttpServer().close((error?: Error) => error ? reject(error) : resolve());
      });
      void listenerClosed.catch(() => undefined);
      if (!await drain.waitForDrain(18_000)) throw new Error('DRAIN_TIMEOUT');
      await listenerClosed;
      await app.close();
      await shutdownTelemetry();
      clearTimeout(watchdog);
      logger.info({ signal }, 'AI service closed');
      process.exit(0);
    } catch {
      clearTimeout(watchdog);
      logger.error({ errorCode: 'AI_SHUTDOWN_FAILED' }, 'AI service shutdown failed');
      process.exit(1);
    }
  })();

  process.once('SIGTERM', () => { void shutdown('SIGTERM'); });
  process.once('SIGINT', () => { void shutdown('SIGINT'); });
}

void bootstrap().catch(() => {
  process.stderr.write('[ai-service] Startup failed (AI_SERVICE_STARTUP_FAILED).\n');
  process.exit(1);
});
