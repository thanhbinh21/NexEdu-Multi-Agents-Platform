// Bounded audit scenario. Only unique task-owned actor and draft, exact cleanup.
import fs from 'node:fs';
import crypto from 'node:crypto';
import pg from 'pg';
import { resolveDevelopmentTarget } from '../../../../scripts/lib/development-targets.mjs';
process.loadEnvFile('.env');
if (process.env.NODE_ENV !== 'development' || !process.env.E2E_PASSWORD) throw Error('DEVELOPMENT_PRECONDITION');
const runId = crypto.randomUUID();
const email = 'core-audit-preapproval-' + runId + '@nexedu.test';
const key = 'AUDIT_PREAPPROVAL_' + runId.replaceAll('-', '').toUpperCase();
let userId;
const evidence = { capturedAt: new Date().toISOString(), classification: 'TECHNICAL_DEVELOPMENT_EVIDENCE', scenario: 'Direct unapproved Creator signs up then attempts a unique GoalPack draft', results: {}, cleanup: {} };
const request = async (route, body, token) => {
  const response = await fetch('http://localhost:8000' + route, { method: 'POST', headers: { 'content-type': 'application/json', ...(token ? { authorization: 'Bearer ' + token } : {}) }, body: JSON.stringify(body), signal: AbortSignal.timeout(20000) });
  return { status: response.status, envelope: await response.json() };
};
try {
  const registered = await request('/auth/register', { email, password: process.env.E2E_PASSWORD, name: 'Audit unapproved draft fixture', accountType: 'CREATOR' });
  userId = registered.envelope.data?.user?.id || registered.envelope.data?.id;
  evidence.results.registration = { status: registered.status, role: registered.envelope.data?.user?.role || registered.envelope.data?.role };
  if (!userId) throw Error('REGISTRATION_ID_MISSING');
  const login = await request('/auth/login', { email, password: process.env.E2E_PASSWORD });
  const reference = { title: 'Synthetic audit reference', uri: 'https://example.com/audit', version: 'synthetic', reviewedAt: new Date().toISOString() };
  const draft = await request('/course/api/goal-packs', { key, title: 'Audit unapproved Creator draft', goalId: 'FOUNDATION', targetClaims: ['audit-no-learning-claim'], requirements: [], prerequisites: [], sourceReferences: [reference], units: [{ key: 'AUDIT_UNIT', title: 'Audit draft unit', order: 0, conceptKey: 'audit-synthetic', summary: 'Synthetic task-owned draft only; no learning or source-quality claim.', mentalModel: 'A bounded technical scenario tests permission before approval.', examples: ['Task-owned example only.'], counterexamples: ['Task-owned counterexample only.'], misconceptions: ['No product evidence is claimed.'], tradeoffs: ['No provider or publish operation.'], verificationCues: ['Permission result only.'], sourceReferences: [reference], freshnessAt: new Date().toISOString(), estimatedMinutes: 1 }] }, login.envelope.data?.accessToken);
  evidence.results.goalPackCreate = { status: draft.status, success: draft.envelope.success, message: draft.envelope.message, createdVersion: Boolean(draft.envelope.data?.versionId) };
} finally {
  const course = new pg.Client({ connectionString: resolveDevelopmentTarget('course', { includeGenericOverrides: false, includeServiceOverride: false }).connectionString });
  await course.connect();
  try {
    await course.query('BEGIN');
    const own = await course.query('SELECT id FROM goal_learning_packs WHERE key=$1 AND owner_id=$2', [key, userId]);
    if (own.rowCount > 1) throw Error('EXACT_DRAFT_GUARD');
    if (own.rowCount === 1) {
      const published = await course.query("SELECT id FROM goal_learning_pack_versions WHERE pack_id=$1 AND status<>'DRAFT'", [own.rows[0].id]);
      if (published.rowCount) throw Error('UNEXPECTED_PUBLISHED_FIXTURE');
      await course.query('DELETE FROM learning_units WHERE pack_version_id IN (SELECT id FROM goal_learning_pack_versions WHERE pack_id=$1)', [own.rows[0].id]);
      await course.query('DELETE FROM goal_learning_pack_versions WHERE pack_id=$1', [own.rows[0].id]);
      evidence.cleanup.goalPacks = (await course.query('DELETE FROM goal_learning_packs WHERE id=$1 AND key=$2 AND owner_id=$3', [own.rows[0].id, key, userId])).rowCount;
    } else evidence.cleanup.goalPacks = 0;
    await course.query('COMMIT');
  } catch (error) { await course.query('ROLLBACK').catch(() => {}); throw error; } finally { await course.end(); }
  const auth = new pg.Client({ connectionString: resolveDevelopmentTarget('auth', { includeGenericOverrides: false, includeServiceOverride: false }).connectionString });
  await auth.connect();
  try { evidence.cleanup.users = (await auth.query('DELETE FROM users WHERE id=$1 AND email=$2', [userId, email])).rowCount; } finally { await auth.end(); }
  fs.writeFileSync(new URL('preapproval-draft-results.json', import.meta.url), JSON.stringify(evidence, null, 2) + '\n');
}
console.log(JSON.stringify(evidence));
