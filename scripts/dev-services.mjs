#!/usr/bin/env node

import { spawn, spawnSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { ownerCommandEnvironment, serviceOrchestrationEnvironment, webRuntimeEnvironment } from './lib/runtime-environment.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const pnpm = process.platform === 'win32' ? 'pnpm.cmd' : 'pnpm';
const cliArgs = new Set(process.argv.slice(2));
const bootstrap = cliArgs.has('--bootstrap') || cliArgs.has('--setup');
const withWeb = cliArgs.has('--with-web');
const withoutAi = cliArgs.has('--without-ai');
const withObservability = cliArgs.has('--with-observability');

function concurrency() {
  const cliValue = process.argv.find((arg) => arg.startsWith('--concurrency='))?.split('=')[1];
  const fallback = withWeb ? 8 : 7;
  const value = Number(cliValue ?? process.env.NEXEDU_DEV_CONCURRENCY ?? fallback);
  if (!Number.isInteger(value) || value <= 0 || value > 16) return fallback;
  if (withWeb && value < 8) {
    console.warn(`[dev:services] Turbo requires concurrency 8 for all services plus web; raising ${value} to 8`);
    return 8;
  }
  return value;
}

function run(command, args) {
  console.log(`[dev:services] ${command} ${args.join(' ')}`);
  const result = spawnSync(command, args, { cwd: root, stdio: 'inherit', env: process.env, shell: process.platform === 'win32' && command.endsWith('.cmd') });
  if (result.error) {
    console.error(`[dev:services] ${result.error.message}`);
  }
  if (result.status !== 0) process.exit(result.status ?? 1);
}

run(process.execPath, ['scripts/assert-development-env.mjs']);
run(process.execPath, ['scripts/prepare-dev.mjs', '--scope', withWeb ? 'all' : 'services']);

// Reuse the repository's existing infrastructure, database and migration flow.
run(pnpm, [withObservability ? 'docker:up:observability' : 'docker:up']);
run(process.execPath, ['scripts/assert-development-env.mjs', '--connect']);
if (bootstrap) {
  console.log('[dev:services] bootstrap: warmup, migrations, Prisma clients and shared packages');
  run(pnpm, ['warmup:db']);
  run(pnpm, ['prisma:migrate:deploy:core']);
  run(pnpm, ['prisma:migrate:deploy:ai']);
  run(pnpm, ['prisma:generate:core']);
  run(pnpm, ['prisma:generate:ai']);
  run(pnpm, ['build:shared']);
} else {
  console.log('[dev:services] daily mode: skipped warmup, migrations, Prisma generate and shared build; use --bootstrap after schema or dependency changes');
}
const services = [
  '@lms/auth-service',
  '@lms/ai-service',
  '@lms/catalog-service',
  '@lms/learning-service',
  '@lms/media-service',
  '@lms/notification-service',
  '@lms/payment-service',
];
if (withWeb) services.push('web-client');
const selectedServices = withoutAi ? services.filter(filter => filter !== '@lms/ai-service') : services;

const serviceEnv = serviceOrchestrationEnvironment();
if (withObservability) {
  serviceEnv.NODE_ENV = 'development';
  serviceEnv.OTEL_EXPORTER_OTLP_ENDPOINT = 'http://127.0.0.1:4318';
  serviceEnv.OTEL_TRACES_SAMPLER_ARG = '1';
  const preload = `--import=${pathToFileURL(path.join(root, 'packages/logger/dist/telemetry.js')).href}`;
  if (!serviceEnv.NODE_OPTIONS?.split(/\s+/u).includes(preload)) {
    serviceEnv.NODE_OPTIONS = [serviceEnv.NODE_OPTIONS, preload].filter(Boolean).join(' ');
  }
}
const children = [];
let stopping = false;
let exitCode = 0;
for (const filter of selectedServices.slice(0, concurrency())) {
  const packageOwner = filter.replace(/^@lms\//, '').replace(/-service$/, '');
  const owner = packageOwner === 'catalog' ? 'course' : packageOwner;
  const child = spawn(pnpm, ['--filter', filter, 'dev'], {
    cwd: root,
    stdio: 'inherit',
    env: owner === 'web-client' ? webRuntimeEnvironment(serviceEnv) : ownerCommandEnvironment(owner, {
      ...serviceEnv,
      ...(withObservability ? { OTEL_SERVICE_NAME: filter.replace(/^@lms\//, ''), NEXEDU_PROCESS_ROLE: 'api' } : {}),
    }),
    shell: process.platform === 'win32',
  });
  children.push(child);
  child.on('error', (error) => {
    console.error(`[dev:services] unable to start ${filter}`);
    exitCode = 1;
    stop('SIGTERM');
  });
  child.on('exit', (code, signal) => {
    if (!stopping && (code !== 0 || signal)) {
      exitCode = code ?? 1;
      stop('SIGTERM');
    }
  });
}

const stop = (signal) => {
  if (stopping) return;
  stopping = true;
  for (const child of children) if (!child.killed) child.kill(signal);
};
process.once('SIGINT', () => stop('SIGINT'));
process.once('SIGTERM', () => stop('SIGTERM'));
process.on('exit', () => { process.exitCode = exitCode; });
