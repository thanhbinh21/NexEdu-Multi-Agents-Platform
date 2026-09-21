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
    prisma.enrollment.findMany.mockResolvedValue([{ courseId: 'course-1', courseVersionId: 'course-version-1' }]);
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

  it('does not substitute another practical task when a pinned producer is unavailable', async () => {
    prisma.goalPlan.findFirst.mockResolvedValue({ id: 'plan-pinned-practice', goalId: 'FOUNDATION', packVersionId: 'pack-v1', requirementVersion: 'pack-v1:1', requirementHash: 'hash-1' });
    prisma.enrollment.findMany.mockResolvedValue([{ courseId: 'course-1', courseVersionId: 'course-version-1' }]);
    prisma.practicalTask = { findFirst: vi.fn().mockResolvedValueOnce(null).mockResolvedValueOnce({ id: 'wrong-task', estimatedMinutes: 15 }) };
    knowledgeState.getCurrent.mockResolvedValue({ status: 'READY', revision: 'state-rev-1', projections: [] });
    vi.mocked(getGoalLearningPackVersionSnapshot).mockResolvedValue({
      id: 'pack-v1', packKey: 'backend-retry', title: 'Retry', description: null, goalId: 'FOUNDATION', version: 1, status: 'PUBLISHED', publishedAt: '2026-09-07T00:00:00Z', targetClaims: ['retry'], prerequisites: [], sourceReferences: [],
      requirements: [{ claimKey: 'retry', description: 'Retry', conceptKeys: ['retry'], skillKeys: ['backend.retry'], unitKeys: ['retry-unit'], criteria: [{ key: 'practical', source: 'PRACTICAL', producerVersionId: 'pinned-task' }] }],
      units: [{ id: 'unit-1', key: 'retry-unit', title: 'Retry practice', order: 1, conceptKey: 'retry', prerequisiteKeys: [], estimatedMinutes: 20, courseId: 'course-1', courseVersionId: 'course-version-1', freshnessAt: '2026-09-01T00:00:00Z', courseVersion: { status: 'PUBLISHED' } }],
    });

    const result = await service.getCurrent('learner-1');

    expect(result.nextAction.action).not.toBe('START_PRACTICE');
    expect(result.nextAction.targetId).not.toBe('wrong-task');
    expect(prisma.practicalTask.findFirst).toHaveBeenCalledTimes(1);
  });

  it('queries delayed recall by the pinned retrieval producer when one is declared', async () => {
    prisma.goalPlan.findFirst.mockResolvedValue({ id: 'plan-pinned-retrieval', goalId: 'FOUNDATION', packVersionId: 'pack-v1', requirementVersion: 'pack-v1:1', requirementHash: 'hash-1' });
    prisma.enrollment.findMany.mockResolvedValue([{ courseId: 'course-1', courseVersionId: 'course-version-1' }]);
    prisma.spacedReviewItem.findFirst.mockImplementation(async ({ where }: any) => {
      if (where?.purpose === 'DELAYED_RECALL' && where?.OR?.some((item: any) => item.sourceId === 'retrieval-pinned')) return { id: 'pinned-retrieval' };
      if (where?.purpose === 'DELAYED_RECALL') return { id: 'wrong-retrieval' };
      return null;
    });
    knowledgeState.getCurrent.mockResolvedValue({ status: 'READY', revision: 'state-rev-1', projections: [{ claimKey: 'retry', state: 'DEMONSTRATED', achievement: 'ATTAINED', evidenceSufficiency: 'SUFFICIENT', freshness: 'CURRENT', verified: false, reasonCodes: [] }] });
    vi.mocked(getGoalLearningPackVersionSnapshot).mockResolvedValue({
      id: 'pack-v1', packKey: 'backend-retry', title: 'Retry', description: null, goalId: 'FOUNDATION', version: 1, status: 'PUBLISHED', publishedAt: '2026-09-07T00:00:00Z', targetClaims: ['retry'], prerequisites: [], sourceReferences: [],
      requirements: [{ claimKey: 'retry', description: 'Retry', conceptKeys: ['retry'], skillKeys: ['backend.retry'], unitKeys: ['retry-unit'], criteria: [{ key: 'delayed', source: 'RETRIEVAL', producerVersionId: 'retrieval-pinned' }], verification: { requiresDelayedRecall: true } }],
      units: [{ id: 'unit-1', key: 'retry-unit', title: 'Retry recall', order: 1, conceptKey: 'retry', prerequisiteKeys: [], estimatedMinutes: 20, courseId: 'course-1', courseVersionId: 'course-version-1', freshnessAt: '2026-09-01T00:00:00Z', courseVersion: { status: 'PUBLISHED' } }],
    });

    const result = await service.getCurrent('learner-1');

    expect(result.nextAction).toMatchObject({ action: 'VERIFY_CLAIM', targetId: 'pinned-retrieval' });
  });

  it('targets the first active unit according to topological order rather than random recent assessment', async () => {
    prisma.goalPlan.findFirst.mockResolvedValue({ id: 'plan-multi', goalId: 'FOUNDATION', packVersionId: 'pack-v1', requirementVersion: 'pack-v1:1', requirementHash: 'hash-1' });
    prisma.enrollment.findMany.mockResolvedValue([{ courseId: 'c-1', courseVersionId: 'cv-1' }]);
    prisma.assessmentVersion.findFirst.mockImplementation(async ({ where }: any) => {
      if (where?.contentUnitKey === 'unit-1') return { id: 'check-unit-1', contentUnitKey: 'unit-1' };
      if (where?.contentUnitKey === 'unit-2') return { id: 'check-unit-2', contentUnitKey: 'unit-2' };
      return null;
    });
    knowledgeState.getCurrent.mockResolvedValue({ status: 'READY', revision: 'state-rev-1', projections: [] });
    vi.mocked(getGoalLearningPackVersionSnapshot).mockResolvedValue({
      id: 'pack-v1', packKey: 'backend-retry', title: 'Retry', description: null, goalId: 'FOUNDATION', version: 1, status: 'PUBLISHED', publishedAt: '2026-09-07T00:00:00Z', targetClaims: ['claim-1', 'claim-2'], prerequisites: [], sourceReferences: [],
      requirements: [
        { claimKey: 'claim-1', description: 'Claim 1', conceptKeys: ['c1'], skillKeys: [], unitKeys: ['unit-1'], criteria: [{ key: 'obj-1', source: 'OBJECTIVE' }] },
        { claimKey: 'claim-2', description: 'Claim 2', conceptKeys: ['c2'], skillKeys: [], unitKeys: ['unit-2'], criteria: [{ key: 'obj-2', source: 'OBJECTIVE' }] },
      ],
      units: [
        { id: 'u-1', key: 'unit-1', title: 'Unit 1', order: 1, conceptKey: 'c1', prerequisiteKeys: [], estimatedMinutes: 20, courseId: 'c-1', courseVersionId: 'cv-1', freshnessAt: '2026-09-01T00:00:00Z', courseVersion: { status: 'PUBLISHED' } },
        { id: 'u-2', key: 'unit-2', title: 'Unit 2', order: 2, conceptKey: 'c2', prerequisiteKeys: ['unit-1'], estimatedMinutes: 20, courseId: 'c-1', courseVersionId: 'cv-1', freshnessAt: '2026-09-01T00:00:00Z', courseVersion: { status: 'PUBLISHED' } },
      ],
    });

    const result = await service.getCurrent('learner-1');

    expect(result.nextAction).toMatchObject({
      action: 'TAKE_KNOWLEDGE_CHECK',
      targetType: 'KNOWLEDGE_CHECK',
      targetId: 'check-unit-1',
    });
  });

  it('does not trigger delayed verification before claim is demonstrated', async () => {
    prisma.goalPlan.findFirst.mockResolvedValue({ id: 'plan-delayed-undemonstrated', goalId: 'FOUNDATION', packVersionId: 'pack-v1', requirementVersion: 'pack-v1:1', requirementHash: 'hash-1' });
    prisma.enrollment.findMany.mockResolvedValue([{ courseId: 'course-1', courseVersionId: 'course-version-1' }]);
    prisma.assessmentVersion.findFirst.mockResolvedValue({ id: 'check-1', contentUnitKey: 'retry-unit' });
    // SpacedReviewItem is only due for DELAYED_RECALL, not TRAINING
    prisma.spacedReviewItem.findFirst.mockImplementation(async ({ where }: any) => {
      if (where?.purpose === 'DELAYED_RECALL') return { id: 'delayed-review-1' };
      return null;
    });
    knowledgeState.getCurrent.mockResolvedValue({
      status: 'READY',
      revision: 'state-rev-1',
      projections: [{ claimKey: 'retry', state: 'UNKNOWN', achievement: 'UNOBSERVED', evidenceSufficiency: 'MISSING', freshness: 'UNKNOWN', verified: false, reasonCodes: [] }],
    });
    vi.mocked(getGoalLearningPackVersionSnapshot).mockResolvedValue({
      id: 'pack-v1', packKey: 'backend-retry', title: 'Retry', description: null, goalId: 'FOUNDATION', version: 1, status: 'PUBLISHED', publishedAt: '2026-09-07T00:00:00Z', targetClaims: ['retry'], prerequisites: [], sourceReferences: [],
      requirements: [{ claimKey: 'retry', description: 'Retry', conceptKeys: ['retry'], skillKeys: [], unitKeys: ['retry-unit'], criteria: [{ key: 'objective', source: 'OBJECTIVE' }], verification: { requiresDelayedRecall: true } }],
      units: [{ id: 'unit-1', key: 'retry-unit', title: 'Retry decision model', order: 1, conceptKey: 'retry', prerequisiteKeys: [], estimatedMinutes: 20, courseId: 'course-1', courseVersionId: 'course-version-1', freshnessAt: '2026-09-01T00:00:00Z', courseVersion: { status: 'PUBLISHED' } }],
    });

    const result = await service.getCurrent('learner-1');

    // Should NOT be VERIFY_CLAIM because the claim is not demonstrated yet
    expect(result.nextAction.action).not.toBe('VERIFY_CLAIM');
    expect(result.nextAction).toMatchObject({
      action: 'TAKE_KNOWLEDGE_CHECK',
      targetId: 'check-1',
    });
  });

  it('skips completed unit and targets the next active unit unmet criterion', async () => {
    prisma.goalPlan.findFirst.mockResolvedValue({ id: 'plan-skip-completed', goalId: 'FOUNDATION', packVersionId: 'pack-v1', requirementVersion: 'pack-v1:1', requirementHash: 'hash-1' });
    prisma.enrollment.findMany.mockResolvedValue([{ courseId: 'c-1', courseVersionId: 'cv-1' }]);
    prisma.assessmentVersion.findFirst.mockImplementation(async ({ where }: any) => {
      if (where?.contentUnitKey === 'unit-1') return { id: 'check-unit-1', contentUnitKey: 'unit-1' };
      if (where?.contentUnitKey === 'unit-2') return { id: 'check-unit-2', contentUnitKey: 'unit-2' };
      return null;
    });
    // Claim 1 is already DEMONSTRATED and SUFFICIENT (completed)
    knowledgeState.getCurrent.mockResolvedValue({
      status: 'READY',
      revision: 'state-rev-1',
      projections: [
        { claimKey: 'claim-1', state: 'DEMONSTRATED', achievement: 'ATTAINED', evidenceSufficiency: 'SUFFICIENT', freshness: 'CURRENT', verified: true, missingCriteria: [], reasonCodes: [] },
        { claimKey: 'claim-2', state: 'UNKNOWN', achievement: 'UNOBSERVED', evidenceSufficiency: 'MISSING', freshness: 'UNKNOWN', verified: false, missingCriteria: ['obj-2'], reasonCodes: [] },
      ],
    });
    vi.mocked(getGoalLearningPackVersionSnapshot).mockResolvedValue({
      id: 'pack-v1', packKey: 'backend-retry', title: 'Retry', description: null, goalId: 'FOUNDATION', version: 1, status: 'PUBLISHED', publishedAt: '2026-09-07T00:00:00Z', targetClaims: ['claim-1', 'claim-2'], prerequisites: [], sourceReferences: [],
      requirements: [
        { claimKey: 'claim-1', description: 'Claim 1', conceptKeys: ['c1'], skillKeys: [], unitKeys: ['unit-1'], criteria: [{ key: 'obj-1', source: 'OBJECTIVE' }] },
        { claimKey: 'claim-2', description: 'Claim 2', conceptKeys: ['c2'], skillKeys: [], unitKeys: ['unit-2'], criteria: [{ key: 'obj-2', source: 'OBJECTIVE' }] },
      ],
      units: [
        { id: 'u-1', key: 'unit-1', title: 'Unit 1', order: 1, conceptKey: 'c1', prerequisiteKeys: [], estimatedMinutes: 20, courseId: 'c-1', courseVersionId: 'cv-1', freshnessAt: '2026-09-01T00:00:00Z', courseVersion: { status: 'PUBLISHED' } },
        { id: 'u-2', key: 'unit-2', title: 'Unit 2', order: 2, conceptKey: 'c2', prerequisiteKeys: ['unit-1'], estimatedMinutes: 20, courseId: 'c-1', courseVersionId: 'cv-1', freshnessAt: '2026-09-01T00:00:00Z', courseVersion: { status: 'PUBLISHED' } },
      ],
    });

    const result = await service.getCurrent('learner-1');

    // Unit 1 is SKIP, so active unit is Unit 2
    expect(result.path.units[0]).toMatchObject({ key: 'unit-1', status: 'SKIP' });
    expect(result.nextAction).toMatchObject({
      action: 'TAKE_KNOWLEDGE_CHECK',
      targetType: 'KNOWLEDGE_CHECK',
      targetId: 'check-unit-2',
    });
  });

  it('strictly segregates OUTCOME items and never selects them for retrieval or verification', async () => {
    prisma.goalPlan.findFirst.mockResolvedValue({ id: 'plan-outcome-segregation', goalId: 'FOUNDATION', packVersionId: 'pack-v1', requirementVersion: 'pack-v1:1', requirementHash: 'hash-1' });
    prisma.enrollment.findMany.mockResolvedValue([{ courseId: 'c-1', courseVersionId: 'cv-1' }]);

    // Only an OUTCOME item exists in SpacedReviewItem
    prisma.spacedReviewItem.findFirst.mockImplementation(async ({ where }: any) => {
      // If code properly queries purpose: 'DELAYED_RECALL' or 'TRAINING', it will never match 'OUTCOME'
      if (where?.purpose === 'OUTCOME') return { id: 'outcome-item-1' };
      return null;
    });

    // Only an OUTCOME assessment exists
    prisma.assessmentVersion.findFirst.mockImplementation(async ({ where }: any) => {
      if (where?.purpose === 'OUTCOME') return { id: 'outcome-assessment-1' };
      return null;
    });

    knowledgeState.getCurrent.mockResolvedValue({
      status: 'READY',
      revision: 'state-rev-1',
      projections: [{ claimKey: 'c1', state: 'DEMONSTRATED', achievement: 'ATTAINED', evidenceSufficiency: 'SUFFICIENT', freshness: 'CURRENT', verified: false, reasonCodes: [] }],
    });

    vi.mocked(getGoalLearningPackVersionSnapshot).mockResolvedValue({
      id: 'pack-v1', packKey: 'backend-retry', title: 'Retry', description: null, goalId: 'FOUNDATION', version: 1, status: 'PUBLISHED', publishedAt: '2026-09-07T00:00:00Z', targetClaims: ['c1'], prerequisites: [], sourceReferences: [],
      requirements: [{ claimKey: 'c1', description: 'C1', conceptKeys: ['c1'], skillKeys: ['skill-1'], unitKeys: ['unit-1'], criteria: [{ key: 'c1.obj', source: 'OBJECTIVE' }], verification: { requiresDelayedRecall: true } }],
      units: [{ id: 'u-1', key: 'unit-1', title: 'Unit 1', order: 1, conceptKey: 'c1', prerequisiteKeys: [], estimatedMinutes: 20, courseId: 'c-1', courseVersionId: 'cv-1', freshnessAt: '2026-09-01T00:00:00Z', courseVersion: { status: 'PUBLISHED' } }],
    });

    const result = await service.getCurrent('learner-1');

    // Neither dueVerification nor dueRetrieval nor nextKnowledgeCheck should pick the OUTCOME item
    expect(result.nextAction.targetId).not.toBe('outcome-item-1');
    expect(result.nextAction.targetId).not.toBe('outcome-assessment-1');
    expect(result.nextAction.action).not.toBe('VERIFY_CLAIM');
    expect(result.nextAction.action).not.toBe('RETRIEVAL_DUE');
  });

  it('blocks units and resolves to PATH_BLOCKED when enrollment entitlement is lost or revoked', async () => {
    prisma.goalPlan.findFirst.mockResolvedValue({ id: 'plan-revoked', goalId: 'FOUNDATION', packVersionId: 'pack-v1', requirementVersion: 'pack-v1:1', requirementHash: 'hash-1' });
    // Learner has NO valid/active enrollments (e.g. revokedAt is not null or expired)
    prisma.enrollment.findMany.mockResolvedValue([]);

    knowledgeState.getCurrent.mockResolvedValue({
      status: 'READY',
      revision: 'state-rev-1',
      projections: [],
    });

    vi.mocked(getGoalLearningPackVersionSnapshot).mockResolvedValue({
      id: 'pack-v1', packKey: 'backend-retry', title: 'Retry', description: null, goalId: 'FOUNDATION', version: 1, status: 'PUBLISHED', publishedAt: '2026-09-07T00:00:00Z', targetClaims: ['c1'], prerequisites: [], sourceReferences: [],
      requirements: [{ claimKey: 'c1', description: 'C1', conceptKeys: ['c1'], skillKeys: ['skill-1'], unitKeys: ['unit-1'], criteria: [{ key: 'c1.obj', source: 'OBJECTIVE' }] }],
      units: [{ id: 'u-1', key: 'unit-1', title: 'Unit 1', order: 1, conceptKey: 'c1', prerequisiteKeys: [], estimatedMinutes: 20, courseId: 'course-restricted', courseVersionId: 'cv-1', freshnessAt: '2026-09-01T00:00:00Z', courseVersion: { status: 'PUBLISHED' } }],
    });

    const result = await service.getCurrent('learner-1');

    expect(result.path.units[0]).toMatchObject({
      key: 'unit-1',
      status: 'BLOCKED',
      entitled: false,
      reasonCodes: expect.arrayContaining(['NOT_ENTITLED']),
    });
    expect(result.nextAction).toMatchObject({
      action: 'BLOCKED',
      reasonCode: 'PATH_BLOCKED',
    });
  });

  it('reflects fixed-curated-v1 metadata and suppresses gap pruning in study-control-fixed arm', async () => {
    prisma.goalPlan.findFirst.mockResolvedValue({
      id: 'plan-control-arm',
      goalId: 'FOUNDATION',
      packVersionId: 'pack-v1',
      requirementVersion: 'pack-v1:1',
      requirementHash: 'hash-control',
      policyVersion: 'study-control-fixed',
    });
    prisma.enrollment.findMany.mockResolvedValue([{ courseId: 'c-1', courseVersionId: 'cv-1' }]);
    prisma.assessmentVersion.findFirst.mockResolvedValue({ id: 'check-1', contentUnitKey: 'unit-1' });

    // Learner has already demonstrated claim-1
    knowledgeState.getCurrent.mockResolvedValue({
      status: 'READY',
      revision: 'state-rev-control',
      projections: [
        { claimKey: 'claim-1', state: 'DEMONSTRATED', achievement: 'ATTAINED', evidenceSufficiency: 'SUFFICIENT', freshness: 'CURRENT', verified: false, reasonCodes: [] },
      ],
    });

    vi.mocked(getGoalLearningPackVersionSnapshot).mockResolvedValue({
      id: 'pack-v1', packKey: 'backend-retry', title: 'Retry', description: null, goalId: 'FOUNDATION', version: 1, status: 'PUBLISHED', publishedAt: '2026-09-07T00:00:00Z', targetClaims: ['claim-1'], prerequisites: [], sourceReferences: [],
      requirements: [{ claimKey: 'claim-1', description: 'Claim 1', conceptKeys: ['c1'], skillKeys: [], unitKeys: ['unit-1'], criteria: [{ key: 'c1.obj', source: 'OBJECTIVE' }] }],
      units: [{ id: 'u-1', key: 'unit-1', title: 'Unit 1', order: 1, conceptKey: 'c1', prerequisiteKeys: [], estimatedMinutes: 20, courseId: 'c-1', courseVersionId: 'cv-1', freshnessAt: '2026-09-01T00:00:00Z', courseVersion: { status: 'PUBLISHED' } }],
    });

    const result = await service.getCurrent('learner-control');

    // Verification of policy version reflection
    expect(result.pathPolicyVersion).toBe('fixed-curated-v1');
    expect(result.path.policyVersion).toBe('fixed-curated-v1');

    // In control arm, no gap pruning: unit is KEEP even though claim is demonstrated
    expect(result.path.units[0].status).toBe('KEEP');
    expect(result.path.units[0].reasonCodes).not.toContain('CLAIMS_ALREADY_DEMONSTRATED');
  });

  it('reflects goal-path-v1 metadata and applies gap pruning in adaptive treatment arm', async () => {
    prisma.goalPlan.findFirst.mockResolvedValue({
      id: 'plan-treatment-arm',
      goalId: 'FOUNDATION',
      packVersionId: 'pack-v1',
      requirementVersion: 'pack-v1:1',
      requirementHash: 'hash-treatment',
      policyVersion: 'goal-path-v1',
    });
    prisma.enrollment.findMany.mockResolvedValue([{ courseId: 'c-1', courseVersionId: 'cv-1' }]);

    // Learner has already demonstrated claim-1
    knowledgeState.getCurrent.mockResolvedValue({
      status: 'READY',
      revision: 'state-rev-treatment',
      projections: [
        { claimKey: 'claim-1', state: 'DEMONSTRATED', achievement: 'ATTAINED', evidenceSufficiency: 'SUFFICIENT', freshness: 'CURRENT', verified: false, reasonCodes: [] },
      ],
    });

    vi.mocked(getGoalLearningPackVersionSnapshot).mockResolvedValue({
      id: 'pack-v1', packKey: 'backend-retry', title: 'Retry', description: null, goalId: 'FOUNDATION', version: 1, status: 'PUBLISHED', publishedAt: '2026-09-07T00:00:00Z', targetClaims: ['claim-1'], prerequisites: [], sourceReferences: [],
      requirements: [{ claimKey: 'claim-1', description: 'Claim 1', conceptKeys: ['c1'], skillKeys: [], unitKeys: ['unit-1'], criteria: [{ key: 'c1.obj', source: 'OBJECTIVE' }] }],
      units: [{ id: 'u-1', key: 'unit-1', title: 'Unit 1', order: 1, conceptKey: 'c1', prerequisiteKeys: [], estimatedMinutes: 20, courseId: 'c-1', courseVersionId: 'cv-1', freshnessAt: '2026-09-01T00:00:00Z', courseVersion: { status: 'PUBLISHED' } }],
    });

    const result = await service.getCurrent('learner-treatment');

    // Verification of policy version reflection
    expect(result.pathPolicyVersion).toBe('goal-path-v1');
    expect(result.path.policyVersion).toBe('goal-path-v1');

    // In treatment arm, adaptive gap pruning skips demonstrated units
    expect(result.path.units[0].status).toBe('SKIP');
    expect(result.path.units[0].reasonCodes).toContain('CLAIMS_ALREADY_DEMONSTRATED');
  });
});
