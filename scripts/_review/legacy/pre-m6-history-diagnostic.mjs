import pg from 'pg';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { resolveDevelopmentTarget } from './lib/development-targets.mjs';
const client = new pg.Client({ connectionString: resolveDevelopmentTarget('learning').connectionString });
await client.connect();
try {
  await client.query('BEGIN READ ONLY');
  const id = '5ee279f7-4981-4a95-852b-7f9586d9c086';
  const plan = await client.query('SELECT id,path_version_id,pack_version_id,requirement_version,requirement_hash,knowledge_state_policy_version,policy_version,status,created_at,updated_at FROM goal_plans WHERE id=$1', [id]);
  console.log(JSON.stringify(plan.rows));
  const originalHash = JSON.parse(readFileSync('scripts/fixtures/pre-m6-history-local.json', 'utf8'))['learning.goal_plans'][id];
  const row = (await client.query('SELECT row_to_json(t) AS row FROM goal_plans t WHERE id=$1', [id])).rows[0].row;
  console.log(JSON.stringify({ rawCreatedAt: row.created_at, rawUpdatedAt: row.updated_at, rawActivatedAt: row.activated_at }));
  const timestampOffset = Date.parse(`${row.updated_at}Z`) - plan.rows[0].updated_at.getTime();
  const serialized = JSON.stringify(row);
  const marker = `"updated_at":${JSON.stringify(row.updated_at)}`;
  const markerStart = serialized.indexOf(marker);
  const prefixHash = createHash('sha256').update(serialized.slice(0, markerStart) + '"updated_at":');
  const suffix = serialized.slice(markerStart + marker.length);
  const timestamps = await client.query('SELECT computed_at AS timestamp FROM knowledge_state_projections WHERE goal_plan_id=$1 UNION SELECT occurred_at FROM learning_journey_events WHERE goal_plan_id=$1', [id]);
  // Earlier dashboard reads can update the timestamp without adding an event.
  for (let time = Date.parse('2026-10-06T10:00:00Z'); time < Date.parse('2026-10-06T10:54:00Z'); time += 4000) timestamps.rows.push({ timestamp: new Date(time) });
  let match = null;
  for (const { timestamp } of timestamps.rows) {
    for (let delta = -2000; delta <= 2000; delta++) {
      const candidate = new Date(timestamp.getTime() + timestampOffset + delta).toISOString();
      const trimmed = candidate.replace(/0+Z$/, 'Z').replace(/\.Z$/, 'Z');
      const variants = [trimmed.replace('Z', '')];
      if (variants.some(updated_at => prefixHash.copy().update(JSON.stringify(updated_at)).update(suffix).digest('hex') === originalHash)) { match = candidate; break; }
    }
    if (match) break;
  }
  console.log(JSON.stringify({ originalUpdatedAtReconstructed: match, timestampOnly: Boolean(match) }));
  const tables = await client.query("SELECT table_name,column_name FROM information_schema.columns WHERE table_schema='public' AND column_name='goal_plan_id'");
  for (const { table_name } of tables.rows) {
    const columns = await client.query("SELECT column_name FROM information_schema.columns WHERE table_schema='public' AND table_name=$1", [table_name]);
    const selected = columns.rows.map(row => row.column_name).filter(name => /^(id|created_at|updated_at|event_type|pack_version_id|path_version_id|requirement_hash|requirement_version)$/.test(name));
    const rows = await client.query(`SELECT ${selected.map(name => `"${name}"`).join(',')} FROM "${table_name}" WHERE goal_plan_id=$1`, [id]);
    console.log(JSON.stringify({ table: table_name, rows: rows.rows }));
  }
  await client.query('ROLLBACK');
} finally { await client.end(); }
