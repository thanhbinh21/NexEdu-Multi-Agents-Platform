import { beforeEach, describe, expect, it, vi } from 'vitest';
import { checkCreatorMutationEligibility } from '../../src/infrastructure/clients/auth-client.js';
import { RoadmapService } from '../../src/modules/roadmap-catalog/application/roadmap.service.js';

vi.mock('../../src/infrastructure/clients/auth-client.js', async importOriginal => ({
  ...await importOriginal<typeof import('../../src/infrastructure/clients/auth-client.js')>(),
  checkCreatorMutationEligibility: vi.fn(),
}));

const version = {
  id: 'version-exact',
  status: 'PUBLISHED',
  course: {
    slug: 'course',
    instructorId: 'creator-1',
    status: 'PUBLISHED',
    discoveryStatus: 'VISIBLE',
    servingStatus: 'AVAILABLE',
  },
  sections: [{ id: 'section-exact', lessons: [{ id: 'lesson-exact' }] }],
  creatorContent: null,
};

const dataset = {
  id: 'nexedu-roadmaps',
  roadmaps: [],
  items: [{ id: 'item-1', content: { sourceIds: ['source-1'] } }],
  sources: [{ id: 'source-1' }],
  itemResourceMappings: [{ itemId: 'item-1', resourceId: 'resource-1', status: 'REVIEWED' }],
  resources: [{
    id: 'resource-1',
    sourceId: 'source-1',
    title: 'Exact lesson',
    origin: 'CREATOR',
    kind: 'ARTICLE',
    language: 'en',
    level: 'BEGINNER',
    reviewStatus: 'REVIEWED',
    access: 'PREMIUM',
    creatorId: 'creator-1',
    premiumSelector: { kind: 'LESSON', courseVersionId: 'version-exact', lessonVersionId: 'lesson-exact' },
  }],
};

function createService() {
  const prisma = { courseVersion: { findUnique: vi.fn(async () => structuredClone(version)) } };
  const service = new RoadmapService(prisma as any);
  vi.spyOn(service as any, 'getPublicDataset').mockResolvedValue(structuredClone(dataset));
  return { service, prisma };
}

describe('published exact-version premium resource resolution', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(checkCreatorMutationEligibility).mockResolvedValue({ allowed: true });
  });

  it('resolves a pinned lesson only from its currently visible published Course and eligible owner', async () => {
    const { service, prisma } = createService();

    await expect(service.getPublicItem('item-1')).resolves.toMatchObject({
      resources: [{ id: 'resource-1', courseSlug: 'course' }],
    });
    expect(prisma.courseVersion.findUnique).toHaveBeenCalledWith(expect.objectContaining({ where: { id: 'version-exact' } }));
    expect(checkCreatorMutationEligibility).toHaveBeenCalledWith('creator-1', 'CREATOR');
  });

  it('hides resources when the owner differs, the Course is not publicly served, or the selector is stale', async () => {
    const { service, prisma } = createService();
    vi.mocked(prisma.courseVersion.findUnique).mockResolvedValueOnce({
      ...structuredClone(version), course: { ...version.course, instructorId: 'other-creator' },
    } as any);
    await expect(service.getPublicItem('item-1')).resolves.toMatchObject({ resources: [] });

    vi.mocked(prisma.courseVersion.findUnique).mockResolvedValueOnce({
      ...structuredClone(version), course: { ...version.course, servingStatus: 'SUSPENDED' },
    } as any);
    await expect(service.getPublicItem('item-1')).resolves.toMatchObject({ resources: [] });

    vi.mocked(prisma.courseVersion.findUnique).mockResolvedValueOnce({
      ...structuredClone(version), sections: [{ id: 'different-section', lessons: [] }],
    } as any);
    await expect(service.getPublicItem('item-1')).resolves.toMatchObject({ resources: [] });
    expect(checkCreatorMutationEligibility).not.toHaveBeenCalled();
  });

  it('fails closed for denied or unavailable Creator eligibility and returns public metadata only', async () => {
    const { service } = createService();
    vi.mocked(checkCreatorMutationEligibility).mockResolvedValueOnce({ allowed: false, statusCode: 403, message: 'denied' });
    await expect(service.getPublicItem('item-1')).resolves.toMatchObject({ resources: [] });

    vi.mocked(checkCreatorMutationEligibility).mockResolvedValueOnce({ allowed: true });
    const result = await service.getPublicItem('item-1');
    expect(result).toMatchObject({ resources: [{ courseSlug: 'course' }] });
    expect(JSON.stringify(result)).not.toContain('creatorContent');
    expect(JSON.stringify(result)).not.toContain('uri');
  });
});
