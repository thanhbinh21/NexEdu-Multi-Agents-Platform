import { describe, expect, it, vi } from 'vitest';
import { RoadmapProgressService } from '../../src/modules/roadmap-knowledge/roadmap/roadmap-progress.service.js';
import * as roadmapClient from '../../src/modules/roadmap-knowledge/clients/course-roadmap-client.js';

type Row = Record<string, any>;
const roadmapRows = [
  { id: 'roadmap.backend', status:'PREVIEW', slug: 'backend', kind: 'ROLE_BASED', title: 'Backend', description: 'Backend path', groups: [], choiceSets: [
    { id: 'choice.language', required: true, candidates: [{ id: 'java' }, { id: 'kotlin' }] },
    { id: 'choice.database', required: true, candidates: [{ id: 'postgres' }, { id: 'mysql' }] },
  ], branches: [], placements: [
    { id: 'placement.shared', itemId: 'item.shared', groupId: 'group.core', order: 0, importance: 'REQUIRED', context: 'Shared' },
    { id: 'placement.second', itemId: 'item.second', groupId: 'group.core', order: 1, importance: 'REQUIRED', context: 'Second', choiceMembership: { choiceSetId: 'choice.language', candidateId: 'java' } },
  ], relations: [] },
  { id: 'roadmap.data', status:'PREVIEW', slug: 'data', kind: 'SKILL_BASED', title: 'Data', description: 'Data path', groups: [], choiceSets: [], branches: [], placements: [
    { id: 'placement.data.shared', itemId: 'item.shared', groupId: 'group.core', order: 0, importance: 'REQUIRED', context: 'Shared elsewhere' },
  ], relations: [] },
  { id: 'roadmap.retired', status:'RETIRED', slug: 'old', kind: 'SKILL_BASED', title: 'Old', description: 'Retired', groups: [], choiceSets: [], branches: [], placements: [], relations: [] },
];
const snapshot = { dataset: { id: 'catalog', sources: [], resources: [], items: [], roadmaps: roadmapRows } };

