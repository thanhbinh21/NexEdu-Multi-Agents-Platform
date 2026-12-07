import 'reflect-metadata';
import '@lms/logger/telemetry';
import { closeCache } from '@lms/cache';
import { logger, shutdownTelemetry } from '@lms/logger';
import { configureAiRuntimeEnvironment, initializeAiRuntimeCache, loadLocalEnv } from './runtime-bootstrap.js';
import { createAiHttpRuntime } from './http-runtime.js';

async function bootstrap(): Promise<void> {
  loadLocalEnv();
  if (process.env.AI_QUALIFICATION_MODE === 'VIBI') throw new Error('VIBI_QUALIFICATION_CLI_REQUIRED');
  configureAiRuntimeEnvironment();
  const [{ resolveAiServiceConfig }, { OperatorRunnerService }, { CompanionService }] = await Promise.all([
    import('./config.js'), import('./learning-operator/operator-runner.service.js'),
    import('./learning-companion/companion.service.js'),
  ]);
  const config = resolveAiServiceConfig();
  await initializeAiRuntimeCache();
  logger.info(
    { processRole: config.processRole, providers: config.providerDiagnostics },
    'AI provider configuration resolved',
  );
  const servesHttp = config.processRole === 'api' || config.processRole === 'combined';
  const httpRuntime = servesHttp ? await createAiHttpRuntime(config) : undefined;
  const app = httpRuntime?.app ?? await (await import('./worker.js')).bootstrapAiWorkerContext();

  let shutdownPromise: Promise<void> | undefined;
  const shutdown = (signal: string): Promise<void> => shutdownPromise ??= (async () => {
    const watchdog = setTimeout(() => process.exit(1), 25_000);
    try {
      app.get(OperatorRunnerService, { strict: false }).beginDrain();
      app.get(CompanionService, { strict: false }).beginDrain();
      try {
        if (httpRuntime) await httpRuntime.close();
        else await app.close();
      } finally {
        await closeCache();
      }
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
