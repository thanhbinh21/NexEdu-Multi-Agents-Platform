import { beforeEach, describe, expect, it, vi } from 'vitest';

const getCourseById = vi.fn();
const getCourseVersionById = vi.fn();
vi.mock('../../src/infrastructure/clients/course-client.js', () => ({
  getCourseById,
  getCourseVersionById,
}));
vi.mock('@lms/logger', () => ({ logger: { info: vi.fn(), warn: vi.fn(), error: vi.fn() } }));

const { AssessmentAttemptService } = await import('../../src/modules/assessment/assessment-attempt.service.js');

describe('AssessmentAttemptService', () => {
  let prisma: any;
  let grader: any;
  let completion: any;
  let service: InstanceType<typeof AssessmentAttemptService>;

  beforeEach(() => {
    getCourseById.mockReset();
    getCourseVersionById.mockClear();
    prisma = {
      enrollment: { findUnique: vi.fn() },
      assessment: { findUnique: vi.fn(), findMany: vi.fn() },
      assessmentVersion: { findUnique: vi.fn(), findMany: vi.fn(), findFirst: vi.fn(), updateMany: vi.fn() },
      assessmentItemVersion: { deleteMany: vi.fn(), createMany: vi.fn() },
      retrievalDefinition: { findUnique: vi.fn() },
      assessmentAttempt: {
        count: vi.fn().mockResolvedValue(0),
        findFirst: vi.fn().mockResolvedValue(null),
        findUnique: vi.fn(),
        updateMany: vi.fn(),
        create: vi.fn(),
      },
    };
    prisma.$transaction = vi.fn(async (callback: (tx: any) => unknown) => callback(prisma));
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

  it('loads editable assessment drafts only for the Course owner', async () => {
    getCourseById.mockResolvedValue({ id: 'course-1', instructorId: 'creator-1' });
    prisma.assessment.findMany.mockResolvedValue([{ id: 'assessment-1', courseId: 'course-1', versions: [{
      id: 'draft-version-1', status: 'DRAFT', updatedAt: new Date('2026-09-27T00:00:00.000Z'),
      items: [{ itemKey: 'Q1', correctKey: 'A' }],
    }] }]);

    const result = await service.listAssessmentDrafts('creator-1', 'CREATOR', 'course-1');

    expect(result).toHaveLength(1);
    expect(result[0].versions[0].items[0].correctKey).toBe('A');
    expect(prisma.assessment.findMany).toHaveBeenCalledWith(expect.objectContaining({
      where: { courseId: 'course-1', versions: { some: { status: 'DRAFT' } } },
      include: { versions: expect.objectContaining({ take: 1 }) },
    }));

    await expect(service.listAssessmentDrafts('other-creator', 'CREATOR', 'course-1')).rejects.toMatchObject({ status: 403 });
  });

  it('updates a draft with compare-and-set before replacing answer items', async () => {
    const expectedUpdatedAt = '2026-09-27T00:00:00.000Z';
    getCourseById.mockResolvedValue({ id: 'course-1', instructorId: 'creator-1' });
    prisma.assessment.findUnique.mockResolvedValue({ id: 'assessment-1', courseId: 'course-1' });
    prisma.assessmentVersion.findFirst.mockResolvedValue({ id: 'draft-version-1', status: 'DRAFT' });
    prisma.assessmentVersion.updateMany.mockResolvedValue({ count: 1 });
    prisma.assessmentVersion.findUnique.mockResolvedValue({
      id: 'draft-version-1', status: 'DRAFT', title: 'Updated title', updatedAt: new Date('2026-09-27T00:01:00.000Z'),
      items: [{ itemKey: 'Q1', correctKey: 'B' }],
    });

    const result = await service.updateAssessmentDraft('creator-1', 'CREATOR', 'assessment-1', {
      expectedUpdatedAt,
      title: 'Updated title',
      description: 'Updated explanation',
      passScore: 80,
      attemptLimit: 3,
      retryDelaySec: 0,
      feedbackPolicy: 'ON_SUBMIT',
      purpose: 'COURSE_COMPLETION',
      conceptKeys: [],
      skillKeys: [],
      definitionVersion: 'v1',
      sourceReferences: [],
      items: [{ itemKey: 'Q1', prompt: 'What changed?', choices: [{ key: 'A', text: 'No change' }, { key: 'B', text: 'Updated' }], correctKey: 'B', points: 1 }],
    });

    expect(result.items[0].correctKey).toBe('B');
    expect(prisma.assessmentVersion.updateMany).toHaveBeenCalledWith(expect.objectContaining({
      where: { id: 'draft-version-1', status: 'DRAFT', updatedAt: new Date(expectedUpdatedAt) },
    }));
    expect(prisma.assessmentItemVersion.deleteMany).toHaveBeenCalledWith({ where: { assessmentVersionId: 'draft-version-1' } });
    expect(prisma.assessmentItemVersion.createMany).toHaveBeenCalledWith(expect.objectContaining({
      data: [expect.objectContaining({ assessmentVersionId: 'draft-version-1', itemKey: 'Q1', correctKey: 'B', order: 0 })],
    }));
  });

  it('rejects a stale assessment draft without replacing its items', async () => {
    getCourseById.mockResolvedValue({ id: 'course-1', instructorId: 'creator-1' });
    prisma.assessment.findUnique.mockResolvedValue({ id: 'assessment-1', courseId: 'course-1' });
    prisma.assessmentVersion.findFirst.mockResolvedValue({ id: 'draft-version-1', status: 'DRAFT' });
    prisma.assessmentVersion.updateMany.mockResolvedValue({ count: 0 });

    await expect(service.updateAssessmentDraft('creator-1', 'CREATOR', 'assessment-1', {
      expectedUpdatedAt: '2026-09-27T00:00:00.000Z',
      title: 'Stale title', description: '', passScore: 80, attemptLimit: 3, retryDelaySec: 0,
      feedbackPolicy: 'ON_SUBMIT', purpose: 'COURSE_COMPLETION', conceptKeys: [], skillKeys: [],
      definitionVersion: 'v1', sourceReferences: [],
      items: [{ itemKey: 'Q1', prompt: 'Q?', choices: [{ key: 'A', text: 'A' }, { key: 'B', text: 'B' }], correctKey: 'A', points: 1 }],
    })).rejects.toMatchObject({ status: 409 });
    expect(prisma.assessmentItemVersion.deleteMany).not.toHaveBeenCalled();
  });

  it('keeps an invalid assessment draft after publish readiness fails', async () => {
    getCourseById.mockResolvedValue({ id: 'course-1', instructorId: 'creator-1' });
    prisma.assessment.findUnique.mockResolvedValue({
      id: 'assessment-1', courseId: 'course-1',
      versions: [{ id: 'draft-version-1', status: 'DRAFT', purpose: 'COURSE_COMPLETION', updatedAt: new Date('2026-09-27T00:00:00.000Z'), items: [] }],
    });

    await expect(service.publishAssessment('creator-1', 'CREATOR', 'assessment-1', '2026-09-27T00:00:00.000Z')).rejects.toMatchObject({ status: 409 });

    expect(prisma.assessmentVersion.updateMany).not.toHaveBeenCalled();
  });

  it('rejects assessment publication when the reviewed draft revision is omitted', async () => {
    getCourseById.mockResolvedValue({ id: 'course-1', instructorId: 'creator-1' });
    prisma.assessment.findUnique.mockResolvedValue({
      id: 'assessment-1', courseId: 'course-1',
      versions: [{
        id: 'draft-version-1', status: 'DRAFT', purpose: 'COURSE_COMPLETION',
        updatedAt: new Date('2026-09-27T00:02:00.000Z'),
        items: [{ itemKey: 'Q1', correctKey: 'A' }],
      }],
    });

    await expect(service.publishAssessment('creator-1', 'CREATOR', 'assessment-1', undefined as unknown as string))
      .rejects.toMatchObject({ status: 400 });

    expect(prisma.assessmentVersion.updateMany).not.toHaveBeenCalled();
  });

  it('does not publish a newer assessment draft revision than the author reviewed', async () => {
    getCourseById.mockResolvedValue({ id: 'course-1', instructorId: 'creator-1' });
    prisma.assessment.findUnique.mockResolvedValue({
      id: 'assessment-1', courseId: 'course-1',
      versions: [{
        id: 'draft-version-1', status: 'DRAFT', purpose: 'COURSE_COMPLETION',
        updatedAt: new Date('2026-09-27T00:02:00.000Z'),
        items: [{ itemKey: 'Q1', correctKey: 'B' }],
      }],
    });
    prisma.assessmentVersion.updateMany.mockResolvedValue({ count: 1 });

    await expect(service.publishAssessment('creator-1', 'CREATOR', 'assessment-1', '2026-09-27T00:01:00.000Z'))
      .rejects.toMatchObject({ status: 409 });

    expect(prisma.assessmentVersion.updateMany).not.toHaveBeenCalled();
  });

  it('rejects a stale publish command after another tab has already published its newer revision', async () => {
    getCourseById.mockResolvedValue({ id: 'course-1', instructorId: 'creator-1' });
    prisma.assessment.findUnique.mockResolvedValue({
      id: 'assessment-1', courseId: 'course-1',
      versions: [{
        id: 'published-version-1', status: 'PUBLISHED', purpose: 'COURSE_COMPLETION',
        updatedAt: new Date('2026-09-27T00:02:00.000Z'), items: [{ itemKey: 'Q1', correctKey: 'B' }],
      }],
    });

    await expect(service.publishAssessment('creator-1', 'CREATOR', 'assessment-1', '2026-09-27T00:01:00.000Z'))
      .rejects.toMatchObject({ status: 409 });
    expect(prisma.assessmentVersion.updateMany).not.toHaveBeenCalled();
  });

  it('does not acknowledge a newer publish when its compare-and-set loses to another tab', async () => {
    getCourseById.mockResolvedValue({ id: 'course-1', instructorId: 'creator-1' });
    prisma.assessment.findUnique.mockResolvedValue({
      id: 'assessment-1', courseId: 'course-1',
      versions: [{
        id: 'draft-version-1', status: 'DRAFT', purpose: 'COURSE_COMPLETION',
        updatedAt: new Date('2026-09-27T00:01:00.000Z'), items: [{ itemKey: 'Q1', correctKey: 'A' }],
      }],
    });
    prisma.assessmentVersion.updateMany.mockResolvedValue({ count: 0 });
    prisma.assessmentVersion.findUnique.mockResolvedValue({
      id: 'draft-version-1', status: 'PUBLISHED',
      updatedAt: new Date('2026-09-27T00:02:00.000Z'), items: [{ itemKey: 'Q1', correctKey: 'B' }],
    });

    await expect(service.publishAssessment('creator-1', 'CREATOR', 'assessment-1', '2026-09-27T00:01:00.000Z'))
      .rejects.toMatchObject({ status: 409 });
  });

  it('returns the published assessment version on a repeated publish request', async () => {
    const publishedVersion = {
      id: 'published-version-1', status: 'PUBLISHED', purpose: 'COURSE_COMPLETION',
      updatedAt: new Date('2026-09-27T00:01:00.000Z'),
      items: [{ itemKey: 'Q1', correctKey: 'A' }],
    };
    getCourseById.mockResolvedValue({ id: 'course-1', instructorId: 'creator-1' });
    prisma.assessment.findUnique.mockResolvedValue({
      id: 'assessment-1', courseId: 'course-1', versions: [publishedVersion],
    });

    const result = await service.publishAssessment('creator-1', 'CREATOR', 'assessment-1', '2026-09-27T00:01:00.000Z');

    expect(result).toBe(publishedVersion);
    expect(prisma.assessmentVersion.updateMany).not.toHaveBeenCalled();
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
