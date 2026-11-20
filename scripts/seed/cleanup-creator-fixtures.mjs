#!/usr/bin/env node
// Intentionally narrower than a reset: only source-identifiable Creator E2E fixtures.
import pg from 'pg';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createHash } from 'node:crypto';
import { resolveAndVerifyDevelopmentTargets } from '../lib/development-targets.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const apply = process.argv.includes('--apply');
const receiptPath = path.join(root, 'tmp/demo-catalog/cleanup-receipt.json');
const targets = await resolveAndVerifyDevelopmentTargets(['auth', 'course', 'learning', 'payment']);
const clients = {};
const quote = name => {
  if (!/^[a-z][a-z0-9_]*$/.test(name)) throw new Error('Unexpected database identifier.');
  return `"${name}"`;
};
const ids = rows => rows.map(row => row.id);
const receipt = { startedAt: new Date().toISOString(), applied: false, protected: {}, deleted: {} };
try {
  for (const t of targets) {
    const client = new pg.Client({ connectionString: t.connectionString });
    await client.connect();
    await client.query(apply ? 'BEGIN ISOLATION LEVEL SERIALIZABLE' : 'BEGIN READ ONLY');
    clients[t.service] = client;
  }
  const { auth, course, learning, payment } = clients;
  // This exact name/email/id convention is defined in tests/e2e/helpers/creator-scenario.ts.
  const actors = (await auth.query("SELECT id,email,role FROM users WHERE email ~ '^creator-regression-[0-9a-f-]{36}@nexedu[.]test$' AND name ~ '^Creator regression [0-9a-f]{8}$' AND role IN ('CREATOR','LEARNER')")).rows.filter(u =>
    u.id === `nexedu-scenario-${createHash('sha256').update(u.email).digest('hex').slice(0, 32)}`
    || /^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/.test(u.id));
  const actorIds = ids(actors), creatorIds = ids(actors.filter(u => u.role === 'CREATOR'));
  const candidates = (await course.query('SELECT id FROM courses WHERE instructor_id=ANY($1)', [creatorIds])).rows;
  const pathCandidates = (await course.query('SELECT id FROM creator_learning_paths WHERE creator_id=ANY($1)', [creatorIds])).rows;
  const candidateIds = ids(candidates), candidatePaths = ids(pathCandidates);
  const relatedOrders = (await payment.query(`SELECT o.id,o.course_id,o.creator_path_id,o.status,
    o.user_id=ANY($4) AND NOT EXISTS(SELECT 1 FROM payment_provider_transactions t WHERE t.order_id=o.id AND t.provider_transaction_id !~ '^DEV-')
    AND NOT EXISTS(SELECT 1 FROM instructor_earnings e JOIN payout_allocations a ON a.earning_id=e.id WHERE e.order_id=o.id)
    AND (o.status IN ('PENDING','EXPIRED','FAILED') OR EXISTS(SELECT 1 FROM payment_provider_transactions t WHERE t.order_id=o.id AND t.provider_transaction_id ~ '^DEV-')) AS safe
    FROM orders o WHERE o.instructor_id=ANY($1) OR o.course_id=ANY($2) OR o.creator_path_id=ANY($3)`, [creatorIds, candidateIds, candidatePaths, actorIds])).rows;
  const protectedCourses = new Set(ids((await learning.query('SELECT DISTINCT course_id AS id FROM enrollments WHERE course_id=ANY($1) AND NOT(user_id=ANY($2))', [candidateIds, actorIds])).rows));
  const protectedPaths = new Set(ids((await learning.query('SELECT DISTINCT path_id AS id FROM creator_path_enrollment_manifests WHERE path_id=ANY($1) AND NOT(user_id=ANY($2))', [candidatePaths, actorIds])).rows));
  for (const order of relatedOrders.filter(o => !o.safe)) {
    if (order.course_id) protectedCourses.add(order.course_id);
    if (order.creator_path_id) protectedPaths.add(order.creator_path_id);
    for (const row of (await payment.query('SELECT content_id AS id FROM order_lines WHERE order_id=$1', [order.id])).rows) protectedCourses.add(row.id);
  }
  // Canonical/versioned curriculum mappings are not disposable E2E data.
  for (const table of ['learning_units', 'learning_path_items', 'learning_path_version_items', 'knowledge_resource_mappings']) {
    for (const row of (await course.query(`SELECT DISTINCT course_id AS id FROM ${quote(table)} WHERE course_id=ANY($1)`, [candidateIds])).rows) protectedCourses.add(row.id);
  }
  // Preserve Contents referenced by any retained path, including immutable older publications.
  const retained = (await course.query('SELECT id,draft_document AS document FROM creator_learning_paths WHERE NOT(id=ANY($1)) OR id=ANY($2) UNION ALL SELECT path_id AS id,snapshot AS document FROM creator_learning_path_publications WHERE NOT(path_id=ANY($1)) OR path_id=ANY($2)', [candidatePaths, [...protectedPaths]])).rows;
  for (const row of retained) for (const stage of row.document?.stages ?? []) for (const entry of stage.entries ?? []) {
    if (entry.contentId) protectedCourses.add(entry.contentId);
    if (entry.courseId) protectedCourses.add(entry.courseId);
  }
  const courseIds = candidateIds.filter(id => !protectedCourses.has(id));
  const pathIds = candidatePaths.filter(id => !protectedPaths.has(id));
  const orderIds = relatedOrders.filter(o => o.safe && (!o.course_id || courseIds.includes(o.course_id)) && (!o.creator_path_id || pathIds.includes(o.creator_path_id))).map(o => o.id);
  // Retained orders may have line references even when their root product is different.
  const blockedLines = (await payment.query('SELECT DISTINCT content_id AS id FROM order_lines WHERE content_id=ANY($1) AND NOT(order_id=ANY($2))', [courseIds, orderIds])).rows;
  if (blockedLines.length) throw new Error('Additional retained order-line references found; no cleanup committed.');
  const plans = { course: new Map(), learning: new Map(), payment: new Map() };
  const add = (owner, table, rows) => {
    const set = plans[owner].get(table) ?? new Set();
    for (const { id } of rows) set.add(id);
    plans[owner].set(table, set);
  };
  add('course', 'courses', courseIds.map(id => ({ id })));
  add('course', 'creator_learning_paths', pathIds.map(id => ({ id })));
  for (const table of ['enrollments', 'assessments', 'questions', 'course_faqs']) {
    add('learning', table, (await learning.query(`SELECT id FROM ${quote(table)} WHERE course_id=ANY($1)`, [courseIds])).rows);
  }
  add('learning', 'creator_path_enrollment_manifests', (await learning.query('SELECT id FROM creator_path_enrollment_manifests WHERE path_id=ANY($1)', [pathIds])).rows);
  for (const table of ['orders', 'order_events', 'instructor_earnings', 'payment_webhook_audits', 'payment_provider_transactions', 'payment_reconciliation_items', 'refunds']) {
    add('payment', table, (await payment.query(`SELECT id FROM ${quote(table)} WHERE ${table === 'orders' ? 'id' : 'order_id'}=ANY($1)`, [orderIds])).rows);
  }
  add('payment', 'creator_path_purchase_quotes', (await payment.query('SELECT id FROM creator_path_purchase_quotes WHERE path_id=ANY($1) AND user_id=ANY($2)', [pathIds, actorIds])).rows);
  // Unsent events must not recreate a removed fixture. Only exact aggregate keys are selected.
  for (const owner of ['payment', 'learning']) {
    add(owner, 'outbox_events', (await clients[owner].query("SELECT id FROM outbox_events WHERE payload->>'orderId'=ANY($1)", [orderIds])).rows);
  }
  const graphs = {};
  for (const owner of ['course', 'learning', 'payment']) {
    const client = clients[owner];
    const fks = (await client.query(`SELECT child.relname AS child,parent.relname AS parent,
      array_agg(ca.attname::text ORDER BY k.n) AS child_cols,array_agg(pa.attname::text ORDER BY k.n) AS parent_cols
      FROM pg_constraint f JOIN pg_class child ON child.oid=f.conrelid JOIN pg_class parent ON parent.oid=f.confrelid
      CROSS JOIN LATERAL generate_subscripts(f.conkey,1) k(n)
      JOIN pg_attribute ca ON ca.attrelid=f.conrelid AND ca.attnum=f.conkey[k.n]
      JOIN pg_attribute pa ON pa.attrelid=f.confrelid AND pa.attnum=f.confkey[k.n]
      WHERE f.contype='f' AND f.connamespace='public'::regnamespace GROUP BY f.oid,child.relname,parent.relname`)).rows;
    graphs[owner] = fks;
    let changed = true;
    while (changed) {
      changed = false;
      for (const fk of fks) {
        const parents = plans[owner].get(fk.parent);
        if (!parents?.size) continue;
        const join = fk.child_cols.map((col, i) => `c.${quote(col)}=p.${quote(fk.parent_cols[i])}`).join(' AND ');
        const rows = (await client.query(`SELECT c.id FROM ${quote(fk.child)} c JOIN ${quote(fk.parent)} p ON ${join} WHERE p.id=ANY($1)`, [[...parents]])).rows;
        const before = plans[owner].get(fk.child)?.size ?? 0;
        add(owner, fk.child, rows);
        if ((plans[owner].get(fk.child)?.size ?? 0) !== before) changed = true;
      }
    }
  }
  receipt.protected = { courseIds: candidateIds.filter(id => !courseIds.includes(id)), pathIds: candidatePaths.filter(id => !pathIds.includes(id)), orderIds: relatedOrders.filter(o => !orderIds.includes(o.id)).map(o => o.id) };
  receipt.roots = { courseIds, pathIds, orderIds };
  for (const owner of ['learning', 'payment', 'course']) {
    const visited = new Set(), visiting = new Set(), order = [];
    const visit = table => {
      if (visited.has(table)) return;
      if (visiting.has(table)) throw new Error('Cyclic cleanup dependency; no cleanup committed.');
      visiting.add(table);
      for (const fk of graphs[owner].filter(f => f.parent === table && plans[owner].has(f.child))) visit(fk.child);
      visiting.delete(table); visited.add(table); order.push(table);
    };
    for (const table of plans[owner].keys()) visit(table);
    receipt.deleted[owner] = {};
    for (const table of order) {
      const selected = [...plans[owner].get(table)];
      receipt.deleted[owner][table] = selected.length;
      if (apply && selected.length) {
        const result = await clients[owner].query(`DELETE FROM ${quote(table)} WHERE id=ANY($1)`, [selected]);
        // Cascades may already have deleted a selected descendant; parents are always last.
        if (result.rowCount !== selected.length) throw new Error('Cleanup row count changed; transaction rolled back.');
      }
    }
  }
  fs.mkdirSync(path.dirname(receiptPath), { recursive: true });
  fs.writeFileSync(receiptPath, JSON.stringify(receipt, null, 2));
  console.log(JSON.stringify({ mode: apply ? 'APPLY' : 'DRY RUN', roots: { courses: courseIds.length, paths: pathIds.length, orders: orderIds.length }, retained: Object.fromEntries(Object.entries(receipt.protected).map(([key, value]) => [key, value.length])) }));
  for (const owner of ['learning', 'payment', 'course', 'auth']) {
    await clients[owner].query(apply ? 'COMMIT' : 'ROLLBACK');
    receipt[`${owner}Committed`] = apply;
    fs.writeFileSync(receiptPath, JSON.stringify(receipt, null, 2));
  }
  receipt.applied = apply;
  fs.writeFileSync(receiptPath, JSON.stringify(receipt, null, 2));
  console.log('Fixture accounts and media retained; no real/unknown provider history or canonical data removed. Local receipt: tmp/demo-catalog/cleanup-receipt.json');
} finally {
  for (const client of Object.values(clients)) {
    try { await client.query('ROLLBACK'); } catch { /* Already committed or disconnected. */ }
    await client.end();
  }
}
