import { execFileSync } from 'node:child_process';
import { createHash, randomBytes, randomUUID } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const repoRoot = path.resolve(fileURLToPath(new URL('.', import.meta.url)), '..', '..');
const runId = `p5-migration-${randomUUID().slice(0, 8)}`;
const labelKey = 'io.nexedu.phase5-run';
const password = randomBytes(18).toString('hex');
const user = 'phase5';
const image = 'postgres:16-alpine';
const services = [
  ['payment', '@lms/payment-service'],
  ['learning', '@lms/learning-service'],
  ['course', '@lms/course-service'],
  ['ops_evidence', '@lms/ops-evidence-service'],
];

function run(command, args, options = {}) {
  return execFileSync(command, args, {
    cwd: repoRoot, encoding: 'utf8', stdio: ['pipe', 'pipe', 'pipe'],
    ...(process.platform === 'win32' && command.endsWith('.cmd') ? { shell: true } : {}),
    ...options,
  }).trim();
}

function docker(args, options = {}) {
  return run(process.platform === 'win32' ? 'docker.exe' : 'docker', args, options);
}

function sql(container, statement, database = 'postgres') {
  return docker(['exec', container, 'psql', '-U', user, '-d', database, '-At', '-c', statement]);
}

function waitForPostgres(container) {
  for (let attempt = 0; attempt < 30; attempt += 1) {
    try {
      docker(['exec', container, 'pg_isready', '-U', user, '-d', 'postgres']);
      return;
    } catch {
      Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 1000);
    }
  }
  throw new Error('PostgreSQL disposable container did not become ready');
}

function hostPort(container) {
  const ports = JSON.parse(docker(['inspect', '--format', '{{json .NetworkSettings.Ports}}', container]));
  const binding = ports['5432/tcp']?.[0];
  if (!binding || binding.HostIp !== '127.0.0.1') throw new Error('Disposable PostgreSQL port is not loopback-bound');
  return binding.HostPort;
}

function assertOwnedContainer(container) {
  const label = docker(['inspect', '--format', `{{index .Config.Labels "${labelKey}"}}`, container]);
  if (label !== runId) throw new Error('Disposable PostgreSQL container label does not match this run');
}

function migrationEnv(port, database) {
  const url = `postgresql://${user}:${password}@127.0.0.1:${port}/${database}?schema=public`;
  if (!url.includes('127.0.0.1')) throw new Error('Refusing non-local migration target');
  const shadowUrl = `postgresql://${user}:${password}@127.0.0.1:${port}/phase5_shadow?schema=public`;
  return { ...process.env, DATABASE_URL: url, DIRECT_URL: url, SHADOW_DATABASE_URL: shadowUrl };
}

function reportChecksum(value) {
  const canonicalize = (input) => Array.isArray(input)
    ? input.map(canonicalize)
    : input && typeof input === 'object'
      ? Object.keys(input).sort().reduce((result, key) => ({ ...result, [key]: canonicalize(input[key]) }), {})
      : input;
  return createHash('sha256').update(JSON.stringify(canonicalize(value))).digest('hex');
}

const report = { runId, image, databases: {}, cleanup: { verifiedLabel: false, removed: false } };
let container;
try {
  container = docker(['run', '-d', '--rm', '--name', runId, '--label', `${labelKey}=${runId}`, '-e', `POSTGRES_USER=${user}`, '-e', `POSTGRES_PASSWORD=${password}`, '-e', 'POSTGRES_DB=postgres', '-p', '127.0.0.1::5432', image]);
  assertOwnedContainer(runId);
  waitForPostgres(runId);
  const port = hostPort(runId);
  report.port = port;
  sql(runId, 'CREATE DATABASE "phase5_shadow"');
  for (const [database, workspace] of services) {
    assertOwnedContainer(runId);
    sql(runId, `CREATE DATABASE "${database}"`);
    const env = migrationEnv(port, database);
    const serviceDir = path.join(repoRoot, 'services', database === 'ops_evidence' ? 'ops-evidence-service' : `${database}-service`);
    if (!existsSync(path.join(serviceDir, 'prisma', 'schema.prisma'))) throw new Error(`Missing Prisma schema for ${workspace}`);
    run(process.platform === 'win32' ? 'pnpm.cmd' : 'pnpm', ['prisma:migrate:deploy'], { cwd: serviceDir, env });
    run(process.platform === 'win32' ? 'pnpm.cmd' : 'pnpm', ['prisma:migrate:status'], { cwd: serviceDir, env });
    run(process.platform === 'win32' ? 'pnpm.cmd' : 'pnpm', ['exec', 'prisma', 'validate'], { cwd: serviceDir, env });
    run(process.platform === 'win32' ? 'pnpm.cmd' : 'pnpm', ['prisma:generate'], { cwd: serviceDir, env });
    run(process.platform === 'win32' ? 'pnpm.cmd' : 'pnpm', [
      'exec', 'prisma', 'migrate', 'diff', '--from-migrations', 'prisma/migrations', '--to-url', env.DATABASE_URL,
      '--shadow-database-url', env.SHADOW_DATABASE_URL, '--exit-code',
    ], { cwd: serviceDir, env });
    const tableCheck = database === 'learning'
      ? sql(runId, "SELECT to_regclass('public.failed_events') IS NOT NULL", database)
      : sql(runId, "SELECT COUNT(*) > 0 FROM information_schema.tables WHERE table_schema = 'public'", database);
    let predecessorCheck;
    if (database === 'learning') {
      const history = sql(runId, "SELECT migration_name FROM \"_prisma_migrations\" WHERE finished_at IS NOT NULL ORDER BY started_at ASC, migration_name ASC", database).split(/\r?\n/).filter(Boolean);
      const predecessor = '20260418000000_learning_legacy_baseline';
      const outbox = '20260513090000_add_outbox_events';
      const baselineSql = readFileSync(path.join(serviceDir, 'prisma', 'migrations', predecessor, 'migration.sql'), 'utf8');
      predecessorCheck = history.indexOf(predecessor) >= 0
        && history.indexOf(outbox) > history.indexOf(predecessor)
        && /CREATE TABLE IF NOT EXISTS "failed_events"/i.test(baselineSql)
        && tableCheck === 't';
      if (!predecessorCheck) throw new Error('Learning failed_events predecessor/order check failed');
    }
    report.databases[database] = { workspace, migration: 'PASS', schemaParity: 'migration-history-diff+prisma-validate+generate', requiredTableCheck: tableCheck === 't', ...(predecessorCheck === undefined ? {} : { predecessorCheck }) };
    if (tableCheck !== 't') throw new Error(`Required migrated tables missing for ${database}`);
  }
  report.status = 'PASS';
} catch (error) {
  report.status = 'FAIL';
  const rawError = error instanceof Error
    ? `${error.message}${error.stderr ? `\n${error.stderr.toString()}` : ''}`
    : String(error);
  report.error = rawError.replaceAll(password, '[REDACTED]');
  process.exitCode = 1;
} finally {
  if (container) {
    try { assertOwnedContainer(runId); report.cleanup.verifiedLabel = true; } catch { report.cleanup.verifiedLabel = false; }
    if (!report.cleanup.verifiedLabel) throw new Error('Refusing cleanup: container label does not match this run');
    try { docker(['rm', '-f', runId]); report.cleanup.removed = true; } catch { /* --rm may have removed it already */ }
    if (!report.cleanup.removed) process.exitCode = 1;
  }
  if (JSON.stringify(report).includes(password)) throw new Error('Migration report unexpectedly contains the disposable database credential');
  report.reportChecksum = reportChecksum(report);
  console.log(JSON.stringify(report, null, 2));
}
