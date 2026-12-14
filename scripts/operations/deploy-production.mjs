import fs from 'node:fs';
import path from 'node:path';
import { parseArgs } from 'node:util';
import { spawnSync } from 'node:child_process';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { applyEnvFileContents } from '../../packages/env-validator/src/load-env.ts';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const business = ['catalog-postgres', 'redis-auth', 'redis-cache', 'kafka', 'kong', 'auth-service', 'catalog-service', 'course-enrollment-worker',
  'course-transcription-worker', 'payment-service', 'platform-service', 'learning-service', 'ai-service',
  'ai-dispatcher', 'ai-worker', 'web-client'];
const monitoring = ['otel-collector', 'prometheus', 'jaeger', 'grafana'];

function options(args) {
  return parseArgs({ args, options: {
    prepare: { type: 'boolean' }, start: { type: 'boolean' }, monitoring: { type: 'string' },
    'env-file': { type: 'string', default: '.env.production' },
  } }).values;
}

export function createDeploymentPlan(args, currentEnv) {
  const values = options(args);
  if (values.prepare && values.start) throw new Error('Choose --prepare or --start');
  const mode = values.monitoring ?? currentEnv.MONITORING_MODE ?? 'full';
  if (!['off', 'full'].includes(mode)) throw new Error('Monitoring must be off or full');
  if (values.start && currentEnv.P3_CUTOVER_APPROVED !== 'true') {
    throw new Error('Starting writers requires P3_CUTOVER_APPROVED=true after PO cutover confirmation');
  }
  for (const owner of ['AUTH', 'CATALOG', 'LEARNING', 'PAYMENT', 'PLATFORM', 'AI', 'WEB']) {
    if (!/^ghcr\.io\/[a-z0-9._/-]+@sha256:[a-f0-9]{64}$/.test(currentEnv[`${owner}_IMAGE`] ?? '')) {
      throw new Error(`${owner}_IMAGE must identify an immutable GHCR digest`);
    }
  }
  const env = { ...currentEnv, NODE_ENV: 'production', MONITORING_MODE: mode, OTEL_SDK_DISABLED: mode === 'off' ? 'true' : 'false' };
  const compose = ['docker', 'compose', '-p', 'nexedu', '--env-file', values['env-file'],
    '-f', 'docker-compose.yml', '-f', 'docker-compose.production.yml'];
  function serviceCommands(base, services, upOptions = []) {
    const steps = [[...base, 'config', '--quiet'], [...base, 'pull', ...services]];
    if (values.start) steps.push([...base, 'up', '-d', '--no-build', '--wait', ...upOptions, ...services]);
    return steps;
  }
  const commands = [
    [process.execPath, 'scripts/operations/render-kong-config.mjs', 'production'],
    ...serviceCommands(compose, business),
  ];
  const monitoringCommands = mode === 'full'
    ? serviceCommands([...compose, '--profile', 'monitoring'], monitoring, ['--no-deps'])
    : [];
  return { env, commands, monitoringCommands };
}

export function executeDeploymentPlan(plan, run) {
  function checked(command, args, capture = false) {
    const result = run(command, args, { cwd: root, env: plan.env,
      ...(capture ? { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] } : { stdio: 'inherit' }) });
    if (result.error || result.status !== 0) throw new Error('Production preparation/deployment step failed; no later steps ran');
    return result.stdout || '';
  }
  for (const [command, ...args] of plan.commands) {
    if (args.includes('up') && plan.env.MONITORING_MODE !== 'full') {
      // Stop by exact Compose ownership labels without loading an inactive Grafana env file.
      const ids = new Set();
      for (const service of monitoring) {
        const output = checked('docker', ['ps', '-q', '--filter', 'label=com.docker.compose.project=nexedu',
          '--filter', `label=com.docker.compose.service=${service}`], true);
        for (const id of output.trim().split(/\s+/)) {
          if (id) {
            if (!/^[a-f0-9]{6,64}$/.test(id)) throw new Error('Unexpected container identifier');
            ids.add(id);
          }
        }
      }
      if (ids.size) checked('docker', ['stop', ...ids]);
    }
    checked(command, args);
  }

  if (!plan.monitoringCommands.length) return;
  try {
    const grafanaEnv = {};
    const file = plan.env.OBSERVABILITY_ENV_FILE || 'observability/.env.production';
    applyEnvFileContents(fs.readFileSync(path.resolve(root, file), 'utf8'), grafanaEnv);
    if (!grafanaEnv.GF_SECURITY_ADMIN_USER?.trim() || !grafanaEnv.GF_SECURITY_ADMIN_PASSWORD?.trim()) {
      throw new Error('Missing Grafana credentials');
    }
    for (const [command, ...args] of plan.monitoringCommands) checked(command, args);
  } catch {
    console.warn('Monitoring deployment incomplete. Check the Grafana environment and monitoring containers. Business deployment completed independently.');
  }
}

if (process.argv[1] && pathToFileURL(path.resolve(process.argv[1])).href === import.meta.url) {
  try {
    const args = process.argv.slice(2);
    const values = options(args);
    const env = { ...process.env };
    applyEnvFileContents(fs.readFileSync(path.resolve(root, values['env-file']), 'utf8'), env);
    const plan = createDeploymentPlan(args, env);
    executeDeploymentPlan(plan, spawnSync);
    console.log(values.start ? 'Production start completed; verify scoped readiness and data readback.' : 'Production preparation completed; no writers or migrations were started.');
  } catch (error) {
    console.error(error.code === 'ENOENT' ? 'Required production runtime file or executable is missing.' : error.message);
    process.exitCode = 1;
  }
}
