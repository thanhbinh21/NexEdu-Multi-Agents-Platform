import { beforeEach, describe, expect, it, vi } from 'vitest';
import { PersonalRoadmapService } from '../../src/modules/roadmap-knowledge/roadmap/personal-roadmap.service.js';
import * as catalogClient from '../../src/modules/roadmap-knowledge/clients/course-roadmap-client.js';
import { PersonalRoadmapError } from '../../src/modules/roadmap-knowledge/roadmap/personal-roadmap-command.js';
import { careerCatalogFingerprint, publicRoadmapDataset } from '@lms/types';
import { ROADMAP_DATASET } from '../../../../data/canonical/dataset.js';

const commandId = 'f159aa8a-56e8-4493-844c-ce4736133e56';
const planId = '1682db3a-7e53-4b86-b55c-11706c35e9b6';
const blankDoc = { planNote: '', groups: [{ id: 'bc7924e0-2983-46e6-b7d7-ae8aeefb6d26', title: 'Chưa phân nhóm', order: 0 }], placements: [], relations: [], branches: [], choiceSets: [], privateItems: [] };

function serviceWith(overrides: Record<string, any> = {}) {
  const receiptByKey = new Map<string, any>();
  const proposalRows = new Map<string, any>();
  const plan = { id: planId, ownerId: 'learner-a', title: 'My Plan', status: 'ACTIVE', revision: 1, sourceRoadmapId: null,
    document: blankDoc, learningState: { cursorPlacementId: null, selectedChoices: {}, skippedPlacementIds: [], notes: {}, privateStatuses: {} }, createdAt: new Date(0), updatedAt: new Date(0), archivedAt: null };
  const plansList: any[] = [];
  const command = {
    findUnique: vi.fn(async ({ where }: any) => receiptByKey.get(`${where.ownerId_commandId.ownerId}:${where.ownerId_commandId.commandId}`) ?? null),
    findFirst: vi.fn(async ({ where, orderBy }: any) => {
      const rows = [...receiptByKey.values()].filter((row: any) => (!where.ownerId || row.ownerId === where.ownerId)
        && (!where.planId || row.planId === where.planId) && (!where.operation || row.operation === where.operation));
      if (orderBy?.createdAt === 'desc') rows.reverse();
      return rows[0] ?? null;
    }),
    findMany: vi.fn(async ({ where }: any) => [...receiptByKey.values()].filter((row: any) => (!where.ownerId || row.ownerId === where.ownerId)
      && (!where.planId || row.planId === where.planId) && (!where.operation || row.operation === where.operation)).map((row: any) => ({ result: row.result }))),
    create: vi.fn(async ({ data }: any) => { receiptByKey.set(`${data.ownerId}:${data.commandId}`, data); return data; }),
  };
  const tx: any = {
    personalRoadmapProposal: {
      create: vi.fn(async ({ data }: any) => { const row = { id: 'f229aa8a-56e8-4493-844c-ce4736133e56', status: 'READY', createdAt: new Date(0), updatedAt: new Date(0), ...data }; proposalRows.set(row.id, row); return row; }),
      findFirst: vi.fn(async ({ where }: any) => [...proposalRows.values()].find((row: any) => row.ownerId === where.ownerId
        && (where.id ? row.id === where.id : row.originatingTurnId === where.originatingTurnId)) ?? null),
      updateMany: vi.fn(async ({ where, data }: any) => { const row = proposalRows.get(where.id); if (!row || row.ownerId !== where.ownerId || row.status !== where.status || where.expiresAt?.gt && row.expiresAt <= where.expiresAt.gt || where.expiresAt?.lte && row.expiresAt > where.expiresAt.lte) return { count: 0 }; Object.assign(row, data); return { count: 1 }; }),
      update: vi.fn(async ({ where, data }: any) => { const row = proposalRows.get(where.id); Object.assign(row, data); return row; }),
    },
    personalRoadmapCommand: command,
    personalRoadmap: {
      create: vi.fn(async ({ data }: any) => {
        const created = { ...plan, ...data, id: planId };
        plansList.push(created);
        return created;
      }),
      findFirst: vi.fn(async ({ where }: any) => where.id === planId && where.ownerId === 'learner-a' ? plan : plansList.find(p => p.id === where.id && (where.ownerId ? p.ownerId === where.ownerId : true)) ?? null),
      findMany: vi.fn(async ({ where, skip, take }: any) => {
        const pool = plansList;
        const rows = pool.filter(p => (!where.ownerId || p.ownerId === where.ownerId) && (!where.status || p.status === where.status) && (!where.id?.not || p.id !== where.id.not));
        return typeof skip === 'number' || typeof take === 'number' ? rows.slice(skip ?? 0, (skip ?? 0) + (take ?? rows.length)) : rows;
      }),
      count: vi.fn(async ({ where }: any) => plansList.filter(p => (!where.ownerId || p.ownerId === where.ownerId) && (!where.status || p.status === where.status)).length),
      update: vi.fn(async ({ data }: any) => Object.assign(plan, data)),
      updateMany: vi.fn(async ({ where, data }: any) => {
        const target = plansList.find(p => p.id === where.id && p.ownerId === where.ownerId) ?? (plan.id === where.id && plan.ownerId === where.ownerId ? plan : null);
        if (!target || target.revision !== where.revision || target.status !== where.status) return { count: 0 };
        Object.assign(target, data);
        return { count: 1 };
      }),
    },
    roadmapProgressState: { findUnique: vi.fn(async () => ({ revision: 7 })), upsert: vi.fn(async () => ({})), updateMany: vi.fn(async () => ({ count: 1 })) },
    roadmapItemProgress: { upsert: vi.fn(async ({ create }: any) => create), deleteMany: vi.fn(async () => ({ count: 1 })), findMany: vi.fn(async () => []) },
    goalPlan: { findFirst: vi.fn(async () => null) }, knowledgeLearningPath: { findFirst: vi.fn(async () => null) },
    $queryRaw: vi.fn(async () => []),
    $executeRaw: vi.fn(async () => 1),
  };
  const prisma: any = {
    ...tx,
    personalRoadmapCommand: command,
    personalRoadmap: tx.personalRoadmap,
    $transaction: vi.fn(async (callback: any) => callback(tx)),
    $queryRaw: vi.fn(async (_query: TemplateStringsArray, id: string, ownerId: string) => {
      const row = await tx.personalRoadmap.findFirst({ where: { id, ownerId } });
      return row ? [{ ...row, stateRevision: (await tx.roadmapProgressState.findUnique()).revision,
        rows: await tx.roadmapItemProgress.findMany() }] : [];
    }),
    ...overrides,
  };
  return { service: new PersonalRoadmapService(prisma), prisma, tx, plan, plansList, receiptByKey, proposalRows };
}

