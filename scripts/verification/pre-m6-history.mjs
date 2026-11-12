import { Client } from 'pg';
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import { resolveDevelopmentTarget } from '../lib/development-targets.mjs';

const filename = process.argv[3];
if (!['capture', 'verify'].includes(process.argv[2]) || !filename) throw new Error('Usage: scripts/verification/pre-m6-history.mjs capture|verify <local artifact>');
const baseline = process.argv[2] === 'verify' ? JSON.parse(readFileSync(filename, 'utf8')) : {};
const result = {};
const failures = [];
const owners = {
  course: ['goal_learning_pack_versions', 'learning_units', 'course_versions', 'section_versions', 'lesson_versions'],
  learning: ['goal_plans', 'foundation_practice_attempts', 'assessment_attempts', 'completion_decisions', 'certificates', 'mastery_evidence'],
  payment: ['orders'],
};
const introducedColumns = {
  'learning.goal_plans': ['personal_path', 'personal_path_revision'],
  'learning.foundation_practice_attempts': ['personal_path_revision'],
};
for (const [owner, tables] of Object.entries(owners)) {
  const client = new Client({ connectionString: resolveDevelopmentTarget(owner).connectionString });
  await client.connect();
  try {
    await client.query('BEGIN READ ONLY');
    await client.query("SET LOCAL statement_timeout = '30s'");
    for (const table of tables) {
      const rows = (await client.query(`SELECT row_to_json(t) AS row FROM "${table}" t ORDER BY id`)).rows;
      const hashes = Object.fromEntries(rows.map(({ row }) => [row.id, createHash('sha256').update(JSON.stringify(row)).digest('hex')]));
      result[`${owner}.${table}`] = hashes;
      if (process.argv[2] === 'verify') {
        const old = baseline[`${owner}.${table}`] || {};
        const omitted = introducedColumns[`${owner}.${table}`] ?? [];
        const comparisonHashes = omitted.length === 0
          ? hashes
          : Object.fromEntries(rows.map(({ row }) => {
            const comparable = Object.fromEntries(Object.entries(row).filter(([column]) => !omitted.includes(column)));
            return [row.id, createHash('sha256').update(JSON.stringify(comparable)).digest('hex')];
          }));
        const changed = Object.keys(old).filter(id => hashes[id] !== old[id] && comparisonHashes[id] !== old[id]);
        if (changed.length) {
          const diagnostics = changed.map(id => {
            const row = rows.find(entry => entry.row.id === id)?.row;
            const timestampOnly = owner === 'learning' && table === 'goal_plans' && row && [row.created_at, row.activated_at, row.completed_at].filter(Boolean).some(timestamp => {
              const adjusted = { ...row, updated_at: timestamp };
              const adjustedFullHash = createHash('sha256').update(JSON.stringify(adjusted)).digest('hex');
              const adjustedProjection = Object.fromEntries(Object.entries(adjusted).filter(([column]) => !omitted.includes(column)));
              const adjustedProjectionHash = createHash('sha256').update(JSON.stringify(adjustedProjection)).digest('hex');
              return adjustedFullHash === old[id] || adjustedProjectionHash === old[id];
            });
            return { id, timestampOnly: timestampOnly ? 'PROVEN' : 'UNDETERMINED' };
          });
          console.log(JSON.stringify({ table: `${owner}.${table}`, changed: diagnostics }));
          failures.push(`${owner}.${table}: ${changed.length} original rows changed/missing`);
        }
      }
      console.log(`${owner}.${table}: ${rows.length} rows ${process.argv[2] === 'verify' ? failures.some(failure => failure.startsWith(`${owner}.${table}:`)) ? 'drift detected' : 'original hashes preserved' : 'captured'}`);
    }
    await client.query('ROLLBACK');
  } finally { await client.end(); }
}
if (process.argv[2] === 'capture') writeFileSync(filename, JSON.stringify(result));
if (failures.length) throw new Error(`History preservation failed: ${failures.join('; ')}`);
