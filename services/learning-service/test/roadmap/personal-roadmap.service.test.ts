import { beforeEach, describe, expect, it, vi } from 'vitest';
import { PersonalRoadmapService } from '../../src/roadmap/personal-roadmap.service.js';
import * as catalogClient from '../../src/roadmap/course-roadmap-client.js';
import { PersonalRoadmapError } from '../../src/roadmap/personal-roadmap-command.js';
import { careerCatalogFingerprint } from '@lms/types';

const commandId = 'f159aa8a-56e8-4493-844c-ce4736133e56';
const planId = '1682db3a-7e53-4b86-b55c-11706c35e9b6';
const blankDoc = { planNote: '', groups: [{ id: 'bc7924e0-2983-46e6-b7d7-ae8aeefb6d26', title: 'Chưa phân nhóm', order: 0 }], placements: [], relations: [], branches: [], choiceSets: [], privateItems: [] };

function serviceWith(overrides: Record<string, any> = {}) {
  const receiptByKey = new Map<string, any>();
  const plan = { id: planId, ownerId: 'learner-a', title: 'My Plan', status: 'ACTIVE', revision: 1, sourceRoadmapId: null,
    document: blankDoc, learningState: { cursorPlacementId: null, selectedChoices: {}, skippedPlacementIds: [], notes: {}, privateStatuses: {} }, createdAt: new Date(0), updatedAt: new Date(0), archivedAt: null };
  const command = {
    findUnique: vi.fn(async ({ where }: any) => receiptByKey.get(`${where.ownerId_commandId.ownerId}:${where.ownerId_commandId.commandId}`) ?? null),
    create: vi.fn(async ({ data }: any) => { receiptByKey.set(`${data.ownerId}:${data.commandId}`, data); return data; }),
  };
  const tx: any = {
    personalRoadmapCommand: command,
    personalRoadmap: {
      create: vi.fn(async ({ data }: any) => ({ ...plan, ...data, id: planId })),
      findFirst: vi.fn(async ({ where }: any) => where.id === planId && where.ownerId === 'learner-a' ? plan : null),
      update: vi.fn(async ({ data }: any) => Object.assign(plan, data)),
      updateMany: vi.fn(async () => ({ count: 1 })),
    },
    roadmapProgressState: { findUnique: vi.fn(async () => ({ revision: 7 })), upsert: vi.fn(async () => ({})), updateMany: vi.fn(async () => ({ count: 1 })) },
    roadmapItemProgress: { upsert: vi.fn(async ({ create }: any) => create), deleteMany: vi.fn(async () => ({ count: 1 })), findMany: vi.fn(async () => []) },
    goalPlan: { findFirst: vi.fn(async () => null) }, knowledgeLearningPath: { findFirst: vi.fn(async () => null) },
    $queryRaw: vi.fn(async () => []),
  };
  const prisma: any = {
    ...tx,
    personalRoadmapCommand: command,
    personalRoadmap: tx.personalRoadmap,
    $transaction: vi.fn(async (callback: any) => callback(tx)),
    ...overrides,
  };
  return { service: new PersonalRoadmapService(prisma), prisma, tx, plan, receiptByKey };
}

