import { beforeEach, describe, expect, it, vi } from 'vitest';

const getCourseById = vi.fn();
const getCourseVersionById = vi.fn();
vi.mock('../../src/lib/course-client.js', () => ({
  getCourseById,
  getCourseVersionById,
}));
vi.mock('@lms/logger', () => ({ logger: { info: vi.fn(), warn: vi.fn(), error: vi.fn() } }));

const { AssessmentAttemptService } = await import('../../src/assessment/assessment-attempt.service.js');

describe('AssessmentAttemptService', () => {
  let prisma: any;
  let grader: any;
  let completion: any;
  let service: InstanceType<typeof AssessmentAttemptService>;

  beforeEach(() => {
    getCourseVersionById.mockClear();
    prisma = {
      enrollment: { findUnique: vi.fn() },
      assessmentVersion: { findUnique: vi.fn(), findMany: vi.fn() },
      retrievalDefinition: { findUnique: vi.fn() },
      assessmentAttempt: {
        count: vi.fn().mockResolvedValue(0),
        findFirst: vi.fn().mockResolvedValue(null),
        findUnique: vi.fn(),
        updateMany: vi.fn(),
        create: vi.fn(),
      },
    };
    grader = { gradeAttempt: vi.fn() };
    completion = { reconcileEnrollment: vi.fn() };
    service = new AssessmentAttemptService(prisma, grader, completion);
  });

  it('pins an attempt to the enrollment course version and hides answer keys', async () => {
    prisma.assessmentVersion.findUnique.mockResolvedValue({
      id: 'assessment-version-1', status: 'PUBLISHED', attemptLimit: 3,
      retryDelaySec: 0, timeLimitSec: 600,
      assessment: { courseId: 'course-1' },
      items: [{ itemKey: 'Q1', prompt: '2 + 2?', choices: [{ key: 'A', text: '4' }], correctKey: 'A', rationale: 'Math', points: 1, order: 0 }],
    });
    prisma.enrollment.findUnique.mockResolvedValue({ id: 'enrollment-1', userId: 'user-1', courseId: 'course-1', courseVersionId: 'course-version-1' });
    getCourseVersionById.mockResolvedValue({ id: 'course-version-1', courseId: 'course-1', completionPolicy: { requiredAssessmentKeys: ['assessment-version-1'] } });
    prisma.assessmentAttempt.create.mockImplementation(async ({ data }: any) => ({ id: 'attempt-1', status: 'IN_PROGRESS', ...data }));

    const result = await service.startAttempt('user-1', 'assessment-version-1');

    expect(result.attempt.assessmentVersionId).toBe('assessment-version-1');
    expect(result.items[0]).not.toHaveProperty('correctKey');
    expect(result.items[0]).not.toHaveProperty('rationale');
  });

  it('rejects an assessment that is not bound to the pinned course version', async () => {
    prisma.assessmentVersion.findUnique.mockResolvedValue({
      id: 'assessment-version-1', status: 'PUBLISHED', attemptLimit: 3,
      retryDelaySec: 0, timeLimitSec: null, assessment: { courseId: 'course-1' }, items: [],
    });
    prisma.enrollment.findUnique.mockResolvedValue({ id: 'enrollment-1', userId: 'user-1', courseId: 'course-1', courseVersionId: 'course-version-1' });
    getCourseVersionById.mockResolvedValue({ id: 'course-version-1', courseId: 'course-1', completionPolicy: { requiredAssessmentKeys: [] } });

    await expect(service.startAttempt('user-1', 'assessment-version-1')).rejects.toMatchObject({ status: 409 });
  });

  it('restores an in-progress attempt even when it already consumes the attempt limit', async () => {
    const item = { itemKey: 'Q1', prompt: '2 + 2?', choices: [{ key: 'A', text: '4' }], correctKey: 'A', rationale: 'Math', points: 1, order: 0 };
    prisma.assessmentVersion.findUnique.mockResolvedValue({
      id: 'assessment-version-1', status: 'PUBLISHED', attemptLimit: 1,
      retryDelaySec: 0, timeLimitSec: 600, assessment: { courseId: 'course-1' }, items: [item],
    });
    prisma.enrollment.findUnique.mockResolvedValue({ id: 'enrollment-1', userId: 'user-1', courseId: 'course-1', courseVersionId: 'course-version-1' });
    getCourseVersionById.mockResolvedValue({ id: 'course-version-1', courseId: 'course-1', completionPolicy: { requiredAssessmentKeys: ['assessment-version-1'] } });
    prisma.assessmentAttempt.count.mockResolvedValue(1);
    prisma.assessmentAttempt.findFirst.mockResolvedValue({ id: 'attempt-1', status: 'IN_PROGRESS' });
    prisma.assessmentAttempt.findUnique.mockResolvedValue({
      id: 'attempt-1', assessmentVersionId: 'assessment-version-1', attemptNumber: 1, status: 'IN_PROGRESS',
      percentage: null, isPassed: null, startedAt: new Date(), submittedAt: null, expiresAt: null,
      enrollment: { userId: 'user-1' }, answers: [{ itemKey: 'Q1', selectedKey: 'A', revision: 1 }],
      assessmentVersion: { title: 'Final', feedbackPolicy: 'ON_SUBMIT', items: [item] }, gradingDecisions: [],
    });

    const result = await service.startAttempt('user-1', 'assessment-version-1');

    expect(result.attempt.id).toBe('attempt-1');
    expect(result.answers).toEqual([{ itemKey: 'Q1', selectedKey: 'A', revision: 1 }]);
    expect(result.items?.[0]).not.toHaveProperty('correctKey');
    expect(prisma.assessmentAttempt.create).not.toHaveBeenCalled();
  });

  it('starts a knowledge check from enrollment without requiring completion-policy binding', async () => {
    prisma.assessmentVersion.findUnique.mockResolvedValue({
      id: 'knowledge-version-1', status: 'PUBLISHED', purpose: 'KNOWLEDGE_CHECK',
      attemptLimit: 3, retryDelaySec: 0, timeLimitSec: null,
      assessment: { courseId: 'course-1' },
      contentUnitKey: 'retry-basics', conceptKeys: ['retry-semantics'], skillKeys: ['backend-reasoning'],
      definitionVersion: 'pack-v1', items: [{ itemKey: 'Q1', prompt: 'What is idempotency?', choices: [{ key: 'A', text: 'Same effect on retry' }], correctKey: 'A', rationale: 'Server rationale', points: 1, order: 0 }],
    });
    prisma.enrollment.findUnique.mockResolvedValue({ id: 'enrollment-1', userId: 'user-1', courseId: 'course-1', courseVersionId: null });
    prisma.assessmentAttempt.create.mockImplementation(async ({ data }: any) => ({ id: 'attempt-knowledge-1', ...data }));

    const result = await service.startAttempt('user-1', 'knowledge-version-1');

    expect(result.assessment.purpose).toBe('KNOWLEDGE_CHECK');
    expect(result.items[0]).not.toHaveProperty('correctKey');
    expect(getCourseVersionById).not.toHaveBeenCalled();
  });

  it('does not reconcile course completion when a knowledge check is submitted', async () => {
    const item = { itemKey: 'Q1', prompt: 'What is idempotency?', choices: [{ key: 'A', text: 'Same effect on retry' }], correctKey: 'A', rationale: 'Server rationale', points: 1, order: 0 };
    const initial = {
      id: 'attempt-knowledge-1', enrollmentId: 'enrollment-1', assessmentVersionId: 'knowledge-version-1', attemptNumber: 1,
      status: 'IN_PROGRESS', submittedAt: null, expiresAt: null,
      enrollment: { userId: 'user-1', courseId: 'course-1', revokedAt: null },
      assessmentVersion: { id: 'knowledge-version-1', assessmentId: 'assessment-1', versionNumber: 1, purpose: 'KNOWLEDGE_CHECK', title: 'Retry check', description: null, feedbackPolicy: 'ON_SUBMIT', contentUnitKey: 'retry-basics', conceptKeys: ['retry-semantics'], skillKeys: [], definitionVersion: 'pack-v1', items: [item] },
      answers: [{ itemKey: 'Q1', selectedKey: 'A' }], gradingDecisions: [],
    };
    const graded = { ...initial, status: 'GRADED', percentage: 100, isPassed: true, submittedAt: new Date(), gradingDecisions: [{ itemResults: [{ itemKey: 'Q1', selectedKey: 'A', isCorrect: true, pointsEarned: 1, rationale: 'Server rationale' }] }] };
    prisma.assessmentAttempt.findUnique.mockResolvedValueOnce(initial).mockResolvedValueOnce(graded);
    prisma.assessmentAttempt.updateMany.mockResolvedValue({ count: 1 });
    grader.gradeAttempt.mockResolvedValue({ id: 'decision-1', percentage: 100, isPassed: true });

    await service.submitAttempt('user-1', 'attempt-knowledge-1', 'trace-1');

    expect(grader.gradeAttempt).toHaveBeenCalledWith('attempt-knowledge-1', [{ itemKey: 'Q1', selectedKey: 'A' }]);
    expect(completion.reconcileEnrollment).not.toHaveBeenCalled();
  });

  it('rejects a concurrent submit after the compare-and-set loses the race', async () => {
    const item = { itemKey: 'Q1', prompt: 'What is idempotency?', choices: [{ key: 'A', text: 'Same effect on retry' }], correctKey: 'A', rationale: 'Server rationale', points: 1, order: 0 };
    prisma.assessmentAttempt.findUnique.mockResolvedValue({
      id: 'attempt-race-1', status: 'IN_PROGRESS', assessmentVersionId: 'knowledge-version-1',
      enrollment: { userId: 'user-1', courseId: 'course-1', revokedAt: null },
      assessmentVersion: { purpose: 'KNOWLEDGE_CHECK', items: [item], feedbackPolicy: 'ON_SUBMIT' },
      answers: [{ itemKey: 'Q1', selectedKey: 'A' }], gradingDecisions: [],
    });
    prisma.assessmentAttempt.updateMany.mockResolvedValue({ count: 0 });

    await expect(service.submitAttempt('user-1', 'attempt-race-1', 'trace-race')).rejects.toMatchObject({ status: 409 });
    expect(grader.gradeAttempt).not.toHaveBeenCalled();
  });

  it('does not expose item-level evidence before an AFTER_PASS feedback gate', async () => {
    prisma.assessmentAttempt.findUnique.mockResolvedValue({
      id: 'attempt-knowledge-2', status: 'GRADED', percentage: 40, isPassed: false,
      assessmentVersionId: 'knowledge-version-1',
      enrollment: { userId: 'user-1', revokedAt: null }, answers: [],
      assessmentVersion: { title: 'Retry check', feedbackPolicy: 'AFTER_PASS', purpose: 'KNOWLEDGE_CHECK', items: [], conceptKeys: [], skillKeys: [], definitionVersion: 'pack-v1' },
      gradingDecisions: [{ itemResults: [{ itemKey: 'Q1', isCorrect: false }] }],
      objectiveEvidence: [{ id: 'evidence-1', status: 'ACTIVE', gradingDecisionId: 'decision-1', assessmentVersionId: 'knowledge-version-1', purpose: 'KNOWLEDGE_CHECK', conceptKeys: [], skillKeys: [], definitionVersion: 'pack-v1', provenance: { itemResults: [{ itemKey: 'Q1', isCorrect: false }] }, createdAt: new Date() }],
    });

    const result = await service.getAttempt('user-1', 'attempt-knowledge-2');

    expect(result.review).toBeNull();
    expect(result.evidence.provenance).not.toHaveProperty('itemResults');
  });

  it('lists only published assessment references for the owning course', async () => {
    getCourseById.mockResolvedValue({ id: 'course-1', instructorId: 'creator-1' });
    prisma.assessmentVersion.findMany.mockResolvedValue([{ id: 'version-1', status: 'PUBLISHED', items: [{ itemKey: 'Q1' }] }]);

    const result = await service.listPublishedAssessmentReferences('creator-1', 'CREATOR', 'course-1');

    expect(result).toEqual([{ id: 'version-1', status: 'PUBLISHED', items: [{ itemKey: 'Q1' }] }]);
    expect(prisma.assessmentVersion.findMany).toHaveBeenCalledWith(expect.objectContaining({
      where: { status: 'PUBLISHED', assessment: { courseId: 'course-1' } },
    }));
  });

  it('resolves published objective/practical producers and blocks learner-bound retrieval references', async () => {
    prisma.assessmentVersion.findUnique.mockResolvedValue({
      id: 'assessment-version-1',
      status: 'PUBLISHED',
      purpose: 'KNOWLEDGE_CHECK',
      contentUnitKey: 'unit-a',
      assessment: { courseId: 'course-1' },
      items: [{ itemKey: 'UNIT_A_CHECK' }],
    });
    getCourseVersionById.mockResolvedValue({ id: 'course-version-1', courseId: 'course-1' });
    prisma.practicalTask = {
      findUnique: vi.fn().mockResolvedValue({
        id: 'practical-1', status: 'PUBLISHED', goalId: 'FOUNDATION',
        rubric: [{ key: 'UNIT_A_RUBRIC' }],
      }),
    };

    const result = await service.preflightGoalPackProducers({
      objective: [{ versionId: 'assessment-version-1', courseId: 'course-1', courseVersionId: 'course-version-1', unitKeys: ['unit-a'], itemKeys: ['UNIT_A_CHECK'] }],
      practical: [{ definitionId: 'practical-1', goalId: 'FOUNDATION', rubricKeys: ['UNIT_A_RUBRIC'] }],
      retrieval: [{ definitionId: 'retrieval-definition-1' }],
    });

    expect(result.status).toBe('BLOCKED');
    expect(result.resolved.objective).toEqual(['assessment-version-1']);
    expect(result.resolved.practical).toEqual(['practical-1']);
    expect(result.blockers[0]?.source).toBe('RETRIEVAL');
  });
});