function createProgressStore() {
  const statuses = new Map<string, Row>();
  const cursors = new Map<string, Row>();
  const state = { revision: 0 };
  const statusKey = (row: Row) => `${row.userId}:${row.itemId}`;
  const cursorKey = (row: Row) => `${row.userId}:${row.roadmapId}`;
  const prisma: Row = {
    roadmapProgressState: {
      findUnique: vi.fn(async () => state), upsert: vi.fn(async () => state),
      updateMany: vi.fn(async ({ where, data }: Row) => {
        if (state.revision !== where.revision) return { count: 0 };
        state.revision += data.revision.increment;
        return { count: 1 };
      }),
    },
    roadmapItemProgress: {
      findMany: vi.fn(async ({ where }: Row) => [...statuses.values()].filter(row => row.userId === where.userId && (!where.itemId?.in || where.itemId.in.includes(row.itemId)))),
      upsert: vi.fn(async ({ where, create, update }: Row) => {
        const id = statusKey(where.userId_itemId);
        const row = statuses.has(id) ? { ...statuses.get(id), ...update } : create;
        statuses.set(id, row);
        return row;
      }),
      deleteMany: vi.fn(async ({ where }: Row) => ({ count: statuses.delete(statusKey(where)) ? 1 : 0 })),
    },
    roadmapCursor: {
      findUnique: vi.fn(async ({ where }: Row) => cursors.get(cursorKey(where.userId_roadmapId)) ?? null),
      findMany: vi.fn(async ({ where, take }: Row) => [...cursors.values()].filter(row => row.userId === where.userId).sort((a,b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime()).slice(0, take)),
      create: vi.fn(async ({ data }: Row) => { const row = { ...data, updatedAt: new Date() }; cursors.set(cursorKey(row), row); return row; }),
      update: vi.fn(async ({ where, data }: Row) => { const row = cursors.get(cursorKey(where.userId_roadmapId)); Object.assign(row!, data); return row; }),
    },
    $transaction: vi.fn(async (callback: (tx: Row) => Promise<unknown>) => callback(prisma)),
  };
  return { service: new RoadmapProgressService(prisma as any), prisma, statuses };
}

describe('RoadmapProgressService', () => {
  vi.spyOn(roadmapClient, 'getRoadmapCatalogSnapshot').mockImplementation(async () => snapshot as any);
  vi.spyOn(roadmapClient, 'getPublicRoadmapCatalog').mockImplementation(async () => snapshot as any);

  it('rejects progress writes for Items only present on unreleased internal branches', async () => {
    const internal = structuredClone(snapshot);
    internal.dataset.roadmaps[0].placements.push({ id: 'placement.draft', itemId: 'item.draft', groupId: 'group.core', order: 2, importance: 'REQUIRED', context: 'Unreleased' } as any);
    vi.mocked(roadmapClient.getRoadmapCatalogSnapshot).mockResolvedValueOnce(internal as any);
    const { service, prisma } = createProgressStore();
    await expect(service.updateProgress('learner-1', 'roadmap.backend', { expectedRevision: 0, itemId: 'item.draft', status: 'COMPLETED' })).rejects.toMatchObject({ statusCode: 400 });
    expect(prisma.roadmapItemProgress.upsert).not.toHaveBeenCalled();
  });

  it('omits removed cursor/choices when reading the current canonical roadmap', async () => {
    const {service,prisma}=createProgressStore();
    prisma.roadmapCursor.findUnique.mockResolvedValue({cursorItemId:'item.removed',choices:{'choice.removed':'candidate.removed'}});
    const result=await service.getProgress('learner-1','roadmap.backend');
    expect(result.cursorItemId).toBeNull();expect(result.choices).toEqual({});
  });

  it('scopes roadmap status reads to snapshot canonical Items without deleting removed Item rows', async () => {
    const { service, prisma, statuses } = createProgressStore();
    statuses.set('learner-1:item.removed', { userId: 'learner-1', itemId: 'item.removed', status: 'COMPLETED' });
    const current = await service.getProgress('learner-1', 'roadmap.backend');
    expect(current.statuses).not.toHaveProperty('item.removed');
    expect(prisma.roadmapItemProgress.findMany).toHaveBeenCalledWith({ where: { userId: 'learner-1', itemId: { in: ['item.shared', 'item.second'] } } });
    expect(statuses.get('learner-1:item.removed')).toMatchObject({ status: 'COMPLETED' });
  });

  it('scopes history reads to the union of current catalog Items and leaves removed Item rows intact', async () => {
    const { service, prisma, statuses } = createProgressStore();
    statuses.set('learner-1:item.removed', { userId: 'learner-1', itemId: 'item.removed', status: 'COMPLETED' });
    await service.getHistory('learner-1');
    expect(prisma.roadmapItemProgress.findMany).toHaveBeenCalledWith({ where: { userId: 'learner-1', itemId: { in: ['item.shared', 'item.second'] } } });
    expect(statuses.get('learner-1:item.removed')).toMatchObject({ status: 'COMPLETED' });
  });

  it('shares self-reported item status across roadmaps by stable ID without claiming mastery', async () => {
    const { service } = createProgressStore();
    await service.updateProgress('learner-1', 'roadmap.backend', { expectedRevision: 0, itemId: 'item.shared', status: 'REVIEWED' });
    await expect(service.getProgress('learner-1', 'roadmap.data')).resolves.toMatchObject({
      roadmapId: 'roadmap.data', statuses: { 'item.shared': 'REVIEWED' }, evidenceType: 'SELF_REPORTED', affectsMastery: false,
    });
  });

  it('rejects a cursor item outside its roadmap and rejects stale global progress revisions', async () => {
    const { service } = createProgressStore();
    await expect(service.updateProgress('learner-1', 'roadmap.backend', { expectedRevision: 0, cursorItemId: 'item.outside' }))
      .rejects.toMatchObject({ statusCode: 400 });
    await service.updateProgress('learner-1', 'roadmap.backend', { expectedRevision: 0, cursorItemId: 'item.shared' });
    await expect(service.updateProgress('learner-1', 'roadmap.data', { expectedRevision: 0, itemId: 'item.shared', status: 'COMPLETED' }))
      .rejects.toMatchObject({ statusCode: 409 });
  });

  it('accepts explicit cursor clearing without changing self-reported status', async () => {
    const { service } = createProgressStore();
    await service.updateProgress('learner-1', 'roadmap.backend', { expectedRevision: 0, cursorItemId: 'item.shared' });
    const result = await service.updateProgress('learner-1', 'roadmap.backend', { expectedRevision: 1, cursorItemId: null });
    expect(result.cursorItemId).toBeNull();
    expect(result.statuses['item.shared']).toBe('NOT_STARTED');
  });

  it('stores skip and notes by roadmap placement, with empty note deleting only that placement note', async () => {
    const { service } = createProgressStore();
    const first = await service.updateProgress('learner-1', 'roadmap.backend', { expectedRevision: 0, itemId: 'item.shared', status: 'LEARNING', cursorItemId: 'item.second', choices: { 'choice.language': 'java' }, placementId: 'placement.shared', skipped: true, note: 'Review later' });
    expect(first).toMatchObject({ statuses: { 'item.shared': 'LEARNING' }, cursorItemId: 'item.second', choices: { 'choice.language': 'java' }, skippedPlacementIds: ['placement.shared'], notes: { 'placement.shared': 'Review later' } });
    const otherRoadmap = await service.getProgress('learner-1', 'roadmap.data');
    expect(otherRoadmap).toMatchObject({ skippedPlacementIds: [], notes: {} });
    await service.updateProgress('learner-1', 'roadmap.backend', { expectedRevision: 1, placementId: 'placement.shared', note: '' });
    await expect(service.getProgress('learner-1', 'roadmap.backend')).resolves.toMatchObject({ skippedPlacementIds: ['placement.shared'], notes: {} });
  });

  it('rejects malformed or unknown placement context and notes over 5000 characters', async () => {
    const { service } = createProgressStore();
    for (const input of [
      { expectedRevision: 0, placementId: 'unknown', skipped: true },
      { expectedRevision: 0, placementId: 'placement.shared' },
      { expectedRevision: 0, placementId: 'placement.shared', note: 'x'.repeat(5001) },
      { expectedRevision: 0, placementId: 'placement.shared', skipped: 'true' },
      { expectedRevision: 0, userId: 'other', cursorItemId: 'item.shared' },
    ]) await expect(service.updateProgress('learner-1', 'roadmap.backend', input)).rejects.toMatchObject({ statusCode: 400 });
  });

  it('merges independent choice changes after refresh, clears only the targeted choice, and preserves item status', async () => {
    const { service } = createProgressStore();
    await service.updateProgress('learner-1', 'roadmap.backend', {
      expectedRevision: 0, itemId: 'item.shared', status: 'LEARNING',
      choices: { 'choice.language': 'java', 'choice.database': 'postgres' },
    });
    await service.updateProgress('learner-1', 'roadmap.backend', { expectedRevision: 1, choiceChanges: { 'choice.database': 'mysql' } });
    await expect(service.updateProgress('learner-1', 'roadmap.backend', { expectedRevision: 1, choiceChanges: { 'choice.language': 'kotlin' } }))
      .rejects.toMatchObject({ statusCode: 409 });

    const retried = await service.updateProgress('learner-1', 'roadmap.backend', { expectedRevision: 2, choiceChanges: { 'choice.language': 'kotlin' } });
    expect(retried.choices).toEqual({ 'choice.language': 'kotlin', 'choice.database': 'mysql' });
    expect(retried.statuses['item.shared']).toBe('LEARNING');

    const cleared = await service.updateProgress('learner-1', 'roadmap.backend', { expectedRevision: 3, choiceChanges: { 'choice.language': null } });
    expect(cleared.choices).toEqual({ 'choice.database': 'mysql' });
    expect(cleared.statuses['item.shared']).toBe('LEARNING');
    await expect(service.getHistory('learner-1')).resolves.toMatchObject({ entries: [{ summary: { unresolvedRequiredChoices: ['choice.language'] } }] });
  });

  it('rejects invalid choice changes and full-map plus patch updates together', async () => {
    const { service } = createProgressStore();
    for (const input of [
      { expectedRevision: 0, choiceChanges: { 'choice.unknown': 'java' } },
      { expectedRevision: 0, choiceChanges: { 'choice.language': 'unknown' } },
      { expectedRevision: 0, choiceChanges: { 'choice.language': 2 } },
      { expectedRevision: 0, choices: { 'choice.language': 'java' }, choiceChanges: { 'choice.database': 'mysql' } },
    ]) await expect(service.updateProgress('learner-1', 'roadmap.backend', input)).rejects.toMatchObject({ statusCode: 400 });
  });

  it('lists only the actor current visible catalog cursors, ordered by update time', async () => {
    const { service, prisma } = createProgressStore();
    prisma.roadmapCursor.findMany.mockImplementation(async ({ where }: Row) => [
      { userId: 'learner-1', roadmapId: 'roadmap.data', cursorItemId: 'item.shared', choices: {}, updatedAt: new Date('2026-01-01') },
      { userId: 'learner-1', roadmapId: 'roadmap.backend', cursorItemId: 'item.shared', choices: {}, updatedAt: new Date('2026-02-01') },
      { userId: 'learner-1', roadmapId: 'roadmap.retired', cursorItemId: null, choices: {}, updatedAt: new Date('2026-03-01') },
      { userId: 'other', roadmapId: 'roadmap.data', cursorItemId: 'item.shared', choices: {}, updatedAt: new Date('2026-04-01') },
    ].filter(row => row.userId === where.userId).sort((a,b) => b.updatedAt.getTime() - a.updatedAt.getTime()));
    const history = await service.getHistory('learner-1');
    expect(history.entries.map((entry: Row) => entry.roadmapId)).toEqual(['roadmap.backend', 'roadmap.data']);
    expect(history.entries[0]).toMatchObject({ updatedAt: '2026-02-01T00:00:00.000Z', cursorItemId: 'item.shared', nextItemId: 'item.shared', summary: { requiredTotal: 1, unresolvedRequiredChoices: ['choice.language', 'choice.database'], percent: null } });
    expect(history.entries[1].summary).toMatchObject({ requiredTotal: 1 });
  });
});
