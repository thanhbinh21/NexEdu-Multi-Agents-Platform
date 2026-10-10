import { beforeEach, describe, expect, it, vi } from 'vitest';
import { RoadmapService } from '../../src/roadmap/roadmap.service.js';

type Row = Record<string, any>;

function createCatalog() {
  const state: Row = { id: 'canonical', catalogId: 'nexedu-roadmaps', revision: 0, publishedRevision: null, reviewedRevision: null, reviewedBy: null, editedBy: [], sources: [], resources: [] };
  const roadmaps = new Map<string, Row>();
  const items = new Map<string, Row>();
  const publications = new Map<number, Row>();
  const matches = (row: Row, where?: Row): boolean => !where || Object.entries(where).every(([key, value]) => {
    if (value && typeof value === 'object' && 'not' in value) return row[key] !== value.not;
    return row[key] === value;
  });
  const delegate = (table: Map<any, Row>, key: (row: Row) => any) => ({
    findMany: vi.fn(async (args: Row = {}) => [...table.values()].filter(row => matches(row, args.where))),
    findUnique: vi.fn(async (args: Row) => table.get(key(args.where))),
    findFirst: vi.fn(async (args: Row = {}) => [...table.values()].find(row => matches(row, args.where)) ?? null),
    create: vi.fn(async (args: Row) => { table.set(key(args.data), args.data); return args.data; }),
    upsert: vi.fn(async (args: Row) => {
      const id = key(args.where);
      const row = table.get(id) ?? args.create;
      Object.assign(row, table.has(id) ? args.update : {});
      table.set(id, row);
      return row;
    }),
    update: vi.fn(async (args: Row) => { const row = table.get(key(args.where)); if (!row) throw new Error('not found'); Object.assign(row, args.data); return row; }),
    updateMany: vi.fn(async (args: Row) => {
      let count = 0;
      for (const row of table.values()) if (matches(row, args.where)) { Object.assign(row, args.data); count++; }
      return { count };
    }),
    deleteMany: vi.fn(async () => ({ count: 0 })),
  });
  const prisma: Row = {
    roadmap: delegate(roadmaps, row => row.id),
    roadmapItem: delegate(items, row => row.id),
    roadmapCatalogPublication: delegate(publications, row => row.catalogRevision),
    roadmapCatalogState: {
      findUnique: vi.fn(async () => state),
      upsert: vi.fn(async (args: Row) => { if (!state.id) Object.assign(state, args.create); Object.assign(state, args.update ?? {}); return state; }),
      update: vi.fn(async (args: Row) => { Object.assign(state, args.data); return state; }),
      updateMany: vi.fn(async (args: Row) => {
        if (!matches(state, args.where)) return { count: 0 };
        for (const [field, value] of Object.entries(args.data)) Object.assign(state, { [field]: value && typeof value === 'object' && 'increment' in value ? state[field] + (value as Row).increment : value });
        return { count: 1 };
      }),
    },
    $executeRawUnsafe: vi.fn(async () => 1),
    $transaction: vi.fn(async (callback: (tx: Row) => Promise<unknown>) => callback(prisma)),
  };
  return { service: new RoadmapService(prisma as any), state, publications };
}

const dataset = {
  schemaVersion: 1 as const,
  id: 'nexedu-roadmaps',
  sources: [{ id: 'source.docs', title: 'Official docs', organization: 'Example', url: 'https://example.com/docs', version: '1', accessedAt: '2026-10-10', useBasis: 'Reference link' }],
  resources: [{ id: 'resource.free', tier: 'FREE' as const, sourceId: 'source.docs', supports: 'Core item' }],
  items: [{
    id: 'item.shared', title: 'Shared concept', summary: 'A shared canonical item.', resourceIds: ['resource.free'],
    content: {
      scope: 'Core concept', inScope: ['Core behavior'], outOfScope: ['Advanced deployment'], outcomes: ['Explain the behavior'], sourceIds: ['source.docs'],
      coreIdeas: [{ id: 'idea.core', title: 'Core idea', explanation: 'A short explanation.', sourceIds: ['source.docs'], examples: [{ title: 'Example', explanation: 'An example.' }] }],
      reviewQuestions: [{ id: 'question.core', prompt: 'What does it do?', answer: 'The core behavior.', explanation: 'This follows from the example.', coreIdeaIds: ['idea.core'] }],
    },
  }],
  roadmaps: [{
    id: 'roadmap.backend', slug: 'backend', kind: 'ROLE_BASED' as const, title: 'Backend', description: 'Backend path.',
    groups: [{ id: 'group.core', title: 'Core', order: 0 }], alternatives: [], branches: [],
    placements: [{ itemId: 'item.shared', groupId: 'group.core', order: 0, importance: 'REQUIRED' as const, context: 'Start here.' }],
    relations: [],
  }],
};

