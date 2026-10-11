#!/usr/bin/env node

import pg from 'pg';
import { resolveDevelopmentTargets, verifyDevelopmentTargets } from '../lib/development-targets.mjs';

const { Client } = pg;
const configs = resolveDevelopmentTargets();

async function resetDatabase({ service, connectionString }) {
  const client = new Client({ connectionString, connectionTimeoutMillis: 30_000 });
  await client.connect();
  try {
    await client.query('BEGIN READ ONLY');
    const { rows: identityRows } = await client.query('SELECT current_database() AS database, current_schema() AS schema');
    await client.query('ROLLBACK');
    if (identityRows[0]?.database !== 'neondb' || identityRows[0]?.schema !== 'public') {
      throw new Error(`Refusing development reset: ${service}-service connected to an unexpected database identity.`);
    }

    await client.query('BEGIN');
    const { rows } = await client.query(`
      SELECT tablename
      FROM pg_catalog.pg_tables
      WHERE schemaname = 'public' AND tablename <> '_prisma_migrations'
      ORDER BY tablename
    `);
    if (rows.length === 0) {
      await client.query('COMMIT');
      console.log(`[dev:reset] ${service}: no application tables`);
      return;
    }
    const tables = rows.map(({ tablename }) => `"public"."${tablename.replaceAll('"', '""')}"`).join(', ');
    await client.query(`TRUNCATE TABLE ${tables} RESTART IDENTITY CASCADE`);
    await client.query('COMMIT');
    console.log(`[dev:reset] ${service}: cleared ${rows.length} application tables`);
  } catch (error) {
    try { await client.query('ROLLBACK'); } catch { /* Keep the original reset failure. */ }
    throw error;
  } finally {
    await client.end();
  }
}

await verifyDevelopmentTargets(configs);
console.warn('[dev:reset] Clearing verified development targets: six owner databases, public schema, all tables except migration history.');
for (const config of configs) await resetDatabase(config);
console.log('[dev:reset] development databases are empty; run pnpm dev:seed next.');
