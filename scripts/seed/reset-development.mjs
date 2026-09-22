#!/usr/bin/env node

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';
import pg from 'pg';

const { Client } = pg;
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const serviceNames = ['auth', 'course', 'learning', 'media', 'notification', 'payment'];

const guard = spawnSync(process.execPath, [path.join(root, 'scripts', 'assert-development-env.mjs')], { cwd: root, stdio: 'inherit', env: process.env });
if (guard.status !== 0) process.exit(guard.status ?? 1);

function parseEnvFile(filePath) {
  if (!fs.existsSync(filePath)) return {};
  return Object.fromEntries(
    fs.readFileSync(filePath, 'utf8')
      .split(/\r?\n/)
      .map((line) => line.trim())
      .filter((line) => line && !line.startsWith('#') && line.includes('='))
      .map((line) => {
        const index = line.indexOf('=');
        return [line.slice(0, index).trim(), line.slice(index + 1).trim().replace(/^['"]|['"]$/g, '')];
      }),
  );
}

function getServiceEnv(service) {
  return parseEnvFile(path.join(root, 'services', `${service}-service`, '.env'));
}

const configs = serviceNames.map((service) => {
  const env = getServiceEnv(service);
  if (env.NODE_ENV !== 'development') {
    throw new Error(`Refusing development reset: ${service}-service/.env must set NODE_ENV=development.`);
  }
  const connectionString = env.DIRECT_URL || env.DATABASE_URL;
  if (!connectionString) throw new Error(`Missing development database URL for ${service}-service.`);
  return { service, connectionString };
});

async function resetDatabase({ service, connectionString }) {
  const client = new Client({ connectionString, connectionTimeoutMillis: 30_000 });
  await client.connect();
  try {
    const { rows } = await client.query(`
      SELECT tablename
      FROM pg_catalog.pg_tables
      WHERE schemaname = 'public' AND tablename <> '_prisma_migrations'
      ORDER BY tablename
    `);
    if (rows.length === 0) {
      console.log(`[dev:reset] ${service}: no application tables`);
      return;
    }
    const tables = rows.map(({ tablename }) => `"public"."${tablename.replaceAll('"', '""')}"`).join(', ');
    await client.query(`TRUNCATE TABLE ${tables} RESTART IDENTITY CASCADE`);
    console.log(`[dev:reset] ${service}: cleared ${rows.length} application tables`);
  } finally {
    await client.end();
  }
}

console.warn('[dev:reset] This clears only databases whose service .env explicitly says NODE_ENV=development.');
for (const config of configs) await resetDatabase(config);
console.log('[dev:reset] development databases are empty; run pnpm dev:seed next.');
