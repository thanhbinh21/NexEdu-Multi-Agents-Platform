import { beforeAll, describe, expect, it } from 'vitest';
import { loadDevelopmentIdentityEnv, resolveDevelopmentIdentities } from '../../scripts/lib/development-identities.cjs';
import { resolveAndVerifyDevelopmentTargets } from '../../scripts/lib/development-targets.mjs';
import type { RoadmapCatalogSnapshot, RoadmapProgressStatus, RoadmapProgressView } from '../../packages/types/src/roadmap.js';

const tokens: Record<string, string> = {};
type Result<T = any> = { status: number; body: { success: boolean; code: number; message: string; data: T | null; trace_id: string } };
async function request<T = any>(path: string, method = 'GET', body?: unknown, actor?: string, extra: Record<string, string> = {}): Promise<Result<T>> {
  const response = await fetch(`http://localhost:8000${path}`, {
    method,
    headers: { 'Content-Type': 'application/json', ...(actor ? { Authorization: `Bearer ${tokens[actor]}` } : {}), ...extra },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    signal: AbortSignal.timeout(30000),
  });
  return { status: response.status, body: await response.json() };
}
const encoded = (id: string) => encodeURIComponent(id);
type R3ProgressView = RoadmapProgressView & { skippedPlacementIds: string[]; notes: Record<string, string> };
const getProgress = async (roadmapId: string, actor = 'student') => request<R3ProgressView>(`/learning/api/roadmap-progress/${encoded(roadmapId)}`, 'GET', undefined, actor);
const patchProgress = async (roadmapId: string, input: Record<string, unknown>, actor = 'student') => request<R3ProgressView>(`/learning/api/roadmap-progress/${encoded(roadmapId)}`, 'PUT', input, actor);
const restoreContext = async (roadmapId: string, before: R3ProgressView, placementId: string, actor = 'student') => {
  const current = await getProgress(roadmapId, actor);
  expect(current.status).toBe(200);
  const saved = await patchProgress(roadmapId, {
    expectedRevision: current.body.data!.revision,
    itemId: placementIdToItem.get(`${roadmapId}:${placementId}`),
    status: before.statuses[placementIdToItem.get(`${roadmapId}:${placementId}`)!] ?? 'NOT_STARTED',
    cursorItemId: before.cursorItemId,
    choices: before.choices,
    placementId,
    skipped: before.skippedPlacementIds?.includes(placementId) ?? false,
    note: before.notes?.[placementId] ?? '',
  }, actor);
  expect(saved.status).toBe(200);
};

const placementIdToItem = new Map<string, string>();
const knownPublicRoadmapIds = new Set<string>();
type RoadmapShape = RoadmapCatalogSnapshot['dataset']['roadmaps'][number];
function placement(roadmap: RoadmapShape, itemId: string) {
  return roadmap.placements.find(row => row.itemId === itemId)!;
}
function pickSharedPair(dataset: RoadmapCatalogSnapshot['dataset']) {
  const routes = dataset.roadmaps.filter(row => row.status === 'PREVIEW' || row.status === 'SUPPORTED');
  for (let left = 0; left < routes.length; left++) for (let right = left + 1; right < routes.length; right++) {
    const shared = routes[left].placements.find(p => routes[right].placements.some(other => other.itemId === p.itemId));
    if (shared) return { first: routes[left], second: routes[right], itemId: shared.itemId };
  }
  throw new Error('Development catalog has no Item shared by two visible roadmaps');
}
function requiredPrerequisitePlacement(roadmap: RoadmapShape) {
  const relation = roadmap.relations.find(row => row.type === 'PREREQUISITE');
  if (!relation) return null;
  const target = roadmap.placements.find(row => row.id === relation.toPlacementId);
  return target ? { target, relation } : null;
}

