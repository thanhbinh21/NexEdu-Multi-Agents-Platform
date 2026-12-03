#!/usr/bin/env node
// Hide only resources whose identities and titles match the existing E2E fixture producer.
// Never delete accounts, publications, learner evidence, orders or transaction history.
import { createHash } from 'node:crypto';
import { createRequire } from 'node:module';
import { fileURLToPath, pathToFileURL } from 'node:url';
import path from 'node:path';
import fs from 'node:fs';
import pg from 'pg';
import { resolveAndVerifyDevelopmentTargets } from '../lib/development-targets.mjs';

const require = createRequire(import.meta.url);
const { loadDevelopmentIdentityEnv, resolveDevelopmentIdentities } = require('../lib/development-identities.cjs');
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;

export function isLegacyCreatorFixture(actor) {
  if (!actor || actor.role !== 'CREATOR' || !/^creator-regression-[0-9a-f-]{36}@nexedu[.]test$/.test(actor.email)
    || !/^Creator regression [0-9a-f]{8}$/.test(actor.name)) return false;
  const emailId = actor.email.slice('creator-regression-'.length, -'@nexedu.test'.length);
  if (!uuid.test(emailId)) return false;
  const scenarioId = `nexedu-scenario-${createHash('sha256').update(actor.email).digest('hex').slice(0, 32)}`;
  return actor.id === scenarioId || uuid.test(actor.id);
}

export function isOwnedLegacyResource(actor, resource) {
  return isLegacyCreatorFixture(actor) && resource.ownerId === actor.id
    && typeof resource.title === 'string' && resource.title.startsWith(`${actor.name} `);
}

