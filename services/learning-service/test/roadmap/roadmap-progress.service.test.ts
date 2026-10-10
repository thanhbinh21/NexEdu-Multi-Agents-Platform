import { describe, expect, it, vi } from 'vitest';
import { RoadmapProgressService } from '../../src/roadmap/roadmap-progress.service.js';
import * as roadmapClient from '../../src/roadmap/course-roadmap-client.js';

type Row = Record<string, any>;
const roadmapRows = [
  { id: 'roadmap.backend', slug: 'backend', kind: 'ROLE_BASED', title: 'Backend', description: 'Backend path', groups: [], alternatives: [], branches: [], placements: [
    { itemId: 'item.shared', groupId: 'group.core', order: 0, importance: 'REQUIRED', context: 'Shared' },
    { itemId: 'item.second', groupId: 'group.core', order: 1, importance: 'REQUIRED', context: 'Second' },
  ], relations: [] },
  { id: 'roadmap.data', slug: 'data', kind: 'SKILL_BASED', title: 'Data', description: 'Data path', groups: [], alternatives: [], branches: [], placements: [
    { itemId: 'item.shared', groupId: 'group.core', order: 0, importance: 'REQUIRED', context: 'Shared elsewhere' },
  ], relations: [] },
];
const snapshot = { catalogRevision: 2, dataset: { id: 'catalog', schemaVersion: 1, sources: [], resources: [], items: [], roadmaps: roadmapRows } };

function createProgressStore() {
  const statuses = new Map<string, Row>();
  const cursors = new Map<string, Row>();
  const state = { revision: 0 };
  const statusKey = (row: Row) => `${row.userId}:${row.catalogRevision}:${row.itemId}`;
  const cursorKey = (row: Row) => `${row.userId}:${row.catalogRevision}:${row.roadmapId}`;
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
      findMany: vi.fn(async ({ where }: Row) => [...statuses.values()].filter(row => row.userId === where.userId && row.catalogRevision === where.catalogRevision)),
      upsert: vi.fn(async ({ where, create, update }: Row) => {
        const id = statusKey(where.userId_catalogRevision_itemId);
        const row = statuses.has(id) ? { ...statuses.get(id), ...update } : create;
        statuses.set(id, row);
        return row;
      }),
      deleteMany: vi.fn(async ({ where }: Row) => ({ count: statuses.delete(statusKey(where)) ? 1 : 0 })),
    },
    roadmapCursor: {
      findUnique: vi.fn(async ({ where }: Row) => cursors.get(cursorKey(where.userId_catalogRevision_roadmapId)) ?? null),
      create: vi.fn(async ({ data }: Row) => { cursors.set(cursorKey(data), data); return data; }),
      update: vi.fn(async ({ where, data }: Row) => { const row = cursors.get(cursorKey(where.userId_catalogRevision_roadmapId)); Object.assign(row!, data); return row; }),
    },
    $transaction: vi.fn(async (callback: (tx: Row) => Promise<unknown>) => callback(prisma)),
  };
  return { service: new RoadmapProgressService(prisma as any) };
}

describe('RoadmapProgressService', () => {
  vi.spyOn(roadmapClient, 'getRoadmapCatalogSnapshot').mockImplementation(async revision => ({ ...snapshot, catalogRevision: revision ?? 2 } as any));

  it('shares self-reported item status across roadmaps at one catalog revision without claiming mastery', async () => {
    const { service } = createProgressStore();
    await service.updateProgress('learner-1', 'roadmap.backend', { catalogRevision: 2, expectedRevision: 0, itemId: 'item.shared', status: 'REVIEWED' });
    await expect(service.getProgress('learner-1', 'roadmap.data', 2)).resolves.toMatchObject({
      catalogRevision: 2, roadmapId: 'roadmap.data', statuses: { 'item.shared': 'REVIEWED' }, evidenceType: 'SELF_REPORTED', affectsMastery: false,
    });
  });

  it('rejects a cursor item outside its roadmap and rejects stale global progress revisions', async () => {
    const { service } = createProgressStore();
    await expect(service.updateProgress('learner-1', 'roadmap.backend', { catalogRevision: 2, expectedRevision: 0, cursorItemId: 'item.outside' }))
      .rejects.toMatchObject({ statusCode: 400 });
    await service.updateProgress('learner-1', 'roadmap.backend', { catalogRevision: 2, expectedRevision: 0, cursorItemId: 'item.shared' });
    await expect(service.updateProgress('learner-1', 'roadmap.data', { catalogRevision: 2, expectedRevision: 0, itemId: 'item.shared', status: 'COMPLETED' }))
      .rejects.toMatchObject({ statusCode: 409 });
  });

  it('accepts explicit cursor clearing without changing self-reported status', async () => {
    const { service } = createProgressStore();
    await service.updateProgress('learner-1', 'roadmap.backend', { catalogRevision: 2, expectedRevision: 0, cursorItemId: 'item.shared' });
    const result = await service.updateProgress('learner-1', 'roadmap.backend', { catalogRevision: 2, expectedRevision: 1, cursorItemId: null });
    expect(result.cursorItemId).toBeNull();
    expect(result.statuses['item.shared']).toBe('NOT_STARTED');
  });
});
