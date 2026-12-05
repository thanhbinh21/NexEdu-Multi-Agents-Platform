import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { ROADMAP_DATASET as dataset } from '../../data/canonical/dataset.js';
import { validateRoadmapDataset, publicRoadmapDataset } from '../../packages/types/src/roadmap.js';
import { loadDevelopmentIdentityEnv, resolveDevelopmentIdentities } from '../lib/development-identities.cjs';
import { resolveAndVerifyDevelopmentTargets } from '../lib/development-targets.mjs';
import { mergeRoadmapContentDelta } from './content-delta.js';

const canonical = (v: unknown): unknown => Array.isArray(v) ? v.map(canonical) : v && typeof v === 'object'
  ? Object.fromEntries(Object.entries(v).filter(([, value]) => value !== undefined).sort(([a], [b]) => a < b ? -1 : a > b ? 1 : 0).map(([key, value]) => [key, canonical(value)])) : v;
const hash = (v: unknown) => createHash('sha256').update(JSON.stringify(canonical(v))).digest('hex');
async function main() {
  const errors = validateRoadmapDataset(dataset); if (errors.length) throw new Error(errors.join('; '));
  const summary = { hash: hash(dataset), roadmaps: dataset.roadmaps.length, roleBased: dataset.roadmaps.filter(r => r.kind === 'ROLE_BASED').length,
    skillBased: dataset.roadmaps.filter(r => r.kind === 'SKILL_BASED').length, items: dataset.items.length, placements: dataset.roadmaps.flatMap(r => r.placements).length,
    relations: dataset.roadmaps.flatMap(r => r.relations).length, resources: dataset.resources.length, sources: dataset.sources.length };
  const reviewedHash = process.argv[process.argv.indexOf('--reviewed-hash') + 1];
  const note = process.argv[process.argv.indexOf('--review-note') + 1];
  const contentOnly = process.argv.includes('--content-only');
  const baselineIndex = process.argv.indexOf('--baseline');
  if (contentOnly && (baselineIndex < 0 || !process.argv[baselineIndex + 1] || process.argv[baselineIndex + 1].startsWith('--'))) throw new Error('Content-only import requires --baseline <dataset.json> for conflict detection');
  if (process.argv.includes('--publish') && (!process.argv.includes('--reviewed-hash') || reviewedHash !== summary.hash || !process.argv.includes('--review-note') || !note || note.length < 20)) throw new Error('Publication requires exact --reviewed-hash and explicit --review-note');
  if (!process.argv.includes('--apply') && !process.argv.includes('--publish') && !process.argv.includes('--check-published')) { console.log(JSON.stringify({ ...summary, mode: 'validation-only' })); return; }
  loadDevelopmentIdentityEnv(); await resolveAndVerifyDevelopmentTargets(['auth', 'course']);
  const identities = resolveDevelopmentIdentities(); const password = identities[0].password;
  const call = async (path: string, method = 'GET', body?: unknown, token?: string) => {
    const response = await fetch(`http://localhost:8000${path}`, { method, headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }), signal: AbortSignal.timeout(180_000) });
    const envelope = await response.json(); if (!response.ok || !envelope.success) throw new Error(`${method} ${path}: HTTP ${response.status} ${envelope.message ?? 'rejected'}`);
    return envelope.data;
  };
  const login = async (email: string) => { const v = await call('/auth/login', 'POST', { email, password }); if (typeof v.accessToken !== 'string') throw new Error('Login response invalid'); return v.accessToken as string; };
  const editor = await login(identities.find(i => i.role === 'ADMIN')!.email);
  let state = await call('/course/api/admin/roadmaps/state', 'GET', undefined, editor);
  if (process.argv.includes('--check-published')) {
    if (state.status !== 'PUBLISHED') throw new Error('Canonical draft has not completed Review → Publish');
    if (hash(state.dataset) !== summary.hash) throw new Error('Stored draft differs from reviewed dataset');
    const published = await call('/course/api/public/roadmaps');
    if (hash(published.dataset) !== hash(publicRoadmapDataset(dataset))) throw new Error('Active public projection differs from canonical dataset');
    console.log(JSON.stringify({ ...summary, mode: 'development-publication-check', status: state.status }));
    return;
  }
  if (process.argv.includes('--apply')) {
    const baseline = contentOnly ? JSON.parse(await readFile(process.argv[baselineIndex + 1], 'utf8')) : undefined;
    if (baseline) { const invalid = validateRoadmapDataset(baseline); if (invalid.length) throw new Error(`Invalid baseline: ${invalid.join('; ')}`); }
    const target = contentOnly ? mergeRoadmapContentDelta(baseline, dataset, state.dataset) : dataset;
    const invalid = validateRoadmapDataset(target); if (invalid.length) throw new Error(invalid.join('; '));
    if (hash(state.dataset) !== hash(target)) state = await call('/course/api/admin/roadmaps/draft', 'PUT', { dataset: target, expectedRevision: state.revision }, editor);
    if (hash(target) !== summary.hash && process.argv.includes('--publish')) throw new Error('Shared draft contains unrelated changes; imported content only, publication refused');
  }
  if (process.argv.includes('--publish')) {
    state = await call('/course/api/admin/roadmaps/state', 'GET', undefined, editor);
    if (hash(state.dataset) !== summary.hash) throw new Error('Stored draft differs from reviewed dataset');
    const reviewerEmail = identities.find(i => i.id === 'nexedu-knowledge-reviewer')?.email ?? 'knowledge-reviewer@nexedu.test';
    const reviewer = await login(reviewerEmail);
    await call('/course/api/admin/roadmaps/review', 'POST', { expectedRevision: state.revision, note }, reviewer);
    const published = await call('/course/api/admin/roadmaps/publish', 'POST', { expectedRevision: state.revision }, editor);
    const publicCatalog = await call('/course/api/public/roadmaps');
    if (hash(publicCatalog.dataset) !== hash(publicRoadmapDataset(dataset))) throw new Error('Public projection differs from reviewed draft');
    console.log(JSON.stringify({ ...summary, mode: 'development-publication', status: published.status }));
  } else console.log(JSON.stringify({ ...summary, mode: 'development-draft-import', revision: state.revision }));
}
main().catch(error => { console.error(error instanceof Error ? error.message : 'Roadmap import failed'); process.exitCode = 1; });
