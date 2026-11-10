import { describe, expect, it, vi } from 'vitest';
import { KnowledgeResourceMappingService } from '../../src/modules/editorial-mapping/knowledge-compat/resource-mapping.service.js';

const lessonSource = { kind: 'LESSON', courseVersionId: 'cv-1', lessonVersionId: 'lesson-1' } as const;
const moduleNode = { id: 'module.backend', kind: 'MODULE', title: 'Backend Foundations', summary: 'Backend', language: 'en' };
const publishedVersion = {
  id: 'cv-1', courseId: 'course-1', status: 'PUBLISHED', title: 'Java Backend', description: 'Course summary', price: { toNumber: () => 0 },
  creatorContent: { schemaVersion: 1, format: 'SINGLE_VIDEO', primaryLessonKey: 'video', tips: [], resources: [], sources: [], support: { mode: 'NONE' } },
  course: { id: 'course-1', slug: 'java-backend', title: 'Java Backend', instructorId: 'creator-1', status: 'PUBLISHED', discoveryStatus: 'VISIBLE', servingStatus: 'AVAILABLE' },
  sections: [{ id: 'section-1', title: 'Java', lessons: [{ id: 'lesson-1', title: 'Java Fundamentals', type: 'ARTICLE', isFree: true }] }],
};

function fixture() {
  const row = {
    id: 'mapping-1', courseId: 'course-1', courseVersionId: 'cv-1', creatorId: 'creator-1',
    sourceKind: 'LESSON', sourceKey: 'cv-1:LESSON:lesson-1', sectionVersionId: null, lessonVersionId: 'lesson-1', resourceKey: null,
    targetNodeId: 'module.backend', targetKind: 'MODULE', coverage: 'PARTIAL', context: 'Introduces Java syntax',
    revision: 1, status: 'PROPOSED', reviewReason: null, reviewedBy: null, reviewedAt: null,
    createdAt: new Date('2026-10-09T10:00:00Z'), updatedAt: new Date('2026-10-09T10:00:00Z'),
  };
  const prisma = {
    courseVersion: { findUnique: vi.fn().mockResolvedValue(publishedVersion) },
    knowledgeResourceMapping: {
      create: vi.fn(async ({ data }: any) => ({ ...row, ...data })),
      findMany: vi.fn().mockResolvedValue([row]),
      findUnique: vi.fn().mockResolvedValue(row),
      findFirst: vi.fn().mockResolvedValue(null),
      updateMany: vi.fn().mockResolvedValue({ count: 1 }),
      update: vi.fn(async ({ data }: any) => ({ ...row, ...data })),
    },
  };
  const knowledge = { getPublicNode: vi.fn().mockResolvedValue(moduleNode) };
  return { service: new KnowledgeResourceMappingService(prisma as any, knowledge as any), prisma, knowledge, row };
}

