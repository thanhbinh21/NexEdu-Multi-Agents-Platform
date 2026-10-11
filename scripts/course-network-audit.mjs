#!/usr/bin/env node

import fs from 'node:fs';
import pg from 'pg';
import { COURSE_V1_RECOVERY_TARGET, DEVELOPMENT_SERVICES, resolveDevelopmentTarget } from './lib/development-targets.mjs';

const { Client } = pg;
const MAX_ROWS_PER_TABLE = 50_000;
const TABLES = {
  auth: ['_prisma_migrations', 'users', 'oauth_identities', 'support_tickets', 'support_ticket_replies', 'support_case_events', 'instructor_requests', 'creator_credentials', 'creator_credential_decisions'],
  course: ['_prisma_migrations', 'courses', 'chapters', 'lessons', 'course_versions', 'section_versions', 'lesson_versions', 'enrollment_signals', 'course_certificate_templates', 'roadmap_catalog_state'],
  learning: ['_prisma_migrations', 'enrollments', 'lesson_progress', 'lesson_resume_states', 'lesson_completion_evidences', 'assessment_attempts', 'attempt_answers', 'completion_decisions', 'certificates', 'goal_plans', 'learning_journey_events', 'foundation_practice_attempts', 'learner_path_snapshots', 'recommendation_snapshots', 'mastery_evidence', 'objective_assessment_evidence', 'spaced_review_attempts', 'knowledge_learning_paths', 'knowledge_review_attempts', 'roadmap_progress_states', 'roadmap_item_progress', 'roadmap_cursors', 'personal_roadmaps', 'personal_roadmap_commands'],
  media: ['_prisma_migrations', 'media_assets'],
  notification: ['_prisma_migrations', 'notifications'],
  payment: ['_prisma_migrations', 'orders', 'order_events', 'payment_webhook_audits', 'payment_provider_transactions', 'payment_reconciliation_items', 'reconciliation_findings', 'payouts', 'payout_attempts', 'refunds', 'refund_events', 'payout_allocations', 'outbox_events'],
};

