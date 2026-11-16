import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ServiceUnavailableException } from '@nestjs/common';
import { PersonalPathError, PersonalPathService } from '../../src/modules/roadmap-knowledge/foundation/personal-path.service.js';
import { getCatalogSelectionSnapshot, getCreatorResourceManifest, getGoalLearningPackVersionSnapshot } from '../../src/infrastructure/clients/course-client.js';

vi.mock('../../src/infrastructure/clients/course-client.js', () => ({ getCatalogSelectionSnapshot: vi.fn(), getCreatorResourceManifest: vi.fn(), getGoalLearningPackVersionSnapshot: vi.fn() }));

const plan = {
  id: 'plan-1', userId: 'learner-1', goalId: 'FOUNDATION', status: 'ACTIVE', personalPath: null,
  personalPathRevision: 0,
  catalogSelection: {
    schemaVersion: 1, catalogVersionId: 'catalog-v1', compositionHash: 'composition-v1', title: 'Web API',
    mode: 'KNOWLEDGE', topicKey: 'web-api', modules: [{ key: 'boundary', references: [{ packVersionId: 'pack-v1', unitId: 'unit-1', unitKey: 'API_BOUNDARY' }] }],
  },
};

function saveInput(overrides: Record<string, unknown> = {}) {
  return {
    commandId: 'e7cc7c58-6a83-4f39-a61a-632c013f9e6d',
    expectedActivePlanId: 'plan-1',
    expectedRevision: 0,
    title: 'Lộ trình API',
    items: [{ itemId: 'item-1', kind: 'KNOWLEDGE', packVersionId: 'pack-v1', unitId: 'unit-1', unitKey: 'API_BOUNDARY' }],
    ...overrides,
  };
}

function prismaFor(currentPlan = plan) {
  const prisma: any = {
    goalPlan: {
      findFirst: vi.fn(async (args: any) => args.where.id ? currentPlan : currentPlan),
      findUnique: vi.fn(async () => currentPlan),
      updateMany: vi.fn().mockResolvedValue({ count: 1 }),
    },
    enrollment: { findFirst: vi.fn().mockResolvedValue(null), findMany: vi.fn().mockResolvedValue([]) },
    learningJourneyEvent: { findUnique: vi.fn().mockResolvedValue(null), create: vi.fn().mockResolvedValue({ id: 'event-1' }), findMany: vi.fn().mockResolvedValue([]) },
    foundationPracticeAttempt: { findMany: vi.fn().mockResolvedValue([]) },
    $executeRawUnsafe: vi.fn().mockResolvedValue(1),
  };
  prisma.$transaction = vi.fn(async (callback: (tx: any) => unknown) => callback(prisma));
  return prisma;
}

