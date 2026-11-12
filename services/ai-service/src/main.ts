import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import 'reflect-metadata';
import helmet from 'helmet';
import { NestFactory } from '@nestjs/core';
import { logger, shutdownTelemetry } from '@lms/logger';
import { createDrainMiddleware, DrainInterceptor, DrainTracker } from '@lms/nestjs-common';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { loadServiceAuthConfig, loadServiceClientAuthConfig } from './integrations/service-client-auth.config.js';
import { applyLocalEnvDefaults, applyProviderDispatchForRole, resolveAiProcessRole } from './process-role.js';

function loadLocalEnv(): void {
  const serviceDir = path.dirname(fileURLToPath(import.meta.url));
  const candidatePaths = [
    path.resolve(serviceDir, '../.env'),
    path.resolve(process.cwd(), 'services/ai-service/.env'),
    path.resolve(process.cwd(), '.env'),
  ];
  const envPath = candidatePaths.find((p) => fs.existsSync(p));
  if (!envPath) return;
  applyLocalEnvDefaults(fs.readFileSync(envPath, 'utf8'), process.env);
}

async function bootstrap(): Promise<void> {
  loadLocalEnv();
  const inboundAuth = loadServiceAuthConfig(process.env);
  process.env.SERVICE_AUTH_AUDIENCE = inboundAuth.audience;
  process.env.SERVICE_AUTH_KEYS = inboundAuth.keys;
  process.env.SERVICE_CLIENT_AUTH_KEYS = loadServiceClientAuthConfig(process.env);
  const processRole = resolveAiProcessRole();
  applyProviderDispatchForRole(processRole, process.env);
  if (processRole === 'dispatcher') {
    for (const key of Object.keys(process.env)) if (/^GEMINI_API_KEY(?:_[1-9][0-9]*)?$/u.test(key)) delete process.env[key];
    delete process.env.NEXEDU_GEMINI_PROJECTS_JSON;
  }
  const [{ resolveAiServiceConfig }, { OperatorRunnerService }, { CompanionService }] = await Promise.all([
    import('./config.js'), import('./learning-operator/operator-runner.service.js'),
    import('./learning-companion/companion.service.js'),
  ]);
  const config = resolveAiServiceConfig();
  const servesHttp = config.processRole === 'api' || config.processRole === 'combined';
  const app = servesHttp
    ? await NestFactory.create<NestExpressApplication>((await import('./app.module.js')).AppModule, { logger: false })
    : await (await import('./worker.js')).bootstrapAiWorkerContext();
  const httpApp = servesHttp ? app as NestExpressApplication : undefined;
  const drain = httpApp?.get(DrainTracker, { strict: false });
  if (httpApp && drain) {
    httpApp.use(createDrainMiddleware(drain));
    httpApp.useGlobalInterceptors(httpApp.get(DrainInterceptor, { strict: false }));
    httpApp.useBodyParser('json', { limit: '36mb' });
    httpApp.use(helmet());
    await httpApp.listen(config.port, '0.0.0.0');
  }

  let shutdownPromise: Promise<void> | undefined;
  const shutdown = (signal: string): Promise<void> => shutdownPromise ??= (async () => {
    const watchdog = setTimeout(() => process.exit(1), 25_000);
    try {
      app.get(OperatorRunnerService, { strict: false }).beginDrain();
      app.get(CompanionService, { strict: false }).beginDrain();
      if (httpApp && drain) {
        await drain.beginDrain();
        const listenerClosed = new Promise<void>((resolve, reject) => {
          httpApp.getHttpServer().close((error?: Error) => error ? reject(error) : resolve());
        });
        void listenerClosed.catch(() => undefined);
        if (!await drain.waitForDrain(18_000)) throw new Error('DRAIN_TIMEOUT');
        await listenerClosed;
      }
      await app.close();
      await shutdownTelemetry();
      clearTimeout(watchdog);
      logger.info({ signal, processRole: config.processRole }, 'AI service closed');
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
