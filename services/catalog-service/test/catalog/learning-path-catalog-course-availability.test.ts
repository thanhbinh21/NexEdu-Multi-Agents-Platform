import { beforeEach, describe, expect, it, vi } from 'vitest';

const { fetchPublicCreators } = vi.hoisted(() => ({ fetchPublicCreators: vi.fn() }));

vi.mock('../../src/infrastructure/clients/auth-client.js', () => ({ fetchPublicCreators }));

import { LearningPathCatalogService } from '../../src/modules/legacy-compat/learning-path-catalog/learning-path-catalog.service.js';

type CourseVersionRow = {
  id: string;
  courseId: string;
  versionNumber: number;
  status: string;
  title: string;
  description: string | null;
  price: number;
  course: {
    id: string;
    slug: string;
    instructorId: string;
    status: string;
    discoveryStatus: string;
    saleStatus: string;
    servingStatus: string;
  };
};

function version(id: string, overrides: Partial<CourseVersionRow['course']> = {}, instructorId = 'creator-public'): CourseVersionRow {
  return {
    id,
    courseId: `course-${id}`,
    versionNumber: 3,
    status: 'PUBLISHED',
    title: `Course ${id}`,
    description: `Description for ${id}`,
    price: 0,
    course: {
      id: `course-${id}`,
      slug: `course-${id}`,
      instructorId,
      status: 'PUBLISHED',
      discoveryStatus: 'VISIBLE',
      saleStatus: 'OPEN',
      servingStatus: 'AVAILABLE',
      ...overrides,
    },
  };
}

function reference(courseVersionId: string) {
  return { courseId: `course-${courseVersionId}`, courseVersionId, reason: 'Optional deeper coverage for this module.', outcomeKeys: ['java-api'] };
}

function resolver(rows: CourseVersionRow[], eligibleCreatorIds: string[] | null = ['creator-public']) {
  fetchPublicCreators.mockResolvedValue(eligibleCreatorIds === null
    ? { available: false, reason: 'AUTH_ELIGIBILITY_PROJECTION_UNAVAILABLE' }
    : { available: true, creatorIds: eligibleCreatorIds, candidateCount: eligibleCreatorIds.length, truncated: false });
  const prisma = {
    courseVersion: { findMany: vi.fn(async () => rows) },
    instructorProfile: {
      findMany: vi.fn(async ({ where }: { where: { instructorId: { in: string[] } } }) =>
        where.instructorId.in.includes('creator-public')
          ? [{ instructorId: 'creator-public', displayName: 'Java Learning Studio' }]
          : []),
    },
  };
  const service = new LearningPathCatalogService(prisma as never);
  return {
    prisma,
    resolve: () => (service as unknown as { resolveCourseResources: (records: unknown[]) => Promise<Map<string, { availability: string; title: string | null; slug: string | null; creatorName: string | null; courseVersionId: string; reason: string }>> })
      .resolveCourseResources([{ composition: { sections: [{ modules: [{ optionalCourses: rows.map(row => reference(row.id)) }] }] } }]),
  };
}

describe('Learning Path optional Course availability', () => {
  beforeEach(() => fetchPublicCreators.mockReset());

  it('requires public Course gates and an Auth-approved Creator while retaining exact unavailable pins', async () => {
    const rows = [
      version('public'),
      version('hidden', { discoveryStatus: 'REMOVED' }),
      version('closed', { saleStatus: 'STOPPED' }),
      version('not-serving', { servingStatus: 'UNAVAILABLE' }),
      version('unapproved', {}, 'creator-unapproved'),
    ];
    const { resolve } = resolver(rows, ['creator-public']);

    const result = await resolve();

    expect(result.get('public')?.availability).toBe('AVAILABLE');
    expect(result.get('public')?.creatorName).toBe('Java Learning Studio');
    for (const id of ['hidden', 'closed', 'not-serving', 'unapproved']) {
      expect(result.get(id)).toMatchObject({
        availability: 'UNAVAILABLE',
        courseVersionId: id,
        title: null,
        slug: null,
        creatorName: null,
      });
    }
  });

  it('fails closed when Auth eligibility cannot be confirmed without dropping pinned history', async () => {
    const { prisma, resolve } = resolver([version('projection-down')], null);

    const result = await resolve();

    expect(result.get('projection-down')).toMatchObject({
      availability: 'UNAVAILABLE',
      courseVersionId: 'projection-down',
      title: null,
      slug: null,
      creatorName: null,
      access: 'UNKNOWN',
    });
    expect(prisma.instructorProfile.findMany).not.toHaveBeenCalled();
  });

  it('does not replace a missing exact CourseVersion pin with a newer version', async () => {
    const prisma = {
      courseVersion: { findMany: vi.fn(async () => [version('newer-version')]) },
      instructorProfile: { findMany: vi.fn(async () => [{ instructorId: 'creator-public', displayName: 'Java Learning Studio' }]) },
    };
    fetchPublicCreators.mockResolvedValue({ available: true, creatorIds: ['creator-public'], candidateCount: 1, truncated: false });
    const service = new LearningPathCatalogService(prisma as never);
    const result = await (service as unknown as { resolveCourseResources: (records: unknown[]) => Promise<Map<string, { availability: string; courseVersionId: string; title: string | null }>> })
      .resolveCourseResources([{ composition: { sections: [{ modules: [{ optionalCourses: [reference('historical-version')] }] }] } }]);

    expect(result.get('historical-version')).toMatchObject({ availability: 'UNAVAILABLE', courseVersionId: 'historical-version', title: null });
    expect(prisma.courseVersion.findMany).toHaveBeenCalledWith(expect.objectContaining({ where: { id: { in: ['historical-version'] } } }));
  });
});
