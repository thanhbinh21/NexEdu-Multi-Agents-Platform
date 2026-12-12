import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import pg from 'pg';
import { createDevelopmentSession, loadDevelopmentIdentityEnv, resolveDevelopmentIdentities } from '../../scripts/lib/development-identities.cjs';
import { resolveAndVerifyDevelopmentTargets } from '../../scripts/lib/development-targets.mjs';

const tokens: Record<string, string> = {};
const plans = new Set<string>();
const requests = new Set<string>();
const requestMarkers = new Set<string>();
let learningConnection = '';

async function cleanupCareerFixtures(ids: string[], planIds: string[], markers: string[]) {
  if (!learningConnection || (!ids.length && !planIds.length && !markers.length)) return;
  const db = new pg.Client({ connectionString: learningConnection, connectionTimeoutMillis: 15_000 });
  await db.connect();
  try {
    await db.query('BEGIN');
    if (planIds.length) {
      await db.query('DELETE FROM personal_roadmap_commands WHERE plan_id = ANY($1::text[])', [planIds]);
      await db.query('DELETE FROM personal_roadmaps WHERE id = ANY($1::text[])', [planIds]);
    }
    if (ids.length) {
      await db.query('DELETE FROM skill_support_request_commands WHERE request_id = ANY($1::text[])', [ids]);
      await db.query('DELETE FROM skill_support_requests WHERE id = ANY($1::text[])', [ids]);
    }
    if (markers.length) {
      const patterns = markers.map((marker) => `${marker.toLowerCase()}%`);
      await db.query('DELETE FROM skill_support_requests WHERE normalized_label LIKE ANY($1::text[])', [patterns]);
    }
    await db.query('COMMIT');
  } catch (error) {
    await db.query('ROLLBACK');
    throw error;
  } finally {
    await db.end();
  }
}
async function call(path: string, method = 'GET', input?: unknown, role = 'student') {
  const response = await fetch(`http://localhost:8000/learning${path}`, {
    method, headers: { 'Content-Type': 'application/json', ...(tokens[role] ? { Authorization: `Bearer ${tokens[role]}` } : {}) },
    ...(input === undefined ? {} : { body: JSON.stringify(input) }), signal: AbortSignal.timeout(30_000),
  });
  const body = await response.json();
  expect(body.code).toBe(response.status);
  expect(body.success).toBe(response.ok);
  expect(typeof body.trace_id).toBe('string');
  if (!response.ok) {
    if (body.data !== null) {
      if (response.status === 409 && 'suggestedTitle' in body.data) expect(body.data).toEqual({ suggestedTitle: expect.any(String) });
      else expect(body.data).toEqual({ reason: expect.any(String) });
    }
  }
  return { status: response.status, ...body };
}

