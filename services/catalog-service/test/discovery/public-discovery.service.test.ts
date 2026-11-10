import { beforeEach, describe, expect, it, vi } from 'vitest';
const authProjection = vi.hoisted(() => ({ fetchPublicCreators: vi.fn() }));
vi.mock('../../src/infrastructure/clients/auth-client.js', () => ({ fetchPublicCreators: authProjection.fetchPublicCreators }));
import { PublicDiscoveryService } from '../../src/modules/discovery/application/public-discovery.service.js';

function course(id: string, title: string) {
  return {
    id,
    slug: id,
    status: 'PUBLISHED',
    discoveryStatus: 'VISIBLE',
    saleStatus: 'OPEN',
    servingStatus: 'AVAILABLE',
    versions: [{ id: `${id}-v1`, status: 'PUBLISHED', versionNumber: 1, title, description: 'HTTP recovery course', price: 199 }],
  };
}

function pack(id: string, key: string, title: string) {
  return {
    id,
    status: 'PUBLISHED',
    version: 1,
    title,
    description: 'HTTP recovery pack',
    goalId: 'backend',
    pack: { key, isFoundation: false },
  };
}

function unit(id: string, key: string, courseId: string | null = null) {
  return {
    id,
    key,
    title: 'HTTP Recovery Unit',
    summary: 'A public explanation of HTTP recovery.',
    conceptKey: 'http.recovery',
    courseId,
    packVersionId: 'pack-version-1',
    packVersion: {
      id: 'pack-version-1',
      status: 'PUBLISHED',
      title: 'HTTP Recovery Pack',
      version: 1,
      pack: { key: 'http-recovery', isFoundation: false },
    },
  };
}

function makePrisma() {
  return {
    course: { count: vi.fn().mockResolvedValue(0), findMany: vi.fn().mockResolvedValue([]) },
    goalLearningPackVersion: { count: vi.fn().mockResolvedValue(0), findMany: vi.fn().mockResolvedValue([]) },
    learningUnit: { count: vi.fn().mockResolvedValue(0), findMany: vi.fn().mockResolvedValue([]) },
    instructorProfile: { findMany: vi.fn().mockResolvedValue([]) },
  };
}

