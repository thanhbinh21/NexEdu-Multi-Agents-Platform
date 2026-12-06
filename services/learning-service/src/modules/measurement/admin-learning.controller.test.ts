import { beforeEach, describe, expect, it, vi } from 'vitest';

const { getPublicRoadmapCatalog } = vi.hoisted(() => ({
  getPublicRoadmapCatalog: vi.fn(),
}));

vi.mock('../roadmap-knowledge/clients/course-roadmap-client.js', () => ({
  getPublicRoadmapCatalog,
}));

import { AdminLearningController } from './admin-learning.controller.js';

function createResponse() {
  const response = { status: vi.fn(), json: vi.fn() };
  response.status.mockReturnValue(response);
  return response;
}

function createPrismaMock() {
  return {
    enrollment: {
      count: vi.fn().mockResolvedValue(0),
      findMany: vi.fn().mockResolvedValue([]),
    },
    completionDecision: {
      count: vi.fn().mockResolvedValue(0),
    },
    certificate: {
      count: vi.fn().mockResolvedValue(0),
    },
    personalRoadmap: {
      count: vi.fn().mockResolvedValue(0),
      findMany: vi.fn().mockResolvedValue([]),
    },
    assessmentAttempt: {
      count: vi.fn().mockResolvedValue(0),
    },
    roadmapItemProgress: {
      count: vi.fn().mockResolvedValue(0),
      groupBy: vi.fn().mockResolvedValue([]),
      findMany: vi.fn().mockResolvedValue([]),
    },
    learningJourneyEvent: {
      findMany: vi.fn().mockResolvedValue([]),
    },
    question: {
      findMany: vi.fn().mockResolvedValue([]),
      count: vi.fn().mockResolvedValue(0),
    },
    $queryRaw: vi.fn().mockResolvedValue([]),
  };
}

