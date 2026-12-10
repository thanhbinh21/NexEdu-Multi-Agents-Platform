#!/usr/bin/env node
import path from 'node:path';
import fs from 'node:fs';
import os from 'node:os';
import { spawn } from 'node:child_process';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { verifyStandaloneSchemaRelease } from './package-schema-release.mjs';

const OWNERS = ['ai', 'auth', 'catalog', 'learning', 'payment', 'platform'];

function parseTarget(value) {
  const match = /^([^/:?#]+):(\d{1,5})\/([^/?#]+)$/.exec(value ?? '');
  if (!match || Number(match[2]) < 1 || Number(match[2]) > 65535) throw new Error('Expected target must be host:port/database.');
  return `${match[1].toLowerCase()}:${Number(match[2])}/${decodeURIComponent(match[3])}`;
}

function migrationUrlEnv(owner) {
  return owner === 'ai' ? 'DIRECT_URL_AI' : 'DIRECT_URL';
}

function getMigrationTarget(owner, env) {
  const { url } = parseDatabaseUrl(owner, env, migrationUrlEnv(owner));
  const port = url.port || (url.protocol === 'postgresql:' || url.protocol === 'postgres:' ? '5432' : '');
  if (!['postgres:', 'postgresql:'].includes(url.protocol) || !port || !url.hostname || !url.pathname.slice(1)) {
    throw new Error('Missing or invalid direct migration target.');
  }
  return `${url.hostname.toLowerCase()}:${Number(port)}/${decodeURIComponent(url.pathname.slice(1))}`;
}

function parseDatabaseUrl(owner, env, key) {
  let url;
  try { url = new URL(env[key]); } catch { throw new Error(`Missing or invalid ${key} for ${owner}.`); }
  const database = decodeURIComponent(url.pathname.slice(1));
  const username = decodeURIComponent(url.username);
  const password = decodeURIComponent(url.password);
  if (!['postgres:', 'postgresql:'].includes(url.protocol) || !url.hostname || !database || !username || !password) {
    throw new Error(`Missing or invalid ${key} for ${owner}.`);
  }
  return { url, database, username, password };
}

function enforceMigrationTls(connection) {
  const modes = connection.url.searchParams.getAll('sslmode');
  if (modes.length > 1) throw new Error('Production schema migration requires one TLS mode.');
  const mode = (modes[0] || 'require').toLowerCase();
  if (!['require', 'verify-ca', 'verify-full'].includes(mode)) throw new Error('Production schema migration requires TLS.');
  connection.url.searchParams.set('sslmode', mode);
  return connection.url.toString();
}

async function runPrisma(args, env) {
  const command = process.platform === 'win32' ? 'pnpm.cmd' : 'pnpm';
  return new Promise((resolve, reject) => {
    const child = spawn(command, ['exec', 'prisma', 'migrate', 'deploy', ...args], { stdio: 'inherit', env });
    child.once('error', reject);
    child.once('close', code => resolve(code ?? 1));
  });
}

function escapePassfile(value) {
  if (/[\r\n]/.test(value)) throw new Error('Database credential contains an unsupported line break.');
  return value.replaceAll('\\', '\\\\').replaceAll(':', '\\:');
}

function processEnvironment(source, allowlist) {
  return Object.fromEntries(allowlist.filter(key => source[key] !== undefined).map(key => [key, source[key]]));
}

async function runRuntimeAcl({ owner, expectedDatabase, runtimeRole, migrationRole, migrationConnection, recipe }, env, spawnProcess = spawn) {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'nexedu-pgpass-'));
  const passfile = path.join(directory, '.pgpass');
  try {
    fs.writeFileSync(passfile, `${[
      migrationConnection.url.hostname,
      migrationConnection.url.port || '5432',
      expectedDatabase,
      migrationConnection.username,
      migrationConnection.password,
    ].map(escapePassfile).join(':')}\n`, { flag: 'wx', mode: 0o600 });
    fs.chmodSync(passfile, 0o600);
    const port = migrationConnection.url.port || '5432';
    const sslmode = migrationConnection.url.searchParams.get('sslmode') || 'require';
    if (!['require', 'verify-ca', 'verify-full'].includes(sslmode)) throw new Error('Production schema migration requires TLS.');
    const args = [
      '--no-psqlrc', '--set', 'ON_ERROR_STOP=1', '--host', migrationConnection.url.hostname,
      '--port', port, '--username', migrationConnection.username, '--dbname', expectedDatabase,
      '--set', `owner=${owner}`, '--set', `expected_database=${expectedDatabase}`,
      '--set', `runtime_role=${runtimeRole}`, '--set', `migration_role=${migrationRole}`,
      '--file', recipe,
    ];
    const command = process.platform === 'win32' ? 'psql.exe' : 'psql';
    const psqlEnv = {
      ...processEnvironment(env, ['PATH', 'HOME', 'USERPROFILE', 'SystemRoot', 'TMPDIR', 'TEMP', 'TMP', 'LANG', 'LC_ALL',
        'PGSSLROOTCERT', 'PGSSLCRL', 'PGSSLCRLDIR', 'PGSSLCERT', 'PGSSLKEY']),
      PGPASSFILE: passfile,
      PGSSLMODE: sslmode,
    };
    return await new Promise((resolve, reject) => {
      const child = spawnProcess(command, args, {
        stdio: 'inherit',
        env: psqlEnv,
      });
      child.once('error', reject);
      child.once('close', code => resolve(code ?? 1));
    });
  } finally {
    fs.rmSync(directory, { recursive: true, force: true });
  }
}

