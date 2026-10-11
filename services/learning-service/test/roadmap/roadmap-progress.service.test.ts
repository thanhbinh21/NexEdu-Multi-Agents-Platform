import { describe, expect, it, vi } from 'vitest';
import { RoadmapProgressService } from '../../src/roadmap/roadmap-progress.service.js';
import * as roadmapClient from '../../src/roadmap/course-roadmap-client.js';

type Row = Record<string, any>;
const roadmapRows = [
  { id: 'roadmap.backend', status:'PREVIEW', slug: 'backend', kind: 'ROLE_BASED', title: 'Backend', description: 'Backend path', groups: [], choiceSets: [], branches: [], placements: [
    { itemId: 'item.shared', groupId: 'group.core', order: 0, importance: 'REQUIRED', context: 'Shared' },
    { itemId: 'item.second', groupId: 'group.core', order: 1, importance: 'REQUIRED', context: 'Second' },
  ], relations: [] },
  { id: 'roadmap.data', status:'PREVIEW', slug: 'data', kind: 'SKILL_BASED', title: 'Data', description: 'Data path', groups: [], choiceSets: [], branches: [], placements: [
    { itemId: 'item.shared', groupId: 'group.core', order: 0, importance: 'REQUIRED', context: 'Shared elsewhere' },
  ], relations: [] },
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
      findMany: vi.fn(async ({ where }: Row) => [...statuses.values()].filter(row => row.userId === where.userId)),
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
      create: vi.fn(async ({ data }: Row) => { cursors.set(cursorKey(data), data); return data; }),
      update: vi.fn(async ({ where, data }: Row) => { const row = cursors.get(cursorKey(where.userId_roadmapId)); Object.assign(row!, data); return row; }),
    },
    $transaction: vi.fn(async (callback: (tx: Row) => Promise<unknown>) => callback(prisma)),
  };
  return { service: new RoadmapProgressService(prisma as any), prisma };
}

describe('RoadmapProgressService', () => {
  vi.spyOn(roadmapClient, 'getRoadmapCatalogSnapshot').mockImplementation(async () => snapshot as any);

  it('omits removed cursor/choices when reading the current canonical roadmap', async () => {
    const {service,prisma}=createProgressStore();
    prisma.roadmapCursor.findUnique.mockResolvedValue({cursorItemId:'item.removed',choices:{'choice.removed':'candidate.removed'}});
    const result=await service.getProgress('learner-1','roadmap.backend');
    expect(result.cursorItemId).toBeNull();expect(result.choices).toEqual({});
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
});