describe('AdminLearningController', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    getPublicRoadmapCatalog.mockResolvedValue({
      dataset: {
        roadmaps: [
          { id: 'r1', kind: 'ROLE_BASED', status: 'SUPPORTED', placements: [] },
          { id: 'r2', kind: 'SKILL_BASED', status: 'PREVIEW', placements: [] },
        ],
        items: [{ id: 'i1' }, { id: 'i2' }, { id: 'i3' }],
      },
    });
  });

  it.each([
    { from: 'bad-date', to: '2026-11-30T17:00:00.000Z' },
    { from: '2026-11-01T00:00:00.000Z' },
    { to: '2026-11-30T17:00:00.000Z' },
    { from: '2026-11-30T17:00:00.000Z', to: '2026-11-30T17:00:00.000Z' },
    { from: '2025-10-01T00:00:00.000Z', to: '2026-11-30T17:00:00.000Z' },
  ])('returns 400 from getSummary when range is malformed, reversed, partial, or >366d: %j', async (query) => {
    const prisma = createPrismaMock();
    const controller = new AdminLearningController(prisma as never, {} as never);
    const res = createResponse();

    await controller.getSummary({ query, headers: { 'x-trace-id': 'sum-400' } } as never, res as never);

    expect(res.status).toHaveBeenCalledWith(400);
    expect(prisma.enrollment.count).not.toHaveBeenCalled();
  });

  it('reconciles uniqueActiveLearners with learning_journey_events, separates stock vs flow, and counts personal notes safely', async () => {
    const prisma = createPrismaMock();
    prisma.enrollment.count
      .mockResolvedValueOnce(12) // newEnrollmentsInRange
      .mockResolvedValueOnce(10) // activeEnrollments in range
      .mockResolvedValueOnce(2) // revokedEnrollments in range
      .mockResolvedValueOnce(45); // activeEnrollmentsStock
    prisma.completionDecision.count.mockResolvedValueOnce(4);
    prisma.personalRoadmap.count
      .mockResolvedValueOnce(18) // activePersonalRoadmaps
      .mockResolvedValueOnce(3); // archivedPersonalRoadmaps
    prisma.personalRoadmap.findMany.mockResolvedValueOnce([
      { document: { placements: [{ id: 'canonical.git' }, { id: 'canonical.sql' }] }, learningState: { notes: { 'canonical.git': '  Note A ', 'canonical.sql': '' } } },
      { document: { placements: [{ id: 'private.1' }, { id: 'canonical.js' }] }, learningState: { notes: { 'private.1': 'Note B', 'canonical.js': 'Note C', 'deleted.placement': 'Orphan note' } } },
      { document: { placements: [] }, learningState: { notes: { 'deleted.only': 'Orphan-only note' } } },
    ]);
    prisma.roadmapItemProgress.count.mockResolvedValueOnce(27);
    prisma.learningJourneyEvent.findMany.mockResolvedValueOnce([{ userId: 'u1' }, { userId: 'u2' }]);

    const controller = new AdminLearningController(prisma as never, {} as never);
    const res = createResponse();
    await controller.getSummary(
      {
        query: { from: '2026-10-31T17:00:00.000Z', to: '2026-11-30T17:00:00.000Z' },
        headers: { 'x-trace-id': 'sum-ok' },
      } as never,
      res as never,
    );

    expect(res.status).toHaveBeenCalledWith(200);
    const body = res.json.mock.calls[0][0];
    expect(body.data).toMatchObject({
      totalEnrollments: 12,
      newEnrollmentsInRange: 12,
      activeEnrollments: 10,
      activeEnrollmentsStock: 45,
      revokedEnrollments: 2,
      completedCourses: 4,
      activePersonalRoadmaps: 18,
      archivedPersonalRoadmaps: 3,
      personalRoadmapsWithNotesStock: 2,
      totalPersonalNotesCount: 3,
      roadmapItemProgressCount: 27,
      uniqueActiveLearners: 2,
      canonicalCoverage: {
        available: true,
        publishedRoadmapsCount: 2,
        roleRoadmapsCount: 1,
        skillRoadmapsCount: 1,
        publishedItemsCount: 3,
      },
    });
    expect(prisma.completionDecision.count).toHaveBeenCalledWith({
      where: { outcome: 'COMPLETED', evaluatedAt: { gte: expect.any(Date), lt: expect.any(Date) } },
    });
    const journeyCall = prisma.learningJourneyEvent.findMany.mock.calls[0][0];
    expect(journeyCall.where.eventType.in).not.toContain('ENROLLMENT_ACTIVATED');
    expect(journeyCall.where.eventType.in).toContain('LEARNING_DAY_ACTIVE');
  });

  it('uses safe canonicalCoverage fallback when course catalog fails', async () => {
    getPublicRoadmapCatalog.mockRejectedValueOnce(new Error('course-service down'));
    const prisma = createPrismaMock();
    const controller = new AdminLearningController(prisma as never, {} as never);
    const res = createResponse();

    await controller.getSummary({ query: {}, headers: {} } as never, res as never);
    expect(res.status).toHaveBeenCalledWith(200);
    expect(res.json.mock.calls[0][0].data.canonicalCoverage).toEqual({
      available: false,
      publishedRoadmapsCount: 0,
      roleRoadmapsCount: 0,
      skillRoadmapsCount: 0,
      publishedItemsCount: 0,
    });
  });

  it('filters Q&A list by reportedOnly=true', async () => {
    const prisma = createPrismaMock();
    const controller = new AdminLearningController(prisma as never, {} as never);
    const res = createResponse();

    await controller.listQaQuestions({ query: { reportedOnly: 'true' }, headers: {} } as never, res as never);
    expect(res.status).toHaveBeenCalledWith(200);
    expect(prisma.question.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({ deletedAt: null, reports: { some: {} } }),
      }),
    );
  });

  it('lists learner aggregates without exposing private note contents', async () => {
    const prisma = createPrismaMock();
    prisma.$queryRaw
      .mockResolvedValueOnce([{ total: 1n }])
      .mockResolvedValueOnce([{ userId: 'user-1', lastActivityAt: new Date('2026-11-10T00:00:00.000Z') }]);
    prisma.enrollment.findMany.mockResolvedValueOnce([
      { userId: 'user-1', revokedAt: null },
      { userId: 'user-1', revokedAt: new Date('2026-11-05T00:00:00.000Z') },
    ]);
    prisma.personalRoadmap.findMany.mockResolvedValueOnce([
      { ownerId: 'user-1', status: 'ACTIVE', document: { placements: [{ id: 'canonical.sql' }] }, learningState: { notes: { 'canonical.sql': 'SECRET PRIVATE NOTE', 'deleted.placement': 'Orphan private note' } } },
    ]);
    prisma.roadmapItemProgress.groupBy.mockResolvedValueOnce([
      { userId: 'user-1', status: 'COMPLETED', _count: { _all: 3 } },
      { userId: 'user-1', status: 'LEARNING', _count: { _all: 2 } },
    ]);

    const controller = new AdminLearningController(prisma as never, {} as never);
    const res = createResponse();
    await controller.listLearners({ query: { page: '1', limit: '20' }, headers: {} } as never, res as never);

    expect(res.status).toHaveBeenCalledWith(200);
    const payload = res.json.mock.calls[0][0];
    expect(JSON.stringify(payload)).not.toContain('SECRET PRIVATE NOTE');
    expect(payload.data.items).toEqual([
      {
        userId: 'user-1',
        lastActivityAt: '2026-11-10T00:00:00.000Z',
        activeEnrollmentsCount: 1,
        revokedEnrollmentsCount: 1,
        totalEnrollmentsCount: 2,
        personalRoadmapsCount: 1,
        activePersonalRoadmapsCount: 1,
        archivedPersonalRoadmapsCount: 0,
        completedRoadmapItemsCount: 3,
        inProgressRoadmapItemsCount: 2,
        personalNotesCount: 1,
      },
    ]);
  });

  it('returns learner detail projection with enrollments and roadmap summaries without private note text', async () => {
    const prisma = createPrismaMock();
    prisma.enrollment.findMany.mockResolvedValueOnce([
      {
        id: 'enr-1',
        courseId: 'course-1',
        courseVersionId: 'ver-1',
        enrolledAt: new Date('2026-11-01T00:00:00.000Z'),
        revokedAt: null,
        revocationReason: null,
        _count: { lessonProgresses: 5 },
      },
    ]);
    prisma.personalRoadmap.findMany.mockResolvedValueOnce([
      {
        id: 'plan-1',
        title: 'Backend Plan',
        sourceRoadmapId: 'backend',
        status: 'ACTIVE',
        revision: 2,
        createdAt: new Date('2026-11-02T00:00:00.000Z'),
        updatedAt: new Date('2026-11-03T00:00:00.000Z'),
        archivedAt: null,
        document: {
          placements: [
            { id: 'canonical.sql', ref: { kind: 'CANONICAL', itemId: 'sql' } },
            { id: 'private.1', ref: { kind: 'PRIVATE', privateItemId: '1' } },
          ],
        },
        learningState: {
          notes: { 'canonical.sql': 'DO NOT LEAK THIS NOTE', 'deleted.placement': 'Orphan private note' },
          privateStatuses: { 'private.1': 'LEARNING' },
        },
      },
    ]);
    prisma.roadmapItemProgress.findMany.mockResolvedValueOnce([
      { itemId: 'sql', status: 'COMPLETED', updatedAt: new Date('2026-11-03T00:00:00.000Z') },
    ]);

    const controller = new AdminLearningController(prisma as never, {} as never);
    const res = createResponse();
    await controller.getLearnerDetail('user-1', { headers: {} } as never, res as never);

    expect(res.status).toHaveBeenCalledWith(200);
    const body = res.json.mock.calls[0][0];
    expect(JSON.stringify(body)).not.toContain('DO NOT LEAK THIS NOTE');
    expect(body.data.enrollments[0]).toMatchObject({
      id: 'enr-1',
      courseId: 'course-1',
      lessonProgressesCount: 5,
    });
    expect(body.data.personalRoadmaps[0]).toMatchObject({
      id: 'plan-1',
      title: 'Backend Plan',
      sourceRoadmapId: 'backend',
      status: 'ACTIVE',
      notesCount: 1,
      itemProgressSummary: {
        totalItems: 2,
        completedCount: 1,
        inProgressCount: 1,
        notStartedCount: 0,
      },
    });
  });
});