describe.runIf(process.env.CAREER_RUNTIME_TEST === 'true')('career intelligence through real Kong and Learning owner', () => {
  beforeAll(async () => {
    process.env.NODE_ENV = 'development';
    loadDevelopmentIdentityEnv();
    const targets = await resolveAndVerifyDevelopmentTargets(['learning']);
    learningConnection = targets[0]!.connectionString;
    for (const identity of resolveDevelopmentIdentities().filter(identity => ['STUDENT', 'INSTRUCTOR', 'ADMIN'].includes(identity.role))) {
      const response = await fetch('http://localhost:8000/auth/login', { method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: identity.email, password: identity.password }), signal: AbortSignal.timeout(30_000) });
      expect(response.status).toBe(200);
      tokens[identity.role.toLowerCase()] ??= (await response.json()).data.accessToken;
    }
  }, 90_000);
  afterAll(async () => {
    if (process.env.E2E_PRESERVE_CAREER_FIXTURES === 'true') {
      console.info(JSON.stringify({ scope: 'career-runtime-preserved-fixtures', planIds: [...plans], supportRequestIds: [...requests] }));
      return;
    }
    await cleanupCareerFixtures([...requests], [...plans], [...requestMarkers]);
  }, 30_000);

  it.runIf(process.env.E2E_PRESERVE_CAREER_FIXTURES === 'true')('V2 atomically saves the exact owner preview, isolates other actors and replays a lost receipt', async () => {
    const session = await createDevelopmentSession({
      email: `career-owner-${randomUUID()}@nexedu.test`, password: `Development!${randomUUID()}`, name: 'Career owner API fixture',
    });
    tokens.careerOwner = session.accessToken;
    const request = (path: string, method = 'GET', input?: unknown) => call(path, method, input, 'careerOwner');
    const title = 'CV + JD — Career owner API fixture';
    const recipe = { mode: 'SKILLS', title, skills: [{ id: 'skill.sql', label: 'SQL', priority: 'MUST' }, { id: 'skill.fixture', label: 'NexEdu Fixture Language', priority: 'NICE' }],
      careerDraft: { version: 2, sourceKinds: ['CV', 'JD'] } };
    const preview = await request('/api/my-roadmaps/preview', 'POST', recipe);
    expect(preview.status).toBe(200);
    expect(preview.data.document.placements.map((placement: { ref: { kind: string } }) => placement.ref.kind).sort()).toEqual(['CANONICAL', 'PRIVATE']);
    const command = { ...recipe, commandId: randomUUID(), sourceFingerprint: preview.data.sourceFingerprint, draftFingerprint: preview.data.draftFingerprint };
    expect((await request('/api/my-roadmaps', 'POST', { ...command, draftFingerprint: '0'.repeat(64) })).status).toBe(409);
    const outcomes = await Promise.all([
      request('/api/my-roadmaps', 'POST', command),
      request('/api/my-roadmaps', 'POST', command),
    ]);
    expect(outcomes.map(({ status }) => status).sort()).toEqual([200, 201]);
    const created = outcomes.find(({ status }) => status === 201)!;
    plans.add(created.data.planId);
    expect(outcomes.find(({ status }) => status === 200)?.data).toMatchObject({ planId: created.data.planId, revision: 1, replayed: true });
    const readPath = `/api/my-roadmaps/${created.data.planId}`;
    const owned = await request(readPath);
    expect(owned.status).toBe(200);
    expect(owned.data.title).toBe(title);
    expect(owned.data.revision).toBe(1);
    expect(owned.data.document).toEqual(preview.data.document);
    expect(owned.data.progress.notes).toEqual({});
    expect((await call(readPath)).status).toBe(404);
    expect((await call(readPath, 'GET', undefined, 'guest')).status).toBe(401);
    const replay = await request('/api/my-roadmaps', 'POST', command);
    expect(replay).toMatchObject({ status: 200, data: { planId: created.data.planId, revision: 1, replayed: true } });
    expect((await request(readPath)).data.document).toEqual(owned.data.document);
  }, 90_000);

  it.each([{ kinds: ['CV'] }, { kinds: ['JD'] }, { kinds: ['CV', 'JD'] }])('standard V2 saves and reopens source kinds $kinds', async ({ kinds }) => {
    const sources = kinds.map(kind => ({ kind, text: kind === 'CV'
      ? 'Frontend Developer. Skills: React, Next.js, TypeScript, Node.js, Docker, CI/CD.'
      : 'Role: Full Stack Developer. Required React, Next.js, TypeScript, SQL. Docker preferred.' }));
    const analysis = await call('/api/roadmap-intelligence/analyze', 'POST', { version: 2, sourceRevision: 0, useAi: false, sources });
    expect(analysis.status).toBe(200);
    expect(analysis.data.provider.used).toBe(false);
    const skills = analysis.data.skills.filter((skill: any) => skill.evidence.some((evidence: any) => !evidence.negated)).map((skill: any, index: number) => ({ id: 'skill.' + index, label: skill.label, priority: skill.evidence.find((evidence: any) => !evidence.negated).priority }));
    expect(skills.length).toBeGreaterThan(0);
    const recipe = { mode: 'SKILLS', title: `Standard ${kinds.join('+')} ${randomUUID()}`, skills,
      careerDraft: { version: 2, sourceKinds: kinds } };
    const preview = await call('/api/my-roadmaps/preview', 'POST', recipe);
    expect(preview.status).toBe(200);
    const created = await call('/api/my-roadmaps', 'POST', { ...recipe, commandId: randomUUID(),
      sourceFingerprint: preview.data.sourceFingerprint, draftFingerprint: preview.data.draftFingerprint });
    expect(created.status).toBe(201);
    plans.add(created.data.planId);
    const reopened = await call(`/api/my-roadmaps/${created.data.planId}`);
    expect(reopened.status).toBe(200);
    expect(reopened.data.document).toEqual(preview.data.document);
    expect(reopened.data.document.careerSource.sourceKinds).toEqual(kinds);
    const recent = await call('/api/my-roadmaps?status=ACTIVE&origin=CV_JD&page=1&pageSize=5');
    expect(recent.status).toBe(200);
    expect(recent.data.entries.map((entry: any) => entry.id)).toContain(created.data.planId);
    expect(recent.data.entries.every((entry: any, index: number, entries: any[]) => index === 0
      || Date.parse(entries[index - 1].createdAt) >= Date.parse(entry.createdAt))).toBe(true);
  }, 60_000);

  it.each([['CV'], ['JD'], ['CV', 'JD']].map(kinds => ({ kinds })))('keeps reviewed SQL depth and intent through Vietnamese $kinds save', async ({ kinds }) => {
    const sources = kinds.map(kind => ({ kind, text: kind === 'CV'
      ? 'Lập trình viên backend. Dự án thực tế sử dụng SQL. Đang học Redis.'
      : 'Vị trí lập trình viên backend. Bắt buộc SQL. Không yêu cầu Docker.' }));
    const analysis = await call('/api/roadmap-intelligence/analyze', 'POST', { version: 2, sourceRevision: 0, useAi: false, sources });
    expect(analysis.status).toBe(200);
    expect(analysis.data.requirements).toContainEqual(expect.objectContaining({ label: 'SQL', evidenceState: 'ASSERTED' }));
    if (kinds.includes('CV')) expect(analysis.data.requirements).toContainEqual(expect.objectContaining({ label: 'Redis', evidenceState: 'UNKNOWN' }));
    if (kinds.includes('JD')) expect(analysis.data.requirements).toContainEqual(expect.objectContaining({ label: 'Docker', evidenceState: 'NOT_REQUIRED' }));
    const id = 'skill.sql';
    const items = ['sql', 'sql-safe-queries'];
    const recipe = { mode: 'SKILLS', title: `SQL ${randomUUID()}`, skills: [{ id, label: 'SQL', priority: 'MUST' }],
      careerDraft: { version: 2, sourceKinds: kinds, reviewSkillIds: [id], itemPreferences: { [id]: items } } };
    const preview = await call('/api/my-roadmaps/preview', 'POST', recipe);
    expect(preview.status).toBe(200);
    expect(preview.data.skillComposition.canonicalItems.map((item: { intent: string }) => item.intent)).toEqual(['REVIEW', 'REVIEW']);
    const saved = await call('/api/my-roadmaps', 'POST', { ...recipe, commandId: randomUUID(),
      sourceFingerprint: preview.data.sourceFingerprint, draftFingerprint: preview.data.draftFingerprint });
    expect(saved.status).toBe(201);
    plans.add(saved.data.planId);
    const reopened = await call(`/api/my-roadmaps/${saved.data.planId}`);
    expect(reopened.data.document).toEqual(preview.data.document);
    expect(reopened.data.document.skillSources[0].itemIds).toEqual(items);
  }, 60_000);

  it('requires authentication and validates public URL/body boundaries', async () => {
    expect((await call('/api/roadmap-intelligence/analyze', 'POST', { sources: [{ kind: 'GOAL', text: 'Learn Java and SQL' }] }, 'guest')).status).toBe(401);
    expect((await call('/api/roadmap-intelligence/import-jd-url', 'POST', { url: 'https://169.254.169.254/latest/meta-data/' })).status).toBe(400);
    const oversized = await call('/api/roadmap-intelligence/analyze', 'POST', { sources: [{ kind: 'CV', text: 'x'.repeat(140_000) }] });
    expect(oversized.status).toBe(413);
  }, 45_000);

  it('analyzes reviewed skills without mastery writes and recommends a real base', async () => {
    const other = await createDevelopmentSession({
      email: `career-clone-reader-${randomUUID()}@nexedu.test`, password: `Development!${randomUUID()}`, name: 'Career clone isolation fixture',
    });
    tokens.otherLearner = other.accessToken;
    const analysis = await call('/api/roadmap-intelligence/analyze', 'POST', { sources: [{ kind: 'JD', text: 'Required: Java and SQL. Nice to have: Redis.' }] });
    expect(analysis.status).toBe(200);
    expect(analysis.data.provider.used).toBe(false);
    expect(analysis.data.requirements.length).toBeGreaterThan(0);
    const requirements = analysis.data.requirements.map((requirement: any) => ({ ...requirement, confirmed: true, intent: 'LEARN' }));
    const match = await call('/api/roadmap-intelligence/match', 'POST', { requirements });
    expect(match.status).toBe(200);
    expect(match.data.recommendations.length).toBeGreaterThan(0);
    expect(match.data.recommendations.length).toBeLessThanOrEqual(3);
    const base = match.data.recommendations[0];
    expect(base.totalWeight).toBeGreaterThan(0);
    const preview = await call('/api/my-roadmaps/preview', 'POST', { mode: 'CLONE', sourceRoadmapId: base.roadmapId, selectedChoices: base.selectedChoices });
    expect(preview.status).toBe(200);
    const input = { commandId: randomUUID(), mode: 'CLONE', title: `Career development integration ${randomUUID().slice(0, 8)}`, sourceRoadmapId: base.roadmapId,
      selectedChoices: base.selectedChoices, sourceFingerprint: preview.data.sourceFingerprint, proposalId: preview.data.proposalId,
      ...(base.expectedMapping ? { expectedMapping: base.expectedMapping } : {}) };
    const created = await call('/api/my-roadmaps', 'POST', input);
    expect(created.status).toBe(201);
    plans.add(created.data.planId);
    const replay = await call('/api/my-roadmaps', 'POST', input);
    expect(replay.status).toBe(200);
    expect(replay.data.planId).toBe(created.data.planId);
    expect((await call(`/api/my-roadmaps/${created.data.planId}`, 'GET', undefined, 'otherLearner')).status).toBe(404);
    const view = await call(`/api/my-roadmaps/${created.data.planId}`);
    expect(view.status).toBe(200);
    expect(view.data.document.placements.some((placement: any) => placement.ref.kind === 'CANONICAL')).toBe(true);
    const first = view.data.document.placements.find((placement: any) => placement.ref.kind === 'CANONICAL');
    const item = await call(`/api/my-roadmaps/${created.data.planId}/items/${first.id}`);
    expect(item.status).toBe(200);
    expect(item.data.kind).toBe('CANONICAL');
    expect(item.data.view.item.content.outcomes.length).toBeGreaterThan(0);
  }, 90_000);

  it('keeps unsupported nodes information-only and persists idempotent owner-isolated support requests', async () => {
    const created = await call('/api/my-roadmaps', 'POST', { commandId: randomUUID(), mode: 'BLANK', title: 'Unsupported information development fixture ' + randomUUID() });
    expect(created.status).toBe(201);
    plans.add(created.data.planId);
    const view = await call(`/api/my-roadmaps/${created.data.planId}`);
    const privateId = randomUUID(), placementId = `private.${privateId}`;
    const document = view.data.document;
    document.privateItems.push({ id: privateId, title: 'Uncatalogued quantum widget', description: '', purpose: 'UNSUPPORTED_SKILL' });
    document.placements.push({ id: placementId, ref: { kind: 'PRIVATE', privateItemId: privateId }, groupId: document.groups[0].id,
      order: 0, importance: 'REQUIRED', context: '' });
    for (const uppercaseDefinition of [true, false]) {
      const forged = structuredClone(document);
      if (uppercaseDefinition) forged.privateItems[0].id = privateId.toUpperCase();
      else forged.placements[0].ref.privateItemId = privateId.toUpperCase();
      expect((await call(`/api/my-roadmaps/${created.data.planId}`, 'PUT', { commandId: randomUUID(), expectedRevision: view.data.revision, title: view.data.title, document: forged })).status).toBe(400);
    }
    const saved = await call(`/api/my-roadmaps/${created.data.planId}`, 'PUT', { commandId: randomUUID(), expectedRevision: view.data.revision, title: view.data.title, document });
    expect(saved.status, saved.message).toBe(200);
    const current = await call(`/api/my-roadmaps/${created.data.planId}`);
    expect(current.data.summary.requiredTotal).toBe(0);
    expect(current.data.summary.percent).toBeNull();
    const forged = await call(`/api/my-roadmaps/${created.data.planId}/progress`, 'PUT', { commandId: randomUUID(), expectedPlanRevision: current.data.revision,
      expectedProgressRevision: current.data.progress.progressRevision, statusChange: { placementId, status: 'COMPLETED' } });
    expect(forged.status).toBe(400);
    const input = { commandId: randomUUID(), skillLabel: `Career fixture ${randomUUID()}` };
    const request = await call('/api/skill-support-requests', 'POST', input);
    expect([200, 201]).toContain(request.status);
    requests.add(request.data.id);
    const retry = await call('/api/skill-support-requests', 'POST', input);
    expect(retry.data.id).toBe(request.data.id);
    const other = await call('/api/skill-support-requests', 'GET', undefined, 'instructor');
    expect(JSON.stringify(other.data)).not.toContain(request.data.id);
    expect((await call('/api/admin/skill-support-requests', 'GET', undefined, 'student')).status).toBe(403);
    expect((await call('/api/admin/skill-support-requests', 'GET', undefined, 'admin')).status).toBe(200);
  }, 90_000);

  it('looks up old normalized requests, paginates the backlog and rejects concurrent or empty resolutions', async () => {
    const marker = `stabilization-${randomUUID()}`;
    requestMarkers.add(marker);
    const created = await call('/api/skill-support-requests', 'POST', { commandId: randomUUID(), skillLabel: `${marker} Spring   Boot` });
    expect(created.status).toBe(201);
    requests.add(created.data.id);
    const bulkIds = Array.from({ length: 55 }, () => randomUUID());
    const labels = bulkIds.map((_, index) => `${marker} queue ${index}`);
    bulkIds.forEach(id => requests.add(id));
    const db = new pg.Client({ connectionString: learningConnection });
    await db.connect();
    try {
      // Bounded fixtures in the existing owner DB exercise normalized lookup and max pageSize=50 pagination.
      await db.query('UPDATE skill_support_requests SET updated_at = $2 WHERE id = $1', [created.data.id, new Date('2020-01-01T00:00:00Z')]);
      await db.query('INSERT INTO skill_support_requests (id, owner_id, command_id, payload_hash, label, normalized_label, status, created_at, updated_at) SELECT fixture.id, original.owner_id, fixture.id, repeat(\'0\', 64), fixture.label, fixture.label, \'OPEN\', NOW(), NOW() FROM unnest($1::text[], $2::text[]) AS fixture(id, label) CROSS JOIN skill_support_requests original WHERE original.id = $3', [bulkIds, labels, created.data.id]);
    } finally { await db.end(); }
    try {
      const lookup = await call(`/api/skill-support-requests/lookup?skillLabel=${encodeURIComponent(`${marker} Ｓｐｒｉｎｇ　Ｂｏｏｔ`)}`);
      expect(lookup.status).toBe(200);
      expect(lookup.data.id).toBe(created.data.id);
      const hidden = await call(`/api/skill-support-requests/lookup?skillLabel=${encodeURIComponent(`${marker} Spring Boot`)}`, 'GET', undefined, 'instructor');
      expect(hidden.data).toBeNull();
      const oversizedPage = await call(`/api/admin/skill-support-requests?search=${marker}&page=1&pageSize=51`, 'GET', undefined, 'admin');
      expect(oversizedPage.status).toBe(400);
      const first = await call(`/api/admin/skill-support-requests?search=${marker}&page=1&pageSize=50`, 'GET', undefined, 'admin');
      const second = await call(`/api/admin/skill-support-requests?search=${marker}&page=2&pageSize=50`, 'GET', undefined, 'admin');
      expect(first.data.total).toBe(56);
      expect(first.data.entries).toHaveLength(50);
      expect(second.data.entries).toHaveLength(6);
      expect(new Set([...first.data.entries, ...second.data.entries].map((entry: { id: string }) => entry.id)).size).toBe(56);
      const request = first.data.entries.find((entry: { id: string }) => entry.id === created.data.id)
        ?? second.data.entries.find((entry: { id: string }) => entry.id === created.data.id);
      const empty = await call(`/api/admin/skill-support-requests/${created.data.id}`, 'PATCH', { expectedUpdatedAt: request.updatedAt, status: 'RESOLVED', resolvedCanonicalItemIds: [] }, 'admin');
      expect(empty.status).toBe(400);
      const outcomes = await Promise.all([
        call(`/api/admin/skill-support-requests/${created.data.id}`, 'PATCH', { expectedUpdatedAt: request.updatedAt, status: 'CLOSED', note: 'Development concurrency A' }, 'admin'),
        call(`/api/admin/skill-support-requests/${created.data.id}`, 'PATCH', { expectedUpdatedAt: request.updatedAt, status: 'CLOSED', note: 'Development concurrency B' }, 'admin'),
      ]);
      expect(outcomes.map(outcome => outcome.status).sort()).toEqual([200, 409]);
      const resend = await call('/api/skill-support-requests', 'POST', { commandId: randomUUID(), skillLabel: `${marker} Spring Boot` });
      expect(resend.data.id).toBe(created.data.id);
      expect(resend.data.status).toBe('CLOSED');
    } finally {
      if (process.env.E2E_PRESERVE_CAREER_FIXTURES !== 'true') {
        await cleanupCareerFixtures([created.data.id, ...bulkIds], [], [marker]);
      }
    }
  }, 120_000);

  it('replays a relink once while atomically retaining context and deriving current prerequisite origin', async () => {
    const catalog = (await (await fetch('http://localhost:8000/course/api/public/roadmaps')).json()).data.dataset;
    const source = catalog.roadmaps.find((roadmap: any) => roadmap.placements.some((placement: any) => placement.itemId === 'docker'));
    const sourcePlacement = source.placements.find((placement: any) => placement.itemId === 'docker');
    const created = await call('/api/my-roadmaps', 'POST', { commandId: randomUUID(), mode: 'BLANK', title: 'Development relink context ' + randomUUID() });
    expect(created.status).toBe(201);
    const id = created.data.planId;
    plans.add(id);
    const original = (await call(`/api/my-roadmaps/${id}`)).data;
    const privateId = randomUUID(), fromPlacementId = `private.${privateId}`, toPlacementId = 'canonical.docker';
    const document = original.document;
    document.privateItems.push({ id: privateId, title: 'Docker development goal', description: '', purpose: 'UNSUPPORTED_SKILL' });
    document.placements.push({ id: fromPlacementId, ref: { kind: 'PRIVATE', privateItemId: privateId }, importance: 'OPTIONAL', order: 0, groupId: document.groups[0].id, context: 'Ôn tập: Docker' });
    expect((await call(`/api/my-roadmaps/${id}`, 'PUT', { commandId: randomUUID(), expectedRevision: 1, title: original.title, document })).status).toBe(200);
    const before = (await call(`/api/my-roadmaps/${id}`)).data;
    expect((await call(`/api/my-roadmaps/${id}/progress`, 'PUT', { commandId: randomUUID(), expectedPlanRevision: before.revision, expectedProgressRevision: before.progress.progressRevision,
      cursorPlacementId: fromPlacementId, placementContext: { placementId: fromPlacementId, note: 'Preserved development note', skipped: true } })).status).toBe(200);
    document.placements[0] = { ...document.placements[0], id: toPlacementId, ref: { kind: 'CANONICAL', itemId: 'docker' } };
    const input = { commandId: randomUUID(), expectedRevision: before.revision, title: before.title, document,
      originRequests: [{ placementId: toPlacementId, roadmapId: source.id, sourcePlacementId: sourcePlacement.id }], placementReplacements: [{ fromPlacementId, toPlacementId }] };
    const saved = await call(`/api/my-roadmaps/${id}`, 'PUT', input);
    expect(saved.status).toBe(200);
    const replay = await call(`/api/my-roadmaps/${id}`, 'PUT', input);
    expect(replay.data).toMatchObject({ replayed: true, revision: saved.data.revision });
    const after = (await call(`/api/my-roadmaps/${id}`)).data;
    expect(after.progress.notes[toPlacementId]).toBe('Preserved development note\n\n[Ghi chú bối cảnh]: Ôn tập: Docker');
    expect(after.progress.skippedPlacementIds).toContain(toPlacementId);
    expect(after.progress.cursorPlacementId).toBe(toPlacementId);
    expect(after.document.placements[0]).toMatchObject({ importance: 'OPTIONAL', context: 'Ôn tập: Docker', origin: { roadmapId: source.id, placementId: sourcePlacement.id } });
    expect(after.document.privateItems).toEqual(document.privateItems);
    expect(after.currentPrerequisites).toHaveProperty(toPlacementId);
  }, 90_000);

  it.runIf(process.env.CAREER_PROVIDER_RUNTIME_TEST === 'true')('runs four bounded synthetic provider comparisons with grounded outputs and truthful fallback', async () => {
    const capabilities = await call('/api/roadmap-intelligence/capabilities');
    expect(capabilities.status).toBe(200);
    const provider = capabilities.data.provider;
    expect(provider.configured).toBe(true);
    expect(provider.consentTermsAvailable).toBe(true);
    const catalog = (await (await fetch('http://localhost:8000/course/api/public/roadmaps')).json()).data.dataset;
    const publicIds = new Set(catalog.items.map((item: { id: string }) => item.id));
    const inputs = [
      { kind: 'JD', text: 'Required: Java and SQL. Nice to have: Redis.' },
      { kind: 'CV', text: 'No experience with Docker. Built a TypeScript interface.' },
    ];
    const results = [];
    for (let repeat = 0; repeat < 2; repeat++) for (const source of inputs) {
      const analyzed = await call('/api/roadmap-intelligence/analyze', 'POST', {
        sources: [source], useAi: true, requestId: randomUUID(), commandId: randomUUID(),
        consent: { accepted: true, provider: provider.id, model: provider.model, termsVersion: provider.consentTermsVersion },
      });
      expect(analyzed.status).toBe(200);
      expect(analyzed.data.provider.requested).toBe(true);
      expect(typeof analyzed.data.provider.used).toBe('boolean');
      if (!analyzed.data.provider.used) expect(analyzed.data.provider.reason).toBeTruthy();
      for (const requirement of analyzed.data.requirements) {
        expect(requirement.start).toBeGreaterThanOrEqual(0);
        expect(requirement.end).toBeLessThanOrEqual(source.text.length);
        expect(source.text.slice(requirement.start, requirement.end)).toBe(requirement.label);
      }
      const matched = await call('/api/roadmap-intelligence/match', 'POST', {
        requirements: analyzed.data.requirements.map((requirement: any) => ({ ...requirement, confirmed: true, intent: source.kind === 'CV' ? 'REVIEW' : 'LEARN' })),
      });
      expect(matched.status).toBe(200);
      expect(matched.data.recommendations.length).toBeLessThanOrEqual(3);
      expect(matched.data.mappings.every((mapping: { itemIds: string[] }) => mapping.itemIds.every(id => publicIds.has(id)))).toBe(true);
      results.push({ repeat, sourceKind: source.kind, provider: analyzed.data.provider, labels: analyzed.data.requirements.map((requirement: any) => requirement.label), mappings: matched.data.mappings.map((mapping: any) => ({ status: mapping.status, itemIds: mapping.itemIds })) });
    }
    console.info(JSON.stringify({ scope: 'development synthetic provider comparison, four calls maximum; not human validation or AI qualification', casesExpected: 4, casesRecorded: results.length, results }));
  }, 180_000);
});