describe.runIf(process.env.R3_RUNTIME_TEST === 'true')('R3 learner contracts through development Kong/Neon', () => {
  let dataset: RoadmapCatalogSnapshot['dataset'];
  let studentPair: ReturnType<typeof pickSharedPair>;

  beforeAll(async () => {
    process.env.NODE_ENV = 'development';
    loadDevelopmentIdentityEnv();
    await resolveAndVerifyDevelopmentTargets(['auth', 'course', 'learning']);
    const identities = resolveDevelopmentIdentities();
    const student = identities.find(identity => identity.role === 'STUDENT');
    const instructor = identities.find(identity => identity.role === 'INSTRUCTOR');
    if (!student || !instructor) throw new Error('Reusable development Student and Instructor identities are required');
    for (const [name, identity] of [['student', student], ['instructor', instructor]] as const) {
      const login = await request('/auth/login', 'POST', { email: identity.email, password: identity.password });
      expect(login.status).toBe(200);
      tokens[name] = login.body.data.accessToken;
    }
    const catalog = await request<RoadmapCatalogSnapshot>('/course/api/public/roadmaps');
    expect(catalog.status).toBe(200);
    dataset = catalog.body.data!.dataset;
    studentPair = pickSharedPair(dataset);
    for (const roadmap of dataset.roadmaps) if (roadmap.status === 'PREVIEW' || roadmap.status === 'SUPPORTED') knownPublicRoadmapIds.add(roadmap.id);
    for (const route of dataset.roadmaps) for (const row of route.placements) {
      placementIdToItem.set(`${route.id}:${row.id}`, row.itemId);
    }
  }, 90000);

  it('protects progress reads, ignores forged actor headers, and isolates status and local context per actor', async () => {
    const { first, second, itemId } = studentPair;
    expect((await request(`/learning/api/roadmap-progress/${encoded(first.id)}`)).status).toBe(401);
    expect((await request(`/learning/api/roadmap-progress/${encoded(first.id)}`, 'GET', undefined, undefined, { 'x-user-id': 'forged-student', 'x-user-role': 'STUDENT' })).status).toBe(401);
    const studentBefore = await getProgress(first.id);
    const instructorBefore = await getProgress(first.id, 'instructor');
    expect(studentBefore.status).toBe(200);
    expect(instructorBefore.status).toBe(200);
    const forged = await request<RoadmapProgressView>(`/learning/api/roadmap-progress/${encoded(first.id)}`, 'GET', undefined, 'student', { 'x-user-id': 'forged-instructor' });
    expect(forged.status).toBe(200);
    expect(forged.body.data).toEqual(studentBefore.body.data);
    const firstPlacement = placement(first, itemId);
    const secondBefore = await getProgress(second.id);
    expect(secondBefore.status).toBe(200);
    try {
      const update = await patchProgress(first.id, {
        expectedRevision: studentBefore.body.data!.revision,
        itemId,
        status: 'LEARNING',
        cursorItemId: itemId,
        choices: studentBefore.body.data!.choices,
        placementId: firstPlacement.id,
        skipped: true,
        note: 'R3 integration fixture: local context only.',
      });
      expect(update.status).toBe(200);
      expect(update.body.data).toMatchObject({ statuses: { [itemId]: 'LEARNING' } });
      expect(update.body.data!.skippedPlacementIds).toContain(firstPlacement.id);
      expect(update.body.data!.notes).toMatchObject({ [firstPlacement.id]: 'R3 integration fixture: local context only.' });
      const shared = await getProgress(second.id);
      expect(shared.body.data!.statuses[itemId]).toBe('LEARNING');
      expect(shared.body.data!.skippedPlacementIds).not.toContain(placement(second, itemId).id);
      expect(shared.body.data!.notes).not.toHaveProperty(placement(second, itemId).id);
      const otherActor = await getProgress(first.id, 'instructor');
      expect(otherActor.body.data!.statuses[itemId]).toBe(instructorBefore.body.data!.statuses[itemId]);
      expect(otherActor.body.data!.notes).not.toHaveProperty(firstPlacement.id);
      expect(otherActor.body.data!.skippedPlacementIds).not.toContain(firstPlacement.id);
    } finally {
      await restoreContext(first.id, studentBefore.body.data!, firstPlacement.id);
    }
  }, 90000);

  it('rejects unknown placements and oversized notes without advancing the global revision', async () => {
    const { first, itemId } = studentPair;
    const before = await getProgress(first.id);
    expect(before.status).toBe(200);
    const row = placement(first, itemId);
    const unknown = await patchProgress(first.id, { expectedRevision: before.body.data!.revision, placementId: 'placement.not-in-roadmap', skipped: true });
    expect(unknown.status).toBe(400);
    const afterUnknown = await getProgress(first.id);
    expect(afterUnknown.body.data!.revision).toBe(before.body.data!.revision);
    const tooLong = await patchProgress(first.id, { expectedRevision: before.body.data!.revision, placementId: row.id, note: 'x'.repeat(5001) });
    expect(tooLong.status).toBe(400);
    const afterLength = await getProgress(first.id);
    expect(afterLength.body.data!.revision).toBe(before.body.data!.revision);
  }, 90000);

  it('keeps combined writes atomic on stale CAS and does not gate progress on prerequisites', async () => {
    const { first, itemId } = studentPair;
    const before = await getProgress(first.id);
    expect(before.status).toBe(200);
    const row = placement(first, itemId);
    const staleRevision = before.body.data!.revision;
    const current = await patchProgress(first.id, { expectedRevision: staleRevision, cursorItemId: itemId });
    expect(current.status).toBe(200);
    const stale = await patchProgress(first.id, {
      expectedRevision: staleRevision,
      itemId,
      status: 'COMPLETED',
      cursorItemId: null,
      choices: {},
      placementId: row.id,
      skipped: true,
      note: 'This stale multi-field write must not partially apply.',
    });
    expect(stale.status).toBe(409);
    const afterStale = await getProgress(first.id);
    expect(afterStale.body.data!.statuses[itemId]).toBe(before.body.data!.statuses[itemId]);
    expect(afterStale.body.data!.skippedPlacementIds).toEqual(before.body.data!.skippedPlacementIds);
    expect(afterStale.body.data!.notes).toEqual(before.body.data!.notes);
    const target = requiredPrerequisitePlacement(first);
    if (target) {
      const beforeTarget = afterStale.body.data!;
      try {
        const noGate = await patchProgress(first.id, { expectedRevision: beforeTarget.revision, itemId: target.target.itemId, status: 'LEARNING' });
        expect(noGate.status).toBe(200);
        expect(noGate.body.data!.statuses[target.target.itemId]).toBe('LEARNING');
      } finally {
        const latest = await getProgress(first.id);
        expect((await patchProgress(first.id, { expectedRevision: latest.body.data!.revision, itemId: target.target.itemId, status: beforeTarget.statuses[target.target.itemId] })).status).toBe(200);
      }
    }
    const latest = await getProgress(first.id);
    const restore = await patchProgress(first.id, {
      expectedRevision: latest.body.data!.revision,
      itemId,
      status: before.body.data!.statuses[itemId] as RoadmapProgressStatus,
      cursorItemId: before.body.data!.cursorItemId,
      choices: before.body.data!.choices,
      placementId: row.id,
      skipped: before.body.data!.skippedPlacementIds?.includes(row.id) ?? false,
      note: before.body.data!.notes?.[row.id] ?? '',
    });
    expect(restore.status).toBe(200);
  }, 90000);

  it('keeps local context through branch choice changes and returns actor-scoped public resume history', async () => {
    const route = dataset.roadmaps.find(row => row.choiceSets.some(choice => choice.required && choice.candidates.length > 1 && choice.candidates.every(candidate => candidate.kind === 'BRANCH')));
    if (!route) return;
    const choiceSet = route.choiceSets.find(choice => choice.required && choice.candidates.length > 1 && choice.candidates.every(candidate => candidate.kind === 'BRANCH'))!;
    const firstCandidate = choiceSet.candidates[0].id;
    const secondCandidate = choiceSet.candidates[1].id;
    const firstPlacement = route.placements.find(row => row.choiceMembership?.choiceSetId === choiceSet.id && row.choiceMembership.candidateId === firstCandidate)!;
    const secondPlacement = route.placements.find(row => row.choiceMembership?.choiceSetId === choiceSet.id && row.choiceMembership.candidateId === secondCandidate)!;
    const before = await getProgress(route.id);
    expect(before.status).toBe(200);
    const secondContextBefore = { skipped: before.body.data!.skippedPlacementIds.includes(secondPlacement.id), note: before.body.data!.notes[secondPlacement.id] ?? '' };
    try {
      const choose = await patchProgress(route.id, { expectedRevision: before.body.data!.revision, choices: { ...before.body.data!.choices, [choiceSet.id]: firstCandidate } });
      expect(choose.status).toBe(200);
      const local = await patchProgress(route.id, { expectedRevision: choose.body.data!.revision, itemId: firstPlacement.itemId, status: 'LEARNING', cursorItemId: firstPlacement.itemId, placementId: firstPlacement.id, skipped: false, note: 'Branch-local note retained across route selection.' });
      expect(local.status).toBe(200);
      const swap = await patchProgress(route.id, { expectedRevision: local.body.data!.revision, choices: { ...local.body.data!.choices, [choiceSet.id]: secondCandidate } });
      expect(swap.status).toBe(200);
      expect(swap.body.data!.statuses[firstPlacement.itemId]).toBe('LEARNING');
      expect(swap.body.data!.cursorItemId).toBe(firstPlacement.itemId);
      expect(swap.body.data!.skippedPlacementIds).not.toContain(firstPlacement.id);
      expect(swap.body.data!.notes).toMatchObject({ [firstPlacement.id]: 'Branch-local note retained across route selection.' });
      expect(swap.body.data!.skippedPlacementIds).not.toContain(secondPlacement.id);
      const history = await request<{ revision: number; entries: Array<{ roadmapId: string; cursorItemId: string | null; nextItemId: string | null; updatedAt: string }> }>('/learning/api/roadmap-progress', 'GET', undefined, 'student');
      expect(history.status).toBe(200);
      expect(history.body.data!.entries.every(entry => knownPublicRoadmapIds.has(entry.roadmapId))).toBe(true);
      const routeEntry = history.body.data!.entries.find(entry => entry.roadmapId === route.id);
      expect(routeEntry).toBeTruthy();
      expect(routeEntry!.cursorItemId).toBe(firstPlacement.itemId);
      expect(routeEntry!.nextItemId).not.toBe(firstPlacement.itemId);
      const instructorHistory = await request('/learning/api/roadmap-progress', 'GET', undefined, 'instructor');
      expect(instructorHistory.status).toBe(200);
      expect(instructorHistory.body.data!.entries).not.toContainEqual(expect.objectContaining({ roadmapId: route.id }));
    } finally {
      await restoreContext(route.id, before.body.data!, firstPlacement.id);
      const current = await getProgress(route.id);
      expect((await patchProgress(route.id, { expectedRevision: current.body.data!.revision, placementId: secondPlacement.id, skipped: secondContextBefore.skipped, note: secondContextBefore.note })).status).toBe(200);
    }
  }, 90000);
});