describe('KnowledgeResourceMappingService', () => {
  it('loads selector metadata without lesson bodies or unrelated Course payloads', async () => {
    const { service, prisma } = fixture();
    await service.listCreator('creator-1', 'cv-1');
    const query = prisma.courseVersion.findUnique.mock.calls[0][0] as any;
    expect(query.include).toBeUndefined();
    expect(query.select.course.select).toEqual({ instructorId: true, status: true, discoveryStatus: true, servingStatus: true, slug: true, title: true });
    expect(query.select.sections.select.lessons.select).toEqual({ id: true, title: true, type: true, isFree: true });
  });
  it('creates an exact-version mapping only for the course owner and published graph target', async () => {
    const { service, prisma } = fixture();
    const created = await service.create('creator-1', {
      source: lessonSource, targetNodeId: 'module.backend', targetKind: 'MODULE', coverage: 'PARTIAL', context: 'Introduces Java syntax',
    });

    expect(prisma.knowledgeResourceMapping.create).toHaveBeenCalledWith(expect.objectContaining({ data: expect.objectContaining({
      sourceKind: 'LESSON', courseVersionId: 'cv-1', lessonVersionId: 'lesson-1', targetNodeId: 'module.backend', status: 'PROPOSED', revision: 1,
    }) }));
    expect(created).toMatchObject({ status: 'PROPOSED', source: lessonSource, targetKind: 'MODULE' });
  });

  it('rejects a source selector that is not a member of the pinned CourseVersion', async () => {
    const { service } = fixture();
    await expect(service.create('creator-1', {
      source: { ...lessonSource, lessonVersionId: 'lesson-from-another-course' }, targetNodeId: 'module.backend',
      targetKind: 'MODULE', coverage: 'PARTIAL', context: 'Wrong version',
    })).rejects.toMatchObject({ code: 'SOURCE_NOT_FOUND', statusCode: 404 });
  });

  it('rejects stale admin review revisions without changing mapping state', async () => {
    const { service, prisma } = fixture();
    prisma.knowledgeResourceMapping.updateMany.mockResolvedValue({ count: 0 });
    await expect(service.review('mapping-1', 'admin-1', {
      expectedRevision: 1, decision: 'APPROVE',
    })).rejects.toMatchObject({ code: 'REVISION_CONFLICT', statusCode: 409 });
    expect(prisma.knowledgeResourceMapping.updateMany).toHaveBeenCalledWith(expect.objectContaining({ where: expect.objectContaining({ revision: 1, status: 'PROPOSED' }) }));
  });

  it('requires a trimmed 5–1000 character reason for rejection', async () => {
    const { service, prisma } = fixture();
    for (const reason of ['    ', 'nope', 'x'.repeat(1001)]) {
      await expect(service.review('mapping-1', 'admin-1', {
        expectedRevision: 1, decision: 'REJECT', reason,
      })).rejects.toMatchObject({ code: 'MAPPING_INPUT_INVALID', statusCode: 400 });
    }
    expect(prisma.knowledgeResourceMapping.updateMany).not.toHaveBeenCalled();
  });

  it('requires the original Creator still to own the Course before withdrawing', async () => {
    const { service, prisma } = fixture();
    (prisma.courseVersion.findUnique as any).mockResolvedValue({
      ...publishedVersion, course: { ...publishedVersion.course, instructorId: 'new-owner' },
    });
    await expect(service.withdraw('creator-1', 'mapping-1', 1)).rejects.toMatchObject({ code: 'FORBIDDEN', statusCode: 403 });
    expect(prisma.knowledgeResourceMapping.updateMany).not.toHaveBeenCalled();
  });

  it('does not approve a proposal after its exact CourseVersion is retired', async () => {
    const { service, prisma } = fixture();
    (prisma.courseVersion.findUnique as any).mockResolvedValue({ ...publishedVersion, status: 'RETIRED' });
    await expect(service.review('mapping-1', 'admin-1', { expectedRevision: 1, decision: 'APPROVE' }))
      .rejects.toMatchObject({ code: 'SOURCE_NOT_PUBLISHED', statusCode: 409 });
    expect(prisma.knowledgeResourceMapping.updateMany).not.toHaveBeenCalled();
  });

  it('publishes sanitized approved resource metadata without URI or body fields', async () => {
    const { service, prisma } = fixture();
    prisma.knowledgeResourceMapping.findMany.mockResolvedValue([{
      ...fixture().row,
      status: 'APPROVED', sourceKind: 'RESOURCE', sourceKey: 'cv-1:RESOURCE:guide', lessonVersionId: null, resourceKey: 'guide',
    }]);
    (prisma.courseVersion.findUnique as any).mockResolvedValue({
      ...publishedVersion,
      creatorContent: { ...publishedVersion.creatorContent, resources: [{ key: 'guide', title: 'Guide', kind: 'LINK', description: 'Read the docs', uri: 'https://private.invalid/body' }] },
    });
    const result = await service.listPublic('module.backend');
    expect(result).toHaveLength(1);
    expect(result[0]).toMatchObject({ title: 'Guide', summary: 'Read the docs', kind: 'LINK', access: 'FREE' });
    expect(JSON.stringify(result)).not.toContain('private.invalid');
    expect(JSON.stringify(result)).not.toContain('uri');
  });
});