describe('RoadmapService catalog lifecycle', () => {
  let catalog: ReturnType<typeof createCatalog>;

  beforeEach(() => { catalog = createCatalog(); });

  it('keeps legacy identity as provenance without serving unreviewed historical mapping context', async () => {
    const resolver = { getPublicLegacyNode: vi.fn(), listPublic: vi.fn() };
    const service = new RoadmapService({} as any, resolver as any);
    vi.spyOn(service, 'getInternalSnapshot').mockResolvedValue({ catalogRevision: 1, dataset: {
      ...dataset, items: [{ ...dataset.items[0], legacyNodeId: 'unit.shared' }],
    } });
    const item = await service.getPublicItem('item.shared', 1);
    expect(item?.resources.map(r => r.id)).toEqual(['resource.free']);
    expect(item?.creatorResources).toEqual([]);
    expect(resolver.getPublicLegacyNode).not.toHaveBeenCalled();
    expect(resolver.listPublic).not.toHaveBeenCalled();
  });

  it('keeps core/free content available during Creator outage and hides selectors in public catalog', async () => {
    const premium = { id: 'resource.premium', tier: 'PREMIUM' as const, title: 'Supplementary', supports: 'Additional material', creatorId: 'creator', source: { kind: 'COURSE' as const, courseVersionId: 'private-version' } };
    const snapshot = { catalogRevision: 1, dataset: { ...dataset, resources: [...dataset.resources, premium], items: [{ ...dataset.items[0], resourceIds: ['resource.free', 'resource.premium'] }] } };
    const resolver = { resolvePublishedResource: vi.fn().mockRejectedValue(new Error('Creator unavailable')) };
    const service = new RoadmapService({} as any, resolver as any);
    vi.spyOn(service, 'getInternalSnapshot').mockResolvedValue(snapshot);
    const item = await service.getPublicItem('item.shared', 1);
    expect(item?.item.content).toEqual(dataset.items[0].content);
    expect(item?.resources.map(r => r.id)).toEqual(['resource.free']);
    expect(item?.creatorResources).toEqual([]);
    expect(item?.creatorResourcesUnavailable).toBe(true);
    expect(JSON.stringify(await service.listPublic())).not.toContain('private-version');
  });

  it('publishes only the reviewed revision and preserves its immutable snapshot after a later draft', async () => {
    await catalog.service.replaceDraft('admin-1', dataset, 0);
    await expect(catalog.service.publish('admin-1', 1)).rejects.toMatchObject({ statusCode: 409 });

    await catalog.service.review('reviewer-1', 1, 'Ready for technical publication');
    const firstPublish = await catalog.service.publish('admin-1', 1);
    await expect(catalog.service.publish('admin-2', 1)).resolves.toEqual(firstPublish);
    expect(catalog.publications.size).toBe(1);
    expect(catalog.publications.get(1)?.editorialAudit).toMatchObject({ reviewedBy: 'reviewer-1', reviewNote: 'Ready for technical publication', editedBy: ['admin-1'] });
    const published = await catalog.service.getInternalSnapshot(1);

    await catalog.service.replaceDraft('admin-1', { ...dataset, roadmaps: [{ ...dataset.roadmaps[0], title: 'Backend revised' }] }, 1);
    await expect(catalog.service.review('reviewer-2', 1, 'stale review')).rejects.toMatchObject({ statusCode: 409 });

    expect(published.catalogRevision).toBe(1);
    expect(published.dataset.roadmaps[0].title).toBe('Backend');
    expect(catalog.publications.get(1)?.dataset.roadmaps[0].title).toBe('Backend');
  });
});
