import { beforeEach, describe, expect, it, vi } from 'vitest';
import { GoalJourneyService } from '../../src/foundation/goal-journey.service.js';
import { getGoalLearningPackVersionSnapshot } from '../../src/lib/course-client.js';

vi.mock('../../src/lib/course-client.js', () => ({
  getGoalLearningPackVersionSnapshot: vi.fn(),
}));

function basePrisma() {
  return {
    goalPlan: { findFirst: vi.fn() },
    enrollment: { findMany: vi.fn().mockResolvedValue([]) },
    practicalSubmission: { findFirst: vi.fn().mockResolvedValue(null) },
    spacedReviewItem: { findFirst: vi.fn().mockResolvedValue(null) },
    assessmentVersion: { findFirst: vi.fn().mockResolvedValue(null) },
  } as any;
}

describe('GoalJourneyService', () => {
  let prisma: any;
  let knowledgeState: any;
  let service: GoalJourneyService;

  beforeEach(() => {
    prisma = basePrisma();
    knowledgeState = { getCurrent: vi.fn() };
    service = new GoalJourneyService(prisma, knowledgeState);
    vi.mocked(getGoalLearningPackVersionSnapshot).mockReset();
  });

  it('returns an explicit reselection action when there is no active goal or pack', async () => {
    prisma.goalPlan.findFirst.mockResolvedValueOnce(null);
    expect(await service.getCurrent('learner-1')).toMatchObject({ status: 'NO_ACTIVE_GOAL', nextAction: { action: 'RESELECT_PACK', reasonCode: 'GOAL_REQUIRED' } });

    prisma.goalPlan.findFirst.mockResolvedValueOnce({ id: 'plan-1', packVersionId: null });
    expect(await service.getCurrent('learner-1')).toMatchObject({ status: 'NEEDS_PUBLISHED_PACK', nextAction: { action: 'RESELECT_PACK', reasonCode: 'PACK_REQUIRED' } });
  });

  it('fails closed when the pinned pack is no longer published', async () => {
    prisma.goalPlan.findFirst.mockResolvedValue({ id: 'plan-1', packVersionId: 'pack-v1' });
    vi.mocked(getGoalLearningPackVersionSnapshot).mockResolvedValue(null);

    expect(await service.getCurrent('learner-1')).toMatchObject({ status: 'PACK_RETIRED', packVersionId: 'pack-v1', nextAction: { action: 'RESELECT_PACK', reasonCode: 'PACK_RETIRED' } });
    expect(knowledgeState.getCurrent).not.toHaveBeenCalled();
  });

  it('projects one canonical path from the published pack and current evidence', async () => {
    prisma.goalPlan.findFirst.mockResolvedValue({ id: 'plan-1', goalId: 'FOUNDATION', packVersionId: 'pack-v1', requirementVersion: 'pack-v1:1', requirementHash: 'hash-1' });
    prisma.enrollment.findMany.mockResolvedValue([{ courseId: 'course-1', courseVersionId: 'course-version-1' }]);
    knowledgeState.getCurrent.mockResolvedValue({ status: 'READY', revision: 'state-rev-1', projections: [{ claimKey: 'retry', state: 'DEMONSTRATED', achievement: 'ATTAINED', evidenceSufficiency: 'SUFFICIENT', freshness: 'CURRENT', verified: false, reasonCodes: [] }] });
    vi.mocked(getGoalLearningPackVersionSnapshot).mockResolvedValue({
      id: 'pack-v1', packKey: 'backend-retry', title: 'Retry', description: null, goalId: 'FOUNDATION', version: 1, status: 'PUBLISHED', publishedAt: '2026-09-07T00:00:00Z', targetClaims: ['retry'], prerequisites: [], sourceReferences: [],
      requirements: [{ claimKey: 'retry', description: 'Retry', conceptKeys: ['retry'], skillKeys: [], unitKeys: ['retry-unit'], criteria: [{ key: 'objective', source: 'OBJECTIVE' }], verification: { requiresDelayedRecall: true } }],
      units: [{ id: 'unit-1', key: 'retry-unit', title: 'Retry decision model', order: 1, conceptKey: 'retry', prerequisiteKeys: [], estimatedMinutes: 20, courseId: 'course-1', courseVersionId: 'course-version-1', freshnessAt: '2026-09-01T00:00:00Z', courseVersion: { status: 'PUBLISHED' } }],
    });

    const result = await service.getCurrent('learner-1');
    expect(result).toMatchObject({ status: 'READY', goalPlanId: 'plan-1', knowledgeStateRevision: 'state-rev-1', pathPolicyVersion: 'goal-path-v1', actionPolicyVersion: 'goal-action-v1', nextAction: { action: 'WAIT_UNTIL', reasonCode: 'DELAYED_VERIFICATION_NOT_DUE' } });
    expect(result.pathRevision).toMatch(/^[a-f0-9]{64}$/);
    expect(result.path.units[0]).toMatchObject({ key: 'retry-unit', status: 'SKIP', reasonCodes: ['CLAIMS_ALREADY_DEMONSTRATED'] });
  });

  it('returns a knowledge check target from the active pack context', async () => {
    prisma.goalPlan.findFirst.mockResolvedValue({ id: 'plan-check', goalId: 'FOUNDATION', packVersionId: 'pack-v1', requirementVersion: 'pack-v1:1', requirementHash: 'hash-1' });
    prisma.assessmentVersion.findFirst.mockResolvedValue({ id: 'check-1', contentUnitKey: 'retry-unit' });
    knowledgeState.getCurrent.mockResolvedValue({ status: 'READY', revision: 'state-rev-1', projections: [] });
    vi.mocked(getGoalLearningPackVersionSnapshot).mockResolvedValue({
      id: 'pack-v1', packKey: 'backend-retry', title: 'Retry', description: null, goalId: 'FOUNDATION', version: 1, status: 'PUBLISHED', publishedAt: '2026-09-07T00:00:00Z', targetClaims: ['retry'], prerequisites: [], sourceReferences: [],
      requirements: [{ claimKey: 'retry', description: 'Retry', conceptKeys: ['retry'], skillKeys: [], unitKeys: ['retry-unit'], criteria: [{ key: 'objective', source: 'OBJECTIVE' }] }],
      units: [{ id: 'unit-1', key: 'retry-unit', title: 'Retry decision model', order: 1, conceptKey: 'retry', prerequisiteKeys: [], estimatedMinutes: 20, courseId: 'course-1', courseVersionId: 'course-version-1', freshnessAt: '2026-09-01T00:00:00Z', courseVersion: { status: 'PUBLISHED' } }],
    });

    const result = await service.getCurrent('learner-1');

    expect(result.nextAction).toMatchObject({ action: 'TAKE_KNOWLEDGE_CHECK', targetType: 'KNOWLEDGE_CHECK', targetId: 'check-1' });
  });
});