export function legacyArchiveCommandId(kind, id) {
  const hex = createHash('sha256').update(`clean-seed:legacy-${kind}:${id}`).digest('hex');
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-4${hex.slice(13, 16)}-8${hex.slice(17, 20)}-${hex.slice(20, 32)}`;
}

async function main() {
  const args = process.argv.slice(2).filter(arg => arg !== '--');
  if (args.some(arg => !['--apply', '--dry-run'].includes(arg)) || args.includes('--apply') && args.includes('--dry-run')) {
    throw new Error('Use --dry-run (default) or --apply.');
  }
  loadDevelopmentIdentityEnv();
  if (process.env.NODE_ENV && process.env.NODE_ENV !== 'development') throw new Error('Development only.');
  process.env.NODE_ENV = 'development';
  const gateway = new URL(process.env.GATEWAY_URL || 'http://localhost:8000');
  if (gateway.protocol !== 'http:' || !['localhost', '127.0.0.1', '[::1]'].includes(gateway.hostname)
    || gateway.username || gateway.password) throw new Error('A loopback Development Gateway is required.');
  const targets = await resolveAndVerifyDevelopmentTargets(['auth', 'course']);
  const clients = {};
  let plan;
  try {
    for (const target of targets) {
      clients[target.service] = new pg.Client({ connectionString: target.connectionString });
      await clients[target.service].connect();
      await clients[target.service].query('BEGIN READ ONLY');
    }
    const actors = (await clients.auth.query("SELECT id,email,name,role FROM users WHERE role='CREATOR' AND email LIKE 'creator-regression-%@nexedu.test'")).rows.filter(isLegacyCreatorFixture);
    const byId = new Map(actors.map(actor => [actor.id, actor]));
    const ids = [...byId.keys()];
    const courses = (await clients.course.query('SELECT id,title,instructor_id AS "ownerId",status FROM courses WHERE instructor_id=ANY($1)', [ids])).rows
      .filter(row => isOwnedLegacyResource(byId.get(row.ownerId), row) && row.status !== 'ARCHIVED');
    const paths = (await clients.course.query("SELECT id,creator_id AS \"ownerId\",draft_document,moderation_status,moderation_version FROM creator_learning_paths WHERE creator_id=ANY($1) AND published_at IS NOT NULL AND status='PUBLISHED'", [ids])).rows
      .map(row => ({ ...row, title: row.draft_document?.title }))
      .filter(row => isOwnedLegacyResource(byId.get(row.ownerId), row) && row.moderation_status !== 'HIDDEN');
    plan = { courses, paths };
  } finally {
    for (const client of Object.values(clients)) { try { await client.query('ROLLBACK'); } finally { await client.end(); } }
  }
  console.log(JSON.stringify({ mode: args.includes('--apply') ? 'APPLY' : 'DRY_RUN', courseIds: plan.courses.map(row => row.id), pathIds: plan.paths.map(row => row.id) }));
  if (!args.includes('--apply')) return;
  const admin = resolveDevelopmentIdentities().find(actor => actor.id === 'nexedu-canonical-admin');
  async function api(token, endpoint, method = 'GET', body) {
    for (let attempt = 0; ; attempt++) {
      const response = await fetch(new URL(endpoint, gateway), { method, headers: {
        ...(token ? { authorization: `Bearer ${token}` } : {}), ...(body ? { 'content-type': 'application/json' } : {}),
      }, ...(body ? { body: JSON.stringify(body) } : {}), signal: AbortSignal.timeout(30_000) });
      if (response.status === 429 && attempt < 3) {
        await new Promise(resolve => setTimeout(resolve, Math.min(59, Math.max(1, Number(response.headers.get('retry-after')) || 15)) * 1000));
        continue;
      }
      const envelope = await response.json();
      if (!response.ok || !envelope.success) throw new Error(`Legacy fixture owner command failed (${response.status}); rerun safely resumes.`);
      return envelope.data;
    }
  }
  const session = await api(undefined, '/auth/login', 'POST', { email: admin.email, password: admin.password });
  if (session.user?.id !== admin.id || session.user?.role !== 'ADMIN') throw new Error('Unexpected Development Admin identity.');
  // Match the live Gateway's owner projection to the guarded database before any mutation.
  const liveCourses = await api(session.accessToken, '/course/api/admin/courses?search=Creator%20regression&limit=100');
  for (const candidate of plan.courses) {
    const live = liveCourses.courses?.find(item => item.id === candidate.id);
    if (!live || live.instructorId !== candidate.ownerId || live.title !== candidate.title || live.status !== candidate.status) {
      throw new Error('Live Course runtime does not match the guarded fixture selection.');
    }
  }
  const livePaths = new Map();
  for (const candidate of plan.paths) {
    const current = await api(session.accessToken, `/course/api/admin/creator-learning-paths/${candidate.id}`);
    const detail = current.path ?? current;
    if (detail.creatorId !== candidate.ownerId || detail.title !== candidate.title) throw new Error('Live Path runtime differs from guarded fixture ownership.');
    livePaths.set(candidate.id, detail);
  }
  const receiptPath = path.join(root, 'tmp', 'demo-catalog', 'legacy-archive-receipt.json');
  const receipt = fs.existsSync(receiptPath) ? JSON.parse(fs.readFileSync(receiptPath, 'utf8'))
    : { dataset: 'source:tests/e2e/helpers/creator-scenario.ts', archivedCourseIds: [], hiddenPathIds: [] };
  if (receipt.dataset !== 'source:tests/e2e/helpers/creator-scenario.ts'
    || ![receipt.archivedCourseIds, receipt.hiddenPathIds].every(list => Array.isArray(list) && list.every(id => typeof id === 'string' && uuid.test(id)))) {
    throw new Error('Invalid legacy archival receipt; retain it for investigation.');
  }
  const save = () => { fs.mkdirSync(path.dirname(receiptPath), { recursive: true }); fs.writeFileSync(receiptPath, JSON.stringify(receipt, null, 2)); };
  for (const course of plan.courses) {
    await api(session.accessToken, `/course/api/admin/courses/${course.id}/status`, 'PATCH', {
      status: 'ARCHIVED', reason: 'Ẩn fixture regression có nguồn gốc xác định; bảo toàn quyền học và toàn bộ lịch sử.',
      commandId: legacyArchiveCommandId('course', course.id),
    });
    if (!receipt.archivedCourseIds.includes(course.id)) receipt.archivedCourseIds.push(course.id);
    save();
  }
  for (const item of plan.paths) {
    const detail = livePaths.get(item.id);
    if (detail.moderationStatus !== 'HIDDEN') await api(session.accessToken, `/course/api/admin/creator-learning-paths/${item.id}/moderation`, 'PATCH', {
      action: 'HIDE', expectedModerationVersion: detail.moderationVersion ?? item.moderation_version,
      reason: 'Ẩn fixture regression có nguồn gốc xác định; bảo toàn publication và ghi danh.',
      commandId: legacyArchiveCommandId('path', item.id),
    });
    if (!receipt.hiddenPathIds.includes(item.id)) receipt.hiddenPathIds.push(item.id);
    save();
  }
  console.log(JSON.stringify({ archivedCourses: receipt.archivedCourseIds.length, hiddenPaths: receipt.hiddenPathIds.length, deletedRecords: 0 }));
}

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  main().catch(error => {
    const known = /^(Legacy fixture owner command failed|Live Course runtime|Live Path runtime|Unexpected Development Admin identity)/.test(error?.message ?? '');
    console.error(known ? error.message : 'Legacy fixture archival stopped; no records deleted. Check Development runtime and capability access.');
    process.exitCode = 1;
  });
}
