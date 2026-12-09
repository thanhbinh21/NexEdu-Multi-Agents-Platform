import { describe, expect, it, vi, beforeEach } from 'vitest';

const mocks = vi.hoisted(() => ({
  getCreatorPathsMetadataBatch: vi.fn(),
  syncPurchasedCreatorPathUpdates: vi.fn(),
}));

vi.mock('../../infrastructure/clients/course-client.js', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../infrastructure/clients/course-client.js')>();
  return {
    ...actual,
    getCreatorPathsMetadataBatch: mocks.getCreatorPathsMetadataBatch,
  };
});

vi.mock('./creator-path-purchase-updates.js', () => ({
  syncPurchasedCreatorPathUpdates: mocks.syncPurchasedCreatorPathUpdates,
}));

import { LearningController } from './learning.controller.js';

describe('LearningController.getMyCreatorPathManifests', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('batch-hydrates path metadata, computes nextContentId/lastAccessedAt, and sorts by recent activity without N+1 calls', async () => {
    const path1 = '11111111-1111-4111-8111-111111111111';
    const path2 = '22222222-2222-4222-8222-222222222222';
    const c1 = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
    const c2 = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
    const c3 = 'cccccccc-cccc-4ccc-8ccc-cccccccccccc';
    const v1 = 'dddddddd-dddd-4ddd-8ddd-dddddddddddd';
    const v2 = 'eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee';
    const v3 = 'ffffffff-ffff-4fff-8fff-ffffffffffff';

    const prisma = {
      creatorPathEnrollmentManifest: {
        findMany: vi.fn().mockResolvedValueOnce([
          { pathId: path1 },
        ]).mockResolvedValueOnce([
          {
            id: 'reg-1',
            pathId: path1,
            pathRevision: 2,
            pathFingerprint: 'fp-1',
            sourceOrderId: 'ord-1',
            manifest: {
              learningMode: 'SEQUENTIAL',
              contentOrder: [c1, c2],
              entries: [
                { contentId: c1, learnedCourseVersionId: v1, contentTitle: 'Bai 1' },
                { contentId: c2, learnedCourseVersionId: v2, contentTitle: 'Bai 2' },
              ],
            },
            createdAt: new Date('2026-12-01T10:00:00.000Z'),
          },
          {
            id: 'reg-2',
            pathId: path2,
            pathRevision: 1,
            pathFingerprint: 'fp-2',
            sourceOrderId: null,
            manifest: {
              learningMode: 'FREE',
              pathTitle: 'Free Path',
              pathSlug: 'free-path',
              contentOrder: [c3],
              entries: [
                { contentId: c3, learnedCourseVersionId: v3, contentTitle: 'Bai 3' },
              ],
            },
            createdAt: new Date('2026-12-05T10:00:00.000Z'),
          },
        ]),
        findFirst: vi.fn().mockImplementation(async ({ where }: { where: { pathId: string } }) => {
          if (where.pathId === path1) {
            return {
              id: 'reg-1',
              pathId: path1,
              pathRevision: 2,
              pathFingerprint: 'fp-1',
              sourceOrderId: 'ord-1',
              manifest: {
                learningMode: 'SEQUENTIAL',
                contentOrder: [c1, c2],
                entries: [
                  { contentId: c1, learnedCourseVersionId: v1, contentTitle: 'Bai 1' },
                  { contentId: c2, learnedCourseVersionId: v2, contentTitle: 'Bai 2' },
                ],
              },
              createdAt: new Date('2026-12-01T10:00:00.000Z'),
            };
          }
          return {
            id: 'reg-2',
            pathId: path2,
            pathRevision: 1,
            pathFingerprint: 'fp-2',
            sourceOrderId: null,
            manifest: {
              learningMode: 'FREE',
              pathTitle: 'Free Path',
              pathSlug: 'free-path',
              contentOrder: [c3],
              entries: [
                { contentId: c3, learnedCourseVersionId: v3, contentTitle: 'Bai 3' },
              ],
            },
            createdAt: new Date('2026-12-05T10:00:00.000Z'),
          };
        }),
      },
      enrollment: {
        findMany: vi.fn().mockResolvedValue([
          { id: 'enr-1', courseId: c1, courseVersionId: v1 },
          { id: 'enr-2', courseId: c2, courseVersionId: v2 },
          { id: 'enr-3', courseId: c3, courseVersionId: v3 },
        ]),
      },
      completionDecision: {
        findMany: vi.fn().mockResolvedValue([
          { enrollmentId: 'enr-1', courseVersionId: v1, outcome: 'COMPLETED', decisionFingerprint: 'df1', evaluatedAt: new Date('2026-12-02T00:00:00Z') },
        ]),
      },
      lessonResumeState: {
        findMany: vi.fn().mockResolvedValue([
          { updatedAt: new Date('2026-12-08T12:00:00.000Z'), enrollment: { courseId: c2 } },
        ]),
      },
      lessonProgress: {
        findMany: vi.fn().mockResolvedValue([]),
      },
    };

    mocks.getCreatorPathsMetadataBatch.mockResolvedValue({
      [path1]: {
        id: path1,
        slug: 'paid-path',
        title: 'Python Lo Trinh',
        description: 'Mo ta Python',
        thumbnailUrl: 'https://cdn.example.com/py.jpg',
        estimatedHours: 14,
        learningMode: 'SEQUENTIAL',
        status: 'PUBLISHED',
      },
      [path2]: {
        id: path2,
        slug: 'free-path',
        title: 'Free Path',
        description: 'Mo ta Free',
        thumbnailUrl: null,
        estimatedHours: 3,
        learningMode: 'FREE',
        status: 'PUBLISHED',
      },
    });

    const controller = new LearningController(prisma as never, {} as never);
    const req: any = {
      headers: { 'x-trace-id': 'trace-my-paths' },
      user: { userId: 'learner-1' },
    };

    const body: any = await controller.getMyCreatorPathManifests(req);

    expect(mocks.getCreatorPathsMetadataBatch).toHaveBeenCalledTimes(1);
    expect(req.responseStatusCode).toBe(200);
    expect(body.success).toBe(true);
    expect(body.data).toHaveLength(2);
    // path1 has more recent resume activity (2026-12-08) so it sorts first
    expect(body.data[0]).toMatchObject({
      pathId: path1,
      pathTitle: 'Python Lo Trinh',
      pathSlug: 'paid-path',
      thumbnailUrl: 'https://cdn.example.com/py.jpg',
      description: 'Mo ta Python',
      estimatedHours: 14,
      nextContentId: c2,
      lastAccessedAt: '2026-12-08T12:00:00.000Z',
    });
    expect(body.data[1]).toMatchObject({
      pathId: path2,
      pathTitle: 'Free Path',
      nextContentId: c3,
      lastAccessedAt: null,
    });
  });
});
