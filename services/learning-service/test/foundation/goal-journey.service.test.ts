import { beforeEach, describe, expect, it, vi } from 'vitest';
import { GoalJourneyService } from '../../src/modules/roadmap-knowledge/foundation/goal-journey.service.js';
import { getCatalogSelectionSnapshot, getGoalLearningPackVersionSnapshot, getGoalPackVersionLifecycle } from '../../src/infrastructure/clients/course-client.js';

vi.mock('../../src/infrastructure/clients/course-client.js', () => ({
  getCatalogSelectionSnapshot: vi.fn(),
  getGoalLearningPackVersionSnapshot: vi.fn(),
  getGoalPackVersionLifecycle: vi.fn(),
}));

function basePrisma() {
  return {
    goalPlan: { findFirst: vi.fn() },
    foundationPracticeAttempt: { findFirst: vi.fn().mockResolvedValue(null), findMany: vi.fn().mockResolvedValue([]) },
    enrollment: { findMany: vi.fn().mockResolvedValue([]) },
    practicalSubmission: { findFirst: vi.fn().mockResolvedValue(null) },
    spacedReviewItem: { findFirst: vi.fn().mockResolvedValue(null) },
    assessmentVersion: { findFirst: vi.fn().mockResolvedValue(null) },
    objectiveAssessmentEvidence: { findFirst: vi.fn().mockResolvedValue(null) },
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
    vi.mocked(getCatalogSelectionSnapshot).mockReset();
    vi.mocked(getGoalLearningPackVersionSnapshot).mockReset();
    vi.mocked(getGoalPackVersionLifecycle).mockReset().mockImplementation(async (id) => ({
      id, packKey: 'foundation', title: 'Foundation', version: 6, status: 'PUBLISHED', contentAvailable: true, reason: null, replacement: null,
    }));
  });

  it('resumes the unfinished exact catalog module and never asks mastery for claimless progress', async () => {
    const selection = {
      schemaVersion: 1, catalogVersionId: 'catalog-v1', catalogKey: 'java-backend', catalogVersion: 1,
      title: 'Java Backend', mode: 'INTERVIEW', roleKey: 'java-backend', focus: 'api-boundary', compositionHash: 'catalog-hash',
      status: 'PUBLISHED', notice: null,
      modules: [
        { key: 'java-basics', title: 'Java basics', order: 0, prerequisites: [], references: [{ packVersionId: 'foundation-v6', unitId: 'unit-java', unitKey: 'JAVA_TYPES' }], canStart: true },
        { key: 'api-boundary', title: 'API boundary', order: 1, prerequisites: ['java-basics'], references: [{ packVersionId: 'foundation-v5', unitId: 'unit-api', unitKey: 'JAVA_HTTP' }], canStart: true },
      ],
    };
    prisma.goalPlan.findFirst.mockResolvedValue({ id: 'catalog-plan', goalId: 'INTERVIEW', status: 'ACTIVE', catalogSelection: selection });
    vi.mocked(getCatalogSelectionSnapshot).mockResolvedValue(selection as any);
    vi.mocked(getGoalLearningPackVersionSnapshot).mockImplementation(async id => id === 'foundation-v6'
      ? { id, isFoundation: true, status: 'PUBLISHED', units: [{ id: 'unit-java', key: 'JAVA_TYPES', courseId: null, courseVersionId: null, lessonVersionId: null, practiceItems: [{ key: 'types-q1' }, { key: 'types-q2' }] }] } as any
      : { id, isFoundation: true, status: 'PUBLISHED', units: [{ id: 'unit-api', key: 'JAVA_HTTP', courseId: null, courseVersionId: null, lessonVersionId: null, practiceItems: [{ key: 'api-q1' }] }] } as any);
    prisma.foundationPracticeAttempt.findMany.mockResolvedValue([
      { id: 'one-answer', userId: 'learner', goalPlanId: 'catalog-plan', packVersionId: 'foundation-v6', unitId: 'unit-java', unitKey: 'JAVA_TYPES', practiceKey: 'types-q1', isCorrect: true, attemptedAt: new Date('2026-10-06T00:00:00Z') },
    ]);

    const result = await service.getCurrent('learner');

    expect(result).toMatchObject({
      status: 'READY', mode: 'CATALOG_SELECTION', goalPlanId: 'catalog-plan',
      catalogSelection: { catalogVersionId: 'catalog-v1', compositionHash: 'catalog-hash' },
      catalogProgression: { recorded: 0, total: 2, completedSelfPractice: false },
      nextAction: { action: 'RESUME_MODULE', targetType: 'CATALOG_MODULE', targetId: 'java-basics', reasonCode: 'RESUME_UNFINISHED_MODULE' },
    });
    expect(prisma.foundationPracticeAttempt.findMany).toHaveBeenCalledWith(expect.objectContaining({ where: {
      userId: 'learner', goalPlanId: 'catalog-plan', packVersionId: { in: ['foundation-v6', 'foundation-v5'] },
    } }));
    expect(knowledgeState.getCurrent).not.toHaveBeenCalled();
    expect(prisma.enrollment.findMany).not.toHaveBeenCalled();
  });

  it('recommends the exact selected actionable focus module while retaining prose as a separate note', async () => {
    const selection = {
      schemaVersion: 1, catalogVersionId: 'catalog-focus-v1', catalogKey: 'api-reliability', catalogVersion: 1,
      title: 'API reliability', mode: 'KNOWLEDGE', topicKey: 'api-reliability', focus: 'retry safely after a timeout',
      focusModuleKey: 'idempotency', compositionHash: 'catalog-focus-hash', status: 'PUBLISHED', notice: null,
      modules: [
        { key: 'timeouts', title: 'Timeouts', order: 0, prerequisites: [], references: [{ packVersionId: 'pack-timeout', unitId: 'unit-timeout', unitKey: 'TIMEOUTS' }], canStart: true },
        { key: 'idempotency', title: 'Idempotency', order: 1, prerequisites: ['timeouts'], references: [{ packVersionId: 'pack-idempotency', unitId: 'unit-idempotency', unitKey: 'IDEMPOTENCY' }], canStart: true },
      ],
    };
    prisma.goalPlan.findFirst.mockResolvedValue({ id: 'focused-plan', goalId: 'FOUNDATION', status: 'ACTIVE', catalogSelection: selection });
    vi.mocked(getCatalogSelectionSnapshot).mockResolvedValue(selection as any);
    vi.mocked(getGoalLearningPackVersionSnapshot).mockImplementation(async (id) => ({
      id, isFoundation: true, status: 'PUBLISHED', units: [{
        id: id === 'pack-timeout' ? 'unit-timeout' : 'unit-idempotency',
        key: id === 'pack-timeout' ? 'TIMEOUTS' : 'IDEMPOTENCY',
        courseId: null, courseVersionId: null, lessonVersionId: null, practiceItems: [],
      }],
    } as any));

    const result = await service.getCurrent('learner');

    expect(result).toMatchObject({
      catalogSelection: { focus: 'retry safely after a timeout', focusModuleKey: 'idempotency' },
      nextAction: { action: 'START_MODULE', targetType: 'CATALOG_MODULE', targetId: 'idempotency', reasonCode: 'SELF_REPORTED_FOCUS' },
    });
  });

  it('keeps a missing exact catalog version unavailable without resolving a newer version', async () => {
    prisma.goalPlan.findFirst.mockResolvedValue({ id: 'catalog-plan', goalId: 'FOUNDATION', status: 'ACTIVE', catalogSelection: {
      schemaVersion: 1, catalogVersionId: 'missing-v1', catalogKey: 'java', catalogVersion: 1, title: 'Java', mode: 'KNOWLEDGE',
      compositionHash: 'missing-hash', status: 'PUBLISHED', notice: null, modules: [],
    } });
    vi.mocked(getCatalogSelectionSnapshot).mockResolvedValue(null);

    const result = await service.getCurrent('learner');

    expect(result).toMatchObject({ status: 'CATALOG_UNAVAILABLE', availability: 'MISSING', resumeAllowed: false, nextAction: { action: 'RESELECT_CATALOG' } });
    expect(getCatalogSelectionSnapshot).toHaveBeenCalledWith('missing-v1', { throwOnUnavailable: true });
    expect(getGoalLearningPackVersionSnapshot).not.toHaveBeenCalled();
    expect(knowledgeState.getCurrent).not.toHaveBeenCalled();
  });

  it('keeps identical unit and quiz keys scoped to their exact pack versions', async () => {
    const selection = {
      schemaVersion: 1, catalogVersionId: 'catalog-v1', catalogKey: 'java', catalogVersion: 1,
      title: 'Java', mode: 'KNOWLEDGE', compositionHash: 'catalog-hash', status: 'PUBLISHED',
      modules: [
        { key: 'module-a', title: 'Module A', order: 0, prerequisites: [], references: [{ packVersionId: 'pack-a', unitId: 'shared-unit', unitKey: 'SHARED_UNIT' }], canStart: true },
        { key: 'module-b', title: 'Module B', order: 1, prerequisites: [], references: [{ packVersionId: 'pack-b', unitId: 'shared-unit', unitKey: 'SHARED_UNIT' }], canStart: true },
      ],
    };
    prisma.goalPlan.findFirst.mockResolvedValue({ id: 'catalog-plan', goalId: 'FOUNDATION', status: 'ACTIVE', catalogSelection: selection });
    vi.mocked(getCatalogSelectionSnapshot).mockResolvedValue(selection as any);
    vi.mocked(getGoalLearningPackVersionSnapshot).mockImplementation(async id => ({
      id, isFoundation: true, status: 'PUBLISHED', units: [{
        id: 'shared-unit', key: 'SHARED_UNIT', courseId: null, courseVersionId: null, lessonVersionId: null,
        practiceItems: [{ key: 'same-quiz' }],
      }],
    } as any));
    prisma.foundationPracticeAttempt.findMany.mockResolvedValue([{
      id: 'module-a-answer', userId: 'learner', goalPlanId: 'catalog-plan', packVersionId: 'pack-a',
      unitId: 'shared-unit', unitKey: 'SHARED_UNIT', practiceKey: 'same-quiz', isCorrect: true,
    }]);

    const result = await service.getCurrent('learner');

    expect(result.modules).toEqual(expect.arrayContaining([
      expect.objectContaining({ key: 'module-a', progression: 'SELF_CHECK_RECORDED', attempted: 1 }),
      expect.objectContaining({ key: 'module-b', progression: 'NOT_STARTED', attempted: 0 }),
    ]));
  });

  it('uses latest exact-version self-checks inside prerequisite closure without granting knowledge', async () => {
    prisma.goalPlan.findFirst.mockResolvedValue({ id: 'focused', goalId: 'FOUNDATION', packVersionId: 'v6', topicKey: 'O2', experience: 'SOME_EXPERIENCE', weeklyBudgetMinutes: 15 });
    knowledgeState.getCurrent.mockResolvedValue({ status: 'READY', revision: 'unknown', projections: [{ claimKey: 'claim', state: 'UNKNOWN', verified: false }] });
    vi.mocked(getGoalLearningPackVersionSnapshot).mockResolvedValue({
      id: 'v6', packKey: 'GOAL_PUBLIC_WEB_API_FOUNDATION', version: 6, isFoundation: true, goalId: 'FOUNDATION', title: 'Foundation', status: 'PUBLISHED',
      requirements: [{ claimKey: 'claim', unitKeys: ['O1', 'O2'] }],
      units: [1, 2, 3].map(n => ({ id: `unit-${n}`, key: `O${n}`, title: `Outcome ${n}`, order: n, prerequisiteKeys: n === 2 ? ['O1'] : [], estimatedMinutes: 20, courseId: null, practiceItems: [{ key: 'check' }] })),
    } as any);
    prisma.foundationPracticeAttempt.findMany.mockResolvedValue([
      { id: 'correct-new', unitId: 'unit-1', practiceKey: 'check', isCorrect: true },
      { id: 'wrong-old', unitId: 'unit-1', practiceKey: 'check', isCorrect: false },
    ]);
    const partial = await service.getCurrent('learner');
    expect(prisma.foundationPracticeAttempt.findMany).toHaveBeenCalledWith(expect.objectContaining({ where: { userId: 'learner', packVersionId: 'v6' } }));
    expect(partial).toMatchObject({ progression: { recorded: 1, total: 2 }, placement: { schedule: { remainingUnitMinutes: 20, estimatedWeeksAtBudget: 2 } }, nextAction: { targetId: 'unit-2' }, claims: [{ state: 'UNKNOWN', verified: false }], goalAchievement: { achieved: false } });
    expect(partial.path?.units.map(unit => unit.key)).toEqual(['O1', 'O2']);
    prisma.foundationPracticeAttempt.findMany.mockResolvedValue([
      { id: 'correct-2', unitId: 'unit-2', practiceKey: 'check', isCorrect: true },
      { id: 'correct-new', unitId: 'unit-1', practiceKey: 'check', isCorrect: true },
    ]);
    expect(await service.getCurrent('learner')).toMatchObject({ progression: { completedSelfPractice: true }, placement: { schedule: { remainingUnitMinutes: 0, estimatedWeeksAtBudget: 0 } }, nextAction: { action: 'NO_ACTION', reasonCode: 'SELF_PRACTICE_RECORDED_NOT_MASTERY' }, goalAchievement: { achieved: false } });
  });

  it('keeps retired exploration private to learners with their own historical pin', async () => {
    vi.mocked(getGoalLearningPackVersionSnapshot).mockResolvedValue({ id: 'v5', packKey: 'foundation', version: 5, isFoundation: true, title: 'Foundation', status: 'RETIRED', units: [], requirements: [] } as any);
    expect(await service.getExploration(null, 'v5')).toMatchObject({ availability: 'ACCESS_REQUIRED', nextAction: { reasonCode: 'RETIRED_VERSION_REQUIRES_PRIOR_PIN' } });
    expect(prisma.foundationPracticeAttempt.findMany).not.toHaveBeenCalled();
    prisma.goalPlan.findFirst.mockResolvedValue({ id: 'historical-pin' });
    expect(await service.getExploration('owner', 'v5')).toMatchObject({ status: 'READY', mode: 'EXPLORATION' });
    expect(prisma.goalPlan.findFirst).toHaveBeenCalledWith({ where: { userId: 'owner', packVersionId: 'v5' }, select: { id: true } });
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
    vi.mocked(getGoalPackVersionLifecycle).mockResolvedValue(null);

    expect(await service.getCurrent('learner-1')).toMatchObject({ status: 'PACK_RETIRED', availability: 'MISSING', packVersionId: 'pack-v1', packLifecycle: null, resumeAllowed: false, nextAction: { action: 'RESELECT_PACK', reasonCode: 'PACK_MISSING' } });
    expect(knowledgeState.getCurrent).not.toHaveBeenCalled();
  });

  it('projects withdrawn lifecycle reason and replacement without allowing resume', async () => {
    prisma.goalPlan.findFirst.mockResolvedValue({ id: 'plan-withdrawn', goalId: 'FOUNDATION', packVersionId: 'v5' });
    vi.mocked(getGoalLearningPackVersionSnapshot).mockResolvedValue(null);
    vi.mocked(getGoalPackVersionLifecycle).mockResolvedValue({
      id: 'v5', packKey: 'GOAL_PUBLIC_WEB_API_FOUNDATION', title: 'Web/API Foundation', version: 5,
      status: 'WITHDRAWN', contentAvailable: false, reason: 'Superseded after a correction.',
      replacement: { id: 'v6', version: 6, title: 'Web/API Foundation', packKey: 'GOAL_PUBLIC_WEB_API_FOUNDATION', status: 'WITHDRAWN', contentAvailable: false },
    });

    const result = await service.getCurrent('learner-1');

    expect(result).toMatchObject({
      status: 'PACK_RETIRED', availability: 'WITHDRAWN', goalPlanId: 'plan-withdrawn', packVersionId: 'v5', resumeAllowed: false,
      packLifecycle: { status: 'WITHDRAWN', reason: 'Superseded after a correction.', replacement: { id: 'v6', version: 6, status: 'WITHDRAWN', contentAvailable: false } },
      nextAction: { action: 'RESELECT_PACK', reasonCode: 'PACK_WITHDRAWN' },
    });
    expect(knowledgeState.getCurrent).not.toHaveBeenCalled();
    expect(prisma.foundationPracticeAttempt.findMany).not.toHaveBeenCalled();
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

  it('places beginners into public foundation content and experienced learners into a diagnostic without granting mastery', async () => {
    const pack = {
      id: 'pack-public', packKey: 'public-foundation', title: 'Public foundation', description: null, goalId: 'FOUNDATION', version: 1, status: 'PUBLISHED', publishedAt: '2026-09-07T00:00:00Z', targetClaims: ['claim-1'], prerequisites: [], sourceReferences: [],
      requirements: [{ claimKey: 'claim-1', description: 'HTTP response states', conceptKeys: ['http.response'], skillKeys: ['web.http'], unitKeys: ['unit-http'], criteria: [{ key: 'objective', source: 'OBJECTIVE' }] }],
      units: [{ id: 'public-unit-1', key: 'unit-http', title: 'Read HTTP responses', order: 1, conceptKey: 'http.response', prerequisiteKeys: [], estimatedMinutes: 100, courseId: null, courseVersionId: null, freshnessAt: '2026-09-01T00:00:00Z', courseVersion: { status: 'PUBLISHED' } }],
    };
    vi.mocked(getGoalLearningPackVersionSnapshot).mockResolvedValue(pack);
    prisma.enrollment.findMany.mockResolvedValue([]);
    prisma.assessmentVersion.findFirst.mockResolvedValue({ id: 'check-http', contentUnitKey: 'unit-http' });
    knowledgeState.getCurrent.mockResolvedValue({ status: 'READY', revision: 'empty-state', projections: [] });

    prisma.goalPlan.findFirst.mockResolvedValue({
      id: 'plan-beginner', goalId: 'FOUNDATION', timeframe: 'ONE_MONTH', experience: 'BEGINNER', topicKey: 'unit-http', weeklyBudgetMinutes: 15, packVersionId: 'pack-public',
    });
    const beginner = await service.getCurrent('learner-beginner');

    expect(beginner.path.units[0]).toMatchObject({ status: 'KEEP', entitled: true });
    expect(beginner.nextAction).toMatchObject({ action: 'LEARN_UNIT', targetId: 'public-unit-1', reasonCode: 'BEGINNER_STARTS_WITH_FOUNDATION' });
    expect(beginner.placement).toMatchObject({
      focus: { status: 'SUPPORTED', matchedUnitKey: 'unit-http' },
      entryMode: 'FOUNDATION_FIRST',
      schedule: { remainingUnitMinutes: 100, weeklyBudgetMinutes: 15, estimatedWeeksAtBudget: 7, timeframeWeeks: 4, requiredWeeklyBudgetMinutes: 25, meetsTimeframe: false },
    });

    prisma.goalPlan.findFirst.mockResolvedValue({
      id: 'plan-experienced', goalId: 'FOUNDATION', timeframe: 'ONE_MONTH', experience: 'WORKING_DEVELOPER', topicKey: 'unit-http', weeklyBudgetMinutes: 60, packVersionId: 'pack-public',
    });
    const experienced = await service.getCurrent('learner-experienced');

    expect(experienced.path.units[0]).toMatchObject({ status: 'KEEP', entitled: true });
    expect(experienced.nextAction).toMatchObject({ action: 'TAKE_KNOWLEDGE_CHECK', targetId: 'check-http' });
    expect(experienced.placement).toMatchObject({
      entryMode: 'EVIDENCE_FIRST',
      schedule: { weeklyBudgetMinutes: 60, estimatedWeeksAtBudget: 2, meetsTimeframe: true },
    });
    expect(experienced.path.units[0].status).not.toBe('SKIP');
  });

  it('keeps a beginner on the first public Unit when pack has practice but no diagnostic producer', async () => {
    prisma.goalPlan.findFirst.mockResolvedValue({ id: 'plan-beginner', goalId: 'FOUNDATION', timeframe: 'FLEXIBLE', experience: 'BEGINNER', weeklyBudgetMinutes: 30, packVersionId: 'pack-public' });
    prisma.enrollment.findMany.mockResolvedValue([]);
    prisma.assessmentVersion.findFirst.mockResolvedValue(null);
    prisma.practicalTask = { findFirst: vi.fn().mockResolvedValue({ id: 'practice-http', estimatedMinutes: 20 }) };
    knowledgeState.getCurrent.mockResolvedValue({ status: 'READY', revision: 'empty-state', projections: [] });
    vi.mocked(getGoalLearningPackVersionSnapshot).mockResolvedValue({
      id: 'pack-public', packKey: 'public-foundation', title: 'Public foundation', description: null, goalId: 'FOUNDATION', version: 1, status: 'PUBLISHED', publishedAt: '2026-09-07T00:00:00Z', targetClaims: ['claim-1'], prerequisites: [], sourceReferences: [],
      requirements: [{ claimKey: 'claim-1', description: 'HTTP response states', conceptKeys: ['http.response'], skillKeys: ['web.http'], unitKeys: ['unit-http'], criteria: [{ key: 'practical', source: 'PRACTICAL' }] }],
      units: [{ id: 'public-unit-1', key: 'unit-http', title: 'Read HTTP responses', order: 1, conceptKey: 'http.response', prerequisiteKeys: [], estimatedMinutes: 25, courseId: null, courseVersionId: null, freshnessAt: '2026-09-01T00:00:00Z', courseVersion: { status: 'PUBLISHED' } }],
    });

    const result = await service.getCurrent('learner-beginner');

    expect(result.nextAction).toMatchObject({ action: 'LEARN_UNIT', targetId: 'public-unit-1', reasonCode: 'BEGINNER_STARTS_WITH_FOUNDATION' });
    expect(result.path.units[0]).toMatchObject({ status: 'KEEP', entitled: true });
  });

  it('reports a custom topic outside the pinned pack using exact keys, without changing evidence-based path decisions', async () => {
    prisma.goalPlan.findFirst.mockResolvedValue({
      id: 'plan-kubernetes', goalId: 'FOUNDATION', timeframe: 'FLEXIBLE', experience: 'SOME_EXPERIENCE', topicKey: 'Kubernetes', weeklyBudgetMinutes: 120, packVersionId: 'pack-public',
    });
    prisma.enrollment.findMany.mockResolvedValue([]);
    prisma.assessmentVersion.findFirst.mockResolvedValue({ id: 'check-http', contentUnitKey: 'unit-http' });
    knowledgeState.getCurrent.mockResolvedValue({ status: 'READY', revision: 'empty-state', projections: [] });
    vi.mocked(getGoalLearningPackVersionSnapshot).mockResolvedValue({
      id: 'pack-public', packKey: 'public-foundation', title: 'Public foundation', description: null, goalId: 'FOUNDATION', version: 1, status: 'PUBLISHED', publishedAt: '2026-09-07T00:00:00Z', targetClaims: ['claim-1'], prerequisites: [], sourceReferences: [],
      requirements: [{ claimKey: 'claim-1', description: 'HTTP response states', conceptKeys: ['http.response'], skillKeys: ['web.http'], unitKeys: ['unit-http'], criteria: [{ key: 'objective', source: 'OBJECTIVE' }] }],
      units: [{ id: 'public-unit-1', key: 'unit-http', title: 'Read HTTP responses', order: 1, conceptKey: 'http.response', prerequisiteKeys: [], estimatedMinutes: 20, courseId: null, courseVersionId: null, freshnessAt: '2026-09-01T00:00:00Z', courseVersion: { status: 'PUBLISHED' } }],
    });

    const result = await service.getCurrent('learner-kubernetes');

    expect(result.placement.focus).toMatchObject({ status: 'OUTSIDE_COVERAGE', requestedKey: 'Kubernetes', supportedUnitKeys: [] });
    expect(result.nextAction).toMatchObject({ action: 'BLOCKED', targetId: null, reasonCode: 'OUTSIDE_COVERAGE' });
    expect(result.path.units).toEqual([]);
  });

  it('moves to the pinned practical after objective evidence is satisfied', async () => {
    prisma.goalPlan.findFirst.mockResolvedValue({ id: 'plan-partial-claim', goalId: 'FOUNDATION', packVersionId: 'pack-v1', requirementVersion: 'pack-v1:1', requirementHash: 'hash-1' });
    prisma.enrollment.findMany.mockResolvedValue([{ courseId: 'course-1', courseVersionId: 'course-version-1' }]);
    prisma.assessmentVersion.findFirst.mockResolvedValue({ id: 'check-already-passed', contentUnitKey: 'retry-unit' });
    prisma.practicalTask = { findFirst: vi.fn().mockResolvedValue({ id: 'pinned-practical', estimatedMinutes: 25 }) };
    prisma.objectiveAssessmentEvidence.findFirst.mockResolvedValue({
      definitionVersion: 'check-v1', isPassed: true, percentage: 100,
      provenance: { itemResults: [{ itemKey: 'objective-item', isCorrect: true, pointsEarned: 1, maxPoints: 1 }] },
    });
    knowledgeState.getCurrent.mockResolvedValue({ status: 'READY', revision: 'state-rev-partial', projections: [{
      claimKey: 'retry', state: 'INSUFFICIENT', missingCriteria: ['practical'],
    }] });
    vi.mocked(getGoalLearningPackVersionSnapshot).mockResolvedValue({
      id: 'pack-v1', packKey: 'backend-retry', title: 'Retry', description: null, goalId: 'FOUNDATION', version: 1, status: 'PUBLISHED', publishedAt: '2026-09-07T00:00:00Z', targetClaims: ['retry'], prerequisites: [], sourceReferences: [],
      requirements: [{ claimKey: 'retry', description: 'Retry', conceptKeys: ['retry'], skillKeys: ['backend.retry'], unitKeys: ['retry-unit'], criteria: [
        { key: 'objective', source: 'OBJECTIVE', producerVersionId: 'check-already-passed' },
        { key: 'practical', source: 'PRACTICAL', producerVersionId: 'pinned-practical' },
      ] }],
      units: [{ id: 'unit-1', key: 'retry-unit', title: 'Retry decision model', order: 1, conceptKey: 'retry', prerequisiteKeys: [], estimatedMinutes: 20, courseId: 'course-1', courseVersionId: 'course-version-1', freshnessAt: '2026-09-01T00:00:00Z', courseVersion: { status: 'PUBLISHED' } }],
    });

    const result = await service.getCurrent('learner-1');

    expect(prisma.objectiveAssessmentEvidence.findFirst).toHaveBeenCalledWith(expect.objectContaining({
      where: { userId: 'learner-1', assessmentVersionId: 'check-already-passed', purpose: 'KNOWLEDGE_CHECK', status: 'ACTIVE' },
    }));
    expect(prisma.practicalTask.findFirst).toHaveBeenCalledWith(expect.objectContaining({
      where: expect.objectContaining({ id: 'pinned-practical' }),
    }));
    expect(result.nextAction).toMatchObject({ action: 'START_PRACTICE', targetType: 'PRACTICAL_TASK', targetId: 'pinned-practical' });
  });

  it('keeps the pinned knowledge check available after a failed objective attempt', async () => {
    prisma.goalPlan.findFirst.mockResolvedValue({ id: 'plan-failed-objective', goalId: 'FOUNDATION', packVersionId: 'pack-v1', requirementVersion: 'pack-v1:1', requirementHash: 'hash-1' });
    prisma.enrollment.findMany.mockResolvedValue([{ courseId: 'course-1', courseVersionId: 'course-version-1' }]);
    prisma.assessmentVersion.findFirst.mockResolvedValue({ id: 'check-v1', contentUnitKey: 'retry-unit' });
    prisma.objectiveAssessmentEvidence.findFirst.mockResolvedValue({
      definitionVersion: 'check-v1', isPassed: false, percentage: 40,
      provenance: { itemResults: [{ itemKey: 'objective-item', isCorrect: false, pointsEarned: 0, maxPoints: 1 }] },
    });
    knowledgeState.getCurrent.mockResolvedValue({ status: 'READY', revision: 'state-rev-failed', projections: [{
      claimKey: 'retry', state: 'INSUFFICIENT', missingCriteria: ['practical'],
    }] });
    vi.mocked(getGoalLearningPackVersionSnapshot).mockResolvedValue({
      id: 'pack-v1', packKey: 'backend-retry', title: 'Retry', description: null, goalId: 'FOUNDATION', version: 1, status: 'PUBLISHED', publishedAt: '2026-09-07T00:00:00Z', targetClaims: ['retry'], prerequisites: [], sourceReferences: [],
      requirements: [{ claimKey: 'retry', description: 'Retry', conceptKeys: ['retry'], skillKeys: ['backend.retry'], unitKeys: ['retry-unit'], criteria: [
        { key: 'objective', source: 'OBJECTIVE', producerVersionId: 'check-v1', itemKeys: ['objective-item'], minScore: 70 },
        { key: 'practical', source: 'PRACTICAL', producerVersionId: 'pinned-practical' },
      ] }],
      units: [{ id: 'unit-1', key: 'retry-unit', title: 'Retry decision model', order: 1, conceptKey: 'retry', prerequisiteKeys: [], estimatedMinutes: 20, courseId: 'course-1', courseVersionId: 'course-version-1', freshnessAt: '2026-09-01T00:00:00Z', courseVersion: { status: 'PUBLISHED' } }],
    });

    const result = await service.getCurrent('learner-1');

    expect(result.nextAction).toMatchObject({ action: 'TAKE_KNOWLEDGE_CHECK', targetType: 'KNOWLEDGE_CHECK', targetId: 'check-v1' });
  });

  it('resolves only the objective and practical producers pinned to the active goal', async () => {
    prisma.goalPlan.findFirst.mockResolvedValue({ id: 'plan-exact-producers', goalId: 'FOUNDATION', packVersionId: 'pack-v2', requirementVersion: 'pack-v2:2', requirementHash: 'hash-2' });
    prisma.enrollment.findMany.mockResolvedValue([{ courseId: 'course-1', courseVersionId: 'course-version-2' }]);
    prisma.assessmentVersion.findFirst.mockResolvedValue({ id: 'objective-v2', contentUnitKey: 'retry-unit' });
    prisma.practicalTask = { findFirst: vi.fn().mockResolvedValue({ id: 'practical-v2', estimatedMinutes: 25 }) };
    knowledgeState.getCurrent.mockResolvedValue({ status: 'READY', revision: 'state-rev-2', projections: [] });
    vi.mocked(getGoalLearningPackVersionSnapshot).mockResolvedValue({
      id: 'pack-v2', packKey: 'backend-retry', title: 'Retry', description: null, goalId: 'FOUNDATION', version: 2, status: 'PUBLISHED', publishedAt: '2026-09-27T00:00:00Z', targetClaims: ['retry'], prerequisites: [], sourceReferences: [],
      requirements: [{ claimKey: 'retry', description: 'Retry', conceptKeys: ['retry'], skillKeys: ['backend.retry'], unitKeys: ['retry-unit'], criteria: [
        { key: 'objective', source: 'OBJECTIVE', producerVersionId: 'objective-v2' },
        { key: 'practical', source: 'PRACTICAL', producerVersionId: 'practical-v2' },
      ] }],
      units: [{ id: 'unit-2', key: 'retry-unit', title: 'Retry decision model', order: 1, conceptKey: 'retry', prerequisiteKeys: [], estimatedMinutes: 20, courseId: 'course-1', courseVersionId: 'course-version-2', freshnessAt: '2026-09-27T00:00:00Z', courseVersion: { status: 'PUBLISHED' } }],
    });

    const result = await service.getCurrent('learner-1');

    expect(prisma.assessmentVersion.findFirst).toHaveBeenCalledWith({
      where: { status: 'PUBLISHED', purpose: 'KNOWLEDGE_CHECK', id: 'objective-v2' },
      orderBy: { updatedAt: 'desc' },
      select: { id: true, contentUnitKey: true },
    });
    expect(prisma.practicalTask.findFirst).toHaveBeenCalledWith(expect.objectContaining({
      where: expect.objectContaining({ goalId: 'FOUNDATION', status: 'PUBLISHED', id: 'practical-v2' }),
    }));
    expect(result.nextAction).toMatchObject({ action: 'TAKE_KNOWLEDGE_CHECK', targetId: 'objective-v2' });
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
