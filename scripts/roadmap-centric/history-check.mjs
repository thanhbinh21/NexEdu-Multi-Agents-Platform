import { createHash } from 'node:crypto';
import { Client } from 'pg';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { resolveAndVerifyDevelopmentTargets } from '../lib/development-targets.mjs';

const owners = {
  course: ['knowledge_graph_state', 'knowledge_nodes', 'knowledge_relationships', 'knowledge_node_publications', 'knowledge_resource_mappings', 'platform_learning_paths', 'platform_learning_path_versions'],
  learning: ['knowledge_learning_paths', 'knowledge_review_attempts', 'learner_path_snapshots', 'mastery_projections'],
};
const path = 'docs/evidence/roadmap-centric/history-before.json';
const snapshot = {};
for (const target of await resolveAndVerifyDevelopmentTargets(Object.keys(owners))) {
  const client = new Client({ connectionString: target.connectionString });
  try {
    await client.connect(); await client.query('BEGIN READ ONLY');
    for (const table of owners[target.service]) {
      const result = await client.query(`SELECT to_jsonb(t)::text AS record FROM "${table}" t ORDER BY to_jsonb(t)::text`);
      snapshot[`${target.service}.${table}`] = { rows: result.rowCount, hash: createHash('sha256').update(result.rows.map(r => r.record).join('\n')).digest('hex') };
    }
    await client.query('ROLLBACK');
  } finally { await client.end(); }
}
if (process.argv.includes('--capture')) {
  try { await readFile(path); throw new Error('Existing baseline must never be overwritten'); } catch (e) { if (e.code !== 'ENOENT') throw e; }
  await mkdir('docs/evidence/roadmap-centric', { recursive: true });
  await writeFile(path, JSON.stringify({ capturedAt: new Date().toISOString(), algorithm: 'SHA256 sorted PostgreSQL JSONB text', tables: snapshot }, null, 2) + '\n');
  console.log(JSON.stringify({ captured: Object.keys(snapshot).length }));
} else {
  const baseline = JSON.parse(await readFile(path, 'utf8')).tables;
  const changed = Object.keys(baseline).filter(key => JSON.stringify(baseline[key]) !== JSON.stringify(snapshot[key]));
  console.log(JSON.stringify({ checked: Object.keys(baseline).length, changed }));
  if (changed.length) process.exitCode = 1;
}