async function executeProductionMigration({ release, owner, expectedTarget, apply }, {
  env = process.env, run = runPrisma, runPrisma: runPrismaStep = run, runPsql = runRuntimeAcl, spawnProcess = spawn,
} = {}) {
  if (!release || !OWNERS.includes(owner) || !expectedTarget) throw new Error('Usage: migrate-production --release <artifact> --owner <owner> --expected-target <host:port/database> --apply.');
  if (!apply || env.NEXEDU_P3_MIGRATION_AUTHORIZED !== 'true' || env.NODE_ENV !== 'production') {
    throw new Error('Production migration requires --apply, NODE_ENV=production, and explicit P3 authorization.');
  }
  const expected = parseTarget(expectedTarget);
  const migrationConnection = parseDatabaseUrl(owner, env, migrationUrlEnv(owner));
  if (getMigrationTarget(owner, env) !== expected) throw new Error('Configured database does not match the expected target.');
  const directUrl = enforceMigrationTls(migrationConnection);
  const runtimeConnection = parseDatabaseUrl(owner, env, owner === 'ai' ? 'DATABASE_URL_AI' : 'DATABASE_URL');
  if (migrationConnection.username === runtimeConnection.username) throw new Error('Runtime and migration database roles must be distinct.');
  if (migrationConnection.database !== runtimeConnection.database) throw new Error('Runtime and migration URLs must identify the same database.');
  const artifact = verifyStandaloneSchemaRelease(release);
  const schema = path.join(artifact.directory, `${owner}-service`, 'prisma', 'schema.prisma');
  const recipe = path.join(artifact.directory, 'runtime-role-grants.sql');
  const processEnv = processEnvironment(env, ['PATH', 'HOME', 'USERPROFILE', 'SystemRoot', 'TMPDIR', 'TEMP', 'TMP', 'LANG', 'LC_ALL',
    'NODE_OPTIONS', 'NODE_EXTRA_CA_CERTS', 'COREPACK_HOME', 'COREPACK_ENABLE_PROJECT_SPEC', 'PNPM_HOME']);
  const databaseEnv = owner === 'ai'
    ? { DATABASE_URL_AI: directUrl, DIRECT_URL_AI: directUrl }
    : { DATABASE_URL: directUrl, DIRECT_URL: directUrl };
  process.stdout.write(`[schema-migration] owner=${owner} target=${expected} manifest_sha256=${artifact.sha256}\n`);
  const migrationCode = await runPrismaStep(['--schema', schema], { ...processEnv, NODE_ENV: 'production', ...databaseEnv });
  if (migrationCode !== 0) return migrationCode;
  return runPsql({
    owner, expectedDatabase: migrationConnection.database,
    runtimeRole: runtimeConnection.username, migrationRole: migrationConnection.username,
    migrationConnection, recipe,
  }, env, spawnProcess);
}

export { executeProductionMigration };

const scriptPath = fileURLToPath(import.meta.url);
if (process.argv[1] && pathToFileURL(path.resolve(process.argv[1])).href === pathToFileURL(scriptPath).href) {
  try {
    const args = process.argv.slice(2);
    const values = {};
    for (let i = 0; i < args.length; i += 1) {
      const key = args[i];
      if (key === '--apply') values.apply = true;
      else if (['--release', '--owner', '--expected-target'].includes(key) && args[i + 1]) values[key.slice(2).replace(/-([a-z])/g, (_, letter) => letter.toUpperCase())] = args[++i];
      else throw new Error('Invalid migration arguments.');
    }
    const code = await executeProductionMigration(values);
    process.exitCode = code;
  } catch (error) {
    process.stderr.write(`[schema-migration] ${error.message}\n`);
    process.exitCode = 1;
  }
}
