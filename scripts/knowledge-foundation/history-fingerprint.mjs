import { createHash } from 'node:crypto';
import { Client } from 'pg';
import { readFile, writeFile } from 'node:fs/promises';
import { resolveAndVerifyDevelopmentTargets } from '../lib/development-targets.mjs';

// Read-only owner-specific snapshots; no row contents or credentials are logged.
const owners = {
  course: ['course_versions', 'goal_learning_pack_versions', 'learning_units'],
  learning: ['enrollments', 'lesson_progress', 'assessment_attempts', 'attempt_answers', 'grading_decisions', 'foundation_practice_attempts', 'knowledge_state_projections', 'goal_plans', 'mastery_evidence'],
  payment: ['orders', 'order_events', 'payment_provider_transactions', 'refunds'],
};
const check = process.argv.includes('--check');
const file = 'docs/evidence/knowledge-first/history-fingerprint.json';
const snapshot = {};
for (const target of await resolveAndVerifyDevelopmentTargets(Object.keys(owners))) {
  const client = new Client({ connectionString: target.connectionString });
  try {
    await client.connect();
    await client.query('BEGIN READ ONLY');
    const available = await client.query("SELECT table_name FROM information_schema.tables WHERE table_schema='public'");
    for (const table of owners[target.service]) {
      if (!available.rows.some(row => row.table_name === table)) continue;
      const result = await client.query(`SELECT to_jsonb(t)::text AS record FROM "${table}" t ORDER BY to_jsonb(t)::text`);
      snapshot[`${target.service}.${table}`] = { rows: result.rowCount, hash: createHash('sha256').update(result.rows.map(row => row.record).join('\n')).digest('hex') };
    }
    await client.query('ROLLBACK');
  } finally { await client.end(); }
}
if (check) {
  const baseline = JSON.parse(await readFile(file, 'utf8'));
  const changed = Object.keys(baseline).filter(key => JSON.stringify(baseline[key]) !== JSON.stringify(snapshot[key]));
  console.log(JSON.stringify({ checked: Object.keys(baseline).length, changed }));
  if (changed.length) process.exitCode = 1;
} else {
  if (Object.keys(snapshot).length !== Object.values(owners).flat().length) throw new Error('History fingerprint requires every expected table');
  await writeFile(file, `${JSON.stringify(snapshot, null, 2)}\n`, { flag: 'wx' });
  console.log(JSON.stringify({ captured: Object.keys(snapshot).length }));
}
