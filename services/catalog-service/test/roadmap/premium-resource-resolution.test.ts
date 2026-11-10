import { beforeEach, describe, expect, it, vi } from 'vitest';
import { KnowledgeResourceMappingService } from '../../src/modules/editorial-mapping/knowledge-compat/resource-mapping.service.js';
import { checkCreatorMutationEligibility } from '../../src/infrastructure/clients/auth-client.js';

vi.mock('../../src/infrastructure/clients/auth-client.js', async importOriginal => ({
  ...await importOriginal<typeof import('../../src/infrastructure/clients/auth-client.js')>(),
  checkCreatorMutationEligibility: vi.fn(),
}));

const version = {
  id: 'version-exact', courseId: 'course-1', title: 'Course', status: 'PUBLISHED',
  course: { id: 'course-1', slug: 'course', title: 'Course', instructorId: 'creator-1', status: 'PUBLISHED', discoveryStatus: 'VISIBLE', servingStatus: 'AVAILABLE' },
  price: 100,
  sections: [{ id: 'section-exact', title: 'Chapter', lessons: [{ id: 'lesson-exact', title: 'Article', type: 'ARTICLE', isFree: false }] }],
  creatorContent: null,
};

function createService() {
  const prisma = { courseVersion: { findUnique: vi.fn(async () => structuredClone(version)) } };
  return { service: new KnowledgeResourceMappingService(prisma as any, {} as any), prisma };
}

describe('published exact-version premium resource resolution', () => {
  beforeEach(() => { vi.clearAllMocks(); vi.mocked(checkCreatorMutationEligibility).mockResolvedValue({ allowed: true }); });

  it('resolves a pinned lesson only from its currently visible published Course and eligible owner', async () => {
    const { service, prisma } = createService();
    await expect(service.resolvePublishedResource({ kind: 'LESSON', courseVersionId: 'version-exact', lessonVersionId: 'lesson-exact' }, 'creator-1'))
      .resolves.toMatchObject({ title: 'Article', kind: 'ARTICLE', access: 'ENROLLMENT_REQUIRED', courseId: 'course-1', courseSlug: 'course' });
    expect(prisma.courseVersion.findUnique).toHaveBeenCalledWith(expect.objectContaining({ where: { id: 'version-exact' } }));
    expect(checkCreatorMutationEligibility).toHaveBeenCalledWith('creator-1', 'CREATOR');
  });

  it('hides a version when its owner differs or the Course is no longer publicly served', async () => {
    const { service, prisma } = createService();
    vi.mocked(prisma.courseVersion.findUnique).mockResolvedValueOnce({ ...structuredClone(version), course: { ...version.course, instructorId: 'other-creator' } } as any);
    await expect(service.resolvePublishedResource({ kind: 'COURSE', courseVersionId: 'version-exact' }, 'creator-1')).resolves.toBeNull();

    vi.mocked(prisma.courseVersion.findUnique).mockResolvedValueOnce({ ...structuredClone(version), course: { ...version.course, servingStatus: 'SUSPENDED' } } as any);
    await expect(service.resolvePublishedResource({ kind: 'COURSE', courseVersionId: 'version-exact' }, 'creator-1')).resolves.toBeNull();
    expect(checkCreatorMutationEligibility).not.toHaveBeenCalled();
  });

  it('hides creator resources when current eligibility is denied and returns metadata only', async () => {
    const { service } = createService();
    vi.mocked(checkCreatorMutationEligibility).mockResolvedValueOnce({ allowed: false, statusCode: 403, message: 'denied' });
    await expect(service.resolvePublishedResource({ kind: 'COURSE', courseVersionId: 'version-exact' }, 'creator-1')).resolves.toBeNull();

    vi.mocked(checkCreatorMutationEligibility).mockResolvedValueOnce({ allowed: true });
    const resolved = await service.resolvePublishedResource({ kind: 'COURSE', courseVersionId: 'version-exact' }, 'creator-1');
    expect(resolved).toMatchObject({ title: 'Course', courseId: 'course-1', courseSlug: 'course', access: 'ENROLLMENT_REQUIRED' });
    expect(resolved).not.toHaveProperty('creatorContent');
    expect(resolved).not.toHaveProperty('uri');
  });

  it('fails closed when Creator eligibility cannot be checked', async () => {
    const { service } = createService();
    vi.mocked(checkCreatorMutationEligibility).mockResolvedValue({ allowed: false, statusCode: 503, message: 'unavailable' });
    await expect(service.resolvePublishedResource({ kind: 'COURSE', courseVersionId: 'version-exact' }, 'creator-1'))
      .rejects.toMatchObject({ code: 'CREATOR_ELIGIBILITY_UNAVAILABLE', statusCode: 503 });
  });

  it('rejects a selector that does not belong to the pinned CourseVersion', async () => {
    const { service } = createService();
    await expect(service.resolvePublishedResource({ kind: 'LESSON', courseVersionId: 'version-exact', lessonVersionId: 'another-lesson' }, 'creator-1'))
      .rejects.toMatchObject({ code: 'SOURCE_NOT_FOUND', statusCode: 404 });
  });
});