describe('PersonalRoadmapService', () => {
  beforeEach(() => {
    vi.spyOn(catalogClient, 'getPublicRoadmapCatalog').mockResolvedValue({ dataset: { items: [], roadmaps: [], id: 'catalog', sources: [], resources: [], itemResourceMappings: [] } } as any);
    vi.spyOn(catalogClient, 'getPublicRoadmapItem').mockResolvedValue(null);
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
    const preview = await service.preview('learner-a', { mode: 'CLONE', sourceRoadmapId: roadmap.id });
    expect(preview.document.placements[0]).toMatchObject({ id: 'canonical.web.html', ref: { kind: 'CANONICAL', itemId: 'web.html' } });
    const ack = await service.create('learner-a', { commandId, title: 'Web copy', mode: 'CLONE', sourceRoadmapId: roadmap.id, sourceFingerprint: preview.sourceFingerprint });
    expect(ack).toMatchObject({ planId, revision: 1 });
    expect(tx.personalRoadmap.create).toHaveBeenCalledWith(expect.objectContaining({ data: expect.objectContaining({ sourceRoadmapId: roadmap.id }) }));
  });

  it('rejects a recommendation mapping when a selected Item is no longer public', async () => {
    const { service, tx } = serviceWith();
    const roadmap: any = { id: 'roadmap.web', status: 'PREVIEW', title: 'Web', groups: [{ id: 'group.core', title: 'Core', order: 0 }],
      branches: [], choiceSets: [], relations: [], placements: [{ id: 'placement.html', itemId: 'web.html', groupId: 'group.core', order: 0, importance: 'REQUIRED', context: 'Markup' }] };
    vi.mocked(catalogClient.getPublicRoadmapCatalog).mockResolvedValue({ dataset: { id: 'catalog', items: [{ id: 'web.html' }], roadmaps: [roadmap], sources: [], resources: [], itemResourceMappings: [] } as any });
    const preview = await service.preview('learner-a', { mode: 'CLONE', sourceRoadmapId: roadmap.id });

    await expect(service.create('learner-a', { commandId, title: 'Web copy', mode: 'CLONE', sourceRoadmapId: roadmap.id, sourceFingerprint: preview.sourceFingerprint,
      expectedMapping: { itemIds: ['private.item'], fingerprint: '0'.repeat(64) } })).rejects.toMatchObject({ code: 'MATCH_SOURCE_CHANGED', statusCode: 409 });
    expect(tx.personalRoadmap.create).not.toHaveBeenCalled();
  });

  it('rejects a changed clone source before plan or receipt writes', async () => {
    const { service, tx } = serviceWith();
    const roadmap: any = { id: 'roadmap.web', status: 'PREVIEW', title: 'Web', groups: [{ id: 'group.core', title: 'Core', order: 0 }], branches: [], choiceSets: [], relations: [],
      placements: [{ id: 'placement.html', itemId: 'web.html', groupId: 'group.core', order: 0, importance: 'REQUIRED', context: 'Changed after preview' }] };
    vi.mocked(catalogClient.getPublicRoadmapCatalog).mockResolvedValue({ dataset: { id: 'catalog', items: [{ id: 'web.html' }], roadmaps: [roadmap], sources: [], resources: [], itemResourceMappings: [] } } as any);
    await expect(service.create('learner-a', { commandId, title: 'Web copy', mode: 'CLONE', sourceRoadmapId: roadmap.id, sourceFingerprint: 'stale' })).rejects.toMatchObject({ code: 'SOURCE_CHANGED' });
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

  it('reads plan and shared canonical status in a single RepeatableRead snapshot', async () => {
    const { service, prisma, tx, plan } = serviceWith();
    plan.document = { ...blankDoc, placements: [{ id: 'canonical.web.html', ref: { kind: 'CANONICAL', itemId: 'web.html' }, groupId: blankDoc.groups[0].id, order: 0, importance: 'REQUIRED', context: '' }] };
    tx.roadmapItemProgress.findMany.mockResolvedValue([{ userId: 'learner-a', itemId: 'web.html', status: 'COMPLETED' }]);
    vi.mocked(catalogClient.getPublicRoadmapCatalog).mockResolvedValue({ dataset: { id: 'catalog', items: [{ id: 'web.html', title: 'HTML' }], roadmaps: [], sources: [], resources: [], itemResourceMappings: [] } } as any);
    await expect(service.get('learner-a', planId)).resolves.toMatchObject({
      progress: { progressRevision: 7, statuses: { 'canonical.web.html': 'COMPLETED' } },
      summary: { requiredTotal: 1, requiredCompleted: 1, percent: 100 },
      resolutions: [{ itemId: 'web.html', state: 'AVAILABLE', title: 'HTML' }],
    });
    expect(prisma.$transaction).toHaveBeenCalledWith(expect.any(Function), expect.objectContaining({ isolationLevel: 'RepeatableRead' }));
    expect(tx.roadmapItemProgress.findMany).toHaveBeenCalledWith({ where: { userId: 'learner-a', itemId: { in: ['web.html'] } } });
  });

  it('lists only metadata and never selects the private document or learning state', async () => {
    const { service, prisma } = serviceWith();
    prisma.personalRoadmap.findMany = vi.fn(async () => []);
    prisma.personalRoadmap.count = vi.fn(async () => 0);
    await expect(service.list('learner-a')).resolves.toEqual({ entries: [], total: 0, page: 1, pageSize: 20 });
    expect(prisma.personalRoadmap.findMany).toHaveBeenCalledWith(expect.objectContaining({ select: {
      id: true, title: true, status: true, sourceRoadmapId: true, revision: true, createdAt: true, updatedAt: true, archivedAt: true,
    } }));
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

  it('rolls a failed global CAS back before any plan lock or receipt', async () => {
    const { service, tx } = serviceWith();
    tx.roadmapProgressState.updateMany.mockResolvedValue({ count: 0 });
    await expect(service.updateProgress('learner-a', planId, { commandId, expectedPlanRevision: 1, expectedProgressRevision: 0, cursorPlacementId: null })).rejects.toMatchObject({ code: 'REVISION_CONFLICT' });
    expect(tx.$queryRaw).not.toHaveBeenCalled();
    expect(tx.personalRoadmapCommand.create).not.toHaveBeenCalled();
  });
});