describe('PublicDiscoveryService', () => {
  beforeEach(() => {
    authProjection.fetchPublicCreators.mockReset().mockResolvedValue({
      available: false,
      reason: 'AUTH_ELIGIBILITY_PROJECTION_UNAVAILABLE',
    });
  });

  it('searches only public Course, Pack and course-free Unit data and reports Creator unavailable', async () => {
    const prisma = makePrisma();
    prisma.course.count.mockResolvedValue(2);
    prisma.course.findMany.mockResolvedValue([
      course('course-1', 'HTTP Recovery Course'),
      course('p2-published-price-acceptance-case', 'HTTP Recovery Acceptance Fixture'),
    ]);
    prisma.goalLearningPackVersion.count.mockResolvedValue(3);
    prisma.goalLearningPackVersion.findMany.mockResolvedValue([
      pack('pack-version-1', 'http-recovery', 'HTTP Recovery Pack'),
      pack('dev-version', 'M5_AI_ACCEPTANCE', 'HTTP Recovery Acceptance Pack'),
      pack('creator-outcome-version', 'CREATOR_MUTATION_OUTCOME_COMPANION', 'NexEdu M4 Development Creator'),
    ]);
    prisma.learningUnit.count.mockResolvedValue(2);
    prisma.learningUnit.findMany.mockResolvedValue([
      unit('unit-public', 'HTTP_RECOVERY'),
      unit('unit-attached', 'HTTP_RECOVERY_COURSE', 'course-1'),
    ]);

    const result = await new PublicDiscoveryService(prisma as any).search({ query: 'HTTP recovery', page: 1, limit: 20 });

    expect(result.items.map(({ kind, id }) => `${kind}:${id}`)).toEqual([
      'COURSE:course-1',
      'PACK:pack-version-1',
      'UNIT:unit-public',
    ]);
    expect(result.items[0]).toEqual({
      kind: 'COURSE', id: 'course-1', versionId: 'course-1-v1', title: 'HTTP Recovery Course',
      href: '/courses/course-1?resourceVersionId=course-1-v1', snippet: 'HTTP recovery course', score: 8_000,
    });
    expect(result.coverage.unavailableKinds).toEqual([
      { kind: 'CREATOR', reason: 'AUTH_ELIGIBILITY_PROJECTION_UNAVAILABLE' },
    ]);
    expect(result.coverage.capabilities.CREATOR).toEqual({
      state: 'UNAVAILABLE',
      reason: 'AUTH_ELIGIBILITY_PROJECTION_UNAVAILABLE',
    });
    expect(prisma.course.findMany).toHaveBeenCalledWith(expect.objectContaining({
      where: expect.objectContaining({
        status: 'PUBLISHED', discoveryStatus: 'VISIBLE', saleStatus: 'OPEN', servingStatus: 'AVAILABLE',
        versions: { some: { status: 'PUBLISHED' } },
        AND: expect.arrayContaining([
          { NOT: { slug: { startsWith: 'p2-published-price-acceptance-' } } },
        ]),
      }),
      take: 500,
    }));
    expect(prisma.goalLearningPackVersion.findMany).toHaveBeenCalledWith(expect.objectContaining({
      where: expect.objectContaining({
        status: 'PUBLISHED',
        pack: { key: { notIn: expect.arrayContaining(['CREATOR_MUTATION_OUTCOME_COMPANION']) } },
      }),
      take: 500,
    }));
    expect(prisma.learningUnit.findMany).toHaveBeenCalledWith(expect.objectContaining({
      where: expect.objectContaining({
        courseId: null,
        packVersion: expect.objectContaining({
          status: 'PUBLISHED',
          pack: { key: { notIn: expect.arrayContaining(['CREATOR_MUTATION_OUTCOME_COMPANION']) } },
        }),
      }),
      take: 500,
    }));
  });

  it('paginates exact results in the scanned pool and reports a capped candidate pool', async () => {
    const prisma = makePrisma();
    const candidates = Array.from({ length: 500 }, (_, index) => {
      const id = `course-${String(index + 1).padStart(3, '0')}`;
      return course(id, `Network Course ${id}`);
    });
    prisma.course.count.mockResolvedValue(506);
    prisma.course.findMany.mockResolvedValue(candidates);

    const result = await new PublicDiscoveryService(prisma as any).search({ query: 'network', page: 2, limit: 25 });

    expect(prisma.course.findMany.mock.calls[0]?.[0].take).toBe(500);
    expect(result.items).toHaveLength(25);
    expect(result.items[0]?.id).toBe('course-026');
    expect(result.total).toBe(500);
    expect(result.pageCount).toBe(20);
    expect(result.coverage.byKind.COURSE).toEqual({ scanned: 500, candidateCount: 506, capped: true });
    expect(result.hasMore).toBe(true);
  });

  it('drops a Course removed from public discovery before the response is built', async () => {
    const prisma = makePrisma();
    prisma.course.count.mockResolvedValue(1);
    prisma.course.findMany
      .mockResolvedValueOnce([course('course-1', 'HTTP Recovery Course')])
      .mockResolvedValueOnce([{
        ...course('course-1', 'HTTP Recovery Course'),
        status: 'ARCHIVED',
        discoveryStatus: 'REMOVED',
      }]);

    const result = await new PublicDiscoveryService(prisma as any).search({ query: 'HTTP recovery', page: 1, limit: 20 });

    expect(result.items).toEqual([]);
    expect(result.total).toBe(0);
    expect(result.coverage.byKind.COURSE.scanned).toBe(1);
  });

  it('ranks eligible Creators from Course public profiles and links to their stable public slug', async () => {
    const prisma = makePrisma();
    authProjection.fetchPublicCreators.mockResolvedValueOnce({
      available: true,
      creatorIds: ['creator-2', 'creator-1'],
      candidateCount: 2,
      truncated: false,
    }).mockResolvedValueOnce({
      available: true,
      creatorIds: ['creator-2', 'creator-1'],
      candidateCount: 2,
      truncated: false,
    });
    prisma.instructorProfile.findMany.mockResolvedValue([
      { id: 'profile-1', instructorId: 'creator-1', slug: 'web-accessibility', displayName: 'Web Accessibility', headline: 'Accessible interfaces', bio: 'Practical accessibility patterns.' },
      { id: 'profile-2', instructorId: 'creator-2', slug: 'web-platforms', displayName: 'Web Platforms', headline: 'Reliable web systems', bio: 'Web backend and delivery.' },
    ]);

    const result = await new PublicDiscoveryService(prisma as any).search({ query: 'Web Accessibility', kind: 'CREATOR', page: 1, limit: 20 });

    expect(result.items).toEqual([{
      kind: 'CREATOR', id: 'creator-1', versionId: null, title: 'Web Accessibility',
      href: '/instructors/web-accessibility', snippet: 'Accessible interfaces', score: 10_000,
    }]);
    expect(authProjection.fetchPublicCreators).toHaveBeenCalledTimes(2);
    expect(prisma.instructorProfile.findMany).toHaveBeenCalledWith(expect.objectContaining({
      where: { instructorId: { in: ['creator-2', 'creator-1'] } },
      take: 500,
      select: expect.objectContaining({ instructorId: true, slug: true, displayName: true, headline: true, bio: true }),
    }));
    expect(result.coverage.byKind.CREATOR).toEqual({
      scanned: 2,
      candidateCount: 2,
      capped: false,
      initialCandidateCount: 2,
      currentCandidateCount: 2,
      initialTruncated: false,
      currentTruncated: false,
      projectionIdDriftCount: 0,
    });
    expect(result.coverage.unavailableKinds).toEqual([]);
    expect(result.coverage.capabilities.CREATOR).toEqual({ state: 'AVAILABLE_WITH_RESULTS' });
    expect(prisma.course.count).not.toHaveBeenCalled();
    expect(prisma.goalLearningPackVersion.count).not.toHaveBeenCalled();
    expect(prisma.learningUnit.count).not.toHaveBeenCalled();
  });

  it('reports a valid empty Creator projection as available', async () => {
    const prisma = makePrisma();
    authProjection.fetchPublicCreators.mockResolvedValueOnce({
      available: true, creatorIds: [], candidateCount: 0, truncated: false,
    }).mockResolvedValueOnce({
      available: true, creatorIds: [], candidateCount: 0, truncated: false,
    });

    const result = await new PublicDiscoveryService(prisma as any).search({ query: 'web', kind: 'CREATOR', page: 1, limit: 20 });

    expect(result.coverage.byKind.CREATOR).toEqual({
      scanned: 0,
      candidateCount: 0,
      capped: false,
      initialCandidateCount: 0,
      currentCandidateCount: 0,
      initialTruncated: false,
      currentTruncated: false,
      projectionIdDriftCount: 0,
    });
    expect(result.coverage.unavailableKinds).toEqual([]);
    expect(result.coverage.capabilities.CREATOR).toEqual({ state: 'AVAILABLE_EMPTY' });
    expect(prisma.instructorProfile.findMany).not.toHaveBeenCalled();
  });

  it('rechecks eligibility after profile lookup and excludes a Creator suspended during search', async () => {
    const prisma = makePrisma();
    authProjection.fetchPublicCreators.mockResolvedValueOnce({
      available: true, creatorIds: ['creator-1'], candidateCount: 1, truncated: false,
    }).mockResolvedValueOnce({
      available: true, creatorIds: [], candidateCount: 0, truncated: false,
    });
    prisma.instructorProfile.findMany.mockResolvedValue([{
      id: 'profile-1', instructorId: 'creator-1', slug: 'web-accessibility', displayName: 'Web Accessibility',
      headline: 'Accessible interfaces', bio: 'Practical accessibility patterns.',
    }]);

    const result = await new PublicDiscoveryService(prisma as any).search({ query: 'web accessibility', kind: 'CREATOR', page: 1, limit: 20 });

    expect(result.items).toEqual([]);
    expect(result.coverage.byKind.CREATOR).toEqual({
      scanned: 1,
      candidateCount: 0,
      capped: false,
      initialCandidateCount: 1,
      currentCandidateCount: 0,
      initialTruncated: false,
      currentTruncated: false,
      projectionIdDriftCount: 1,
    });
    expect(result.coverage.capabilities.CREATOR).toEqual({ state: 'AVAILABLE_EMPTY' });
  });

  it('preserves initial truncation and observed ID drift when the current eligible pool shrinks', async () => {
    const prisma = makePrisma();
    const initialIds = Array.from({ length: 500 }, (_, index) => `creator-${String(index).padStart(3, '0')}`);
    const currentIds = initialIds.slice(0, 499);
    authProjection.fetchPublicCreators.mockResolvedValueOnce({
      available: true, creatorIds: initialIds, candidateCount: 501, truncated: true,
    }).mockResolvedValueOnce({
      available: true, creatorIds: currentIds, candidateCount: 499, truncated: false,
    });
    prisma.instructorProfile.findMany.mockResolvedValue(initialIds.map((instructorId) => ({
      instructorId,
      slug: instructorId,
      displayName: instructorId === 'creator-010' ? 'Target Creator' : `Creator ${instructorId}`,
      headline: null,
      bio: null,
    })));

    const result = await new PublicDiscoveryService(prisma as any).search({ query: 'Target Creator', kind: 'CREATOR', page: 1, limit: 20 });

    expect(result.items.map(({ id }) => id)).toEqual(['creator-010']);
    expect(result.coverage.byKind.CREATOR).toEqual({
      scanned: 500,
      candidateCount: 499,
      capped: true,
      initialCandidateCount: 501,
      currentCandidateCount: 499,
      initialTruncated: true,
      currentTruncated: false,
      projectionIdDriftCount: 1,
    });
  });

  it('preserves current truncation and observed ID drift when the eligible pool grows', async () => {
    const prisma = makePrisma();
    const currentIds = ['creator-1', ...Array.from({ length: 499 }, (_, index) => `creator-new-${index}`)];
    authProjection.fetchPublicCreators.mockResolvedValueOnce({
      available: true, creatorIds: ['creator-1'], candidateCount: 1, truncated: false,
    }).mockResolvedValueOnce({
      available: true, creatorIds: currentIds, candidateCount: 501, truncated: true,
    });
    prisma.instructorProfile.findMany.mockResolvedValue([{
      instructorId: 'creator-1', slug: 'web-accessibility', displayName: 'Web Accessibility',
      headline: 'Accessible interfaces', bio: null,
    }]);

    const result = await new PublicDiscoveryService(prisma as any).search({ query: 'Web Accessibility', kind: 'CREATOR', page: 1, limit: 20 });

    expect(result.items.map(({ id }) => id)).toEqual(['creator-1']);
    expect(result.coverage.byKind.CREATOR).toEqual({
      scanned: 1,
      candidateCount: 501,
      capped: true,
      initialCandidateCount: 1,
      currentCandidateCount: 501,
      initialTruncated: false,
      currentTruncated: true,
      projectionIdDriftCount: 499,
    });
  });

  it('marks nontruncated Creator coverage capped when new eligible IDs were not loaded from Course', async () => {
    const prisma = makePrisma();
    authProjection.fetchPublicCreators.mockResolvedValueOnce({
      available: true, creatorIds: ['creator-1'], candidateCount: 1, truncated: false,
    }).mockResolvedValueOnce({
      available: true, creatorIds: ['creator-1', 'creator-2'], candidateCount: 2, truncated: false,
    });
    prisma.instructorProfile.findMany.mockResolvedValue([{
      instructorId: 'creator-1', slug: 'web-accessibility', displayName: 'Web Accessibility',
      headline: 'Accessible interfaces', bio: null,
    }]);

    const result = await new PublicDiscoveryService(prisma as any).search({ query: 'Web Accessibility', kind: 'CREATOR', page: 1, limit: 20 });

    expect(result.items.map(({ id }) => id)).toEqual(['creator-1']);
    expect(result.coverage.byKind.CREATOR).toMatchObject({
      candidateCount: 2,
      capped: true,
      initialCandidateCount: 1,
      currentCandidateCount: 2,
      initialTruncated: false,
      currentTruncated: false,
      projectionIdDriftCount: 1,
    });
  });

  it('reports incomplete coverage when an eligible Creator has no Course profile', async () => {
    const prisma = makePrisma();
    authProjection.fetchPublicCreators.mockResolvedValue({
      available: true, creatorIds: ['creator-1', 'creator-2'], candidateCount: 2, truncated: false,
    });
    prisma.instructorProfile.findMany.mockResolvedValue([{
      instructorId: 'creator-1', slug: 'web-accessibility', displayName: 'Web Accessibility',
      headline: 'Accessible interfaces', bio: null,
    }]);
    const result = await new PublicDiscoveryService(prisma as any).search({ query: 'Web Accessibility', kind: 'CREATOR', page: 1, limit: 20 });
    expect(result.items.map(({ id }) => id)).toEqual(['creator-1']);
    expect(result.coverage.byKind.CREATOR).toMatchObject({
      scanned: 2, candidateCount: 2, capped: true, projectionIdDriftCount: 0,
    });
  });

  it('fails Creator discovery closed when the post-profile eligibility recheck is unavailable', async () => {
    const prisma = makePrisma();
    authProjection.fetchPublicCreators.mockResolvedValueOnce({
      available: true, creatorIds: ['creator-1'], candidateCount: 1, truncated: false,
    }).mockResolvedValueOnce({
      available: false, reason: 'AUTH_ELIGIBILITY_PROJECTION_UNAVAILABLE',
    });
    prisma.instructorProfile.findMany.mockResolvedValue([{
      id: 'profile-1', instructorId: 'creator-1', slug: 'web-accessibility', displayName: 'Web Accessibility',
      headline: 'Accessible interfaces', bio: 'Practical accessibility patterns.',
    }]);

    const result = await new PublicDiscoveryService(prisma as any).search({ query: 'web accessibility', kind: 'CREATOR', page: 1, limit: 20 });

    expect(result.items).toEqual([]);
    expect(result.coverage.unavailableKinds).toEqual([
      { kind: 'CREATOR', reason: 'AUTH_ELIGIBILITY_PROJECTION_UNAVAILABLE' },
    ]);
    expect(result.coverage.capabilities.CREATOR).toEqual({
      state: 'UNAVAILABLE', reason: 'AUTH_ELIGIBILITY_PROJECTION_UNAVAILABLE',
    });
    expect(result.coverage.byKind.CREATOR).toEqual({
      scanned: 1,
      candidateCount: 1,
      capped: false,
      initialCandidateCount: 1,
      currentCandidateCount: null,
      initialTruncated: false,
      currentTruncated: null,
      projectionIdDriftCount: null,
    });
  });
});
