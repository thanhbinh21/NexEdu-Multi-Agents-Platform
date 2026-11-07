import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import 'reflect-metadata';
import helmet from 'helmet';
import { NestFactory } from '@nestjs/core';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { AppModule } from './app.module.js';
import { resolveAiServiceConfig } from './config.js';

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
  app.useBodyParser('json', { limit: '36mb' });
  app.use(helmet());
  app.enableShutdownHooks(['SIGINT', 'SIGTERM']);
  await app.listen(config.port, '0.0.0.0');
}

void bootstrap().catch(() => {
  process.stderr.write('[ai-service] Startup failed (AI_SERVICE_STARTUP_FAILED).\n');
  process.exit(1);
});
