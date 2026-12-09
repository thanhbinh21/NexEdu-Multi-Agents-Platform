#!/usr/bin/env node

import { spawn, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import pg from 'pg';
import { deriveAgentProfileEnvironment, loadAgentDevProfileFromFile } from '../lib/agent-dev-profile.mjs';
import { resolveDevelopmentTarget } from '../lib/development-targets.mjs';
import { ownerCommandEnvironment, serviceOrchestrationEnvironment, webRuntimeEnvironment } from '../lib/runtime-environment.mjs';
import { createAuthDevelopmentSupervisor, createAuthProcessRuntime } from './auth-process-runtime.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const pnpm = process.platform === 'win32' ? 'pnpm.cmd' : 'pnpm';
const argv = process.argv.slice(2);
const cliArgs = new Set(argv);

const ONLY_TARGET_MAP = new Map([
  ['web', ['web-client']],
  ['auth', ['@lms/auth-service']],
  ['catalog', ['@lms/catalog-service']],
  ['course', ['@lms/catalog-service']],
  ['learning', ['@lms/learning-service']],
  ['payment', ['@lms/payment-service']],
  ['platform', ['@lms/platform-service']],
  ['ai', ['@lms/ai-service']],
]);

function readOnlyTarget() {
  const eqArg = argv.find((arg) => arg.startsWith('--only='));
  if (eqArg) return eqArg.slice('--only='.length).trim().toLowerCase();
  const idx = argv.indexOf('--only');
  if (idx >= 0 && argv[idx + 1] && !argv[idx + 1].startsWith('--')) {
    return argv[idx + 1].trim().toLowerCase();
  }
  return undefined;
}

function run(command, args) {
  console.log(`[dev:services] ${command} ${args.join(' ')}`);
  const result = spawnSync(command, args, {
    cwd: root,
    stdio: 'inherit',
    env: process.env,
    shell: process.platform === 'win32' && command.endsWith('.cmd'),
  });
  if (result.error) {
    console.error(`[dev:services] ${result.error.message}`);
  }
  if (result.status !== 0) process.exit(result.status ?? 1);
}

function logAuthSupervisorEvent(event, metadata) {
  const failed = ['SERVICE_START_FAILED', 'SERVICE_EXITED', 'SERVICE_LIVENESS_LOST', 'SERVICE_RECOVERY_BLOCKED', 'SERVICE_RECOVERY_EXHAUSTED', 'SERVICE_STOP_INCOMPLETE'].includes(event);
  (failed ? console.error : console.log)(`[dev:services] ${event}`, metadata);
}

function stripTelemetryImport(nodeOptions) {
  if (!nodeOptions) return undefined;
  const filtered = nodeOptions
    .split(/\s+/u)
    .filter((token) => token && !/^--import=.*telemetry\.(?:js|mjs|ts)$/u.test(token));
  return filtered.length > 0 ? filtered.join(' ') : undefined;
}

function loadAgentDevProfileSafely(filePath, rootDir) {
  try {
    return loadAgentDevProfileFromFile(filePath, rootDir);
  } catch (error) {
    const reason = error instanceof Error ? error.message : String(error);
    console.warn(`[dev:services] Agent dev profile unavailable (${reason}); serving readback in SAFE_OFF. New inference requires a current PO-approved Development grant.`);
    return { mode: 'SAFE_OFF' };
  }
}

const onlyTarget = readOnlyTarget();
if (onlyTarget !== undefined && onlyTarget !== 'services' && !ONLY_TARGET_MAP.has(onlyTarget)) {
  console.error(`[dev:services] Unknown --only target "${onlyTarget}". Use: web, services, auth, catalog, learning, payment, platform, ai.`);
  process.exit(2);
}

const agentProfileArgIndex = argv.findIndex((arg) => arg === '--agent-profile' || arg.startsWith('--agent-profile='));
const agentProfilePath = agentProfileArgIndex >= 0
  ? (argv[agentProfileArgIndex].includes('=')
    ? argv[agentProfileArgIndex].split('=')[1]
    : argv[agentProfileArgIndex + 1])
  : undefined;

const defaultAgentProfilePath = '.agent-dev-profile.local.json';
const defaultAgentProfile = !agentProfilePath && fs.existsSync(path.resolve(root, defaultAgentProfilePath))
  ? loadAgentDevProfileSafely(defaultAgentProfilePath, root)
  : undefined;
const agentProfile = agentProfilePath
  ? loadAgentDevProfileSafely(agentProfilePath, root)
  : defaultAgentProfile?.operational || defaultAgentProfile?.mode === 'SAFE_OFF'
    ? defaultAgentProfile
    : undefined;

const rawServiceEnv = serviceOrchestrationEnvironment();
const serviceEnv = agentProfile ? deriveAgentProfileEnvironment(agentProfile, rawServiceEnv) : { ...rawServiceEnv };
const bootstrap = cliArgs.has('--bootstrap') || cliArgs.has('--setup');
const useBuilt = cliArgs.has('--built');
const withoutMonitoring = cliArgs.has('--without-monitoring');
const withoutAi = cliArgs.has('--without-ai');
const aiRoleArgs = argv.filter((arg) => arg.startsWith('--ai-role='));

function isCheckoutDockerAiRunning() {
  const result = spawnSync('docker', [
    'ps', '--filter', 'label=com.docker.compose.project=nexedu',
    '--filter', 'label=com.docker.compose.service=ai-service', '--filter', 'status=running',
    '--format', '{{.Label "com.docker.compose.project.working_dir"}}',
  ], { encoding: 'utf8', timeout: 5_000, windowsHide: true });
  if (result.error || result.status !== 0) return false;
  const normalize = (value) => process.platform === 'win32' ? path.resolve(value).toLowerCase() : path.resolve(value);
  return (result.stdout ?? '').split(/\r?\n/u).some((directory) => directory.trim() && normalize(directory.trim()) === normalize(root));
}

// Explicit profiles/roles keep their own launch contract and existing port guard.
const dockerAiRunning = !withoutAi && !agentProfilePath && aiRoleArgs.length === 0 && isCheckoutDockerAiRunning();
if (dockerAiRunning) console.log('[dev:services] Docker AI is already running for this checkout; skipping host AI and port 3007.');

const aiRoles = agentProfile ? [serviceEnv.AI_PROCESS_ROLE] : (aiRoleArgs.length ? aiRoleArgs.map((arg) => arg.slice('--ai-role='.length)) : ['combined']);

const roleCounts = new Map();
for (const role of aiRoles) roleCounts.set(role, (roleCounts.get(role) ?? 0) + 1);
if (
  aiRoles.length > 4
  || aiRoles.some((role) => !['api', 'dispatcher', 'worker', 'combined'].includes(role))
  || [...roleCounts].some(([role, count]) => role !== 'worker' && count > 1)
  || (roleCounts.get('worker') ?? 0) > 2
  || (roleCounts.has('combined') && aiRoles.length > 1)
) {
  console.error('[dev:services] use one API, one dispatcher, up to two workers, or one Development-only combined role');
  process.exit(2);
}
if (roleCounts.has('combined')) console.log('[dev:services] combined AI role is limited to Development');

const allServices = [
  '@lms/auth-service',
  ...aiRoles.map(() => '@lms/ai-service'),
  '@lms/catalog-service',
  '@lms/learning-service',
  '@lms/platform-service',
  '@lms/payment-service',
  'web-client',
];

const targetedServices = onlyTarget === undefined
  ? allServices
  : onlyTarget === 'services'
    ? allServices.filter((filter) => filter !== 'web-client')
    : ONLY_TARGET_MAP.get(onlyTarget) ?? [];
const selectedServices = withoutAi || dockerAiRunning
  ? targetedServices.filter((filter) => filter !== '@lms/ai-service')
  : targetedServices;

const includesWeb = selectedServices.includes('web-client');
const includesBackend = selectedServices.some((filter) => filter !== 'web-client');
const prepareScope = includesWeb && includesBackend ? 'all' : includesWeb ? 'web' : 'services';

function concurrency() {
  const cliValue = argv.find((arg) => arg.startsWith('--concurrency='))?.split('=')[1];
  const fallback = Math.min(16, selectedServices.length);
  const value = Number(cliValue ?? process.env.NEXEDU_DEV_CONCURRENCY ?? fallback);
  if (!Number.isInteger(value) || value <= 0 || value > 16) return fallback;
  if (value < fallback) {
    console.warn(`[dev:services] raising concurrency from ${value} to ${fallback} for the selected service roles`);
    return fallback;
  }
  return value;
}

if (includesBackend) {
  run(process.execPath, ['scripts/assert-development-env.mjs']);
}

run(process.execPath, ['scripts/development/prepare-dev.mjs', '--scope', prepareScope,
  ...(withoutAi || dockerAiRunning ? ['--without-ai'] : [])]);

if (onlyTarget !== 'web') {
  if (withoutMonitoring) {
    run(pnpm, ['docker:up', 'catalog-postgres', 'kafka', 'kong']);
  } else {
    run(pnpm, ['docker:up']);
  }
}
if (includesBackend) {
  run(process.execPath, ['scripts/assert-development-env.mjs', '--connect']);
}

if (agentProfile && agentProfile.mode !== 'SAFE_OFF' && selectedServices.includes('@lms/ai-service')) {
  const aiDbUrl = process.env.DATABASE_URL_AI || resolveDevelopmentTarget('ai').connectionString;
  if (!aiDbUrl) {
    console.error('[dev:agent] Missing AI database URL for authority verification');
    process.exit(1);
  }
  const client = new pg.Client({ connectionString: aiDbUrl });
  await client.connect();
  try {
    const { rows } = await client.query("SELECT state, background_transport_lane FROM ai_runtime_authorities WHERE id = 'ai'");
    const authority = rows[0];
    if (!authority || authority.state !== 'ACTIVE' || authority.background_transport_lane !== 'KAFKA') {
      console.error(`[dev:agent] AI runtime authority is ${authority?.state ?? 'MISSING'} / ${authority?.background_transport_lane ?? 'NONE'}. Run: pnpm --filter @lms/ai-service run ai:background:activate`);
      if (!agentProfile.operational) process.exit(1);
    }
  } finally {
    await client.end();
  }
}

if (bootstrap) {
  console.log('[dev:services] bootstrap: warmup, migrations, Prisma clients and shared packages');
  run(pnpm, ['warmup:db']);
  run(pnpm, ['prisma:migrate:deploy:core']);
  run(pnpm, ['prisma:migrate:deploy:ai']);
  run(pnpm, ['prisma:generate:core']);
  run(pnpm, ['prisma:generate:ai']);
  run(pnpm, ['build:shared']);
} else {
  console.log('[dev:services] daily mode: skipped warmup, migrations, Prisma generate and shared build; use pnpm dev:bootstrap after schema or dependency changes');
}

// Enable OpenTelemetry and technical monitoring by default across the unified stack.
serviceEnv.NODE_ENV = 'development';
serviceEnv.OTEL_SDK_DISABLED = withoutMonitoring ? 'true' : (process.env.OTEL_SDK_DISABLED || 'false');
serviceEnv.OTEL_EXPORTER_OTLP_ENDPOINT = process.env.OTEL_EXPORTER_OTLP_ENDPOINT || 'http://127.0.0.1:4318';
serviceEnv.OTEL_TRACES_SAMPLER_ARG = process.env.OTEL_TRACES_SAMPLER_ARG || '1';
if (serviceEnv.OTEL_SDK_DISABLED !== 'true') {
  const telemetryFilePath = path.join(root, 'packages/logger/dist/telemetry.js');
  if (fs.existsSync(telemetryFilePath)) {
    const preload = `--import=${pathToFileURL(telemetryFilePath).href}`;
    const cleanedOptions = stripTelemetryImport(serviceEnv.NODE_OPTIONS);
    serviceEnv.NODE_OPTIONS = [cleanedOptions, preload].filter(Boolean).join(' ');
  } else {
    console.warn('[dev:services] OpenTelemetry preload missing (packages/logger/dist/telemetry.js); run pnpm dev:bootstrap to build shared packages.');
  }
}

const children = new Set();
let stopping = false;
let exitCode = 0;
let authSupervisor;
let stopPromise;

const stop = (signal) => {
  if (stopPromise) return stopPromise;
  stopping = true;
  stopPromise = (async () => {
    const realChildren = [...children].filter((child) => Array.isArray(child.stdio) && child.exitCode === null);
    for (const child of children) if (!child.killed) child.kill(signal);
    if (authSupervisor) {
      try {
        await authSupervisor.stop(signal);
      } catch {
        exitCode = 1;
        console.error('[dev:services] SERVICE_STOP_INCOMPLETE', {
          service: '@lms/auth-service',
          role: 'api',
          reasonCode: 'AUTH_SUPERVISOR_STOP_FAILED',
        });
      }
    }
    if (realChildren.length > 0) {
      await Promise.race([
        Promise.all(realChildren.map((child) => (child.exitCode !== null
          ? Promise.resolve()
          : new Promise((resolve) => child.once('exit', resolve))))),
        new Promise((resolve) => {
          const timer = setTimeout(resolve, 4_000);
          timer.unref?.();
        }),
      ]);
    }
  })();
  return stopPromise;
};

let nextAiRole = 0;
for (const filter of selectedServices.slice(0, concurrency())) {
  const packageOwner = filter.replace(/^@lms\//, '').replace(/-service$/, '');
  const owner = packageOwner === 'catalog' ? 'course' : packageOwner;
  const currentAiRole = owner === 'ai' ? aiRoles[nextAiRole++] : undefined;
  const childEnv = owner === 'web-client'
    ? webRuntimeEnvironment(serviceEnv)
    : ownerCommandEnvironment(owner, {
        ...serviceEnv,
        OTEL_SERVICE_NAME: filter.replace(/^@lms\//, ''),
        NEXEDU_PROCESS_ROLE: currentAiRole ?? 'api',
        ...(currentAiRole ? { AI_PROCESS_ROLE: currentAiRole, ...(currentAiRole === 'combined' ? { NODE_ENV: 'development' } : {}) } : {}),
      });

  if (owner === 'ai' && currentAiRole === 'dispatcher') {
    for (const key of Object.keys(childEnv)) if (/^GEMINI_API_KEY(?:_[1-9][0-9]*)?$/u.test(key)) delete childEnv[key];
    delete childEnv.NEXEDU_GEMINI_PROJECTS_JSON;
    delete childEnv.GROQ_API_KEY;
    delete childEnv.VIBI_API_KEY;
    delete childEnv.DEEPSEEK_API_KEY;
    childEnv.AI_PROVIDER_DISPATCH_ENABLED = 'false';
  }

  const serviceDirName = filter.replace(/^@lms\//, '');
  if (owner === 'auth') {
    const authDirectory = path.join(root, 'services', serviceDirName);
    const runtime = createAuthProcessRuntime({
      root,
      command: useBuilt ? process.execPath : pnpm,
      args: useBuilt ? [path.join(authDirectory, 'dist', 'main.js')] : ['--filter', filter, 'dev'],
      cwd: useBuilt ? authDirectory : root,
      env: childEnv,
      port: 3001,
    });
    authSupervisor = createAuthDevelopmentSupervisor({
      ...runtime,
      onEvent: (event, metadata) => {
        logAuthSupervisorEvent(event, metadata);
        if (['SERVICE_RECOVERY_BLOCKED', 'SERVICE_RECOVERY_EXHAUSTED', 'SERVICE_STOP_INCOMPLETE'].includes(event)) exitCode = 1;
      },
    });
    void authSupervisor.start();
    continue;
  }

  const child = useBuilt && filter !== 'web-client'
    ? spawn(process.execPath, [path.join(root, 'services', serviceDirName, 'dist/main.js')], {
        cwd: path.join(root, 'services', serviceDirName),
        stdio: 'inherit',
        env: childEnv,
      })
    : spawn(pnpm, ['--filter', filter, 'dev'], {
        cwd: root,
        stdio: 'inherit',
        env: childEnv,
        shell: process.platform === 'win32',
      });
  children.add(child);
  child.on('error', () => {
    if (!child.pid) children.delete(child);
    if (stopping) return;
    console.error('[dev:services] SERVICE_START_FAILED', { service: filter, role: currentAiRole ?? 'api' });
    exitCode = 1;
  });
  child.on('exit', (code, signal) => {
    children.delete(child);
    if (stopping) return;
    exitCode = 1;
    console.error('[dev:services] SERVICE_EXITED', {
      service: filter,
      role: currentAiRole ?? 'api',
      code,
      signal,
      remainingServices: children.size,
    });
    console.error('[dev:services] Other services remain running; restart the stopped service separately.');
  });
}

process.once('SIGINT', async () => { await stop('SIGINT'); });
process.once('SIGTERM', async () => { await stop('SIGTERM'); });
process.on('exit', () => { process.exitCode = exitCode; });