describe('PersonalRoadmapService', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.spyOn(catalogClient, 'getPublicRoadmapCatalog').mockResolvedValue({ dataset: { items: [], roadmaps: [], id: 'catalog', sources: [], resources: [], itemResourceMappings: [] } } as any);
    vi.spyOn(catalogClient, 'getPublicRoadmapItem').mockResolvedValue(null);
  });

  it('prepares a no-effect title preview against the exact active owner revision', async () => {
    const { service, prisma, plan } = serviceWith();
    const prepared = await service.prepareAgentEdit('learner-a', { commandId, mode: 'RENAME_TITLE', planId, expectedRevision: 1, title: '  New   Plan ' });

    expect(prepared.preview).toMatchObject({ kind: 'EDIT_OWNED_ROADMAP', planId, title: 'My Plan', revision: 1,
      operation: { kind: 'RENAME_TITLE', noOp: false, beforeTitle: 'My Plan', afterTitle: 'New   Plan' } });
    expect(prepared.projection).toMatchObject({ title: 'New   Plan', status: 'ACTIVE', revision: 2, sourceRoadmapId: null });
    expect(prepared.saveInput).toMatchObject({ commandId, expectedRevision: 1, title: 'New   Plan' });
    expect(plan.revision).toBe(1);
    expect(prisma.personalRoadmap.updateMany).not.toHaveBeenCalled();

    const noOp = await service.prepareAgentEdit('learner-a', { commandId: 'f259aa8a-56e8-4493-844c-ce4736133e56',
      mode: 'RENAME_TITLE', planId, expectedRevision: 1, title: 'My Plan' });
    expect(noOp.preview).toMatchObject({ operation: { kind: 'RENAME_TITLE', noOp: true } });
  });

  it('denies roadmap edit preparation for another actor or a stale plan revision', async () => {
    const { service, plan } = serviceWith();
    await expect(service.prepareAgentEdit('learner-b', { commandId, mode: 'RENAME_TITLE', planId, expectedRevision: 1, title: 'New Plan' }))
      .rejects.toMatchObject({ code: 'PLAN_NOT_FOUND' });
    plan.revision = 2;
    await expect(service.prepareAgentEdit('learner-a', { commandId, mode: 'RENAME_TITLE', planId, expectedRevision: 1, title: 'New Plan' }))
      .rejects.toMatchObject({ code: 'REVISION_CONFLICT' });
  });

  it('prepares V2 Item Add against the exact owner target and server catalog provenance without changing data', async () => {
    const { service, plan, prisma } = serviceWith();
    plan.document = { ...blankDoc, placements: [{ id: 'canonical.java', ref: { kind: 'CANONICAL', itemId: 'java' },
      groupId: blankDoc.groups[0].id, order: 0, importance: 'REQUIRED', context: '' }] };
    const sourceRoadmap = { id: 'roadmap.backend', status: 'SUPPORTED', placements: [
      { id: 'placement.docker', itemId: 'docker', groupId: 'group.source', order: 0, importance: 'RECOMMENDED' },
    ], relations: [] };
    vi.mocked(catalogClient.getPublicRoadmapCatalog).mockResolvedValue({ dataset: { id: 'catalog-v1', roadmaps: [sourceRoadmap],
      items: [{ id: 'docker', title: 'Docker', summary: 'Containers' }], sources: [], resources: [], itemResourceMappings: [] } } as any);
    const recipe = { schemaVersion: 2 as const, commandId, planId, expectedRevision: 1, mode: 'ITEM_ADD' as const, itemId: 'docker',
      sourceRoadmapId: 'roadmap.backend', sourcePlacementId: 'placement.docker', groupId: blankDoc.groups[0].id,
      importance: 'RECOMMENDED' as const, context: 'Container practice' };

    const prepared = await service.prepareAgentEdit('learner-a', recipe);
    expect(prepared.preview.operation).toMatchObject({ kind: 'ITEM_ADD', addedPlacement: { placementId: 'canonical.docker', itemId: 'docker' } });
    expect(prepared.saveInput).toMatchObject({ expectedRevision: 1, originRequests: [{ placementId: 'canonical.docker',
      roadmapId: 'roadmap.backend', sourcePlacementId: 'placement.docker' }] });
    expect(prepared.saveInput.document.placements.find((placement: any) => placement.id === 'canonical.docker')).toMatchObject({
      ref: { kind: 'CANONICAL', itemId: 'docker' }, groupId: blankDoc.groups[0].id, context: 'Container practice',
    });
    expect(prepared.saveInput.document.placements.find((placement: any) => placement.id === 'canonical.docker')?.origin).toBeUndefined();
    expect(prepared.sourceFingerprint).toMatch(/^[a-f0-9]{64}$/u);
    expect(prepared.recipeHash).toMatch(/^[a-f0-9]{64}$/u);
    expect(plan.revision).toBe(1);
    expect(prisma.personalRoadmap.updateMany).not.toHaveBeenCalled();

    await expect(service.prepareAgentEdit('learner-b', recipe)).rejects.toMatchObject({ code: 'PLAN_NOT_FOUND' });
    await expect(service.prepareAgentEdit('learner-a', { ...recipe, planId: '2682db3a-7e53-4b86-b55c-11706c35e9b6' }))
      .rejects.toMatchObject({ code: 'PLAN_NOT_FOUND' });
    await expect(service.prepareAgentEdit('learner-a', { ...recipe, sourceRoadmapId: 'roadmap.other' })).rejects.toMatchObject({ code: 'INVALID_REFERENCE' });
    plan.revision = 2;
    await expect(service.prepareAgentEdit('learner-a', recipe)).rejects.toMatchObject({ code: 'REVISION_CONFLICT' });
  });

  it('aborts Item Add if the owner save snapshot sees changed source provenance', async () => {
    const { service, plan, prisma } = serviceWith();
    const sourceRoadmap = { id: 'roadmap.backend', status: 'SUPPORTED', placements: [
      { id: 'placement.docker', itemId: 'docker', groupId: 'group.source', order: 0, importance: 'RECOMMENDED' },
    ], relations: [] };
    const catalog = (id: string) => ({ dataset: { id, roadmaps: [sourceRoadmap], items: [{ id: 'docker', title: 'Docker', summary: 'Containers' }],
      sources: [], resources: [], itemResourceMappings: [] } } as any);
    vi.mocked(catalogClient.getPublicRoadmapCatalog).mockReset().mockResolvedValueOnce(catalog('catalog-before'))
      .mockResolvedValueOnce(catalog('catalog-after'));
    const recipe = { schemaVersion: 2 as const, commandId, planId, expectedRevision: 1, mode: 'ITEM_ADD' as const, itemId: 'docker',
      sourceRoadmapId: 'roadmap.backend', sourcePlacementId: 'placement.docker', groupId: blankDoc.groups[0].id,
      importance: 'RECOMMENDED' as const };
    const prepared = await service.prepareAgentEdit('learner-a', recipe);
    const boundary = { authorize: vi.fn(async () => undefined), afterReceipt: vi.fn(async () => undefined) } as any;

    await expect(service.applyAgentEditWithBoundary('learner-a', prepared, boundary)).rejects.toMatchObject({ code: 'SOURCE_CHANGED' });
    expect(boundary.authorize).not.toHaveBeenCalled();
    expect(plan.revision).toBe(1);
    expect(prisma.personalRoadmap.updateMany).not.toHaveBeenCalled();
    expect(prisma.personalRoadmapCommand.create).not.toHaveBeenCalled();
  });

  it('searches owned plans with title and public Item filters combined and omits private fields', async () => {
    const { service, plansList } = serviceWith();
    const plan = (id: string, title: string, status: 'ACTIVE' | 'ARCHIVED', itemId: string) => ({
      id, ownerId: 'learner-a', title, status, revision: 3, updatedAt: new Date('2026-11-01T00:00:00.000Z'),
      document: { ...blankDoc, planNote: 'private note must not be exported', privateItems: [{ id: 'local.private', title: 'secret' }],
        placements: [{ id: `placement.${id}`, groupId: blankDoc.groups[0].id, order: 0, ref: { kind: 'CANONICAL', itemId } }] },
    });
    const expectedId = '00000000-0000-4000-8000-000000000001';
    plansList.push(
      plan(expectedId, 'Docker learning path', 'ACTIVE', 'item.docker'),
      plan('00000000-0000-4000-8000-000000000002', 'Docker learning path', 'ACTIVE', 'item.java'),
      plan('00000000-0000-4000-8000-000000000003', 'Java learning path', 'ACTIVE', 'item.docker'),
      plan('00000000-0000-4000-8000-000000000004', 'Docker learning path', 'ARCHIVED', 'item.docker'),
    );
    vi.mocked(catalogClient.getPublicRoadmapCatalog).mockResolvedValue({ dataset: {
      id: 'catalog', items: [{ id: 'item.docker', title: 'Docker', summary: 'Build containers' }, { id: 'item.java', title: 'Java', summary: 'JVM basics' }],
      roadmaps: [{ id: 'roadmap.public', status: 'SUPPORTED', placements: [{ itemId: 'item.docker' }, { itemId: 'item.java' }] }],
      sources: [], resources: [], itemResourceMappings: [],
    } } as any);

    const queryOwned = service.listAgentRoadmapSummaries as unknown as (actor: string, query: Record<string, unknown>) => Promise<unknown>;
    const page = await queryOwned.call(service, 'learner-a', { version: 1, query: 'Docker', itemQuery: 'Docker', limit: 10 });

    expect(page).toMatchObject({ version: 1, status: 'OK', complete: true, omissions: [], data: [{
      id: expectedId, type: 'MY_ROADMAP', scope: 'OWNED', title: 'Docker learning path', status: 'ACTIVE', revisionOrFingerprint: 3,
      matchedItems: [{ itemRef: { kind: 'ITEM', id: 'item.docker' }, title: 'Docker', matchBasis: 'TITLE' }],
    }] });
    expect(JSON.stringify(page)).not.toContain('private note must not be exported');
    expect(JSON.stringify(page)).not.toContain('secret');
  });

  it('continues an incomplete owner search after scanning one hundred plans without a false no-match', async () => {
    const { service, prisma, plansList } = serviceWith();
    for (let index = 1; index <= 101; index += 1) plansList.push({
      id: `00000000-0000-4000-8000-${String(index).padStart(12, '0')}`, ownerId: 'learner-a',
      title: index === 101 ? 'Docker platform' : `Unrelated plan ${index}`, status: 'ACTIVE', revision: 1,
      document: blankDoc, updatedAt: new Date('2026-11-01T00:00:00.000Z'),
    });
    prisma.personalRoadmap.findMany.mockImplementation(async ({ where, select, take }: any) => {
      const rows = plansList.filter((row: any) => row.ownerId === where.ownerId && (!where.status || row.status === where.status)
        && (!where.id?.gt || row.id > where.id.gt)).sort((left: any, right: any) => left.id.localeCompare(right.id));
      if (select && 'revision' in select && !('title' in select)) return rows.map((row: any) => ({ id: row.id, revision: row.revision, status: row.status }));
      return typeof take === 'number' ? rows.slice(0, take) : rows;
    });
    const query = { version: 1 as const, query: 'Docker', limit: 10 };

    const first = await service.listAgentRoadmapSummaries('learner-a', query) as any;
    expect(first).toMatchObject({ version: 1, status: 'OK', data: [], complete: false });
    expect(first.nextCursor).toEqual(expect.any(String));
    expect(first).not.toHaveProperty('data.roadmaps');
    await expect(service.listAgentRoadmapSummaries('learner-a', { ...query, query: 'different', cursor: first.nextCursor }))
      .resolves.toEqual({ version: 1, status: 'DENIED', safeReason: 'INVALID_CURSOR', retryable: false });
    await expect(service.listAgentRoadmapSummaries('learner-b', { ...query, cursor: first.nextCursor }))
      .resolves.toEqual({ version: 1, status: 'DENIED', safeReason: 'INVALID_CURSOR', retryable: false });

    const second = await service.listAgentRoadmapSummaries('learner-a', { ...query, cursor: first.nextCursor }) as any;
    expect(second).toMatchObject({ version: 1, status: 'OK', complete: true,
      data: [{ id: '00000000-0000-4000-8000-000000000101', title: 'Docker platform' }] });
    plansList[0]!.revision += 1;
    await expect(service.listAgentRoadmapSummaries('learner-a', { ...query, cursor: first.nextCursor }))
      .resolves.toEqual({ version: 1, status: 'STALE', safeReason: 'SOURCE_CHANGED', retryable: true });
  });

  it('returns STALE when the public catalog changes during an owner search', async () => {
    const { service, plansList } = serviceWith();
    plansList.push({ id: planId, ownerId: 'learner-a', title: 'Docker plan', status: 'ACTIVE', revision: 1,
      document: blankDoc, updatedAt: new Date() } as any);
    const firstDataset = { id: 'catalog', items: [{ id: 'item.docker', title: 'Docker', summary: 'Containers' }], roadmaps: [], sources: [], resources: [], itemResourceMappings: [] };
    const changedDataset = { ...firstDataset, items: [{ id: 'item.docker', title: 'Docker', summary: 'Updated summary' }] };
    vi.mocked(catalogClient.getPublicRoadmapCatalog)
      .mockResolvedValueOnce({ dataset: firstDataset } as any)
      .mockResolvedValueOnce({ dataset: changedDataset } as any);

    await expect(service.listAgentRoadmapSummaries('learner-a', { version: 1, query: 'Docker', limit: 10 }))
      .resolves.toEqual({ version: 1, status: 'STALE', safeReason: 'SOURCE_CHANGED', retryable: true });
    expect(catalogClient.getPublicRoadmapCatalog).toHaveBeenCalledTimes(2);
  });

  it('returns STALE when the public catalog changes during an owned roadmap detail page', async () => {
    const { service, plan } = serviceWith();
    plan.document = { ...blankDoc, placements: [{ id: 'placement.docker', groupId: blankDoc.groups[0].id, order: 0,
      ref: { kind: 'CANONICAL', itemId: 'item.docker' }, importance: 'REQUIRED' }] } as any;
    const firstDataset = { id: 'catalog', items: [{ id: 'item.docker', title: 'Docker', summary: 'Containers' }],
      roadmaps: [{ id: 'roadmap.public', status: 'SUPPORTED', placements: [{ itemId: 'item.docker' }] }], sources: [], resources: [], itemResourceMappings: [] };
    const changedDataset = { ...firstDataset, items: [{ id: 'item.docker', title: 'Docker', summary: 'Updated summary' }] };
    vi.mocked(catalogClient.getPublicRoadmapCatalog)
      .mockResolvedValueOnce({ dataset: firstDataset } as any)
      .mockResolvedValueOnce({ dataset: changedDataset } as any);

    await expect(service.getAgentRoadmapDetail('learner-a', planId, { version: 1, limit: 10 }))
      .resolves.toEqual({ version: 1, status: 'STALE', safeReason: 'SOURCE_CHANGED', retryable: true });
    expect(catalogClient.getPublicRoadmapCatalog).toHaveBeenCalledTimes(2);
  });

  it('returns a truthful bounded count for matched Items omitted from a summary', async () => {
    const { service, plansList } = serviceWith();
    const itemIds = Array.from({ length: 51 }, (_, index) => `item.match-${index}`);
    plansList.push({ id: planId, ownerId: 'learner-a', title: 'Matching plan', status: 'ACTIVE', revision: 1,
      document: { ...blankDoc, placements: itemIds.map((itemId, order) => ({ id: `placement.${order}`, groupId: blankDoc.groups[0].id,
        order, ref: { kind: 'CANONICAL', itemId } })) }, updatedAt: new Date() } as any);
    vi.mocked(catalogClient.getPublicRoadmapCatalog).mockResolvedValue({ dataset: {
      id: 'catalog', items: itemIds.map(id => ({ id, title: `Match ${id}`, summary: 'matching summary' })),
      roadmaps: [{ id: 'roadmap.public', status: 'SUPPORTED', placements: itemIds.map(itemId => ({ itemId })) }],
      sources: [], resources: [], itemResourceMappings: [],
    } } as any);

    const page = await service.listAgentRoadmapSummaries('learner-a', { version: 1, itemQuery: 'matching', limit: 10 }) as any;

    expect(page.status).toBe('OK');
    expect(page.data[0].matchedItems).toHaveLength(20);
    expect(page.omissions).toEqual([{ reason: 'SCAN_LIMIT', count: 31 }]);
  });

  it('pages public canonical placements and preserves cross-page relation endpoints without exposing local content', async () => {
    const { service, plan } = serviceWith();
    const privateItemId = 'b41031d2-b46d-47b2-bf57-25bd6df9d75c';
    const privatePlacementId = `private.${privateItemId}`;
    const placements = [1, 2, 3].map((order) => ({ id: `placement.${order}`, groupId: 'group.backend', order,
      importance: 'REQUIRED', context: 'owner-only context', ref: { kind: 'CANONICAL', itemId: `item.${order}` },
      ...(order === 2 ? { branchId: 'branch.public', choiceMembership: { choiceSetId: 'choice.public', candidateId: 'candidate.public' } } : {}) }));
    plan.document = { ...blankDoc, planNote: 'private note', privateItems: [{ id: privateItemId, title: 'private title', description: '', purpose: 'UNSUPPORTED_SKILL' }],
      groups: [{ id: 'group.backend', title: 'Backend', order: 0, parentId: 'group.root' }],
      placements: [...placements, { id: privatePlacementId, groupId: 'group.backend', order: 3, importance: 'REQUIRED',
        ref: { kind: 'PRIVATE', privateItemId } }],
      relations: [
        { id: 'edge.first', type: 'PREREQUISITE', fromPlacementId: 'placement.1', toPlacementId: 'placement.2', reason: 'must not leak' },
        { id: 'edge.private', type: 'PREREQUISITE', fromPlacementId: privatePlacementId, toPlacementId: 'placement.2', reason: 'private endpoint' },
      ] } as any;
    vi.mocked(catalogClient.getPublicRoadmapCatalog).mockResolvedValue({ dataset: {
      id: 'catalog', items: [1, 2, 3].map(order => ({ id: `item.${order}`, title: `Public item ${order}`, summary: 'Canonical summary' })),
      roadmaps: [{ id: 'roadmap.public', status: 'SUPPORTED', placements: [1, 2, 3].map(order => ({ itemId: `item.${order}` })) }],
      sources: [], resources: [], itemResourceMappings: [],
    } } as any);
    const query = { version: 1 as const, limit: 1 };

    const first = await service.getAgentRoadmapDetail('learner-a', planId, query) as any;
    expect(first).toMatchObject({ version: 1, status: 'OK', complete: false,
      provenance: { revisionOrFingerprint: expect.any(String), roadmapRevision: 1 },
      omissions: expect.arrayContaining([{ reason: 'PRIVATE_FIELDS', count: 1 }]),
      data: [{ placementId: 'placement.1', group: { id: 'group.backend', parentId: 'group.root' }, itemRef: { id: 'item.1' } }] });
    const second = await service.getAgentRoadmapDetail('learner-a', planId, { ...query, cursor: first.nextCursor }) as any;
    expect(second).toMatchObject({ version: 1, status: 'OK', complete: false, data: [{
      placementId: 'placement.2', branchId: 'branch.public', choiceMembership: { choiceSetId: 'choice.public' },
      relations: [{ id: 'edge.first', fromPlacementId: 'placement.1', toPlacementId: 'placement.2' }],
    }], omissions: expect.arrayContaining([{ reason: 'PRIVATE_FIELDS', count: 1 }, { reason: 'UNRESOLVED_RELATION', count: 1 }]) });
    expect(JSON.stringify(second)).not.toContain('private note');
    expect(JSON.stringify(second)).not.toContain('owner-only context');
    expect(JSON.stringify(second)).not.toContain('custom.placement');

    plan.revision += 1;
    const stale = await service.getAgentRoadmapDetail('learner-a', planId, { ...query, cursor: second.nextCursor }) as any;
    expect(stale).toEqual({ version: 1, status: 'STALE', safeReason: 'SOURCE_CHANGED', retryable: true });
  });

  it('marks native placements omitted from the safe detail projection, including empty custom-only plans', async () => {
    const { service, plan } = serviceWith();
    const privateItemId = 'b41031d2-b46d-47b2-bf57-25bd6df9d75c';
    plan.document = { ...blankDoc, privateItems: [{ id: privateItemId, title: 'private title', description: '', purpose: 'UNSUPPORTED_SKILL' }],
      placements: [{ id: `private.${privateItemId}`, groupId: blankDoc.groups[0].id, order: 0,
        ref: { kind: 'PRIVATE', privateItemId }, importance: 'REQUIRED' }] } as any;

    const page = await service.getAgentRoadmapDetail('learner-a', planId, { version: 1, limit: 10 }) as any;

    expect(page).toMatchObject({ version: 1, status: 'OK', data: [], complete: true,
      provenance: { owner: 'LEARNING', roadmapRevision: 1, revisionOrFingerprint: expect.any(String) },
      omissions: [{ reason: 'PRIVATE_FIELDS', count: 1 }] });
    expect(JSON.stringify(page)).not.toContain(privateItemId);
    expect(JSON.stringify(page)).not.toContain('private title');
  });

  it('rejects a cancelled CLONE proposal at the owner boundary', async () => {
    const { service, tx } = serviceWith();
    const source: any = { id: 'roadmap.backend', status: 'PREVIEW', title: 'Backend', groups: [], branches: [], choiceSets: [], relations: [], placements: [] };
    vi.mocked(catalogClient.getPublicRoadmapCatalog).mockResolvedValue({ dataset: { id: 'catalog', items: [], roadmaps: [source], sources: [], resources: [], itemResourceMappings: [] } } as any);
    const preview = await service.preview('learner-a', { mode: 'CLONE', sourceRoadmapId: source.id });
    const cancelled = await service.cancelCloneProposal('learner-a', preview.proposalId!, { requestId: commandId });
    expect(cancelled.status).toBe('CANCELLED');
    await expect(service.create('learner-a', { commandId, title: 'Backend copy', mode: 'CLONE', sourceRoadmapId: source.id,
      sourceFingerprint: preview.sourceFingerprint, proposalId: preview.proposalId })).rejects.toMatchObject({ code: 'PROPOSAL_STALE', statusCode: 409 });
    expect(tx.personalRoadmap.create).not.toHaveBeenCalled();
    expect(tx.personalRoadmapCommand.create).not.toHaveBeenCalled();
  });

  it('revokes an originating turn proposal idempotently for the AI cancellation API', async () => {
    const { service } = serviceWith();
    const source: any = { id: 'roadmap.backend', status: 'PREVIEW', title: 'Backend', groups: [], branches: [], choiceSets: [], relations: [], placements: [] };
    vi.mocked(catalogClient.getPublicRoadmapCatalog).mockResolvedValue({ dataset: { id: 'catalog', items: [], roadmaps: [source], sources: [], resources: [], itemResourceMappings: [] } } as any);
    const originatingTurnId = '44444444-4444-4444-8444-444444444444';
    const preview = await service.preview('learner-a', { mode: 'CLONE', sourceRoadmapId: source.id, originatingTurnId });
    const input = { requestId: '55555555-5555-4555-8555-555555555555' };

    await expect(service.cancelCloneProposalForTurn('learner-a', originatingTurnId, input)).resolves.toMatchObject({ status: 'CANCELLED' });
    await expect(service.cancelCloneProposalForTurn('learner-a', originatingTurnId, input)).resolves.toMatchObject({ status: 'CANCELLED' });
    await expect(service.create('learner-a', { commandId, title: 'Canceled', mode: 'CLONE', sourceRoadmapId: source.id,
      sourceFingerprint: preview.sourceFingerprint, proposalId: preview.proposalId })).rejects.toMatchObject({ code: 'PROPOSAL_STALE' });
  });

  it('tombstones an absent originating turn so a later stale-tab preview cannot bind', async () => {
    const { service, tx, proposalRows } = serviceWith();
    const source: any = { id: 'roadmap.backend', status: 'PREVIEW', title: 'Backend', groups: [], branches: [], choiceSets: [], relations: [], placements: [] };
    vi.mocked(catalogClient.getPublicRoadmapCatalog).mockResolvedValue({ dataset: { id: 'catalog', items: [], roadmaps: [source], sources: [], resources: [], itemResourceMappings: [] } } as any);
    const originatingTurnId = '66666666-6666-4666-8666-666666666666';

    const cancelled = await service.cancelCloneProposalForTurn('learner-a', originatingTurnId, { requestId: originatingTurnId });

    expect(cancelled).toMatchObject({ status: 'CANCELLED', originatingTurnId });
    expect(proposalRows.get(cancelled.proposalId)).toMatchObject({ ownerId: 'learner-a', originatingTurnId, status: 'CANCELLED',
      sourceRoadmapId: null, sourceFingerprint: null });
    await expect(service.preview('learner-a', { mode: 'CLONE', sourceRoadmapId: source.id, originatingTurnId }))
      .rejects.toMatchObject({ code: 'PROPOSAL_STALE', statusCode: 409 });
    expect(tx.personalRoadmapProposal.create).toHaveBeenCalledTimes(1);
  });

  it('cancels the preview that wins the by-turn uniqueness race with cancellation', async () => {
    const { service, tx, proposalRows } = serviceWith();
    const originatingTurnId = '77777777-7777-4777-8777-777777777777';
    const ready = { id: 'f229aa8a-56e8-4493-844c-ce4736133e56', ownerId: 'learner-a', sourceRoadmapId: 'roadmap.backend',
      sourceFingerprint: 'a'.repeat(64), selectedChoices: {}, originatingTurnId, status: 'READY', expiresAt: new Date(Date.now() + 60_000) };
    tx.personalRoadmapProposal.create.mockImplementationOnce(async () => {
      proposalRows.set(ready.id, ready);
      throw Object.assign(new Error('unique conflict'), { code: 'P2002' });
    });

    const cancelled = await service.cancelCloneProposalForTurn('learner-a', originatingTurnId, { requestId: originatingTurnId });

    expect(cancelled).toMatchObject({ status: 'CANCELLED', originatingTurnId, sourceRoadmapId: 'roadmap.backend' });
    expect(ready.status).toBe('CANCELLED');
  });

  it('returns one owner proposal for concurrent previews of the same originating turn', async () => {
    const { service, tx, proposalRows } = serviceWith();
    const source: any = { id: 'roadmap.backend', status: 'PREVIEW', title: 'Backend', groups: [], branches: [], choiceSets: [], relations: [], placements: [] };
    vi.mocked(catalogClient.getPublicRoadmapCatalog).mockResolvedValue({ dataset: { id: 'catalog', items: [], roadmaps: [source], sources: [], resources: [], itemResourceMappings: [] } } as any);
    const turnId = '11111111-1111-4111-8111-111111111111';
    const originalCreate = tx.personalRoadmapProposal.create.getMockImplementation()!;
    tx.personalRoadmapProposal.create.mockImplementationOnce(async ({ data }: any) => {
      const row = await originalCreate({ data });
      return row;
    }).mockImplementationOnce(async () => { throw { code: 'P2002' }; });

    const previews = await Promise.all([
      service.preview('learner-a', { mode: 'CLONE', sourceRoadmapId: source.id, originatingTurnId: turnId }),
      service.preview('learner-a', { mode: 'CLONE', sourceRoadmapId: source.id, originatingTurnId: turnId }),
    ]);

    expect(previews[0]?.proposalId).toBe(previews[1]?.proposalId);
    expect(tx.personalRoadmapProposal.create).toHaveBeenCalledTimes(2);
    expect(proposalRows.size).toBe(1);
  });

  it('previews and atomically creates a whole-skill union without a base or unsupported learning nodes', async () => {
    const { service, tx } = serviceWith();
    const item = (id: string) => ({ id, title: id, aliases: [], tags: [], content: { scope: '', inScope: [], outOfScope: [], outcomes: [] } });
    const skill = (id: string, title: string, itemIds: string[]) => ({ id, title, slug: title.toLowerCase(), kind: 'SKILL_BASED', status: 'PREVIEW',
      groups: [{ id: `${id}.core`, title: 'Core', order: 0 }], branches: [], choiceSets: [], relations: [],
      placements: itemIds.map((itemId, order) => ({ id: `${id}.${itemId}`, itemId, groupId: `${id}.core`, order, importance: 'REQUIRED', context: '' })) });
    const dataset: any = { id: 'catalog', items: ['sql', 'sql-transactions', 'typescript'].map(item),
      roadmaps: [skill('roadmap.sql', 'SQL', ['sql', 'sql-transactions']), skill('roadmap.typescript', 'TypeScript', ['sql', 'typescript'])],
      sources: [], resources: [], itemResourceMappings: [] };
    vi.mocked(catalogClient.getPublicRoadmapCatalog).mockResolvedValue({ dataset } as any);
    const skills = [{ id: 'skill.sql', label: 'SQL', priority: 'MUST' }, { id: 'skill.ts', label: 'TypeScript', priority: 'NICE' },
      { id: 'skill.unknown', label: 'Unknown Technology', priority: 'UNSPECIFIED' }];
    const preview = await service.preview('learner-a', { mode: 'SKILLS', skills } as any);
    expect(preview.document.placements.map(p => p.ref)).toEqual([
      { kind: 'CANONICAL', itemId: 'sql' }, { kind: 'CANONICAL', itemId: 'sql-transactions' }, { kind: 'CANONICAL', itemId: 'typescript' },
    ]);
    expect(preview.document.privateItems).toEqual([]);
    expect((preview.document as any).skillSources).toHaveLength(3);
    expect(preview.document.groups).toHaveLength(2);
    const input = { commandId, title: 'My skills', mode: 'SKILLS', skills, sourceFingerprint: preview.sourceFingerprint };
    await service.create('learner-a', input);
    const replay = await service.create('learner-a', input);
    expect(replay.replayed).toBe(true);
    expect(tx.personalRoadmap.create).toHaveBeenCalledTimes(1);
    expect(tx.personalRoadmap.create.mock.calls[0][0].data.sourceRoadmapId).toBeNull();
    expect(tx.personalRoadmap.create.mock.calls[0][0].data.document).toEqual(preview.document);
  });

  it('rejects stale whole-skill previews and raw source fields before writing', async () => {
    const { service, tx } = serviceWith();
    const skills = [{ id: 'skill.sql', label: 'SQL', priority: 'MUST' }];
    await expect(service.create('learner-a', { commandId, title: 'Skills', mode: 'SKILLS', skills, sourceFingerprint: '0'.repeat(64) }))
      .rejects.toMatchObject({ code: 'SOURCE_CHANGED', statusCode: 409 });
    await expect(service.preview('learner-a', { mode: 'SKILLS', skills: [{ ...skills[0], sourceText: 'Private CV' }] } as any))
      .rejects.toMatchObject({ code: 'INVALID_INPUT', statusCode: 400 });
    await expect(service.preview('learner-a', { mode: 'SKILLS', skills: [{ ...skills[0], catalogRef: { kind: 'ROADMAP', id: 'roadmap.removed' } }] } as any))
      .rejects.toMatchObject({ code: 'SOURCE_CHANGED', statusCode: 409 });
    expect(tx.personalRoadmap.create).not.toHaveBeenCalled();
  });

  it('disables new career V2 commands during rollback but replays a committed receipt and permits manual creation', async () => {
    const { service, tx } = serviceWith();
    const recipe = {
      mode: 'SKILLS' as const, title: 'Private V2 draft', skills: [{ id: 'skill.rust', label: 'Rust', priority: 'MUST' as const }],
      careerDraft: { version: 2 as const, sourceKinds: ['JD' as const] },
    };
    vi.stubEnv('CAREER_V2_DISABLED', 'false');
    try {
      const preview = await service.preview('learner-a', recipe);
      const input = { ...recipe, commandId, sourceFingerprint: preview.sourceFingerprint, draftFingerprint: preview.draftFingerprint };
      await expect(service.create('learner-a', input)).resolves.toMatchObject({ planId, revision: 1, replayed: false });
      vi.stubEnv('CAREER_V2_DISABLED', 'true');
      vi.mocked(catalogClient.getPublicRoadmapCatalog).mockClear();
      await expect(service.preview('learner-a', recipe)).rejects.toMatchObject({ code: 'CAREER_PREVIEW_UNAVAILABLE', statusCode: 503 });
      await expect(service.create('learner-a', { ...input, commandId: 'f259aa8a-56e8-4493-844c-ce4736133e56' }))
        .rejects.toMatchObject({ code: 'CAREER_PREVIEW_UNAVAILABLE', statusCode: 503 });
      await expect(service.create('learner-a', input)).resolves.toMatchObject({ planId, revision: 1, replayed: true });
      expect(catalogClient.getPublicRoadmapCatalog).not.toHaveBeenCalled();
      expect(tx.personalRoadmap.create).toHaveBeenCalledTimes(1);
      await expect(service.create('learner-a', { mode: 'BLANK', title: 'Manual fallback', commandId: 'de6f8817-3761-4ca0-b9dd-8e8dcce1fa22' }))
        .resolves.toMatchObject({ revision: 1, replayed: false });
    } finally {
      vi.unstubAllEnvs();
    }
  });

  it('can preview every published Skill Roadmap together without cutting basic or advanced Items', async () => {
    const { service } = serviceWith();
    const dataset = publicRoadmapDataset(ROADMAP_DATASET);
    const roadmaps = dataset.roadmaps.filter(roadmap => roadmap.kind === 'SKILL_BASED');
    vi.mocked(catalogClient.getPublicRoadmapCatalog).mockResolvedValue({ dataset } as any);
    const skills = roadmaps.map(roadmap => ({ id: roadmap.id, label: roadmap.title, priority: 'MUST' as const, catalogRef: { kind: 'ROADMAP' as const, id: roadmap.id } }));
    const preview = await service.preview('learner-a', { mode: 'SKILLS', skills });
    expect(new Set(preview.document.placements.map(p => p.ref.kind === 'CANONICAL' ? p.ref.itemId : 'FAKE')))
      .toEqual(new Set(roadmaps.flatMap(roadmap => roadmap.placements.map(p => p.itemId))));
    expect(preview.document.privateItems).toEqual([]);
    expect(preview.document.skillSources).toHaveLength(roadmaps.length);
  });

  it('creates a blank private plan idempotently without consulting Course', async () => {
    const { service, tx, plan } = serviceWith();
    const input = { commandId, title: '  My Plan  ', mode: 'BLANK' };
    const first = await service.create('learner-a', input);
    const retry = await service.create('learner-a', input);
    expect(first).toMatchObject({ planId, revision: 1, replayed: false });
    expect(retry).toMatchObject({ planId, revision: 1, replayed: true });
    expect(tx.personalRoadmap.create).toHaveBeenCalledTimes(1);
    expect(tx.personalRoadmapCommand.create).toHaveBeenCalledTimes(1);
    expect(catalogClient.getPublicRoadmapCatalog).not.toHaveBeenCalled();
  });

  it('previews and clones only a visible template, preserving canonical Item identity and verifying its fingerprint', async () => {
    const { service, tx } = serviceWith();
    const roadmap: any = { id: 'roadmap.web', status: 'PREVIEW', title: 'Web', groups: [{ id: 'group.core', title: 'Core', order: 0 }],
      branches: [], choiceSets: [], relations: [], placements: [{ id: 'placement.html', itemId: 'web.html', groupId: 'group.core', order: 0, importance: 'REQUIRED', context: 'Markup' }] };
    vi.mocked(catalogClient.getPublicRoadmapCatalog).mockResolvedValue({ dataset: { id: 'catalog', items: [{ id: 'web.html' }], roadmaps: [roadmap], sources: [], resources: [], itemResourceMappings: [] } } as any);
    const originatingTurnId = 'f229aa8a-56e8-4493-844c-ce4736133e57';
    const preview = await service.preview('learner-a', { mode: 'CLONE', sourceRoadmapId: roadmap.id, originatingTurnId });
    expect(preview.document.placements[0]).toMatchObject({ id: 'canonical.web.html', ref: { kind: 'CANONICAL', itemId: 'web.html' } });
    await expect(service.preview('learner-a', { mode: 'CLONE', sourceRoadmapId: roadmap.id, originatingTurnId })).resolves.toMatchObject({ proposalId: preview.proposalId });
    expect(tx.personalRoadmapProposal.create).toHaveBeenCalledTimes(1);
    const restoredProposal = await service.getCloneProposalForTurn('learner-a', originatingTurnId);
    expect(restoredProposal).toMatchObject({ proposalId: preview.proposalId, status: 'READY', originatingTurnId,
      sourceRoadmapId: roadmap.id, sourceFingerprint: preview.sourceFingerprint, selectedChoices: {}, previewStatus: 'CURRENT',
      preview: { title: 'Web', document: preview.document, initialSelectedChoices: {}, previewHash: expect.stringMatching(/^[a-f0-9]{64}$/) } });
    const input = { commandId, title: 'Web copy', mode: 'CLONE', sourceRoadmapId: roadmap.id, sourceFingerprint: preview.sourceFingerprint, proposalId: preview.proposalId };
    const ack = await service.create('learner-a', input);
    expect(ack).toMatchObject({ planId, revision: 1 });
    const replay = await service.create('learner-a', input);
    expect(replay).toMatchObject({ planId, revision: 1, commandId, replayed: true });
    expect(tx.personalRoadmap.create).toHaveBeenCalledTimes(1);
    tx.personalRoadmap.findFirst.mockResolvedValueOnce({ id: planId, ownerId: 'learner-a', status: 'ACTIVE', revision: 1,
      sourceRoadmapId: roadmap.id });
    const confirmed = await service.getCloneProposalForTurn('learner-a', originatingTurnId);
    expect(confirmed).toMatchObject({ status: 'CONFIRMED', planId, originatingTurnId,
      receipt: { status: 'COMMITTED', ack: { planId, revision: 1, commandId, replayed: false } },
      readback: { kind: 'COMPLETE', committedRevision: 1, currentRevision: 1 } });
    tx.personalRoadmap.findFirst.mockResolvedValueOnce({ id: planId, ownerId: 'learner-a', status: 'ACTIVE', revision: 2 });
    await expect(service.getCloneProposalForTurn('learner-a', originatingTurnId)).resolves.toMatchObject({
      receipt: { status: 'COMMITTED' }, readback: { kind: 'APPLIED_THEN_CHANGED', committedRevision: 1, currentRevision: 2 },
    });
    await expect(service.cancelCloneProposal('learner-a', preview.proposalId!, { requestId: 'd65fbbea-5726-4c44-b322-6b6176e23c53' }))
      .resolves.toMatchObject({ status: 'CONFIRMED', planId,
        receipt: { status: 'COMMITTED', ack: { planId, revision: 1, commandId, replayed: false } } });
    expect(tx.personalRoadmap.create).toHaveBeenCalledWith(expect.objectContaining({ data: expect.objectContaining({ sourceRoadmapId: roadmap.id }) }));
  });

  it('keeps a legacy confirmed proposal unverified when it has no exact command receipt binding', async () => {
    const { service, proposalRows } = serviceWith();
    const source: any = { id: 'roadmap.backend', status: 'PREVIEW', title: 'Backend', groups: [], branches: [], choiceSets: [], relations: [], placements: [] };
    vi.mocked(catalogClient.getPublicRoadmapCatalog).mockResolvedValue({ dataset: { id: 'catalog', items: [], roadmaps: [source], sources: [], resources: [], itemResourceMappings: [] } } as any);
    const originatingTurnId = 'de6f6817-3761-4ca0-b9dd-8e8dcce1fa22';
    const preview = await service.preview('learner-a', { mode: 'CLONE', sourceRoadmapId: source.id, originatingTurnId });
    Object.assign(proposalRows.get(preview.proposalId!), { status: 'CONFIRMED', planId });

    await expect(service.getCloneProposalForTurn('learner-a', originatingTurnId)).resolves.toMatchObject({
      status: 'CONFIRMED', planId, receipt: { status: 'UNKNOWN' },
    });
  });

  it('does not restore a stale clone source preview or make it confirmable', async () => {
    const { service } = serviceWith();
    const source: any = { id: 'roadmap.backend', status: 'PREVIEW', title: 'Backend', groups: [], branches: [], choiceSets: [], relations: [], placements: [] };
    const dataset = { id: 'catalog', items: [], roadmaps: [source], sources: [], resources: [], itemResourceMappings: [] };
    vi.mocked(catalogClient.getPublicRoadmapCatalog).mockResolvedValue({ dataset } as any);
    const originatingTurnId = 'de6f8817-3761-4ca0-b9dd-8e8dcce1fa22';
    const preview = await service.preview('learner-a', { mode: 'CLONE', sourceRoadmapId: source.id, originatingTurnId });

    source.title = 'Backend changed';
    const restored = await service.getCloneProposalForTurn('learner-a', originatingTurnId);

    expect(restored).toMatchObject({ proposalId: preview.proposalId, status: 'READY', sourceRoadmapId: source.id,
      sourceFingerprint: preview.sourceFingerprint, previewStatus: 'STALE' });
    expect(restored).not.toHaveProperty('preview');
  });

  it('creates the base clone and selected career composition in one idempotent command', async () => {
    const { service, tx } = serviceWith();
    const scope = { audience: 'Learners', inScope: [], outOfScope: [], entryAssumptions: [], outcomes: [] };
    const item = (id: string) => ({ id, title: id, aliases: [], tags: [], content: { scope: '', inScope: [], outOfScope: [], outcomes: [] } });
    const base: any = { id: 'roadmap.web', status: 'SUPPORTED', title: 'Web', scope, groups: [{ id: 'group.core', title: 'Core', order: 0 }],
      branches: [], choiceSets: [{ id: 'choice.core', title: 'Core option', required: true, candidates: [{ id: 'candidate.html', kind: 'ITEM', itemId: 'web.html' }] }],
      relations: [], placements: [
        { id: 'placement.sql', itemId: 'web.sql', groupId: 'group.core', order: 0, importance: 'REQUIRED', context: 'Keep this template importance' },
        { id: 'placement.html', itemId: 'web.html', groupId: 'group.core', order: 1, importance: 'OPTIONAL', context: 'Selected template option', choiceMembership: { choiceSetId: 'choice.core', candidateId: 'candidate.html' } },
      ] };
    const supplement: any = { id: 'roadmap.data', status: 'PREVIEW', title: 'Data', scope, groups: [], branches: [], choiceSets: [], relations: [],
      placements: [{ id: 'placement.docker', itemId: 'docker', groupId: 'group.data', order: 0, importance: 'REQUIRED', context: 'Container basics' }] };
    const supportedSupplement: any = { ...supplement, id: 'roadmap.data-supported', status: 'SUPPORTED', placements: [{ ...supplement.placements[0], id: 'placement.docker-supported' }] };
    const dataset: any = { id: 'catalog', items: ['web.sql', 'web.html', 'docker'].map(item),
      roadmaps: [base, supplement, supportedSupplement], sources: [], resources: [], itemResourceMappings: [] };
    vi.mocked(catalogClient.getPublicRoadmapCatalog).mockResolvedValue({ dataset } as any);
    const selectedChoices = { 'choice.core': 'candidate.html' };
    const preview = await service.preview('learner-a', { mode: 'CLONE', sourceRoadmapId: base.id, selectedChoices });
    const composition = {
      canonicalItems: [{ itemId: 'docker', importance: 'RECOMMENDED', intent: 'REVIEW' }],
      unsupportedSkills: [{ id: 'f610ad39-1174-4e70-a633-7ca7f90f9c26', label: 'Kubernetes', importance: 'OPTIONAL', intent: 'LEARN' }],
    };
    const input = { commandId, title: 'Web career plan', mode: 'CLONE', sourceRoadmapId: base.id, selectedChoices, proposalId: preview.proposalId,
      sourceFingerprint: preview.sourceFingerprint, expectedMapping: { itemIds: ['docker'], fingerprint: await careerCatalogFingerprint(dataset, base.id, ['docker']) }, composition };

    const first = await service.create('learner-a', input);
    const replay = await service.create('learner-a', input);
    const saved = tx.personalRoadmap.create.mock.calls[0]?.[0].data;
    expect(first).toMatchObject({ planId, revision: 1, replayed: false });
    expect(replay).toMatchObject({ planId, revision: 1, replayed: true });
    expect(tx.personalRoadmap.create).toHaveBeenCalledTimes(1);
    expect(saved.document.placements).toEqual(expect.arrayContaining([
      expect.objectContaining({ id: 'canonical.web.sql', ref: { kind: 'CANONICAL', itemId: 'web.sql' }, importance: 'REQUIRED' }),
      expect.objectContaining({ id: 'canonical.web.html', ref: { kind: 'CANONICAL', itemId: 'web.html' }, importance: 'OPTIONAL' }),
      expect.objectContaining({ id: 'canonical.docker', ref: { kind: 'CANONICAL', itemId: 'docker' }, importance: 'RECOMMENDED', context: expect.stringMatching(/ôn tập/i),
        origin: { roadmapId: supportedSupplement.id, placementId: 'placement.docker-supported', prerequisites: [] } }),
      expect.objectContaining({ id: 'private.f610ad39-1174-4e70-a633-7ca7f90f9c26', ref: { kind: 'PRIVATE', privateItemId: 'f610ad39-1174-4e70-a633-7ca7f90f9c26' }, importance: 'OPTIONAL' }),
    ]));
    expect(saved.document.privateItems).toEqual([{ id: 'f610ad39-1174-4e70-a633-7ca7f90f9c26', title: 'Kubernetes', description: '', purpose: 'UNSUPPORTED_SKILL' }]);
    expect(Object.keys(saved.learningState.selectedChoices)).toHaveLength(1);
  });

  it('rejects mismatched or source-text-bearing career composition before writing a plan', async () => {
    const { service, tx } = serviceWith();
    const scope = { audience: 'Learners', inScope: [], outOfScope: [], entryAssumptions: [], outcomes: [] };
    const item = (id: string) => ({ id, title: id, aliases: [], tags: [], content: { scope: '', inScope: [], outOfScope: [], outcomes: [] } });
    const base: any = { id: 'roadmap.web', status: 'PREVIEW', title: 'Web', scope, groups: [{ id: 'group.core', title: 'Core', order: 0 }], branches: [], choiceSets: [], relations: [],
      placements: [{ id: 'placement.html', itemId: 'web.html', groupId: 'group.core', order: 0, importance: 'REQUIRED', context: 'Markup' }] };
    const dataset: any = { id: 'catalog', roadmaps: [base,
      { id: 'roadmap.data', status: 'SUPPORTED', title: 'Data', scope, groups: [], branches: [], choiceSets: [], relations: [], placements: [{ id: 'placement.docker', itemId: 'docker', groupId: 'group.data', order: 0, importance: 'REQUIRED', context: '' }] }],
      items: ['web.html', 'docker'].map(item), sources: [], resources: [], itemResourceMappings: [] };
    vi.mocked(catalogClient.getPublicRoadmapCatalog).mockResolvedValue({ dataset } as any);
    const preview = await service.preview('learner-a', { mode: 'CLONE', sourceRoadmapId: base.id });
    const expectedMapping = { itemIds: ['docker'], fingerprint: await careerCatalogFingerprint(dataset, base.id, ['docker']) };
    const unsupported = { id: 'f610ad39-1174-4e70-a633-7ca7f90f9c26', label: 'Kubernetes', importance: 'RECOMMENDED', intent: 'LEARN' };
    const input = { commandId, title: 'Web plan', mode: 'CLONE', sourceRoadmapId: base.id, proposalId: preview.proposalId, sourceFingerprint: preview.sourceFingerprint,
      expectedMapping, composition: { canonicalItems: [{ itemId: 'docker', importance: 'REQUIRED', intent: 'LEARN' }], unsupportedSkills: [unsupported] } };

    await expect(service.create('learner-a', { ...input, expectedMapping: { ...expectedMapping, itemIds: [] } })).rejects.toMatchObject({ code: 'INVALID_INPUT', statusCode: 400 });
    await expect(service.create('learner-a', { ...input, composition: { ...input.composition, unsupportedSkills: [{ ...unsupported, sourceText: 'private CV text' }] } })).rejects.toMatchObject({ code: 'INVALID_INPUT', statusCode: 400 });
    await expect(service.create('learner-a', { ...input, composition: { ...input.composition, canonicalItems: [{ itemId: 'docker', importance: 'REQUIRED', intent: 'MASTER' }] } })).rejects.toMatchObject({ code: 'INVALID_INPUT', statusCode: 400 });
    await expect(service.create('learner-a', { ...input, composition: { ...input.composition, canonicalItems: [{ itemId: 'docker', importance: 'REQUIRED', intent: 'REVIEW' }] } })).rejects.toMatchObject({ code: 'INVALID_INPUT', statusCode: 400 });
    expect(tx.personalRoadmap.create).not.toHaveBeenCalled();
    expect(tx.personalRoadmapCommand.create).not.toHaveBeenCalled();
  });

  it('rejects a recommendation mapping when a selected Item is no longer public', async () => {
    const { service, tx } = serviceWith();
    const roadmap: any = { id: 'roadmap.web', status: 'PREVIEW', title: 'Web', groups: [{ id: 'group.core', title: 'Core', order: 0 }],
      branches: [], choiceSets: [], relations: [], placements: [{ id: 'placement.html', itemId: 'web.html', groupId: 'group.core', order: 0, importance: 'REQUIRED', context: 'Markup' }] };
    vi.mocked(catalogClient.getPublicRoadmapCatalog).mockResolvedValue({ dataset: { id: 'catalog', items: [{ id: 'web.html' }], roadmaps: [roadmap], sources: [], resources: [], itemResourceMappings: [] } as any });
    const preview = await service.preview('learner-a', { mode: 'CLONE', sourceRoadmapId: roadmap.id });

    await expect(service.create('learner-a', { commandId, title: 'Web copy', mode: 'CLONE', sourceRoadmapId: roadmap.id, proposalId: preview.proposalId, sourceFingerprint: preview.sourceFingerprint,
      expectedMapping: { itemIds: ['private.item'], fingerprint: '0'.repeat(64) } })).rejects.toMatchObject({ code: 'MATCH_SOURCE_CHANGED', statusCode: 409 });
    expect(tx.personalRoadmap.create).not.toHaveBeenCalled();
  });

  it('rejects a changed clone source before plan or receipt writes', async () => {
    const { service, tx } = serviceWith();
    const roadmap: any = { id: 'roadmap.web', status: 'PREVIEW', title: 'Web', groups: [{ id: 'group.core', title: 'Core', order: 0 }], branches: [], choiceSets: [], relations: [],
      placements: [{ id: 'placement.html', itemId: 'web.html', groupId: 'group.core', order: 0, importance: 'REQUIRED', context: 'Changed after preview' }] };
    vi.mocked(catalogClient.getPublicRoadmapCatalog).mockResolvedValue({ dataset: { id: 'catalog', items: [{ id: 'web.html' }], roadmaps: [roadmap], sources: [], resources: [], itemResourceMappings: [] } } as any);
    const preview = await service.preview('learner-a', { mode: 'CLONE', sourceRoadmapId: roadmap.id });
    await expect(service.create('learner-a', { commandId, title: 'Web copy', mode: 'CLONE', sourceRoadmapId: roadmap.id, proposalId: preview.proposalId, sourceFingerprint: 'stale' })).rejects.toMatchObject({ code: 'SOURCE_CHANGED' });
    expect(tx.personalRoadmap.create).not.toHaveBeenCalled();
    expect(tx.personalRoadmapCommand.create).not.toHaveBeenCalled();
  });

  it('returns the same not-found for a foreign plan and resolves private Items only from its owned document', async () => {
    const { service, plan } = serviceWith();
    await expect(service.get('learner-b', planId)).rejects.toMatchObject({ code: 'PLAN_NOT_FOUND', statusCode: 404 });
    plan.document = { ...blankDoc, privateItems: [{ id: 'e9351067-35d1-4e03-9bb1-977b39e9d3a1', title: 'My note', description: '<raw text>' }],
      placements: [{ id: 'private.e9351067-35d1-4e03-9bb1-977b39e9d3a1', ref: { kind: 'PRIVATE', privateItemId: 'e9351067-35d1-4e03-9bb1-977b39e9d3a1' }, groupId: blankDoc.groups[0].id, order: 0, importance: 'OPTIONAL', context: '' }] };
    await expect(service.getItem('learner-a', planId, 'private.e9351067-35d1-4e03-9bb1-977b39e9d3a1')).resolves.toMatchObject({ kind: 'PRIVATE', item: { title: 'My note' } });
    expect(catalogClient.getPublicRoadmapItem).not.toHaveBeenCalled();
  });

  it('restores a saved resource selection only when the same canonical Item is re-added', async () => {
    const { service, plan, tx, receiptByKey } = serviceWith();
    const itemId = 'web.html';
    const placement = { id: 'canonical.web.html', ref: { kind: 'CANONICAL' as const, itemId }, groupId: blankDoc.groups[0].id, order: 0, importance: 'REQUIRED' as const, context: 'HTML' };
    const selection = { id: 'selection-html', placementId: placement.id, resourceId: 'resource.html.article', courseId: 'f230e0be-e0b9-4eac-a78e-271133f26101', selector: { kind: 'RESOURCE' as const, courseVersionId: 'd6a81dd7-9321-4917-a476-65bfaa9a5f38', resourceKey: 'html.article' } };
    plan.document = { ...blankDoc, placements: [placement], resourceSelections: [selection] };
    plan.learningState = { cursorPlacementId: placement.id, selectedChoices: {}, skippedPlacementIds: [placement.id], notes: { [placement.id]: 'Ghi chú riêng' }, privateStatuses: {} };
    vi.mocked(catalogClient.getPublicRoadmapCatalog).mockResolvedValue({ dataset: { items: [{ id: itemId }, { id: 'web.css' }], roadmaps: [], id: 'catalog', sources: [], resources: [], itemResourceMappings: [] } } as any);

    const firstAck = await service.save('learner-a', planId, { commandId, expectedRevision: 1, title: plan.title, document: blankDoc });
    expect(firstAck).not.toHaveProperty('privateData');
    await expect(service.save('learner-a', planId, { commandId: '8544cbd4-9d77-4f1c-a359-f97befcecf9e', expectedRevision: 1, title: plan.title, document: blankDoc })).rejects.toMatchObject({ code: 'REVISION_CONFLICT' });
    await expect(service.save('learner-a', planId, { commandId, expectedRevision: 1, title: plan.title, document: blankDoc })).resolves.toMatchObject({ replayed: true });
    expect(plan.document.resourceSelections).toBeUndefined();
    expect(plan.learningState).toMatchObject({ cursorPlacementId: placement.id, skippedPlacementIds: [placement.id], notes: { [placement.id]: expect.stringContaining('Ghi chú riêng') } });

    const otherPlacement = { ...placement, id: 'canonical.web.css', ref: { kind: 'CANONICAL' as const, itemId: 'web.css' }, context: 'CSS' };
    await service.save('learner-a', planId, { commandId: 'd7a6afbb-43d5-4d98-9e4c-271e795e3b02', expectedRevision: 2, title: plan.title, document: { ...blankDoc, placements: [otherPlacement] } });
    expect(plan.document.resourceSelections).toBeUndefined();
    const readd = { ...blankDoc, placements: [{ ...otherPlacement, order: 0 }, { ...placement, order: 1 }] };
    await service.save('learner-a', planId, { commandId: '31330df6-eb5d-4ed0-8f54-dc7527a00a12', expectedRevision: 3, title: plan.title, document: readd });

    expect(plan.document.resourceSelections).toEqual([selection]);
    expect(plan.revision).toBe(4);
    expect(plan.learningState).toMatchObject({ cursorPlacementId: placement.id, skippedPlacementIds: [placement.id], notes: { [placement.id]: expect.stringContaining('Ghi chú riêng') } });

    const selectionRemoved = { ...blankDoc, placements: readd.placements };
    await service.save('learner-a', planId, { commandId: 'cc475690-846f-43cb-9930-e6a967c5fc58', expectedRevision: 4, title: plan.title, document: selectionRemoved });
    expect(plan.document.resourceSelections).toBeUndefined();
    await service.save('learner-a', planId, { commandId: '93b6a9ad-5e70-486c-bd96-3e235b4f609d', expectedRevision: 5, title: plan.title, document: blankDoc });

    // Simulate equal receipt timestamps with a shuffled query result. Revision order is the CAS order.
    tx.personalRoadmapCommand.findMany.mockImplementationOnce(async ({ where }: any) => [...receiptByKey.values()]
      .filter((row: any) => row.ownerId === where.ownerId && row.planId === where.planId && row.operation === where.operation)
      .reverse().map((row: any) => ({ result: row.result })));
    const finalReadd = { ...blankDoc, placements: [placement] };
    await service.save('learner-a', planId, { commandId: '2dff3b21-55ae-4ff4-9907-58e4c8143e33', expectedRevision: 6, title: plan.title, document: finalReadd });
    expect(plan.document.resourceSelections).toBeUndefined();
    expect(plan.revision).toBe(7);
  });

  it('searches all owner plans before paging and never returns another owner’s match', async () => {
    const { service, plansList } = serviceWith();
    const entry = (id: string, ownerId: string, title: string) => ({ id, ownerId, title, status: 'ACTIVE', sourceRoadmapId: null, revision: 1, createdAt: new Date(0), updatedAt: new Date(0), archivedAt: null });
    for (let index = 0; index < 55; index += 1) plansList.push(entry(`plan-${index}`, 'learner-a', `Roadmap ${index}`));
    plansList.push(entry('target-plan', 'learner-a', '  Ｆｉｎａｌ   Backend  '));
    plansList.push(entry('foreign-plan', 'learner-b', 'Final Backend'));

    const result = await service.list('learner-a', { status: 'ACTIVE', search: 'final backend', page: 1, pageSize: 50 } as any);

    expect(result).toMatchObject({ total: 1, page: 1, pageSize: 50, entries: [expect.objectContaining({ id: 'target-plan' })] });
  });

  it('returns an owner-wide title suggestion when a conflict is beyond the first list page', async () => {
    const { service, plansList } = serviceWith();
    for (let index = 0; index < 55; index += 1) plansList.push({ id: `other-${index}`, ownerId: 'learner-a', title: `Roadmap ${index}`, status: 'ACTIVE' });
    plansList.push({ id: 'late-conflict', ownerId: 'learner-a', title: 'My Plan', status: 'ACTIVE' });

    await expect(service.create('learner-a', { commandId, title: 'My Plan', mode: 'BLANK' })).rejects.toMatchObject({
      code: 'TITLE_CONFLICT', statusCode: 409, data: { suggestedTitle: 'My Plan (1)' },
    });
  });

  it('reads owner plan, revision and shared canonical status in a single database statement', async () => {
    const { service, prisma, tx, plan } = serviceWith();
    plan.document = { ...blankDoc, placements: [{ id: 'canonical.web.html', ref: { kind: 'CANONICAL', itemId: 'web.html' }, groupId: blankDoc.groups[0].id, order: 0, importance: 'REQUIRED', context: '' }] };
    tx.roadmapItemProgress.findMany.mockResolvedValue([{ userId: 'learner-a', itemId: 'web.html', status: 'COMPLETED' }]);
    vi.mocked(catalogClient.getPublicRoadmapCatalog).mockResolvedValue({ dataset: { id: 'catalog', items: [{ id: 'web.html', title: 'HTML' }], roadmaps: [], sources: [], resources: [], itemResourceMappings: [] } } as any);
    await expect(service.get('learner-a', planId)).resolves.toMatchObject({
      progress: { progressRevision: 7, statuses: { 'canonical.web.html': 'COMPLETED' } },
      summary: { requiredTotal: 1, requiredCompleted: 1, percent: 100 },
      resolutions: [{ itemId: 'web.html', state: 'AVAILABLE', title: 'HTML' }],
    });
    expect(prisma.$transaction).not.toHaveBeenCalled();
    expect(prisma.$queryRaw).toHaveBeenCalledExactlyOnceWith(expect.any(Array), planId, 'learner-a');
  });

  it('derives current prerequisite advice from the public origin without rewriting personal topology or origin history', async () => {
    const { service, plan } = serviceWith();
    const historicalPrerequisites = [{ itemId: 'web.old-base', reason: 'Old foundation' }];
    plan.document = { ...blankDoc, placements: [{ id: 'canonical.web.advanced', ref: { kind: 'CANONICAL', itemId: 'web.advanced' },
      groupId: blankDoc.groups[0].id, order: 0, importance: 'REQUIRED', context: '',
      origin: { roadmapId: 'roadmap.web', placementId: 'placement.advanced', prerequisites: historicalPrerequisites } }] };
    const roadmap: any = { id: 'roadmap.web', status: 'SUPPORTED', title: 'Web', groups: [], branches: [], choiceSets: [],
      placements: [{ id: 'placement.advanced', itemId: 'web.advanced' }, { id: 'placement.current-base', itemId: 'web.current-base' }],
      relations: [{ id: 'relation.current-base', type: 'PREREQUISITE', fromPlacementId: 'placement.current-base', toPlacementId: 'placement.advanced', reason: 'New foundation' }] };
    vi.mocked(catalogClient.getPublicRoadmapCatalog).mockResolvedValue({ dataset: { id: 'catalog', items: [{ id: 'web.advanced' }, { id: 'web.current-base' }], roadmaps: [roadmap], sources: [], resources: [], itemResourceMappings: [] } } as any);

    const view = await service.get('learner-a', planId);

    expect(view.currentPrerequisites).toEqual({ 'canonical.web.advanced': ['web.current-base'] });
    expect(view.warnings).toContainEqual({ reason: 'MISSING_PREREQUISITE', placementId: 'canonical.web.advanced', relatedId: 'web.current-base' });
    expect(view.warnings).not.toContainEqual({ reason: 'MISSING_PREREQUISITE', placementId: 'canonical.web.advanced', relatedId: 'web.old-base' });
    expect(view.document.placements).toHaveLength(1);
    expect(view.document.placements[0].origin?.prerequisites).toEqual(historicalPrerequisites);
    expect(view.document.relations).toEqual([]);
  });

  it('keeps saved prerequisite warnings when the public catalog cannot be read', async () => {
    const { service, plan } = serviceWith();
    const historicalPrerequisites = [{ itemId: 'web.base', reason: 'Saved foundation' }];
    plan.document = { ...blankDoc, placements: [{ id: 'canonical.web.advanced', ref: { kind: 'CANONICAL', itemId: 'web.advanced' },
      groupId: blankDoc.groups[0].id, order: 0, importance: 'REQUIRED', context: '',
      origin: { roadmapId: 'roadmap.web', placementId: 'placement.advanced', prerequisites: historicalPrerequisites } }] };
    vi.mocked(catalogClient.getPublicRoadmapCatalog).mockRejectedValue(new Error('catalog unavailable'));

    const view = await service.get('learner-a', planId);

    expect(view.currentPrerequisites).toBeUndefined();
    expect(view.warnings).toContainEqual({ reason: 'MISSING_PREREQUISITE', placementId: 'canonical.web.advanced', relatedId: 'web.base' });
    expect(view.document.placements[0].origin?.prerequisites).toEqual(historicalPrerequisites);
  });

  it('lists only metadata and never selects the private document or learning state', async () => {
    const { service, prisma } = serviceWith();
    prisma.personalRoadmap.findMany = vi.fn(async () => []);
    prisma.personalRoadmap.count = vi.fn(async () => 0);
    await expect(service.list('learner-a')).resolves.toEqual({ entries: [], total: 0, page: 1, pageSize: 20 });
    expect(prisma.personalRoadmap.findMany).toHaveBeenCalledWith(expect.objectContaining({ select: {
      id: true, title: true, status: true, sourceRoadmapId: true, revision: true, createdAt: true, updatedAt: true, archivedAt: true,
    } }));
    expect(prisma.personalRoadmap.findMany).toHaveBeenCalledWith(expect.objectContaining({ orderBy: [{ updatedAt: 'desc' }, { id: 'desc' }] }));
  });

  it('filters explicit V2 CV/JD provenance in the database before pagination and count', async () => {
    const { service, prisma } = serviceWith();
    prisma.personalRoadmap.findMany = vi.fn(async () => []);
    prisma.personalRoadmap.count = vi.fn(async () => 8);

    await expect(service.list('learner-a', { status: 'ACTIVE', origin: 'CV_JD', page: 2, pageSize: 5 }))
      .resolves.toEqual({ entries: [], total: 8, page: 2, pageSize: 5 });

    const provenance = {
      ownerId: 'learner-a', status: 'ACTIVE',
      AND: [
        { document: { path: ['careerSource', 'version'], equals: 2 } },
        { OR: [
          { document: { path: ['careerSource', 'sourceKinds'], array_contains: ['CV'] } },
          { document: { path: ['careerSource', 'sourceKinds'], array_contains: ['JD'] } },
        ] },
      ],
    };
    expect(prisma.personalRoadmap.findMany).toHaveBeenCalledWith(expect.objectContaining({
      where: provenance,
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      skip: 5,
      take: 5,
      select: { id: true, title: true, status: true, sourceRoadmapId: true, revision: true, createdAt: true, updatedAt: true, archivedAt: true },
    }));
    expect(prisma.personalRoadmap.count).toHaveBeenCalledWith({ where: provenance });
  });

  it('rejects an unsupported list origin before querying the database', async () => {
    const { service, prisma } = serviceWith();

    await expect(service.list('learner-a', { origin: 'SKILLS' } as any)).rejects.toMatchObject({ code: 'INVALID_INPUT', statusCode: 400 });
    expect(prisma.personalRoadmap.findMany).not.toHaveBeenCalled();
    expect(prisma.personalRoadmap.count).not.toHaveBeenCalled();
  });

  it('archives through revision CAS and rejects a stale structure save', async () => {
    const { service, tx, plan } = serviceWith();
    await expect(service.archive('learner-a', planId, { commandId, expectedRevision: 1 })).resolves.toMatchObject({ revision: 2 });
    expect(tx.personalRoadmap.updateMany).toHaveBeenCalledWith(expect.objectContaining({ where: expect.objectContaining({ revision: 1, status: 'ACTIVE' }) }));
    plan.revision = 2;
    plan.status = 'ACTIVE';
    await expect(service.save('learner-a', planId, { commandId: 'f159aa8a-56e8-4493-844c-ce4736133e57', expectedRevision: 1, title: 'Stale', document: blankDoc })).rejects.toMatchObject({ code: 'REVISION_CONFLICT' });
  });

  it('claims global progress revision before locking plan and retains private status in plan state', async () => {
    const { service, tx, plan } = serviceWith();
    const privateId = 'e9351067-35d1-4e03-9bb1-977b39e9d3a1';
    plan.document = { ...blankDoc, privateItems: [{ id: privateId, title: 'Private', description: '' }],
      placements: [{ id: `private.${privateId}`, ref: { kind: 'PRIVATE', privateItemId: privateId }, groupId: blankDoc.groups[0].id, order: 0, importance: 'REQUIRED', context: '' }] };
    const order: string[] = [];
    tx.roadmapProgressState.upsert.mockImplementation(async () => { order.push('global-upsert'); return {}; });
    tx.roadmapProgressState.updateMany.mockImplementation(async () => { order.push('global-cas'); return { count: 1 }; });
    tx.$queryRaw.mockImplementation(async () => { order.push('plan-lock'); return []; });
    await service.updateProgress('learner-a', planId, { commandId, expectedPlanRevision: 1, expectedProgressRevision: 0, statusChange: { placementId: `private.${privateId}`, status: 'COMPLETED' } });
    expect(order).toEqual(['global-upsert', 'global-cas', 'plan-lock']);
    expect(plan.learningState.privateStatuses).toMatchObject({ [privateId]: 'COMPLETED' });
    expect(tx.personalRoadmapCommand.create).toHaveBeenCalledTimes(1);
  });

  it('hides legacy private status when the node is marked unsupported and keeps its plan informational', async () => {
    const { service, plan } = serviceWith();
    const privateId = 'e9351067-35d1-4e03-9bb1-977b39e9d3a1';
    const placementId = `private.${privateId}`;
    plan.document = { ...blankDoc, privateItems: [{ id: privateId, title: 'Kubernetes hardening', description: '', purpose: 'UNSUPPORTED_SKILL' }],
      placements: [{ id: placementId, ref: { kind: 'PRIVATE', privateItemId: privateId }, groupId: blankDoc.groups[0].id, order: 0, importance: 'REQUIRED', context: '' }] };
    plan.learningState.privateStatuses = { [privateId]: 'COMPLETED' };
    plan.learningState.cursorPlacementId = placementId;

    await expect(service.get('learner-a', planId)).resolves.toMatchObject({
      progress: { cursorPlacementId: placementId, statuses: {} },
      summary: { requiredTotal: 0, requiredCompleted: 0, percent: null },
    });
  });

  it('rejects forged status changes for unsupported info nodes', async () => {
    const { service, plan, tx } = serviceWith();
    const privateId = 'e9351067-35d1-4e03-9bb1-977b39e9d3a1';
    const placementId = `private.${privateId}`;
    plan.document = { ...blankDoc, privateItems: [{ id: privateId, title: 'Kubernetes hardening', description: '', purpose: 'UNSUPPORTED_SKILL' }],
      placements: [{ id: placementId, ref: { kind: 'PRIVATE', privateItemId: privateId }, groupId: blankDoc.groups[0].id, order: 0, importance: 'REQUIRED', context: '' }] };

    await expect(service.updateProgress('learner-a', planId, {
      commandId, expectedPlanRevision: 1, expectedProgressRevision: 0,
      statusChange: { placementId, status: 'COMPLETED' },
    })).rejects.toMatchObject({ code: 'UNSUPPORTED_SKILL', statusCode: 400 });
    expect(tx.personalRoadmapCommand.create).not.toHaveBeenCalled();
  });

  it('rejects changing a retained private item into or out of unsupported purpose', async () => {
    const { service, plan } = serviceWith();
    const privateId = 'e9351067-35d1-4e03-9bb1-977b39e9d3a1';
    plan.document = { ...blankDoc, privateItems: [{ id: privateId, title: 'My note', description: '' }],
      placements: [{ id: `private.${privateId}`, ref: { kind: 'PRIVATE', privateItemId: privateId }, groupId: blankDoc.groups[0].id, order: 0, importance: 'OPTIONAL', context: '' }] };
    const changed = structuredClone(plan.document);
    changed.privateItems[0].purpose = 'UNSUPPORTED_SKILL';

    await expect(service.save('learner-a', planId, {
      commandId: 'f159aa8a-56e8-4493-844c-ce4736133e57', expectedRevision: 1, title: 'My Plan', document: changed,
    })).rejects.toMatchObject({ code: 'INVALID_REFERENCE', statusCode: 400 });
  });

  it('allows a new unsupported skill as an informational private node', async () => {
    const { service, plan, tx } = serviceWith();
    const privateId = 'e9351067-35d1-4e03-9bb1-977b39e9d3a1';
    const document = { ...blankDoc, privateItems: [{ id: privateId, title: 'Kubernetes hardening', description: '', purpose: 'UNSUPPORTED_SKILL' }],
      placements: [{ id: `private.${privateId}`, ref: { kind: 'PRIVATE' as const, privateItemId: privateId }, groupId: blankDoc.groups[0].id, order: 0, importance: 'OPTIONAL' as const, context: '' }] };

    await expect(service.save('learner-a', planId, {
      commandId: 'f159aa8a-56e8-4493-844c-ce4736133e57', expectedRevision: 1, title: 'My Plan', document,
    })).resolves.toMatchObject({ planId, revision: 2 });
    expect(tx.personalRoadmap.updateMany).toHaveBeenCalledTimes(1);
  });

  it('adds an active private item after the retained definition count exceeds its limit', async () => {
    const { service, plan, tx } = serviceWith();
    const retained = Array.from({ length: 500 }, (_, index) => ({
      id: `00000000-0000-4000-8000-${String(index + 1).padStart(12, '0')}`,
      title: `Retained ${index + 1}`,
      description: 'Historical private data',
    }));
    const newItem = { id: '00000000-0000-4000-8000-000000000501', title: 'New private Item', description: 'Current learner content' };
    plan.document = { ...blankDoc, privateItems: retained };
    plan.learningState.privateStatuses = { [retained[0].id]: 'COMPLETED' };
    const document = { ...plan.document, privateItems: [...retained, newItem], placements: [{ id: `private.${newItem.id}`,
      ref: { kind: 'PRIVATE' as const, privateItemId: newItem.id }, groupId: blankDoc.groups[0].id, order: 0, importance: 'OPTIONAL' as const, context: '' }] };

    await expect(service.save('learner-a', planId, { commandId, expectedRevision: 1, title: 'My Plan', document })).resolves.toMatchObject({ planId, revision: 2 });

    const savedDocument = tx.personalRoadmap.updateMany.mock.calls[0][0].data.document;
    expect(savedDocument.privateItems).toEqual([...retained, newItem]);
    expect(plan.learningState.privateStatuses).toEqual({ [retained[0].id]: 'COMPLETED' });
  });

  it('requires an expected mapping to name only canonical Items newly added on save', async () => {
    const { service, plan, tx } = serviceWith();
    plan.sourceRoadmapId = 'roadmap.web';
    const roadmap: any = { id: 'roadmap.web', status: 'PREVIEW', title: 'Web', groups: [{ id: blankDoc.groups[0].id, title: 'Core', order: 0 }],
      branches: [], choiceSets: [], relations: [], placements: [{ id: 'placement.html', itemId: 'web.html', groupId: blankDoc.groups[0].id, order: 0, importance: 'REQUIRED', context: '' },
        { id: 'placement.css', itemId: 'web.css', groupId: blankDoc.groups[0].id, order: 1, importance: 'REQUIRED', context: '' }] };
    vi.mocked(catalogClient.getPublicRoadmapCatalog).mockResolvedValue({ dataset: { id: 'catalog', items: [{ id: 'web.html' }, { id: 'web.css' }], roadmaps: [roadmap], sources: [], resources: [], itemResourceMappings: [] } as any });
    const document = { ...blankDoc, placements: [{ id: 'canonical.web.css', ref: { kind: 'CANONICAL' as const, itemId: 'web.css' }, groupId: blankDoc.groups[0].id, order: 0, importance: 'REQUIRED' as const, context: '' }] };

    await expect(service.save('learner-a', planId, { commandId, expectedRevision: 1, title: 'My Plan', document,
      expectedMapping: { itemIds: ['web.html'], fingerprint: '0'.repeat(64) } })).rejects.toMatchObject({ code: 'INVALID_INPUT', statusCode: 400 });
    expect(tx.personalRoadmap.updateMany).not.toHaveBeenCalled();
  });

  it('guards retained mapped suggestions while allowing additional manual catalog selections', async () => {
    const { service, plan, tx } = serviceWith();
    plan.sourceRoadmapId = 'roadmap.web';
    const scope = { audience: '', inScope: [], outOfScope: [], entryAssumptions: [], outcomes: [] };
    const dataset: any = { id: 'catalog', items: ['web.html', 'web.css', 'web.base'].map(id => ({ id, title: id, content: { scope: '', inScope: [], outOfScope: [], outcomes: [] } })),
      roadmaps: [{ id: 'roadmap.web', status: 'PREVIEW', title: 'Web', scope, groups: [], placements: [{ id: 'base', itemId: 'web.base', order: 0 }], branches: [], choiceSets: [], relations: [] },
        { id: 'roadmap.other', status: 'PREVIEW', title: 'Other', scope, groups: [], placements: ['web.html', 'web.css'].map((itemId, order) => ({ id: `placement.${itemId}`, itemId, order })), branches: [], choiceSets: [], relations: [] }], sources: [], resources: [], itemResourceMappings: [] };
    vi.mocked(catalogClient.getPublicRoadmapCatalog).mockResolvedValue({ dataset } as any);
    const document = { ...blankDoc, placements: ['web.html', 'web.css'].map((itemId, order) => ({ id: `canonical.${itemId}`, ref: { kind: 'CANONICAL' as const, itemId }, groupId: blankDoc.groups[0].id, order, importance: 'REQUIRED' as const, context: '' })) };
    const expectedMapping = { itemIds: ['web.html'], fingerprint: await careerCatalogFingerprint(dataset, 'roadmap.web', ['web.html'], 'SAVE') };
    dataset.items.find((item: any) => item.id === 'web.base').content.scope = 'Unrelated existing base Item edit';
    await expect(service.save('learner-a', planId, { commandId, expectedRevision: 1, title: 'My Plan', document, expectedMapping })).resolves.toMatchObject({ revision: 2 });
    expect(tx.personalRoadmap.updateMany).toHaveBeenCalledTimes(1);
  });

  it('writes canonical learning status to the shared Item row and keeps context and branch choice plan-local', async () => {
    const { service, tx, plan } = serviceWith();
    const document: any = { ...blankDoc, placements: [{ id: 'canonical.web.html', ref: { kind: 'CANONICAL', itemId: 'web.html' }, groupId: blankDoc.groups[0].id, order: 0, importance: 'REQUIRED', context: '' }],
      choiceSets: [{ id: 'choice.track', title: 'Track', required: true, candidates: [{ id: 'candidate.web', kind: 'ITEM', placementId: 'canonical.web.html' }] }] };
    plan.document = document;
    vi.mocked(catalogClient.getPublicRoadmapCatalog).mockResolvedValue({ dataset: { id: 'catalog', items: [{ id: 'web.html' }], roadmaps: [], sources: [], resources: [], itemResourceMappings: [] } } as any);
    await service.updateProgress('learner-a', planId, { commandId, expectedPlanRevision: 1, expectedProgressRevision: 0,
      statusChange: { placementId: 'canonical.web.html', status: 'COMPLETED' }, choiceChanges: { 'choice.track': 'candidate.web' },
      placementContext: { placementId: 'canonical.web.html', skipped: true, note: 'My private note' } });
    expect(tx.roadmapItemProgress.upsert).toHaveBeenCalledWith(expect.objectContaining({ create: { userId: 'learner-a', itemId: 'web.html', status: 'COMPLETED' } }));
    expect(plan.learningState).toMatchObject({ selectedChoices: { 'choice.track': 'candidate.web' }, skippedPlacementIds: ['canonical.web.html'], notes: { 'canonical.web.html': 'My private note' } });
  });

  it.each([null, 'Retained canonical note'])('atomically carries placeholder context without losing earlier canonical notes (%s)', async (retainedNote) => {
    const { service, tx, plan } = serviceWith();
    const privateId = 'ba6f00ba-f24c-4be3-93e5-6922cc07004a';
    const fromPlacementId = `private.${privateId}`, toPlacementId = 'canonical.web.html';
    const privateItem = { id: privateId, title: 'HTML goal', description: '', purpose: 'UNSUPPORTED_SKILL' as const };
    const placement = { id: fromPlacementId, ref: { kind: 'PRIVATE' as const, privateItemId: privateId }, groupId: blankDoc.groups[0].id, order: 0, importance: 'OPTIONAL' as const, context: 'Reviewed learning goal' };
    plan.document = { ...blankDoc, privateItems: [privateItem], placements: [placement] } as any;
    plan.learningState = { ...plan.learningState, cursorPlacementId: fromPlacementId, notes: { ...(retainedNote ? { [toPlacementId]: retainedNote } : {}), [fromPlacementId]: 'Learner note survives relink' }, skippedPlacementIds: [fromPlacementId] } as any;
    vi.mocked(catalogClient.getPublicRoadmapCatalog).mockResolvedValue({ dataset: { items: [{ id: 'web.html' }], roadmaps: [], sources: [], resources: [], itemResourceMappings: [] } } as any);
    const document = { ...plan.document, placements: [{ ...placement, id: toPlacementId, ref: { kind: 'CANONICAL', itemId: 'web.html' } }] };
    const input = { commandId, expectedRevision: 1, title: plan.title, document, placementReplacements: [{ fromPlacementId, toPlacementId }] };
    await expect(service.save('learner-a', planId, input)).resolves.toMatchObject({ revision: 2 });
    expect(tx.personalRoadmap.updateMany.mock.calls[0][0].data.learningState).toMatchObject({ cursorPlacementId: toPlacementId, notes: { [toPlacementId]: expect.stringContaining('Learner note survives relink') }, skippedPlacementIds: [toPlacementId] });
    if (retainedNote) expect(tx.personalRoadmap.updateMany.mock.calls[0][0].data.learningState.notes[toPlacementId]).toContain(retainedNote);
    expect(tx.roadmapItemProgress.upsert).not.toHaveBeenCalled();
    expect(tx.personalRoadmap.updateMany.mock.calls[0][0].data.document.privateItems).toEqual([privateItem]);
    await expect(service.save('learner-a', planId, input)).resolves.toMatchObject({ replayed: true });
    expect(tx.personalRoadmap.updateMany).toHaveBeenCalledTimes(1);
  });

  it('rejects replacement metadata that does not replace an existing unsupported placement', async () => {
    const { service, tx } = serviceWith();
    await expect(service.save('learner-a', planId, { commandId, expectedRevision: 1, title: 'My plan', document: blankDoc,
      placementReplacements: [{ fromPlacementId: 'canonical.unrelated', toPlacementId: 'canonical.web.html' }] })).rejects.toMatchObject({ statusCode: 400 });
    expect(tx.personalRoadmap.updateMany).not.toHaveBeenCalled();
  });

  it('rolls a failed global CAS back before any plan lock or receipt', async () => {
    const { service, tx } = serviceWith();
    tx.roadmapProgressState.updateMany.mockResolvedValue({ count: 0 });
    await expect(service.updateProgress('learner-a', planId, { commandId, expectedPlanRevision: 1, expectedProgressRevision: 0, cursorPlacementId: null })).rejects.toMatchObject({ code: 'REVISION_CONFLICT' });
    expect(tx.$queryRaw).not.toHaveBeenCalled();
    expect(tx.personalRoadmapCommand.create).not.toHaveBeenCalled();
  });

  it('rejects creating a plan with a normalized duplicate title for the same owner', async () => {
    const { service, plansList } = serviceWith();
    plansList.push({ id: 'plan-1', ownerId: 'learner-a', title: 'Backend Developer', status: 'ACTIVE' });
    await expect(service.create('learner-a', { commandId, title: '  backend   developer  ', mode: 'BLANK' })).rejects.toMatchObject({
      code: 'TITLE_CONFLICT',
      statusCode: 409,
    });
  });

  it('allows creating a plan with the same title for a different owner', async () => {
    const { service, plansList } = serviceWith();
    plansList.push({ id: 'plan-1', ownerId: 'learner-other', title: 'Backend Developer', status: 'ACTIVE' });
    await expect(service.create('learner-a', { commandId, title: 'Backend Developer', mode: 'BLANK' })).resolves.toMatchObject({
      planId,
      revision: 1,
    });
  });

  it('allows creating an active plan with the same title as an archived plan', async () => {
    const { service, plansList } = serviceWith();
    plansList.push({ id: 'plan-archived', ownerId: 'learner-a', title: 'Backend Developer', status: 'ARCHIVED' });
    await expect(service.create('learner-a', { commandId, title: 'Backend Developer', mode: 'BLANK' })).resolves.toMatchObject({
      planId,
      revision: 1,
    });
  });

  it('permits saving without title change even if legacy duplicates exist', async () => {
    const { service, plan, plansList } = serviceWith();
    plan.title = 'Legacy Title';
    plansList.push({ id: 'plan-legacy-2', ownerId: 'learner-a', title: 'Legacy Title', status: 'ACTIVE' });
    await expect(service.save('learner-a', planId, { commandId, expectedRevision: 1, title: 'Legacy Title', document: blankDoc })).resolves.toMatchObject({
      planId,
      revision: 2,
    });
  });

  it('rejects renaming a plan to an active title already used by another plan of the same owner', async () => {
    const { service, plansList } = serviceWith();
    plansList.push({ id: 'plan-other', ownerId: 'learner-a', title: 'Existing Active Plan', status: 'ACTIVE' });
    await expect(service.save('learner-a', planId, { commandId, expectedRevision: 1, title: 'existing active plan', document: blankDoc })).rejects.toMatchObject({
      code: 'TITLE_CONFLICT',
      statusCode: 409,
    });
  });

  it('preserves non-empty context note into learningState.notes when placement is removed', async () => {
    const { service, plan, tx } = serviceWith();
    const placementId = 'canonical.item.removed';
    plan.document = {
      ...blankDoc,
      placements: [{
        id: placementId,
        ref: { kind: 'CANONICAL' as const, itemId: 'item.removed' },
        groupId: blankDoc.groups[0].id,
        order: 0,
        importance: 'REQUIRED' as const,
        context: 'Important custom context note for removed item',
      }],
    };
    plan.learningState = { ...plan.learningState, notes: { [placementId]: 'Initial learner note' } };

    await expect(service.save('learner-a', planId, {
      commandId,
      expectedRevision: 1,
      title: 'My Plan',
      document: blankDoc,
    })).resolves.toMatchObject({ planId, revision: 2 });

    const updatedLearningState = tx.personalRoadmap.updateMany.mock.calls[0][0].data.learningState;
    expect(updatedLearningState.notes[placementId]).toContain('Initial learner note');
    expect(updatedLearningState.notes[placementId]).toContain('[Ghi chú bối cảnh]: Important custom context note for removed item');
  });

  it('rejects save when combined preserved note exceeds 5000 characters', async () => {
    const { service, plan } = serviceWith();
    const placementId = 'canonical.item.toolong';
    plan.document = {
      ...blankDoc,
      placements: [{
        id: placementId,
        ref: { kind: 'CANONICAL' as const, itemId: 'item.toolong' },
        groupId: blankDoc.groups[0].id,
        order: 0,
        importance: 'REQUIRED' as const,
        context: 'C'.repeat(3000),
      }],
    };
    plan.learningState = { ...plan.learningState, notes: { [placementId]: 'N'.repeat(2500) } };

    await expect(service.save('learner-a', planId, {
      commandId,
      expectedRevision: 1,
      title: 'My Plan',
      document: blankDoc,
    })).rejects.toMatchObject({
      code: 'NOTE_TOO_LONG',
      statusCode: 409,
    });
  });

  it('rejects restoring an archived plan if its title conflicts with an active plan, and succeeds with a new title', async () => {
    const { service, plan, plansList } = serviceWith();
    plan.status = 'ARCHIVED';
    plan.title = 'Conflicting Name';
    plansList.push({ id: 'active-plan', ownerId: 'learner-a', title: 'Conflicting Name', status: 'ACTIVE' });

    await expect(service.restore('learner-a', planId, { commandId: 'a159aa8a-56e8-4493-844c-ce4736133e51', expectedRevision: 1 })).rejects.toMatchObject({
      code: 'TITLE_CONFLICT',
      statusCode: 409,
    });

    await expect(service.restore('learner-a', planId, { commandId: 'b159aa8a-56e8-4493-844c-ce4736133e52', expectedRevision: 1, title: 'Resolved Non-Conflicting Name' })).resolves.toMatchObject({
      planId,
      revision: 2,
    });
  });

  it('prepares and applies V2 ITEM_ADD, ITEM_UPDATE, ITEM_REORDER, and ITEM_REMOVE with progress preservation, stale revision check, and idempotency', async () => {
    const { service, plan, tx } = serviceWith();
    const boundary = { authorize: vi.fn(async () => undefined), afterReceipt: vi.fn(async () => undefined) } as any;
    const sourceRoadmap = {
      id: 'roadmap.backend',
      status: 'SUPPORTED',
      placements: [{ id: 'placement.docker', itemId: 'docker', groupId: 'group.source', order: 0, importance: 'RECOMMENDED' }],
      relations: [],
    };
    const itemMap: Record<string, { id: string; title: string; summary: string }> = {
      java: { id: 'java', title: 'Java', summary: 'JVM basics' },
      docker: { id: 'docker', title: 'Docker', summary: 'Containers' },
    };
    vi.mocked(catalogClient.getPublicRoadmapCatalog).mockResolvedValue({
      dataset: { id: 'catalog-v2', roadmaps: [sourceRoadmap], items: Object.values(itemMap), sources: [], resources: [], itemResourceMappings: [] },
    } as any);
    plan.document = {
      ...blankDoc,
      placements: [{ id: 'canonical.java', ref: { kind: 'CANONICAL' as const, itemId: 'java' }, groupId: blankDoc.groups[0].id, order: 0, importance: 'REQUIRED' as const, context: '' }],
    };

    const addCmdId = '11111111-1111-4111-8111-111111111111';
    const addPrep = await service.prepareAgentEdit('learner-a', {
      schemaVersion: 2, commandId: addCmdId, planId, expectedRevision: 1, mode: 'ITEM_ADD',
      itemId: 'docker', sourceRoadmapId: 'roadmap.backend', sourcePlacementId: 'placement.docker',
      groupId: blankDoc.groups[0].id, importance: 'RECOMMENDED', context: 'Practice containers',
    });
    const added = await service.applyAgentEditWithBoundary('learner-a', addPrep, boundary);
    expect(added).toMatchObject({ planId, revision: 2, replayed: false });
    expect(plan.document.placements.map((p: any) => p.id)).toEqual(['canonical.java', 'canonical.docker']);
    expect(tx.personalRoadmapCommand.create).toHaveBeenCalledTimes(1);

    const replayAdd = await service.applyAgentEditWithBoundary('learner-a', addPrep, boundary);
    expect(replayAdd).toMatchObject({ planId, revision: 2, replayed: true });
    expect(tx.personalRoadmapCommand.create).toHaveBeenCalledTimes(1);

    await expect(service.prepareAgentEdit('learner-a', {
      schemaVersion: 2, commandId: '22222222-2222-4222-8222-222222222222', planId, expectedRevision: 1,
      mode: 'ITEM_UPDATE', placementId: 'canonical.docker', importance: 'REQUIRED', context: 'Must know',
    })).rejects.toMatchObject({ code: 'REVISION_CONFLICT' });

    const updatePrep = await service.prepareAgentEdit('learner-a', {
      schemaVersion: 2, commandId: '22222222-2222-4222-8222-222222222222', planId, expectedRevision: 2,
      mode: 'ITEM_UPDATE', placementId: 'canonical.docker', importance: 'REQUIRED', context: 'Must know',
    });
    const updated = await service.applyAgentEditWithBoundary('learner-a', updatePrep, boundary);
    expect(updated.revision).toBe(3);
    expect(plan.document.placements.find((p: any) => p.id === 'canonical.docker')).toMatchObject({ importance: 'REQUIRED', context: 'Must know' });

    const reorderPrep = await service.prepareAgentEdit('learner-a', {
      schemaVersion: 2, commandId: '33333333-3333-4333-8333-333333333333', planId, expectedRevision: 3,
      mode: 'ITEM_REORDER', groupId: blankDoc.groups[0].id, placementIdsInOrder: ['canonical.docker', 'canonical.java'],
    });
    const reordered = await service.applyAgentEditWithBoundary('learner-a', reorderPrep, boundary);
    expect(reordered.revision).toBe(4);
    expect(plan.document.placements.map((p: any) => p.id)).toEqual(['canonical.docker', 'canonical.java']);

    const removePrep = await service.prepareAgentEdit('learner-a', {
      schemaVersion: 2, commandId: '44444444-4444-4444-8444-444444444444', planId, expectedRevision: 4,
      mode: 'ITEM_REMOVE', placementIds: ['canonical.docker'],
    });
    const removed = await service.applyAgentEditWithBoundary('learner-a', removePrep, boundary);
    expect(removed.revision).toBe(5);
    expect(plan.document.placements.map((p: any) => p.id)).toEqual(['canonical.java']);
    expect(tx.roadmapItemProgress.deleteMany).not.toHaveBeenCalled();
    expect(boundary.authorize).toHaveBeenCalledTimes(4);
    expect(boundary.afterReceipt).toHaveBeenCalledTimes(4);
  });
});
