import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { PrismaClient as AuthPrisma } from '../services/auth-service/src/generated/prisma/index.js';
import { PrismaClient as CoursePrisma } from '../services/catalog-service/src/generated/prisma/index.js';
import { PrismaClient as LearningPrisma } from '../services/learning-service/src/generated/prisma/index.js';
import { PrismaClient as PaymentPrisma } from '../services/payment-service/src/generated/prisma/index.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const PHASE72_MIGRATION = '20260904120000_phase7_2_';

function readEnvFile(service: string, key: string): string | undefined {
  const serviceDirectory = service === 'course' ? 'catalog-service' : `${service}-service`;
  const filePath = path.join(ROOT, 'services', serviceDirectory, '.env');
  if (!fs.existsSync(filePath)) return undefined;
  for (const line of fs.readFileSync(filePath, 'utf8').split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    const [candidate, ...rest] = trimmed.split('=');
    if (candidate === key) return rest.join('=').trim().replace(/^['"]|['"]$/g, '');
  }
  return undefined;
}

function databaseUrl(service: string): string {
  const url = readEnvFile(service, 'DIRECT_URL') || readEnvFile(service, 'DATABASE_URL');
  if (!url) throw new Error(`Missing configured database target for ${service}`);
  return url;
}

function localMigrations(service: string): string[] {
  const serviceDirectory = service === 'course' ? 'catalog-service' : `${service}-service`;
  return fs.readdirSync(path.join(ROOT, 'services', serviceDirectory, 'prisma', 'migrations'), { withFileTypes: true })
    .filter((entry) => entry.isDirectory())
    .map((entry) => entry.name)
    .sort();
}

async function migrationEvidence(client: any, service: string) {
  const rows = await client.$queryRawUnsafe<Array<{ migration_name: string; finished_at: Date | null; rolled_back_at: Date | null }>>(
    'SELECT migration_name, finished_at, rolled_back_at FROM "_prisma_migrations" ORDER BY started_at ASC',
  );
  const local = localMigrations(service);
  const applied = new Set(rows.filter((row) => row.finished_at && !row.rolled_back_at).map((row) => row.migration_name));
  const failed = rows.filter((row) => !row.finished_at && !row.rolled_back_at).map((row) => row.migration_name);
  const pendingLocal = local.filter((migration) => !applied.has(migration));
  const legacyDrift = [...applied].filter((migration) => !local.includes(migration));
  const phase72Migrations = local.filter((migration) => migration.startsWith(PHASE72_MIGRATION));
  return {
    localMigrationCount: local.length,
    pendingLocal,
    failed,
    legacyDrift,
    phase72Status: phase72Migrations.length === 0 ? 'NOT_APPLICABLE' : phase72Migrations.every((migration) => applied.has(migration)) ? 'APPLIED' : 'PENDING',
  };
}

async function tableEvidence(client: any, tables: string[]) {
  const present: string[] = [];
  const missing: string[] = [];
  for (const table of tables) {
    const rows = await client.$queryRawUnsafe<Array<{ name: string | null }>>('SELECT to_regclass($1)::text AS name', `public.${table}`);
    if (rows[0]?.name) present.push(table);
    else missing.push(table);
  }
  return { present, missing };
}

async function countWhere(client: any, table: string, column: string, value: string): Promise<number> {
  const rows = await client.$queryRawUnsafe<Array<{ count: number }>>(`SELECT COUNT(*)::int AS count FROM "${table}" WHERE "${column}" = $1`, value);
  return Number(rows[0]?.count || 0);
}

async function main() {
  const clients = {
    auth: new AuthPrisma({ datasources: { db: { url: databaseUrl('auth') } } }),
    course: new CoursePrisma({ datasources: { db: { url: databaseUrl('course') } } }),
    learning: new LearningPrisma({ datasources: { db: { url: databaseUrl('learning') } } }),
    payment: new PaymentPrisma({ datasources: { db: { url: databaseUrl('payment') } } }),
  } as const;
  try {
    const migrations = await Promise.all(Object.entries(clients).map(async ([service, client]) => [service, await migrationEvidence(client, service)] as const));
    const migrationMap = Object.fromEntries(migrations);
    const tables = {
      auth: await tableEvidence(clients.auth, ['users']),
      course: await tableEvidence(clients.course, ['skill_frameworks', 'skill_framework_versions', 'skill_definitions', 'skill_level_descriptors', 'skill_associations', 'course_skill_version_mappings', 'learning_path_versions', 'learning_path_version_items']),
      learning: await tableEvidence(clients.learning, ['goal_plans', 'skill_gap_projections', 'learner_path_snapshots', 'practical_tasks', 'practical_submissions', 'practical_reviews', 'mastery_evidence', 'spaced_review_items', 'spaced_review_attempts', 'mastery_projections', 'recommendation_snapshots']),
      payment: await tableEvidence(clients.payment, ['orders']),
    };
    const seed = {
      authUsers: await countWhere(clients.auth, 'users', 'email', 'phase7-student-free@example.test'),
      framework: await countWhere(clients.course, 'skill_frameworks', 'key', 'phase7-pilot-competency-framework'),
      frameworkVersion: await countWhere(clients.course, 'skill_framework_versions', 'id', 'phase7-pilot-skill-framework-v1'),
      pathVersion: await countWhere(clients.course, 'learning_path_versions', 'id', 'phase7-pilot-foundation-path-v1'),
      practicalTask: await countWhere(clients.learning, 'practical_tasks', 'id', 'phase7-pilot-practical-task'),
      retrievalItem: await countWhere(clients.learning, 'spaced_review_items', 'id', 'phase7-pilot-retrieval-item'),
    };
    const allMigrationsClean = Object.values(migrationMap).every((item: any) => item.pendingLocal.length === 0 && item.failed.length === 0);
    const allTablesPresent = Object.values(tables).every((item) => item.missing.length === 0);
    const seedPresent = Object.values(seed).every((count) => count > 0);
    console.log(JSON.stringify({
      verifiedAt: new Date().toISOString(),
      target: 'configured service database targets (credentials and hosts redacted)',
      migrations: migrationMap,
      tables,
      seed,
      overall: { allMigrationsClean, allTablesPresent, seedPresent, ready: allMigrationsClean && allTablesPresent && seedPresent },
    }, null, 2));
    if (!allMigrationsClean || !allTablesPresent || !seedPresent) process.exitCode = 1;
  } finally {
    await Promise.all(Object.values(clients).map((client) => client.$disconnect()));
  }
}

main().catch((error) => {
  process.stderr.write(`${error instanceof Error ? error.message : String(error)}\n`);
  process.exitCode = 1;
});
