import helmet from 'helmet';
import { NestFactory } from '@nestjs/core';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { createDrainMiddleware, DrainInterceptor, DrainTracker } from '@lms/nestjs-common';
import { AppModule } from './app.module.js';
type AiServiceConfig = ReturnType<typeof import('./config.js').resolveAiServiceConfig>;

export async function createAiHttpRuntime(config: AiServiceConfig, autoListen = true) {
  const app = await NestFactory.create<NestExpressApplication>(AppModule, { logger: false, abortOnError: false });
  const drain = app.get(DrainTracker, { strict: false });
  if (drain) {
    app.use(createDrainMiddleware(drain));
    app.useGlobalInterceptors(app.get(DrainInterceptor, { strict: false }));
  }
  app.useBodyParser('json', { limit: '36mb' });
  app.use(helmet());
  let listening = false;
  const listen = async () => {
    if (listening) return;
    try {
      await app.listen(config.port, process.env.NEXEDU_DEV_LOOPBACK_ONLY === 'true' ? '127.0.0.1' : '0.0.0.0');
      listening = true;
    } catch {
      await app.close().catch(() => undefined);
      throw new Error('AI_HTTP_LISTEN_FAILED');
    }
  };
  if (autoListen) await listen();
  return {
    app,
    drain,
    listen,
    async close(): Promise<void> {
      let failure: Error | undefined;
      try {
        if (drain) await drain.beginDrain();
        if (listening) {
          const listenerClosed = new Promise<void>((resolve, reject) => {
            app.getHttpServer().close((error?: Error) => error ? reject(error) : resolve());
          });
          void listenerClosed.catch(() => undefined);
          if (drain && !await drain.waitForDrain(18_000)) throw new Error('DRAIN_TIMEOUT');
          await listenerClosed;
        }
      } catch {
        failure = new Error('AI_HTTP_DRAIN_FAILED');
      } finally {
        await app.close();
      }
      if (failure) throw failure;
    },
  };
}