describe('PersonalPathService', () => {
  beforeEach(() => {
    vi.mocked(getCatalogSelectionSnapshot).mockReset();
    vi.mocked(getGoalLearningPackVersionSnapshot).mockReset().mockResolvedValue({
      id: 'pack-v1', packKey: 'FOUNDATION', isFoundation: true, title: 'Web API Foundation', status: 'PUBLISHED',
      units: [
        { id: 'unit-1', key: 'API_BOUNDARY', title: 'API boundary', courseId: null, courseVersionId: null, lessonVersionId: null },
        { id: 'unit-2', key: 'API_ERRORS', title: 'API errors', courseId: null, courseVersionId: null, lessonVersionId: null },
      ],
    } as any);
  });

  it('resolves and saves only currently selectable exact Creator resources without storing delivery details', async () => {
    vi.mocked(getCreatorResourceManifest).mockResolvedValue({
      status: 'AVAILABLE', manifest: {
        courseId: 'course-1', slug: 'reliable-workflows', title: 'Reliable Workflows', courseVersionId: 'version-1', versionNumber: 3,
        publicationStatus: 'PUBLISHED', saleStatus: 'OPEN', servingStatus: 'AVAILABLE', discoveryStatus: 'VISIBLE', price: 0,
        access: 'FREE', newSelectable: true, retainedDeliverable: true, selectionReason: null,
        resources: [{ resourceKey: 'guide', kind: 'FILE', title: 'Recovery guide', summary: 'A bounded recovery example.' }],
      },
    });
    const prisma = prismaFor();
    const service = new PersonalPathService(prisma);

    const result = await service.save('learner-1', 'plan-1', saveInput({ items: [
      { itemId: 'item-1', kind: 'KNOWLEDGE', packVersionId: 'pack-v1', unitId: 'unit-1', unitKey: 'API_BOUNDARY' },
      { itemId: 'creator-1', kind: 'CREATOR', courseId: 'course-1', courseVersionId: 'version-1', resourceKey: 'guide', attachedToItemId: 'item-1' },
    ] }));

    expect(getCreatorResourceManifest).toHaveBeenCalledWith('course-1', 'version-1');
    expect(result.snapshot).toMatchObject({
      items: expect.arrayContaining([
        { itemId: 'item-1', kind: 'KNOWLEDGE', packVersionId: 'pack-v1', unitId: 'unit-1', unitKey: 'API_BOUNDARY', sourceCatalogVersionId: 'catalog-v1', sourceModuleKey: 'boundary' },
        { itemId: 'creator-1', kind: 'CREATOR', courseId: 'course-1', courseVersionId: 'version-1', resourceKey: 'guide', attachedToItemId: 'item-1' },
      ]),
      display: { 'creator-1': { title: 'Recovery guide', sourceTitle: 'Reliable Workflows' } },
    });
  });

  it('stores an attached Creator resource immediately after its Knowledge parent even when submitted earlier', async () => {
    vi.mocked(getCreatorResourceManifest).mockResolvedValue({
      status: 'AVAILABLE', manifest: {
        courseId: 'course-1', slug: 'reliable-workflows', title: 'Reliable Workflows', courseVersionId: 'version-1', versionNumber: 3,
        publicationStatus: 'PUBLISHED', saleStatus: 'OPEN', servingStatus: 'AVAILABLE', discoveryStatus: 'VISIBLE', price: 0,
        access: 'FREE', newSelectable: true, retainedDeliverable: true, selectionReason: null,
        resources: [{ resourceKey: 'guide', kind: 'FILE', title: 'Recovery guide', summary: null }],
      },
    });
    const service = new PersonalPathService(prismaFor());

    const result = await service.save('learner-1', 'plan-1', saveInput({ items: [
      { itemId: 'creator-1', kind: 'CREATOR', courseId: 'course-1', courseVersionId: 'version-1', resourceKey: 'guide', attachedToItemId: 'item-1' },
      { itemId: 'item-1', kind: 'KNOWLEDGE', packVersionId: 'pack-v1', unitId: 'unit-1', unitKey: 'API_BOUNDARY' },
    ] }));

    expect(result.snapshot.items.map((item) => item.itemId)).toEqual(['item-1', 'creator-1']);
  });

  it('binds an added Knowledge Unit to the exact server-owned catalog module metadata', async () => {
    vi.mocked(getCatalogSelectionSnapshot).mockResolvedValue({
      schemaVersion: 1, catalogVersionId: 'catalog-2', catalogKey: 'web-api', catalogVersion: 2,
      title: 'Web API workflows', compositionHash: 'composition-2', mode: 'KNOWLEDGE', status: 'PUBLISHED', modules: [
        { key: 'request-recovery', title: 'Request recovery', order: 1, prerequisites: [], canStart: true,
          references: [{ packVersionId: 'pack-v1', unitId: 'unit-1', unitKey: 'API_BOUNDARY' }] },
      ],
    });
    const prisma = prismaFor();
    const service = new PersonalPathService(prisma);

    const result = await service.save('learner-1', 'plan-1', saveInput({ items: [
      { itemId: 'item-1', kind: 'KNOWLEDGE', packVersionId: 'pack-v1', unitId: 'unit-1', unitKey: 'API_BOUNDARY', sourceCatalogVersionId: 'catalog-2', sourceModuleKey: 'request-recovery' },
    ] }));

    expect(getCatalogSelectionSnapshot).toHaveBeenCalledWith('catalog-2', { throwOnUnavailable: true });
    expect(result.snapshot.items).toEqual([expect.objectContaining({
      itemId: 'item-1', kind: 'KNOWLEDGE', sourceCatalogVersionId: 'catalog-2', sourceModuleKey: 'request-recovery', sourceModuleTitle: 'Request recovery',
    })]);
  });

  it('rejects module provenance whose exact catalog snapshot lacks that unit membership', async () => {
    vi.mocked(getCatalogSelectionSnapshot).mockResolvedValue({
      schemaVersion: 1, catalogVersionId: 'catalog-2', catalogKey: 'web-api', catalogVersion: 2,
      title: 'Web API workflows', compositionHash: 'composition-2', mode: 'KNOWLEDGE', status: 'PUBLISHED', modules: [
        { key: 'request-recovery', title: 'Request recovery', order: 1, prerequisites: [], canStart: true, references: [] },
      ],
    });
    const prisma = prismaFor();
    const service = new PersonalPathService(prisma);

    await expect(service.save('learner-1', 'plan-1', saveInput({ items: [
      { itemId: 'item-1', kind: 'KNOWLEDGE', packVersionId: 'pack-v1', unitId: 'unit-1', unitKey: 'API_BOUNDARY', sourceCatalogVersionId: 'catalog-2', sourceModuleKey: 'request-recovery' },
    ] }))).rejects.toMatchObject({ statusCode: 400 });
    expect(prisma.goalPlan.updateMany).not.toHaveBeenCalled();
  });

  it('rejects new module provenance from a retired foreign catalog snapshot', async () => {
    vi.mocked(getCatalogSelectionSnapshot).mockResolvedValue({
      schemaVersion: 1, catalogVersionId: 'catalog-2', catalogKey: 'web-api', catalogVersion: 2,
      title: 'Web API workflows', compositionHash: 'composition-2', mode: 'KNOWLEDGE', status: 'RETIRED', modules: [
        { key: 'request-recovery', title: 'Request recovery', order: 1, prerequisites: [], canStart: true,
          references: [{ packVersionId: 'pack-v1', unitId: 'unit-1', unitKey: 'API_BOUNDARY' }] },
      ],
    });
    const prisma = prismaFor();
    const service = new PersonalPathService(prisma);

    await expect(service.save('learner-1', 'plan-1', saveInput({ items: [
      { itemId: 'item-1', kind: 'KNOWLEDGE', packVersionId: 'pack-v1', unitId: 'unit-1', unitKey: 'API_BOUNDARY',
        sourceCatalogVersionId: 'catalog-2', sourceModuleKey: 'request-recovery' },
    ] }))).rejects.toMatchObject({ statusCode: 400 });
    expect(prisma.goalPlan.updateMany).not.toHaveBeenCalled();
  });

  it('drops submitted module provenance when retaining an ungrouped exact Unit', async () => {
    const currentPlan = {
      ...plan,
      catalogSelection: { ...plan.catalogSelection, modules: [] },
      personalPath: {
        schemaVersion: 1, title: 'Earlier', mode: 'KNOWLEDGE', baseCatalogVersionId: 'catalog-v1', baseCompositionHash: 'composition-v1',
        items: [{ itemId: 'saved-unit', kind: 'KNOWLEDGE', packVersionId: 'pack-v1', unitId: 'unit-1', unitKey: 'API_BOUNDARY' }],
        display: { 'saved-unit': { title: 'API boundary' } },
      },
      personalPathRevision: 1,
    };
    const service = new PersonalPathService(prismaFor(currentPlan));

    const result = await service.save('learner-1', 'plan-1', saveInput({ expectedRevision: 1, items: [
      { itemId: 'saved-unit', kind: 'KNOWLEDGE', packVersionId: 'pack-v1', unitId: 'unit-1', unitKey: 'API_BOUNDARY',
        sourceCatalogVersionId: 'catalog-v1', sourceModuleKey: 'forged-module' },
    ] }));

    expect(result.snapshot.items).toEqual([
      { itemId: 'saved-unit', kind: 'KNOWLEDGE', packVersionId: 'pack-v1', unitId: 'unit-1', unitKey: 'API_BOUNDARY' },
    ]);
  });

  it('keeps a Creator owner outage as 503 when saving a new reference', async () => {
    vi.mocked(getCreatorResourceManifest).mockRejectedValue(new ServiceUnavailableException('owner unavailable'));
    const prisma = prismaFor();
    const service = new PersonalPathService(prisma);

    await expect(service.save('learner-1', 'plan-1', saveInput({ items: [
      { itemId: 'item-1', kind: 'KNOWLEDGE', packVersionId: 'pack-v1', unitId: 'unit-1', unitKey: 'API_BOUNDARY' },
      { itemId: 'creator-1', kind: 'CREATOR', courseId: 'course-1', courseVersionId: 'version-1' },
    ] }))).rejects.toBeInstanceOf(ServiceUnavailableException);
    expect(prisma.goalPlan.updateMany).not.toHaveBeenCalled();
  });

  it('projects Creator owner outages as UNKNOWN without dropping Knowledge items', async () => {
    const currentPlan = { ...plan, personalPath: {
      schemaVersion: 1, title: 'Mixed path', mode: 'KNOWLEDGE', baseCatalogVersionId: 'catalog-v1', baseCompositionHash: 'composition-v1',
      items: [
        { itemId: 'item-1', kind: 'KNOWLEDGE', packVersionId: 'pack-v1', unitId: 'unit-1', unitKey: 'API_BOUNDARY' },
        { itemId: 'creator-1', kind: 'CREATOR', courseId: 'course-1', courseVersionId: 'version-1' },
      ],
      display: { 'item-1': { title: 'API boundary' }, 'creator-1': { title: 'Saved Creator item' } },
    }, personalPathRevision: 1 };
    const service = new PersonalPathService(prismaFor(currentPlan));
    vi.mocked(getCreatorResourceManifest).mockRejectedValue(new ServiceUnavailableException('owner unavailable'));

    const projection = await service.get('learner-1', 'plan-1');

    expect(projection.items).toMatchObject([
      { itemId: 'item-1', kind: 'KNOWLEDGE', availability: 'AVAILABLE' },
      { itemId: 'creator-1', kind: 'CREATOR', availability: 'UNKNOWN', access: 'UNKNOWN' },
    ]);
    expect(projection.nextAction.itemId).toBe('item-1');
  });

  it('requires an exact active enrollment for FREE Creator resource access', async () => {
    const prisma = prismaFor();
    const service = new PersonalPathService(prisma);
    vi.mocked(getCreatorResourceManifest).mockResolvedValue({
      status: 'AVAILABLE', manifest: {
        courseId: 'course-1', slug: 'reliable-workflows', title: 'Reliable Workflows', courseVersionId: 'version-1', versionNumber: 3,
        publicationStatus: 'PUBLISHED', saleStatus: 'OPEN', servingStatus: 'AVAILABLE', discoveryStatus: 'VISIBLE', price: 0,
        access: 'FREE', newSelectable: true, retainedDeliverable: true, selectionReason: null, resources: [],
      },
    });

    const candidate = await service.getCreatorCandidate('learner-1', 'plan-1', 'course-1', 'version-1');

    expect(candidate).toMatchObject({ access: 'LOCKED', accessReason: expect.any(String) });
    expect(prisma.enrollment.findFirst).toHaveBeenCalledWith(expect.objectContaining({
      where: { userId: 'learner-1', courseId: 'course-1', courseVersionId: 'version-1', revokedAt: null },
    }));
  });

  it('rejects new Creator resources when the exact manifest is no longer selectable', async () => {
    vi.mocked(getCreatorResourceManifest).mockResolvedValue({
      status: 'AVAILABLE', manifest: {
        courseId: 'course-1', slug: 'reliable-workflows', title: 'Reliable Workflows', courseVersionId: 'version-1', versionNumber: 3,
        publicationStatus: 'PUBLISHED', saleStatus: 'STOPPED', servingStatus: 'AVAILABLE', discoveryStatus: 'VISIBLE', price: 0,
        access: 'FREE', newSelectable: false, retainedDeliverable: true, selectionReason: 'VERSION_NOT_CURRENT_OR_OFFER_CLOSED',
        resources: [{ resourceKey: 'guide', kind: 'FILE', title: 'Recovery guide', summary: null }],
      },
    });
    const prisma = prismaFor();
    const service = new PersonalPathService(prisma);

    await expect(service.save('learner-1', 'plan-1', saveInput({ items: [
      { itemId: 'item-1', kind: 'KNOWLEDGE', packVersionId: 'pack-v1', unitId: 'unit-1', unitKey: 'API_BOUNDARY' },
      { itemId: 'creator-1', kind: 'CREATOR', courseId: 'course-1', courseVersionId: 'version-1', resourceKey: 'guide', attachedToItemId: 'item-1' },
    ] }))).rejects.toMatchObject<Partial<PersonalPathError>>({ statusCode: 409 });
    expect(prisma.goalPlan.updateMany).not.toHaveBeenCalled();
  });

  it('projects paid Creator access only for an active enrollment pinned to the exact version', async () => {
    const creatorSnapshot = {
      schemaVersion: 1, title: 'Creator resources', mode: 'KNOWLEDGE', baseCatalogVersionId: 'catalog-v1', baseCompositionHash: 'composition-v1',
      items: [{ itemId: 'creator-1', kind: 'CREATOR', courseId: 'course-1', courseVersionId: 'version-1', resourceKey: 'guide' }],
      display: { 'creator-1': { title: 'Recovery guide', sourceTitle: 'Reliable Workflows' } },
    };
    const currentPlan = { ...plan, personalPath: creatorSnapshot, personalPathRevision: 1 };
    const prisma = prismaFor(currentPlan);
    prisma.enrollment.findMany.mockResolvedValue([{ courseId: 'course-1', courseVersionId: 'version-1' }]);
    vi.mocked(getCreatorResourceManifest).mockResolvedValue({
      status: 'AVAILABLE', manifest: {
        courseId: 'course-1', slug: 'reliable-workflows', title: 'Reliable Workflows', courseVersionId: 'version-1', versionNumber: 3,
        publicationStatus: 'RETIRED', saleStatus: 'STOPPED', servingStatus: 'AVAILABLE', discoveryStatus: 'REMOVED', price: 1200,
        access: 'ENROLLMENT_REQUIRED', newSelectable: false, retainedDeliverable: true, selectionReason: 'VERSION_NOT_CURRENT_OR_OFFER_CLOSED',
        resources: [{ resourceKey: 'guide', kind: 'FILE', title: 'Recovery guide', summary: 'A bounded recovery example.' }],
      },
    });
    const service = new PersonalPathService(prisma);

    const projection = await service.get('learner-1', 'plan-1');

    expect(projection.items[0]).toMatchObject({ availability: 'AVAILABLE', access: 'AVAILABLE', resourceHref: '/learn/course-1?creatorResourceKey=guide&creatorVersionId=version-1' });
    expect(prisma.enrollment.findMany).toHaveBeenCalledWith(expect.objectContaining({
      where: { userId: 'learner-1', courseId: { in: ['course-1'] }, revokedAt: null },
    }));
  });

  it('projects FREE Creator items as locked until exact enrollment and links only to selectable public offers', async () => {
    const creatorSnapshot = {
      schemaVersion: 1, title: 'Creator resources', mode: 'KNOWLEDGE', baseCatalogVersionId: 'catalog-v1', baseCompositionHash: 'composition-v1',
      items: [{ itemId: 'creator-1', kind: 'CREATOR', courseId: 'course-1', courseVersionId: 'version-1', resourceKey: 'guide' }],
      display: { 'creator-1': { title: 'Recovery guide', sourceTitle: 'Reliable Workflows' } },
    };
    const prisma = prismaFor({ ...plan, personalPath: creatorSnapshot, personalPathRevision: 1 });
    vi.mocked(getCreatorResourceManifest).mockResolvedValue({
      status: 'AVAILABLE', manifest: {
        courseId: 'course-1', slug: 'reliable-workflows', title: 'Reliable Workflows', courseVersionId: 'version-1', versionNumber: 3,
        publicationStatus: 'PUBLISHED', saleStatus: 'OPEN', servingStatus: 'AVAILABLE', discoveryStatus: 'VISIBLE', price: 0,
        access: 'FREE', newSelectable: true, retainedDeliverable: true, selectionReason: null,
        resources: [{ resourceKey: 'guide', kind: 'FILE', title: 'Recovery guide', summary: null }],
      },
    });
    const projection = await new PersonalPathService(prisma).get('learner-1', 'plan-1');

    expect(projection.items[0]).toMatchObject({
      availability: 'AVAILABLE', access: 'LOCKED',
      publicCourseHref: '/courses/reliable-workflows?resourceVersionId=version-1&resourceKey=guide#creator-resource-guide',
    });
    expect(projection.items[0]).not.toHaveProperty('resourceHref');
    expect(prisma.enrollment.findMany).toHaveBeenCalledWith(expect.objectContaining({
      where: { userId: 'learner-1', courseId: { in: ['course-1'] }, revokedAt: null },
    }));
  });

  it('does not link Creator items to a retired or unavailable public offer', async () => {
    const creatorSnapshot = {
      schemaVersion: 1, title: 'Creator resources', mode: 'KNOWLEDGE', baseCatalogVersionId: 'catalog-v1', baseCompositionHash: 'composition-v1',
      items: [{ itemId: 'creator-1', kind: 'CREATOR', courseId: 'course-1', courseVersionId: 'version-1' }],
      display: { 'creator-1': { title: 'Reliable Workflows' } },
    };
    const prisma = prismaFor({ ...plan, personalPath: creatorSnapshot, personalPathRevision: 1 });
    vi.mocked(getCreatorResourceManifest).mockResolvedValue({
      status: 'AVAILABLE', manifest: {
        courseId: 'course-1', slug: 'reliable-workflows', title: 'Reliable Workflows', courseVersionId: 'version-1', versionNumber: 2,
        publicationStatus: 'RETIRED', saleStatus: 'STOPPED', servingStatus: 'UNAVAILABLE', discoveryStatus: 'REMOVED', price: 1200,
        access: 'ENROLLMENT_REQUIRED', newSelectable: false, retainedDeliverable: false, selectionReason: 'COURSE_UNAVAILABLE', resources: [],
      },
    });
    prisma.enrollment.findMany.mockResolvedValue([{ courseId: 'course-1', courseVersionId: 'version-1' }]);

    const projection = await new PersonalPathService(prisma).get('learner-1', 'plan-1');

    expect(projection.items[0]).toMatchObject({ availability: 'UNAVAILABLE', access: 'AVAILABLE' });
    expect(projection.items[0]).not.toHaveProperty('resourceHref');
    expect(projection.items[0]).not.toHaveProperty('publicCourseHref');
  });

  it('commits a resolved revision without changing the pinned catalog snapshot', async () => {
    const prisma = prismaFor();
    const service = new PersonalPathService(prisma);

    const result = await service.save('learner-1', 'plan-1', saveInput());

    expect(result).toMatchObject({
      planId: 'plan-1', revision: 1,
      snapshot: {
        title: 'Lộ trình API', mode: 'KNOWLEDGE', baseCatalogVersionId: 'catalog-v1', baseCompositionHash: 'composition-v1',
        items: [{ itemId: 'item-1', kind: 'KNOWLEDGE', sourceModuleKey: 'boundary' }],
        display: { 'item-1': { title: 'API boundary', sourceTitle: 'Web API Foundation' } },
      },
    });
    expect(prisma.goalPlan.updateMany).toHaveBeenCalledWith(expect.objectContaining({
      where: { id: 'plan-1', userId: 'learner-1', status: 'ACTIVE', personalPathRevision: 0 },
      data: expect.objectContaining({ personalPathRevision: 1 }),
    }));
    expect(prisma.learningJourneyEvent.create).toHaveBeenCalledWith(expect.objectContaining({ data: expect.objectContaining({
      eventType: 'PERSONAL_PATH_SAVED', dedupeKey: 'learner-1:PERSONAL_PATH:e7cc7c58-6a83-4f39-a61a-632c013f9e6d',
    }) }));
  });

  it('rejects malformed Creator placement before writing path state', async () => {
    const prisma = prismaFor();
    const service = new PersonalPathService(prisma);
    const invalid = saveInput({ items: [
      { itemId: 'creator-1', kind: 'CREATOR', courseId: 'course-1', courseVersionId: 'version-1', attachedToItemId: 'creator-1' },
    ] });

    await expect(service.save('learner-1', 'plan-1', invalid)).rejects.toMatchObject<Partial<PersonalPathError>>({ statusCode: 400 });
    expect(prisma.goalPlan.updateMany).not.toHaveBeenCalled();
    expect(getGoalLearningPackVersionSnapshot).not.toHaveBeenCalled();
  });

  it('accepts different exact Units from one pack', async () => {
    const service = new PersonalPathService(prismaFor());
    const result = await service.save('learner-1', 'plan-1', saveInput({ items: [
      { itemId: 'item-1', kind: 'KNOWLEDGE', packVersionId: 'pack-v1', unitId: 'unit-1', unitKey: 'API_BOUNDARY' },
      { itemId: 'item-2', kind: 'KNOWLEDGE', packVersionId: 'pack-v1', unitId: 'unit-2', unitKey: 'API_ERRORS' },
    ] }));

    expect(result.snapshot.items).toHaveLength(2);
    expect(result.snapshot.items.map((item) => item.kind === 'KNOWLEDGE' && item.unitKey)).toEqual(['API_BOUNDARY', 'API_ERRORS']);

  });

  it('rejects duplicate exact references before writing path state', async () => {
    const prisma = prismaFor();
    const service = new PersonalPathService(prisma);
    await expect(service.save('learner-1', 'plan-1', saveInput({ items: [
      { itemId: 'item-1', kind: 'KNOWLEDGE', packVersionId: 'pack-v1', unitId: 'unit-1', unitKey: 'API_BOUNDARY' },
      { itemId: 'item-2', kind: 'KNOWLEDGE', packVersionId: 'pack-v1', unitId: 'unit-1', unitKey: 'API_BOUNDARY' },
    ] }))).rejects.toMatchObject<Partial<PersonalPathError>>({ statusCode: 400 });
    expect(prisma.goalPlan.updateMany).not.toHaveBeenCalled();
  });

  it('rejects a knowledge Unit whose exact owner ID and key do not match', async () => {
    const prisma = prismaFor();
    const service = new PersonalPathService(prisma);

    await expect(service.save('learner-1', 'plan-1', saveInput({ items: [
      { itemId: 'item-1', kind: 'KNOWLEDGE', packVersionId: 'pack-v1', unitId: 'unit-1', unitKey: 'API_ERRORS' },
    ] }))).rejects.toMatchObject<Partial<PersonalPathError>>({ statusCode: 400 });
    expect(prisma.goalPlan.updateMany).not.toHaveBeenCalled();
  });

  it('projects a journey from the supplied owned plan', async () => {
    const service = new PersonalPathService(prismaFor());

    const journey = await service.getJourneyForPlan('learner-1', plan as any);

    expect(journey).toMatchObject({ mode: 'PERSONAL_PATH', goalPlanId: 'plan-1', personalPathRevision: 0 });
  });

  it('reports an empty path when no Knowledge item can be selected as the next action', async () => {
    const emptyPlan = {
      ...plan,
      personalPath: {
        schemaVersion: 1, title: 'Empty', mode: 'KNOWLEDGE', baseCatalogVersionId: 'catalog-v1', baseCompositionHash: 'composition-v1',
        items: [], display: {},
      },
      catalogSelection: { ...plan.catalogSelection, focus: '', focusModuleKey: null },
    };
    const service = new PersonalPathService(prismaFor(emptyPlan));

    const journey = await service.getJourneyForPlan('learner-1', emptyPlan as any);

    expect(journey.nextAction).toMatchObject({ action: 'NO_ACTION', reasonCode: 'EMPTY_PERSONAL_PATH', targetType: 'PERSONAL_PATH' });
  });

  it('keeps the selected focus module in the personal journey and its next action', async () => {
    const focusedPlan = {
      ...plan,
      catalogSelection: {
        ...plan.catalogSelection,
        focus: 'API_ERRORS',
        focusModuleKey: 'boundary',
        modules: [
          { key: 'boundary', references: [{ packVersionId: 'pack-v1', unitId: 'unit-1', unitKey: 'API_BOUNDARY' }] },
          { key: 'errors', references: [{ packVersionId: 'pack-v1', unitId: 'unit-2', unitKey: 'API_ERRORS' }] },
        ],
      },
    };
    const service = new PersonalPathService(prismaFor(focusedPlan));

    const journey = await service.getJourneyForPlan('learner-1', focusedPlan as any);
    const nextItem = journey.personalPath.items.find((item: any) => item.itemId === journey.nextAction.targetId);

    expect(journey).toMatchObject({
      originalTemplate: { focus: 'API_ERRORS', focusModuleKey: 'boundary' },
      nextAction: { reasonCode: 'SELF_REPORTED_FOCUS', focus: 'boundary' },
    });
    expect(nextItem).toMatchObject({ unitKey: 'API_BOUNDARY' });
  });

  it('normalizes retained Creator projection order without rewriting historical snapshot order', async () => {
    const historicalSnapshot = {
      schemaVersion: 1, title: 'Earlier', mode: 'KNOWLEDGE', baseCatalogVersionId: 'catalog-v1', baseCompositionHash: 'composition-v1',
      items: [
        { itemId: 'creator-1', kind: 'CREATOR', courseId: 'course-1', courseVersionId: 'version-1', resourceKey: 'guide', attachedToItemId: 'item-1' },
        { itemId: 'item-1', kind: 'KNOWLEDGE', packVersionId: 'pack-v1', unitId: 'unit-1', unitKey: 'API_BOUNDARY' },
      ],
      display: { 'creator-1': { title: 'Recovery guide' }, 'item-1': { title: 'API boundary' } },
    };
    vi.mocked(getCreatorResourceManifest).mockResolvedValue({
      status: 'AVAILABLE', manifest: {
        courseId: 'course-1', slug: 'reliable-workflows', title: 'Reliable Workflows', courseVersionId: 'version-1', versionNumber: 3,
        publicationStatus: 'PUBLISHED', saleStatus: 'OPEN', servingStatus: 'AVAILABLE', discoveryStatus: 'VISIBLE', price: 0,
        access: 'FREE', newSelectable: false, retainedDeliverable: true, selectionReason: 'VERSION_NOT_CURRENT_OR_OFFER_CLOSED',
        resources: [{ resourceKey: 'guide', kind: 'FILE', title: 'Recovery guide', summary: null }],
      },
    });
    const service = new PersonalPathService(prismaFor({ ...plan, personalPath: historicalSnapshot, personalPathRevision: 1 }));

    const projection = await service.get('learner-1', 'plan-1');

    expect(projection.items.map((item) => item.itemId)).toEqual(['item-1', 'creator-1']);
    expect(projection.snapshot.items.map((item) => item.itemId)).toEqual(['creator-1', 'item-1']);
  });

  it('readds a retired exact Unit from a committed revision with its canonical source and safe label', async () => {
    const historicalSnapshot = {
      schemaVersion: 1, title: 'Earlier', mode: 'KNOWLEDGE', baseCatalogVersionId: 'catalog-v1', baseCompositionHash: 'composition-v1',
      items: [{ itemId: 'old-item', kind: 'KNOWLEDGE', packVersionId: 'pack-v1', unitId: 'unit-1', unitKey: 'API_BOUNDARY', sourceModuleKey: 'boundary' }],
      display: { 'old-item': { title: 'Saved API boundary', sourceTitle: 'Original pack title' } },
    };
    const currentPlan = { ...plan, catalogSelection: { ...plan.catalogSelection, modules: [] }, personalPath: { ...historicalSnapshot, items: [], display: {} }, personalPathRevision: 2 };
    const prisma = prismaFor(currentPlan);
    prisma.learningJourneyEvent.findMany.mockResolvedValue([{ metadata: { revision: 1, snapshot: historicalSnapshot } }]);
    vi.mocked(getGoalLearningPackVersionSnapshot).mockResolvedValue({
      id: 'pack-v1', packKey: 'FOUNDATION', isFoundation: true, title: 'Changed owner title', status: 'RETIRED',
      units: [{ id: 'unit-1', key: 'API_BOUNDARY', title: 'Current API boundary', courseId: null, courseVersionId: null, lessonVersionId: null }],
    } as any);
    const service = new PersonalPathService(prisma);

    const result = await service.save('learner-1', 'plan-1', saveInput({ expectedRevision: 2, title: 'Restored', items: [
      { itemId: 'restored', kind: 'KNOWLEDGE', packVersionId: 'pack-v1', unitId: 'unit-1', unitKey: 'API_BOUNDARY' },
    ] }));

    expect(result.snapshot.items).toEqual([{ itemId: 'restored', kind: 'KNOWLEDGE', packVersionId: 'pack-v1', unitId: 'unit-1', unitKey: 'API_BOUNDARY', sourceCatalogVersionId: 'catalog-v1', sourceModuleKey: 'boundary' }]);
    expect(result.snapshot.display).toMatchObject({ restored: { title: 'Saved API boundary', sourceTitle: 'Original pack title' } });
  });

  it('replays a committed command with the same revision and rejects its reuse with another payload', async () => {
    const prisma = prismaFor();
    const service = new PersonalPathService(prisma);
    const input = saveInput();
    const first = await service.save('learner-1', 'plan-1', input);
    const eventInput = prisma.learningJourneyEvent.create.mock.calls[0][0].data;
    prisma.learningJourneyEvent.findUnique.mockResolvedValue({
      userId: 'learner-1', goalPlanId: 'plan-1', eventType: 'PERSONAL_PATH_SAVED',
      metadata: { payloadHash: eventInput.metadata.payloadHash, revision: 1, snapshot: first.snapshot },
    });

    await expect(service.save('learner-1', 'plan-1', input)).resolves.toEqual(first);
    await expect(service.save('learner-1', 'plan-1', saveInput({ title: 'Khác' }))).rejects.toMatchObject<Partial<PersonalPathError>>({ statusCode: 409 });
    expect(prisma.goalPlan.updateMany).toHaveBeenCalledTimes(1);
  });

  it('rejects a stale revision before resolving new content', async () => {
    const stalePlan = { ...plan, personalPathRevision: 3 };
    const service = new PersonalPathService(prismaFor(stalePlan));

    await expect(service.save('learner-1', 'plan-1', saveInput())).rejects.toMatchObject<Partial<PersonalPathError>>({ statusCode: 409 });
    expect(getGoalLearningPackVersionSnapshot).not.toHaveBeenCalled();
  });
});
