import { Client } from 'pg';
import fs from 'node:fs';
import path from 'node:path';

function parseEnv(envPath) {
  const content = fs.readFileSync(envPath, 'utf8');
  const match = content.match(/DIRECT_URL="?([^"\r\n]+)"?/) || content.match(/DATABASE_URL="?([^"\r\n]+)"?/);
  return match ? match[1] : null;
}

async function cleanMigration(serviceName, migrationName) {
  const envPath = path.join('services', serviceName, '.env');
  const connStr = parseEnv(envPath);
  if (!connStr) {
    console.error(`Cannot find DB URL for ${serviceName}`);
    return;
  }

  const client = new Client({ connectionString: connStr });
  try {
    await client.connect();
    const res = await client.query('DELETE FROM "_prisma_migrations" WHERE "migration_name" = $1', [migrationName]);
    console.log(`[${serviceName}] Deleted migration "${migrationName}": ${res.rowCount} row(s)`);
  } catch (err) {
    console.error(`[${serviceName}] Error:`, err.message);
  } finally {
    await client.end().catch(() => {});
  }
}

async function main() {
  await cleanMigration('payment-service', '20260531100000_outbox_observability_metadata');
  await cleanMigration('learning-service', '20260531100000_outbox_observability_metadata');
}

main();