function parseEnv(file) {
  if (!fs.existsSync(file)) return {};
  return Object.fromEntries(fs.readFileSync(file, 'utf8').split(/\r?\n/)
    .map(line => line.trim()).filter(line => line && !line.startsWith('#') && line.includes('='))
    .map(line => { const index = line.indexOf('='); const raw = line.slice(index + 1).trim(); return [line.slice(0, index).trim(), raw.replace(/^(['"])(.*)\1$/, '$2')]; }));
}

function quoteIdentifier(value) {
  return `"${value.replaceAll('"', '""')}"`;
}

function safeError(error) {
  return {
    code: typeof error?.code === 'string' ? error.code : null,
    severity: typeof error?.severity === 'string' ? error.severity : null,
    message: String(error?.message || 'Database preflight failed')
      .replace(/postgres(?:ql)?:\/\/[^\s]+/gi, '[redacted connection URL]')
      .replace(/\b[a-zA-Z0-9_-]{24,}\b/g, '[redacted token]'),
  };
}

async function fingerprintOwner(service, connectionString, expected, label = service) {
  const client = new Client({ connectionString, connectionTimeoutMillis: 12_000 });
  const target = { owner: label, projectId: expected.projectId ?? null, branchId: expected.branchId ?? null, endpointId: expected.endpointId, database: expected.database, schema: expected.schema };
  try {
    await client.connect();
    await client.query('BEGIN READ ONLY');
    const identity = (await client.query("SELECT current_database() AS database, current_schema() AS schema, current_setting('transaction_read_only') AS read_only")).rows[0];
    if (identity.database !== expected.database || identity.schema !== expected.schema || identity.read_only !== 'on') throw new Error('Connected read-only target identity differs from the configured development target');
    const requested = TABLES[service];
    const existing = new Set((await client.query(
      'SELECT table_name FROM information_schema.tables WHERE table_schema = current_schema() AND table_type = $1 AND table_name = ANY($2)',
      ['BASE TABLE', requested],
    )).rows.map(row => row.table_name));
    const tables = {};
    for (const table of requested) {
      if (!existing.has(table)) { tables[table] = { status: 'absent' }; continue; }
      const tableId = quoteIdentifier(table);
      const count = Number((await client.query(`SELECT count(*)::bigint AS count FROM ${tableId}`)).rows[0].count);
      if (count > MAX_ROWS_PER_TABLE) { tables[table] = { status: 'over_bound', count, maxRows: MAX_ROWS_PER_TABLE }; continue; }
      const keys = (await client.query(
        `SELECT kcu.column_name FROM information_schema.table_constraints tc JOIN information_schema.key_column_usage kcu ON tc.constraint_name=kcu.constraint_name AND tc.table_schema=kcu.table_schema AND tc.table_name=kcu.table_name WHERE tc.table_schema=current_schema() AND tc.table_name=$1 AND tc.constraint_type='PRIMARY KEY' ORDER BY kcu.ordinal_position`,
        [table],
      )).rows.map(row => row.column_name);
      const order = keys.length ? keys.map(key => `t.${quoteIdentifier(key)}`).join(',') : 'to_jsonb(t)::text';
      const hash = (await client.query(`SELECT md5(coalesce(string_agg(md5(to_jsonb(t)::text), '' ORDER BY ${order}), '')) AS hash FROM ${tableId} t`)).rows[0].hash;
      tables[table] = { count, hash };
    }
    await client.query('ROLLBACK');
    return { label, result: 'PASS', target, identity, tables };
  } catch (error) {
    try { await client.query('ROLLBACK'); } catch { /* preserve the sanitized original error */ }
    return { label, result: 'FAIL', target, error: safeError(error) };
  } finally {
    try { await client.end(); } catch { /* close best-effort without exposing connection data */ }
  }
}

function courseV1Target() {
  const env = parseEnv('.env.course-v1-recovery');
  if (env.NODE_ENV !== 'development') throw new Error('Course V1 recovery file must use NODE_ENV=development');
  const connectionString = env.DIRECT_URL_COURSE || env.DATABASE_URL_COURSE;
  if (!connectionString) throw new Error('Course V1 recovery target is not configured');
  const url = new URL(connectionString);
  const endpoint = url.hostname.split('.')[0];
  const allowed = new Set([COURSE_V1_RECOVERY_TARGET.endpointId, `${COURSE_V1_RECOVERY_TARGET.endpointId}-pooler`]);
  const database = decodeURIComponent(url.pathname.replace(/^\//, ''));
  const schema = url.searchParams.get('schema') || 'public';
  if (!['postgres:', 'postgresql:'].includes(url.protocol) || !allowed.has(endpoint) || database !== COURSE_V1_RECOVERY_TARGET.database || schema !== COURSE_V1_RECOVERY_TARGET.schema) {
    throw new Error('Refusing Course V1 recovery query: target does not match the pinned legacy recovery endpoint/database/schema');
  }
  return { connectionString, expected: { ...COURSE_V1_RECOVERY_TARGET, endpointType: endpoint.endsWith('-pooler') ? 'pooler' : 'direct' } };
}

const args = process.argv.slice(2);
const ownerIndex = args.indexOf('--owner');
const selectedOwner = ownerIndex >= 0 ? args[ownerIndex + 1] : null;
if (ownerIndex >= 0 && (!selectedOwner || !DEVELOPMENT_SERVICES.includes(selectedOwner))) {
  process.stderr.write(`Usage: node scripts/course-network-audit.mjs [--owner ${DEVELOPMENT_SERVICES.join('|')}] [--include-course-v1-recovery]\n`);
  process.exit(2);
}

const owners = selectedOwner ? [selectedOwner] : DEVELOPMENT_SERVICES;
const results = [];
for (const owner of owners) {
  try {
    const target = resolveDevelopmentTarget(owner);
    results.push(await fingerprintOwner(owner, target.connectionString, target));
  } catch (error) {
    results.push({ label: owner, result: 'FAIL', error: safeError(error) });
  }
}
if (args.includes('--include-course-v1-recovery')) {
  try {
    const recovery = courseV1Target();
    results.push(await fingerprintOwner('course', recovery.connectionString, recovery.expected, 'course-v1-recovery'));
  } catch (error) {
    results.push({ label: 'course-v1-recovery', result: 'FAIL', error: safeError(error) });
  }
}

process.stdout.write(`${JSON.stringify({ capturedAt: new Date().toISOString(), mode: 'READ ONLY; one connection per selected target; no retries', maxRowsPerTable: MAX_ROWS_PER_TABLE, results }, null, 2)}\n`);
if (results.some(result => result.result !== 'PASS')) process.exitCode = 1;
