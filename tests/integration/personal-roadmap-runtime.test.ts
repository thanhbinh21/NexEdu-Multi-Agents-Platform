import { createHash, randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import pg from 'pg';
import { loadDevelopmentIdentityEnv, resolveDevelopmentIdentities } from '../../scripts/lib/development-identities.cjs';
import { resolveAndVerifyDevelopmentTargets } from '../../scripts/lib/development-targets.mjs';
import type { PersonalRoadmapCommandAck, PersonalRoadmapView, PersonalRoadmapDocument } from '../../packages/types/src/personal-roadmap.js';
import type { RoadmapCatalogSnapshot } from '../../packages/types/src/roadmap.js';

const tokens: Record<string, string> = {};
const ownedPlans = new Set<string>();
let learningConnection: string | undefined;
let authConnection: string | undefined;
let scenarioActorId: string | undefined;
let legacyFixtureId: string | undefined;
const api = '/learning/api/my-roadmaps';
async function request<T = any>(path: string, method = 'GET', data?: unknown, actor = 'student') {
  const response = await fetch(`http://localhost:8000${path}`, { method, headers: { 'Content-Type': 'application/json', ...(tokens[actor] ? { Authorization: `Bearer ${tokens[actor]}` } : {}) },
    ...(data === undefined ? {} : { body: JSON.stringify(data) }), signal: AbortSignal.timeout(30_000) });
  const body = await response.json();
  expect(body.code).toBe(response.status);
  expect(body.success).toBe(response.ok);
  expect(typeof body.trace_id).toBe('string');
  if (!response.ok) expect(body.data).toBeNull();
  return { status: response.status, message: body.message as string, data: body.data as T };
}
async function blank() {
  const result = await request<PersonalRoadmapCommandAck>(api, 'POST', { mode: 'BLANK', title: 'Development R4 runtime fixture', commandId: randomUUID() });
  expect(result.status).toBe(201); ownedPlans.add(result.data.planId);
  return (await request<PersonalRoadmapView>(`${api}/${result.data.planId}`)).data;
}

describe.runIf(process.env.R4_RUNTIME_TEST === 'true')('R4 real Kong/PostgreSQL composition and races', () => {
  let catalog: RoadmapCatalogSnapshot;
  beforeAll(async () => {
    process.env.NODE_ENV = 'development'; loadDevelopmentIdentityEnv();
    const targets = await resolveAndVerifyDevelopmentTargets(['auth', 'course', 'learning']);
    learningConnection = targets.find(t => t.service === 'learning')!.connectionString;
    authConnection = targets.find(t => t.service === 'auth')!.connectionString;
    for (const identity of resolveDevelopmentIdentities()) {
      const response = await fetch('http://localhost:8000/auth/login', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email: identity.email, password: identity.password }), signal: AbortSignal.timeout(30_000) });
      expect(response.status).toBe(200); const body = await response.json(); tokens[identity.role.toLowerCase()] ??= body.data.accessToken;
    }
    // Isolate first-write shared progress races from reusable account history.
    const email = `r4-runtime-${randomUUID()}@nexedu.test`;
    const registered = await fetch('http://localhost:8000/auth/register', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email, name: 'R4 Runtime Scenario', password: randomUUID() }), signal: AbortSignal.timeout(30_000) });
    expect(registered.status).toBe(201);
    const registration = await registered.json(); scenarioActorId = registration.data.user.id; tokens.scenario = registration.data.accessToken;
    const result = await request<RoadmapCatalogSnapshot>('/course/api/public/roadmaps'); expect(result.status).toBe(200); catalog = result.data;
  }, 90_000);
  afterAll(async () => {
    // Delete only IDs created by this suite, through the verified Learning owner DB.
    if (learningConnection && (ownedPlans.size || scenarioActorId || legacyFixtureId)) {
      const client = new pg.Client({ connectionString: learningConnection, connectionTimeoutMillis: 15_000 });
      await client.connect();
      try {
        await client.query('BEGIN');
        await client.query('DELETE FROM personal_roadmap_commands WHERE plan_id = ANY($1::text[])', [[...ownedPlans]]);
        await client.query('DELETE FROM personal_roadmaps WHERE id = ANY($1::text[])', [[...ownedPlans]]);
        if (scenarioActorId) {
          await client.query('DELETE FROM roadmap_item_progress WHERE user_id = $1', [scenarioActorId]);
          await client.query('DELETE FROM roadmap_progress_states WHERE user_id = $1', [scenarioActorId]);
          await client.query('DELETE FROM roadmap_cursors WHERE user_id = $1', [scenarioActorId]);
        }
        if (legacyFixtureId) await client.query('DELETE FROM knowledge_learning_paths WHERE id = $1', [legacyFixtureId]);
        await client.query('COMMIT');
      } catch (error) { await client.query('ROLLBACK'); throw error; } finally { await client.end(); }
    }
    if (authConnection && scenarioActorId) {
      if (tokens.scenario) {
        const logout = await fetch('http://localhost:8000/auth/logout', { method: 'POST', headers: { Authorization: `Bearer ${tokens.scenario}` }, signal: AbortSignal.timeout(30_000) });
        expect(logout.status).toBe(200);
      }
      const client = new pg.Client({ connectionString: authConnection, connectionTimeoutMillis: 15_000 });
      await client.connect();
      try { await client.query('DELETE FROM refresh_tokens WHERE user_id = $1', [scenarioActorId]); await client.query('DELETE FROM users WHERE id = $1', [scenarioActorId]); }
      finally { await client.end(); }
    }
  }, 30_000);

  it('protects privacy for every active role and replays simultaneous create without duplicate plans', async () => {
    expect((await request(api, 'GET', undefined, 'guest')).status).toBe(401);
    const body = { mode: 'BLANK', title: 'Development R4 duplicate create', commandId: randomUUID() };
    const results = await Promise.all([request<PersonalRoadmapCommandAck>(api, 'POST', body), request<PersonalRoadmapCommandAck>(api, 'POST', body)]);
    for (const result of results) expect([200, 201, 409]).toContain(result.status);
    const success = results.find(r => r.status < 400)!; expect(success).toBeDefined(); ownedPlans.add(success.data.planId);
    const replay = await request<PersonalRoadmapCommandAck>(api, 'POST', body); expect(replay.status).toBe(200); expect(replay.data).toMatchObject({ planId: success.data.planId, revision: 1, replayed: true });
    expect((await request(`${api}/${success.data.planId}`, 'GET', undefined, 'instructor')).status).toBe(404);
    expect((await request(`${api}/${success.data.planId}`, 'GET', undefined, 'admin')).status).toBe(404);
    expect((await request(api, 'POST', { ...body, title: 'Changed payload' })).status).toBe(409);
    for (const actor of ['instructor', 'admin']) {
      const created = await request<PersonalRoadmapCommandAck>(api, 'POST', { ...body, commandId: randomUUID() }, actor);
      expect(created.status).toBe(201); ownedPlans.add(created.data.planId);
      expect((await request(`${api}/${created.data.planId}`, 'GET', undefined, actor)).status).toBe(200);
    }
  }, 90_000);
  it('clones exact public refs, remaps structure, shares canonical progress and isolates context', async () => {
    const roadmap = catalog.dataset.roadmaps.find(r => r.placements.length > 0)!;
    const preview = await request<any>(`${api}/preview`, 'POST', { mode: 'CLONE', sourceRoadmapId: roadmap.id }); expect(preview.status).toBe(200);
    const input = { mode: 'CLONE', title: 'Development R4 clone', sourceRoadmapId: roadmap.id, sourceFingerprint: preview.data.sourceFingerprint, commandId: randomUUID() };
    const created = await request<PersonalRoadmapCommandAck>(api, 'POST', input); expect(created.status).toBe(201); ownedPlans.add(created.data.planId);
    const plan = (await request<PersonalRoadmapView>(`${api}/${created.data.planId}`)).data;
    expect(plan.document.placements.map(p => p.ref)).toEqual(roadmap.placements.map(p => ({ kind: 'CANONICAL', itemId: p.itemId })));
    expect(plan.document.groups.some(g => roadmap.groups.some(source => source.id === g.id))).toBe(false);
    const template = await request<any>(`/learning/api/roadmap-progress/${roadmap.id}`);
    for (const placement of plan.document.placements) if (placement.ref.kind === 'CANONICAL') expect(plan.progress.statuses?.[placement.id]).toBe(template.data.statuses[placement.ref.itemId]);
    const placementId = plan.document.placements[0].id;
    const inputProgress = { commandId: randomUUID(), expectedPlanRevision: plan.revision, expectedProgressRevision: plan.progress.progressRevision, placementContext: { placementId, note: 'Development R4 plan-local note', skipped: true } };
    const saved = await request<PersonalRoadmapCommandAck>(`${api}/${plan.id}/progress`, 'PUT', inputProgress); expect(saved.status).toBe(200);
    expect((await request<PersonalRoadmapCommandAck>(`${api}/${plan.id}/progress`, 'PUT', inputProgress)).data).toMatchObject({ progressRevision: saved.data.progressRevision, replayed: true });
    const current = (await request<PersonalRoadmapView>(`${api}/${plan.id}`)).data; expect(current.revision).toBe(plan.revision); expect(current.progress.notes?.[placementId]).toBe(inputProgress.placementContext.note);
    const templateAfter = await request<any>(`/learning/api/roadmap-progress/${roadmap.id}`); expect(templateAfter.data.notes).toEqual(template.data.notes);
  }, 90_000);
  it('enforces structure CAS, mixed-write rollback and archive/progress membership guard', async () => {
    const plan = await blank();
    const updates = await Promise.all(['one', 'two'].map(title => request<PersonalRoadmapCommandAck>(`${api}/${plan.id}`, 'PUT', { commandId: randomUUID(), expectedRevision: 1, title, document: plan.document })));
    expect(updates.map(r => r.status).sort()).toEqual([200, 409]);
    const fresh = (await request<PersonalRoadmapView>(`${api}/${plan.id}`)).data; expect(fresh.revision).toBe(2);
    const beforeRevision = fresh.progress.progressRevision;
    const invalid = await request(`${api}/${plan.id}/progress`, 'PUT', { commandId: randomUUID(), expectedPlanRevision: 2, expectedProgressRevision: beforeRevision, cursorPlacementId: null, placementContext: { placementId: 'canonical.unsaved', note: 'must rollback' } });
    expect([400, 404]).toContain(invalid.status);
    expect((await request<PersonalRoadmapView>(`${api}/${plan.id}`)).data.progress.progressRevision).toBe(beforeRevision);
    const archived = await request<PersonalRoadmapCommandAck>(`${api}/${plan.id}/archive`, 'POST', { commandId: randomUUID(), expectedRevision: 2 }); expect(archived.status).toBe(200);
    expect((await request(`${api}/${plan.id}/progress`, 'PUT', { commandId: randomUUID(), expectedPlanRevision: 3, expectedProgressRevision: beforeRevision, cursorPlacementId: null })).status).toBe(409);
    const restored = await request<PersonalRoadmapCommandAck>(`${api}/${plan.id}/restore`, 'POST', { commandId: randomUUID(), expectedRevision: 3 }); expect(restored.status).toBe(200);
    const after = (await request<PersonalRoadmapView>(`${api}/${plan.id}`)).data; expect(after.document).toEqual(plan.document); expect(after.progress.progressRevision).toBe(beforeRevision);
  }, 90_000);
  it('serializes first-write shared progress across template and personal plans and replays only the winning receipt', async () => {
    expect(scenarioActorId).toBeTruthy();
    const roadmap = catalog.dataset.roadmaps.find(r => r.placements.length > 0)!;
    const plan = await request<PersonalRoadmapCommandAck>(api, 'POST', { mode: 'CLONE', title: 'R4 isolated shared progress race', sourceRoadmapId: roadmap.id,
      sourceFingerprint: (await request<any>(`${api}/preview`, 'POST', { mode: 'CLONE', sourceRoadmapId: roadmap.id }, 'scenario')).data.sourceFingerprint,
      commandId: randomUUID() }, 'scenario');
    expect(plan.status).toBe(201); ownedPlans.add(plan.data.planId);
    const personal = (await request<PersonalRoadmapView>(`${api}/${plan.data.planId}`, 'GET', undefined, 'scenario')).data;
    expect(personal.progress.progressRevision).toBe(0);
    const sourcePlacement = roadmap.placements[0];
    const personalPlacement = personal.document.placements.find(p => p.ref.kind === 'CANONICAL' && p.ref.itemId === sourcePlacement.itemId)!;
    const templateBody = { expectedRevision: 0, itemId: sourcePlacement.itemId, status: 'LEARNING' };
    const personalBody = { commandId: randomUUID(), expectedPlanRevision: 1, expectedProgressRevision: 0,
      statusChange: { placementId: personalPlacement.id, status: 'COMPLETED' } };
    const [templateWrite, personalWrite] = await Promise.all([
      request<any>(`/learning/api/roadmap-progress/${roadmap.id}`, 'PUT', templateBody, 'scenario'),
      request<PersonalRoadmapCommandAck>(`${api}/${plan.data.planId}/progress`, 'PUT', personalBody, 'scenario'),
    ]);
    expect([templateWrite.status, personalWrite.status].filter(status => status < 400)).toHaveLength(1);
    expect([templateWrite.status, personalWrite.status].filter(status => status === 409)).toHaveLength(1);
    const sharedTemplate = await request<any>(`/learning/api/roadmap-progress/${roadmap.id}`, 'GET', undefined, 'scenario');
    const sharedPersonal = (await request<PersonalRoadmapView>(`${api}/${plan.data.planId}`, 'GET', undefined, 'scenario')).data;
    expect(sharedTemplate.data.revision).toBe(1); expect(sharedPersonal.progress.progressRevision).toBe(1);
    expect(sharedPersonal.progress.statuses?.[personalPlacement.id]).toBe(sharedTemplate.data.statuses[sourcePlacement.itemId]);
    if (personalWrite.status < 400) {
      const replay = await request<PersonalRoadmapCommandAck>(`${api}/${plan.data.planId}/progress`, 'PUT', personalBody, 'scenario');
      expect(replay.status).toBe(200); expect(replay.data).toMatchObject({ replayed: true, progressRevision: 1 });
    }
  }, 90_000);
  it('rolls back progress on membership failure while structure and archive race through one plan CAS', async () => {
    const created = await request<PersonalRoadmapCommandAck>(api, 'POST', { mode: 'BLANK', title: 'R4 isolated membership race', commandId: randomUUID() }, 'scenario');
    expect(created.status).toBe(201); ownedPlans.add(created.data.planId);
    const planId = created.data.planId; const plan = (await request<PersonalRoadmapView>(`${api}/${planId}`, 'GET', undefined, 'scenario')).data;
    expect(plan.revision).toBe(1);
    const progressRevisionBefore = plan.progress.progressRevision;
    const changed: PersonalRoadmapDocument = structuredClone(plan.document);
    const privateId = randomUUID(); const placementId = `private.${privateId}`;
    changed.privateItems.push({ id: privateId, title: 'Concurrent member', description: '' });
    changed.placements.push({ id: placementId, ref: { kind: 'PRIVATE', privateItemId: privateId }, groupId: changed.groups[0].id, importance: 'REQUIRED', context: '', order: 0 });
    const saveBody = { commandId: randomUUID(), expectedRevision: 1, title: plan.title, document: changed };
    const archiveBody = { commandId: randomUUID(), expectedRevision: 1 };
    const progressBody = { commandId: randomUUID(), expectedPlanRevision: 1, expectedProgressRevision: progressRevisionBefore,
      placementContext: { placementId: `private.${randomUUID()}`, note: 'must roll back when membership check fails' } };
    const [save, archive, progress] = await Promise.all([
      request<PersonalRoadmapCommandAck>(`${api}/${planId}`, 'PUT', saveBody, 'scenario'),
      request<PersonalRoadmapCommandAck>(`${api}/${planId}/archive`, 'POST', archiveBody, 'scenario'),
      request<PersonalRoadmapCommandAck>(`${api}/${planId}/progress`, 'PUT', progressBody, 'scenario'),
    ]);
    expect([save.status, archive.status].filter(status => status < 400)).toHaveLength(1);
    expect([save.status, archive.status].filter(status => status === 409)).toHaveLength(1);
    expect([400, 404, 409]).toContain(progress.status);
    const current = (await request<PersonalRoadmapView>(`${api}/${planId}`, 'GET', undefined, 'scenario')).data;
    expect(current.progress.progressRevision).toBe(progressRevisionBefore);
    if (save.status < 400) {
      expect(current.revision).toBe(2); expect(current.document.placements.map(p => p.id)).toContain(placementId);
      const replay = await request<PersonalRoadmapCommandAck>(`${api}/${planId}`, 'PUT', saveBody, 'scenario');
      expect(replay.status).toBe(200); expect(replay.data.replayed).toBe(true);
      const archived = await request<PersonalRoadmapCommandAck>(`${api}/${planId}/archive`, 'POST', { ...archiveBody, expectedRevision: 2, commandId: randomUUID() }, 'scenario');
      expect(archived.status).toBe(200);
    } else {
      expect(current.status).toBe('ARCHIVED'); expect(current.revision).toBe(2);
      const replay = await request<PersonalRoadmapCommandAck>(`${api}/${planId}/archive`, 'POST', archiveBody, 'scenario');
      expect(replay.status).toBe(200); expect(replay.data.replayed).toBe(true);
      const restored = await request<PersonalRoadmapCommandAck>(`${api}/${planId}/restore`, 'POST', { commandId: randomUUID(), expectedRevision: 2 }, 'scenario');
      expect(restored.status).toBe(200);
    }
    const final = (await request<PersonalRoadmapView>(`${api}/${planId}`, 'GET', undefined, 'scenario')).data;
    expect(final.progress.progressRevision).toBe(progressRevisionBefore);
  }, 90_000);
  it('imports a development legacy snapshot without mutating its exact source row', async () => {
    expect(learningConnection && scenarioActorId).toBeTruthy();
    legacyFixtureId = randomUUID();
    const db = new pg.Client({ connectionString: learningConnection, connectionTimeoutMillis: 15_000 }); await db.connect();
    try {
      await db.query(`INSERT INTO knowledge_learning_paths (id, owner_id, create_key, create_payload_hash, title, entry_node_id, technology, include_optional, selected_choices, graph_revision, revision, status, unit_refs, missing_prerequisites, resume_unit_node_id, created_at, updated_at)
        VALUES ($1, $2, $3, $4, $5, $6, $7, false, '{}'::jsonb, 1, 1, 'ACTIVE', $8::jsonb, '[]'::jsonb, NULL, NOW(), NOW())`,
        [legacyFixtureId, scenarioActorId, randomUUID(), 'r4-development-fixture', 'R4 legacy snapshot', 'entry', 'development', JSON.stringify([{ nodeId: 'legacy-node', title: 'Legacy Item' }])]);
      const before = await db.query('SELECT to_jsonb(p) AS row FROM knowledge_learning_paths p WHERE id = $1', [legacyFixtureId]);
      const beforeHash = createHash('sha256').update(JSON.stringify(before.rows[0].row)).digest('hex');
      const source = { kind: 'KNOWLEDGE_PATH', id: legacyFixtureId };
      const preview = await request<any>(`${api}/preview`, 'POST', { mode: 'LEGACY', source }, 'scenario'); expect(preview.status).toBe(200);
      const created = await request<PersonalRoadmapCommandAck>(api, 'POST', { mode: 'LEGACY', title: 'Imported legacy snapshot', commandId: randomUUID(), sourceFingerprint: preview.data.sourceFingerprint,
        legacy: { source, mappings: [], includeHistoricalLinks: [], copyNotes: false } }, 'scenario');
      expect(created.status).toBe(201); ownedPlans.add(created.data.planId);
      const after = await db.query('SELECT to_jsonb(p) AS row FROM knowledge_learning_paths p WHERE id = $1', [legacyFixtureId]);
      const afterHash = createHash('sha256').update(JSON.stringify(after.rows[0].row)).digest('hex'); expect(afterHash).toBe(beforeHash);
      const plan = (await request<PersonalRoadmapView>(`${api}/${created.data.planId}`, 'GET', undefined, 'scenario')).data;
      expect(plan.document.legacyImport).toMatchObject({ kind: 'KNOWLEDGE_PATH', sourceId: legacyFixtureId, sourceFingerprint: preview.data.sourceFingerprint });
      expect(plan.document.placements).toHaveLength(0);
    } finally { await db.end(); }
  }, 90_000);
  it.each([50, 200])('persists and reads %i labeled private placements without truncation', async size => {
    const plan = await blank(); const document: PersonalRoadmapDocument = structuredClone(plan.document);
    for (let i = 0; i < size; i++) { const id = randomUUID(); document.privateItems.push({ id, title: `Development size fixture ${i}`, description: '' }); document.placements.push({ id: `private.${id}`, ref: { kind: 'PRIVATE', privateItemId: id }, groupId: document.groups[0].id, importance: 'REQUIRED', context: '', order: i }); }
    const started = performance.now();
    const saved = await request(`${api}/${plan.id}`, 'PUT', { commandId: randomUUID(), expectedRevision: 1, title: plan.title, document }); expect(saved.status).toBe(200);
    const savedAt = performance.now();
    const after = (await request<PersonalRoadmapView>(`${api}/${plan.id}`)).data; expect(after.document.placements).toHaveLength(size); expect(after.document.privateItems).toHaveLength(size);
    const readAt = performance.now();
    expect(after.summary).toMatchObject({ requiredTotal: size, percent: 0 });
    // Bounded observation, not the deferred R7 timing/SLA gate.
    const placementId = document.placements[size - 1].id;
    expect((await request(`${api}/${plan.id}/items/${encodeURIComponent(placementId)}`)).data.kind).toBe('PRIVATE');
    const openedAt = performance.now();
    const progress = await request(`${api}/${plan.id}/progress`, 'PUT', { commandId: randomUUID(), expectedPlanRevision: after.revision, expectedProgressRevision: after.progress.progressRevision, statusChange: { placementId, status: 'COMPLETED' }, cursorPlacementId: placementId });
    expect(progress.status).toBe(200);
    console.info(JSON.stringify({ scope: 'R4 development fixture', size, payloadBytes: Buffer.byteLength(JSON.stringify(document)), saveMs: Math.round(savedAt - started), detailMs: Math.round(readAt - savedAt), itemMs: Math.round(openedAt - readAt), progressMs: Math.round(performance.now() - openedAt) }));
  }, 90_000);
});
