import { beforeEach, describe, expect, it, vi } from 'vitest';
vi.mock('../../src/lib/auth-client.js', () => ({
  checkCreatorMutationEligibility: vi.fn(async () => ({ allowed: true })),
  fetchCreatorEligibility: vi.fn(async () => ({ eligible: true, role: 'CREATOR', applicationStatus: 'approved', applicationId: 'application-1' })),
}));
vi.mock('../../src/lib/learning-client.js', () => ({
  fetchGoalPackProducerPreflight: vi.fn(async () => ({ available: true, status: 'READY', blockers: [], resolved: { objective: ['assessment-version-1'], practical: [], retrieval: [] } })),
}));
import { GoalPackController, hasPrerequisiteCycle, validateGoalPackOutcomeContract, validateGoalPackReadiness, validateStructuredRequirements } from '../../src/goal-pack/goal-pack.controller.js';
import { checkCreatorMutationEligibility, fetchCreatorEligibility } from '../../src/lib/auth-client.js';
import { fetchGoalPackProducerPreflight } from '../../src/lib/learning-client.js';

function response() {
  const result: any = { statusCode: 0, body: null };
  result.status = (code: number) => { result.statusCode = code; return result; };
  result.json = (body: unknown) => { result.body = body; return body; };
  return result;
}

describe('Creator draft mutation eligibility', () => {
  it('blocks legacy Goal Pack draft creation when Creator credentials are revoked before database access', async () => {
    vi.mocked(checkCreatorMutationEligibility).mockResolvedValueOnce({
      allowed: false,
      statusCode: 403,
      message: 'Creator account or credential is not eligible for mutation',
    });
    const prisma: any = { $transaction: vi.fn() };
    const res = response();
    const reference = { title: 'HTTP Semantics', uri: 'https://example.com/http', version: '2026', reviewedAt: '2026-09-27T00:00:00.000Z' };

    await new GoalPackController(prisma).createPack({
      body: {
        key: 'DRAFT_PACK', title: 'A Creator draft pack', goalId: 'FOUNDATION', targetClaims: ['claim-a'], requirements: [],
        prerequisites: [], sourceReferences: [reference], units: [{
          key: 'UNIT_A', title: 'A useful unit', order: 0, conceptKey: 'concept-a',
          summary: 'A sufficiently detailed summary of the unit content.',
          mentalModel: 'A sufficiently detailed mental model of the concept.',
          examples: ['A concrete example.'], counterexamples: ['A concrete counterexample.'],
          misconceptions: ['A common misconception.'], tradeoffs: ['A meaningful tradeoff.'],
          verificationCues: ['A way to verify understanding.'], prerequisiteKeys: [],
          assessmentBlueprint: { claims: [], rubric: [] }, sourceReferences: [reference],
          freshnessAt: '2026-09-27T00:00:00.000Z', estimatedMinutes: 10,
        }],
      },
      headers: { 'x-user-id': 'owner-1', 'x-user-role': 'CREATOR', 'x-trace-id': 'trace-revoked-create-pack' },
    } as any, res as any);

    expect(res.statusCode).toBe(403);
    expect(prisma.$transaction).not.toHaveBeenCalled();
    expect(checkCreatorMutationEligibility).toHaveBeenCalledWith('owner-1', 'CREATOR', 'trace-revoked-create-pack', { allowDraftPreparation: true });
  });
});

function publishableVersion(overrides: Record<string, unknown> = {}) {
  return {
    id: 'version-publishable', packId: 'pack-1', status: 'DRAFT', targetClaims: ['claim-a'],
    requirements: [{ claimKey: 'claim-a', courseOutcome: 'Outcome A', unitKeys: ['UNIT_A'], criteria: [{ key: 'criterion-a', source: 'OBJECTIVE', producerVersionId: 'assessment-version-1', itemKeys: ['Q1'] }] }],
    pack: { ownerId: 'owner-1' },
    units: [{
      key: 'UNIT_A', prerequisiteKeys: [], courseId: 'course-1', courseVersionId: 'course-version-1',
      course: { id: 'course-1', status: 'PUBLISHED' },
      courseVersion: { id: 'course-version-1', courseId: 'course-1', status: 'PUBLISHED', completionPolicy: { outcomeMappings: [{ outcome: 'Outcome A', lessonKeys: ['lesson:a'] }] } },
      lessonVersion: { stableLessonKey: 'lesson:a', sectionVersion: { courseVersionId: 'course-version-1' } },
      assessmentBlueprint: { claims: ['claim-a'], rubric: [{ criterion: 'x', evidence: 'y' }] },
      sourceReferences: [{ uri: 'https://example.com/source', version: '2026' }],
    }],
    ...overrides,
  };
}

describe('Goal pack prerequisite contract', () => {
  it('never opens a different published version when an exact public pack version is unavailable', async () => {
    const versionId = 'canonical-goal-sql-query-reasoning-v2';
    const findFirst = vi.fn().mockResolvedValue(null);
    const controller = new GoalPackController({ goalLearningPackVersion: { findFirst } } as any);
    const res = response();
    await controller.getPublicPack({ params: { key: 'PACK' }, query: { versionId }, headers: {} } as any, res);
    expect(res.statusCode).toBe(404);
    expect(findFirst.mock.calls.every(([args]) => args.where.id === versionId)).toBe(true);
  });

  it('rejects duplicate exact version selectors before reading a pack', async () => {
    const findFirst = vi.fn();
    const controller = new GoalPackController({ goalLearningPackVersion: { findFirst } } as any);
    const res = response();
    await controller.getPublicPack({ params: { key: 'PACK' }, query: { versionId: ['one', 'two'] }, headers: {} } as any, res);
    expect(res.statusCode).toBe(400);
    expect(findFirst).not.toHaveBeenCalled();
  });

  it('does not resolve a development-only pack through an exact public detail link', async () => {
    const findFirst = vi.fn();
    const controller = new GoalPackController({ goalLearningPackVersion: { findFirst } } as any);
    const res = response();

    await controller.getPublicPack({ params: { key: 'M3_LIFECYCLE_ACCEPTANCE' }, query: {}, headers: {} } as any, res);

    expect(res.statusCode).toBe(404);
    expect(findFirst).not.toHaveBeenCalled();
  });

  it('does not resolve a development-only unit through a public unit id', async () => {
    const findFirst = vi.fn().mockResolvedValue({
      id: 'm3-fixture-unit',
      courseId: null,
      key: 'HTTP_REQUEST_RETRY',
      packVersion: { status: 'PUBLISHED', pack: { key: 'M3_LIFECYCLE_ACCEPTANCE', title: 'M3 Lifecycle Acceptance Fixture' } },
    });
    const controller = new GoalPackController({ learningUnit: { findFirst } } as any);
    const res = response();

    await controller.getPublicLearningUnit({ params: { unitId: 'm3-fixture-unit' }, headers: {} } as any, res);

    expect(res.statusCode).toBe(404);
  });

  it('does not expose practice grading for a development-only unit by public id', async () => {
    const findFirst = vi.fn().mockResolvedValue({
      id: 'm3-fixture-unit',
      courseId: null,
      packVersionId: 'm3-fixture-version',
      practiceItems: [{ key: 'CHECK_1', type: 'MULTIPLE_CHOICE', expectedAnswer: 'A', successFeedback: 'Correct', explanation: 'A reason.' }],
      packVersion: { status: 'PUBLISHED', pack: { key: 'M3_LIFECYCLE_ACCEPTANCE' } },
    });
    const controller = new GoalPackController({ learningUnit: { findFirst } } as any);
    const res = response();

    await controller.gradePublicFoundationPractice({
      params: { unitId: 'm3-fixture-unit', itemKey: 'CHECK_1' },
      body: { itemKey: 'CHECK_1', answer: 'A' },
      headers: {},
    } as any, res);

    expect(res.statusCode).toBe(404);
  });

  it('keeps deterministic practice available on safe retired Foundation bookmarks', async () => {
    const item = { key: 'CHECK_1', type: 'MULTIPLE_CHOICE', expectedAnswer: 'A', successFeedback: 'Correct', explanation: 'Reason' };
    const findFirst = vi.fn(async ({ where }: any) => where.packVersion.status?.in?.includes('RETIRED') ? {
      id: 'unit-old', key: 'UNIT_OLD', packVersionId: 'version-old',
      practiceItems: [item], packVersion: { status: 'RETIRED' },
    } : null);
    const controller = new GoalPackController({ learningUnit: { findFirst } } as any);
    const res = response();
    await controller.gradePublicFoundationPractice({
      params: { unitId: 'unit-old', itemKey: 'CHECK_1' }, body: { itemKey: 'CHECK_1', answer: 'A' }, headers: {},
    } as any, res);
    expect(res.statusCode).toBe(200);
    expect(res.body.data).toMatchObject({ isCorrect: true, packVersionId: 'version-old' });
    expect(findFirst).toHaveBeenCalledWith(expect.objectContaining({ where: expect.objectContaining({
      courseId: null, packVersion: { status: { in: ['PUBLISHED', 'RETIRED'] }, pack: { isFoundation: true } },
    }) }));
  });

  it('accepts an ordered prerequisite graph', () => {
    expect(hasPrerequisiteCycle([
      { key: 'RETRY_MODEL', prerequisiteKeys: [] },
      { key: 'IDEMPOTENCY', prerequisiteKeys: ['RETRY_MODEL'] },
      { key: 'ERROR_REASONING', prerequisiteKeys: ['IDEMPOTENCY'] },
    ])).toBe(false);
  });

  it('rejects a direct or indirect prerequisite cycle', () => {
    expect(hasPrerequisiteCycle([
      { key: 'A', prerequisiteKeys: ['B'] },
      { key: 'B', prerequisiteKeys: ['C'] },
      { key: 'C', prerequisiteKeys: ['A'] },
    ])).toBe(true);
  });

  it('does not publish when a target claim has no assessment blueprint', async () => {
    const prisma: any = {
      goalLearningPackVersion: {
        findUnique: async () => ({
          id: 'version-1', packId: 'pack-1', status: 'DRAFT', targetClaims: ['claim-a'],
          pack: { ownerId: 'owner-1' },
          units: [{
            key: 'UNIT_A', prerequisiteKeys: [], courseId: 'course-1', courseVersionId: 'course-version-1',
            course: { id: 'course-1', status: 'PUBLISHED' },
            courseVersion: { id: 'course-version-1', courseId: 'course-1', status: 'PUBLISHED', completionPolicy: { outcomeMappings: [{ outcome: 'Outcome A', lessonKeys: ['lesson:a'] }] } },
            lessonVersion: { stableLessonKey: 'lesson:a', sectionVersion: { courseVersionId: 'course-version-1' } },
            assessmentBlueprint: { claims: ['different-claim'], rubric: [{ criterion: 'x', evidence: 'y' }] },
            sourceReferences: [{ uri: 'https://example.com/source', version: '2026' }],
          }],
        }),
      },
    };
    const controller = new GoalPackController(prisma);
    const res = response();

    await controller.publishPack({
      params: { versionId: 'version-1' },
      headers: { 'x-user-id': 'owner-1', 'x-user-role': 'ADMIN', 'x-trace-id': 'trace-claim' },
      query: {}, method: 'POST', url: '/api/goal-pack-versions/version-1/publish',
    } as any, res);

    expect(res.statusCode).toBe(400);
    expect(res.body.message).toContain('target claim');
  });

  it('publishes a valid draft and retires the previous published version', async () => {
    const prisma: any = {
      goalLearningPackVersion: {
        findUnique: async () => ({
          id: 'version-2', packId: 'pack-1', status: 'DRAFT', targetClaims: ['claim-a'],
          requirements: [{ claimKey: 'claim-a', courseOutcome: 'Outcome A', unitKeys: ['UNIT_A'], criteria: [{ key: 'criterion-a', source: 'OBJECTIVE', producerVersionId: 'assessment-version-1', itemKeys: ['Q1'] }] }],
          pack: { ownerId: 'owner-1' },
          units: [{
            key: 'UNIT_A', prerequisiteKeys: [], courseId: 'course-1', courseVersionId: 'course-version-1',
            course: { id: 'course-1', status: 'PUBLISHED' },
            courseVersion: { id: 'course-version-1', courseId: 'course-1', status: 'PUBLISHED', completionPolicy: { outcomeMappings: [{ outcome: 'Outcome A', lessonKeys: ['lesson:a'] }] } },
            lessonVersion: { stableLessonKey: 'lesson:a', sectionVersion: { courseVersionId: 'course-version-1' } },
            assessmentBlueprint: { claims: ['claim-a'], rubric: [{ criterion: 'x', evidence: 'y' }] },
            sourceReferences: [{ uri: 'https://example.com/source', version: '2026' }],
          }],
        }),
        findMany: vi.fn(async () => [{ id: 'version-1' }]),
        updateMany: vi.fn(async () => ({ count: 1 })),
        update: vi.fn(async () => ({ id: 'version-1', version: 1, status: 'RETIRED' })),
        findUniqueOrThrow: vi.fn(async () => ({ id: 'version-2', version: 2, status: 'PUBLISHED', publishedAt: new Date('2026-09-06T00:00:00.000Z') })),
      },
      goalLearningPack: { update: vi.fn(async () => ({ id: 'pack-1' })) },
      $transaction: async (callback: (tx: any) => Promise<unknown>) => callback(prisma),
    };
    const controller = new GoalPackController(prisma);
    const res = response();

    await controller.publishPack({
      params: { versionId: 'version-2' },
      headers: { 'x-user-id': 'owner-1', 'x-user-role': 'ADMIN', 'x-trace-id': 'trace-publish' },
      query: {}, method: 'POST', url: '/api/goal-pack-versions/version-2/publish',
    } as any, res);

    expect(res.statusCode, res.body?.message).toBe(200);
    expect(prisma.goalLearningPackVersion.findMany).toHaveBeenCalledWith({ where: { packId: 'pack-1', status: 'PUBLISHED', id: { not: 'version-2' } } });
    expect(prisma.goalLearningPackVersion.update).toHaveBeenCalledWith({ where: { id: 'version-1' }, data: { status: 'RETIRED' } });
    expect(res.body.data.status).toBe('PUBLISHED');
  });
});

describe('Goal pack structured requirement contract', () => {
  const units = new Set(['UNIT_A']);
  const claims = new Set(['claim-a']);

  it('rejects duplicate references and claims outside the published target set', () => {
    expect(validateStructuredRequirements([{
      claimKey: 'claim-a', unitKeys: ['UNIT_A'], criteria: [{ key: 'objective', source: 'OBJECTIVE', itemKeys: ['Q1', 'Q1'] }],
    }], units, claims)).toContain('reference');
    expect(validateStructuredRequirements([{
      claimKey: 'claim-b', unitKeys: ['UNIT_A'], criteria: [{ key: 'objective', source: 'OBJECTIVE', itemKeys: ['Q1'] }],
    }], units, claims)).toContain('target claim');
  });

  it('accepts a uniquely pinned claim, unit and producer reference', () => {
    expect(validateStructuredRequirements([{
      claimKey: 'claim-a', unitKeys: ['UNIT_A'], criteria: [{ key: 'objective', source: 'OBJECTIVE', itemKeys: ['Q1'] }],
    }], units, claims)).toBeNull();
  });
});

describe('Goal pack Course outcome contract', () => {
  const requirements = [{ claimKey: 'claim-a', courseOutcome: 'Outcome A', unitKeys: ['UNIT_A'], criteria: [{ key: 'criterion-a', source: 'OBJECTIVE', producerVersionId: 'assessment-version-1', itemKeys: ['Q1'] }] }];
  const units = [{
    key: 'UNIT_A', courseId: 'course-1', courseVersionId: 'course-version-1',
    courseVersion: { id: 'course-version-1', courseId: 'course-1', status: 'PUBLISHED', completionPolicy: { outcomeMappings: [{ outcome: 'Outcome A', lessonKeys: ['lesson:a'] }] } },
    lessonVersion: { stableLessonKey: 'lesson:a', sectionVersion: { courseVersionId: 'course-version-1' } },
  }];

  it('accepts one exact CourseVersion outcome, lesson mapping and Goal Pack criterion chain', () => {
    expect(validateGoalPackOutcomeContract(requirements, units)).toEqual([]);
  });

  it('rejects missing Course outcome and wrong owner/version pins', () => {
    expect(validateGoalPackOutcomeContract([{ ...requirements[0], courseOutcome: undefined }], units).map((blocker) => blocker.code)).toContain('COURSE_OUTCOME_REQUIRED');
    expect(validateGoalPackOutcomeContract(requirements, [{ ...units[0], courseId: 'course-2' }]).map((blocker) => blocker.code)).toContain('COURSE_OUTCOME_VERSION_INVALID');
    expect(validateGoalPackOutcomeContract(requirements, [{ ...units[0], courseVersionId: 'course-version-2' }]).map((blocker) => blocker.code)).toContain('COURSE_OUTCOME_VERSION_INVALID');
  });

  it('rejects an outcome whose authored lessons are only partially mapped to Goal Pack units', () => {
    const partialUnits = [{
      ...units[0],
      courseVersion: { ...units[0].courseVersion, completionPolicy: { outcomeMappings: [{ outcome: 'Outcome A', lessonKeys: ['lesson:a', 'lesson:b'] }] } },
    }];
    expect(validateGoalPackOutcomeContract(requirements, partialUnits).map((blocker) => blocker.code)).toContain('COURSE_OUTCOME_MAPPING_PARTIAL');
  });

  it('rejects a lesson pin from a different CourseVersion even when its stable key matches', () => {
    const staleLesson = [{
      ...units[0],
      lessonVersion: { stableLessonKey: 'lesson:a', sectionVersion: { courseVersionId: 'course-version-0' } },
    }];
    expect(validateGoalPackOutcomeContract(requirements, staleLesson).map((blocker) => blocker.code)).toContain('COURSE_OUTCOME_LESSON_VERSION_INVALID');
  });

  it('rejects duplicate unit pins that hide a partially mapped Course outcome', () => {
    const duplicateLessonUnits = [
      units[0],
      { ...units[0], key: 'UNIT_B' },
    ];
    const duplicateRequirements = [
      requirements[0],
      { ...requirements[0], claimKey: 'claim-b', unitKeys: ['UNIT_B'] },
    ];
    const twoLessonCourseVersion = {
      ...units[0].courseVersion,
      completionPolicy: { outcomeMappings: [{ outcome: 'Outcome A', lessonKeys: ['lesson:a', 'lesson:b'] }] },
    };
    expect(validateGoalPackOutcomeContract(duplicateRequirements, duplicateLessonUnits.map((unit) => ({ ...unit, courseVersion: twoLessonCourseVersion }))).map((blocker) => blocker.code)).toContain('COURSE_OUTCOME_MAPPING_PARTIAL');
  });

  it('allows multiple knowledge units to support the same exact Course outcome lesson', () => {
    const groupedRequirements = [
      ...requirements,
      { ...requirements[0], claimKey: 'claim-b', unitKeys: ['UNIT_B'] },
    ];
    const groupedUnits = [
      units[0],
      { ...units[0], key: 'UNIT_B' },
    ];

    expect(validateGoalPackOutcomeContract(groupedRequirements, groupedUnits)).toEqual([]);
  });

  it('allows several claims to jointly cover all lessons for one Course outcome', () => {
    const groupedRequirements = [
      ...requirements,
      { claimKey: 'claim-b', courseOutcome: 'Outcome A', unitKeys: ['UNIT_B'], criteria: [{ key: 'criterion-b', source: 'OBJECTIVE', producerVersionId: 'assessment-version-1', itemKeys: ['Q2'] }] },
    ];
    const groupedCourseVersion = { ...units[0].courseVersion, completionPolicy: { outcomeMappings: [{ outcome: 'Outcome A', lessonKeys: ['lesson:a', 'lesson:b'] }] } };
    const groupedUnits = [
      { ...units[0], courseVersion: groupedCourseVersion },
      {
        ...units[0],
        key: 'UNIT_B',
        lessonVersion: { stableLessonKey: 'lesson:b', sectionVersion: { courseVersionId: 'course-version-1' } },
        courseVersion: groupedCourseVersion,
      },
    ];
    expect(validateGoalPackOutcomeContract(groupedRequirements, groupedUnits)).toEqual([]);
  });
});

describe('Goal pack readiness contract', () => {
  const units = [{
    key: 'UNIT_A',
    assessmentBlueprint: { claims: ['claim-a'], rubric: [{ criterion: 'x', evidence: 'y' }] },
    sourceReferences: [{ uri: 'https://example.com/source', version: 'v1' }],
  }];

  it('requires every target claim to have a structured requirement', () => {
    expect(validateGoalPackReadiness({ targetClaims: ['claim-a'], requirements: [], units })).toContain('structured requirement');
  });

  it('rejects a unit source without a versioned URI', () => {
    expect(validateGoalPackReadiness({
      targetClaims: ['claim-a'],
      requirements: [{ claimKey: 'claim-a', unitKeys: ['UNIT_A'], criteria: [{ key: 'criterion-a', source: 'OBJECTIVE', itemKeys: ['Q1'] }] }],
      units: [{ ...units[0], sourceReferences: [{ uri: 'https://example.com/source' }] }],
    })).toContain('source reference');
  });

  it('accepts a locally complete claim while leaving producer rows to runtime checks', () => {
    expect(validateGoalPackReadiness({
      targetClaims: ['claim-a'],
      requirements: [{ claimKey: 'claim-a', unitKeys: ['UNIT_A'], criteria: [{ key: 'criterion-a', source: 'OBJECTIVE', itemKeys: ['Q1'] }] }],
      units,
    })).toBeNull();
  });

  it('accepts a source-backed public knowledge unit without claiming assessed mastery', () => {
    expect(validateGoalPackReadiness({
      targetClaims: [],
      requirements: [],
      units: [{
        key: 'PUBLIC_GUIDE',
        assessmentBlueprint: { claims: [], rubric: [] },
        sourceReferences: [{ uri: 'https://example.com/guide', version: 'reviewed-2026' }],
      }],
    })).toBeNull();
  });

  it('rejects assessment requirements that are not declared as target claims', () => {
    expect(validateGoalPackReadiness({
      targetClaims: [],
      requirements: [{ claimKey: 'claim-a' }],
      units,
    })).toContain('Assessment claim');
  });

  it('rejects an unsupported criterion source instead of treating it as retrieval', () => {
    expect(validateStructuredRequirements([{
      claimKey: 'claim-a', unitKeys: ['UNIT_A'], criteria: [{ key: 'criterion-a', source: 'AI', retrievalItemIds: ['Q1'] }],
    }], new Set(['UNIT_A']), new Set(['claim-a']))).toContain('source');
  });
});

describe('Course-free public knowledge contribution', () => {
  const publicUnit = {
    key: 'PUBLIC_GUIDE', title: 'A public knowledge guide', order: 0,
    conceptKey: 'request-retry', summary: 'Explain when a request can safely be retried after a network failure.',
    mentalModel: 'A timeout leaves the outcome unknown until the operation is checked or safely repeated.',
    examples: ['Retry an idempotent read after the connection returns.'],
    counterexamples: ['Do not retry a payment write without checking its outcome.'],
    misconceptions: ['Every timeout means the server did not process the request.'],
    tradeoffs: ['A retry improves recovery but can duplicate non-idempotent work.'],
    verificationCues: ['Check the operation status before repeating a write.'],
    prerequisiteKeys: [], assessmentBlueprint: { claims: [], rubric: [] },
    sourceReferences: [{ title: 'HTTP Semantics', uri: 'https://example.com/http', version: 'reviewed-2026', reviewedAt: '2026-09-27T00:00:00.000Z' }],
    freshnessAt: '2026-09-27T00:00:00.000Z', estimatedMinutes: 10,
    courseId: null, courseVersionId: null, lessonVersionId: null,
  };

  it('saves a Course-free draft without requiring an assessment blueprint', async () => {
    const version = { id: 'knowledge-v1', packId: 'knowledge-pack', version: 1, goalId: 'FOUNDATION', title: 'A public knowledge guide', description: null, status: 'DRAFT', ownerId: 'owner-1', publishedAt: null, updatedAt: new Date(), _count: { units: 1 } };
    const tx: any = {
      goalLearningPack: {
        findUnique: vi.fn().mockResolvedValue(null),
        create: vi.fn().mockResolvedValue({ id: 'knowledge-pack', ownerId: 'owner-1' }),
        update: vi.fn().mockResolvedValue({ id: 'knowledge-pack' }),
      },
      courseVersion: { findMany: vi.fn().mockResolvedValue([]) },
      goalLearningPackVersion: { create: vi.fn().mockResolvedValue(version) },
    };
    const prisma: any = { $transaction: vi.fn(async (fn: (tx: any) => unknown) => fn(tx)) };
    const res = response();

    await new GoalPackController(prisma).createCreatorDraft({
      body: {
        key: 'PUBLIC_HTTP_GUIDE', title: 'A public knowledge guide', goalId: 'FOUNDATION',
        targetClaims: [], requirements: [], prerequisites: [], sourceReferences: [], units: [publicUnit],
      },
      headers: { 'x-user-id': 'owner-1', 'x-user-role': 'CREATOR', 'x-trace-id': 'trace-public-guide-draft' },
    } as any, res);

    expect(res.statusCode, res.body?.message).toBe(201);
    expect(tx.courseVersion.findMany).not.toHaveBeenCalled();
    expect(tx.goalLearningPackVersion.create).toHaveBeenCalledWith(expect.objectContaining({
      data: expect.objectContaining({ targetClaims: [], requirements: [], units: { create: [expect.objectContaining({ courseId: null, courseVersionId: null })] } }),
    }));
  });

  it('publishes reading-only public knowledge without an assessment producer service call', async () => {
    vi.mocked(fetchGoalPackProducerPreflight).mockClear();
    const version = publishableVersion({
      id: 'knowledge-v1', targetClaims: [], requirements: [],
      units: [{ ...publicUnit, course: null, courseVersion: null, lessonVersion: null }],
    });
    const prisma: any = {
      goalLearningPackVersion: {
        findUnique: vi.fn().mockResolvedValue(version),
        findMany: vi.fn().mockResolvedValue([]),
        updateMany: vi.fn().mockResolvedValue({ count: 1 }),
        findUniqueOrThrow: vi.fn().mockResolvedValue({ id: 'knowledge-v1', version: 1, status: 'PUBLISHED', publishedAt: new Date() }),
      },
      goalLearningPack: { update: vi.fn().mockResolvedValue({ id: 'pack-1' }) },
      $transaction: vi.fn(async (fn: (tx: any) => unknown) => fn(prisma)),
    };
    const res = response();

    await new GoalPackController(prisma).publishPack({
      params: { versionId: 'knowledge-v1' },
      headers: { 'x-user-id': 'owner-1', 'x-user-role': 'CREATOR', 'x-trace-id': 'trace-public-guide-publish' },
    } as any, res);

    expect(res.statusCode, res.body?.message).toBe(200);
    expect(fetchGoalPackProducerPreflight).not.toHaveBeenCalled();
  });
});

describe('Public standalone knowledge units', () => {
  const standaloneRequirement = {
    claimKey: 'web.request-recovery',
    description: 'Handle a failed or stale request safely.',
    conceptKeys: ['web.request-recovery'],
    skillKeys: ['web.request-recovery'],
    unitKeys: ['HTTP_RECOVERY'],
    criteria: [
      { key: 'http-recovery-practical', source: 'PRACTICAL', producerVersionId: 'practical-http-recovery', rubricKeys: ['HTTP_RECOVERY_RUBRIC'] },
      { key: 'http-recovery-recall', source: 'RETRIEVAL', producerVersionId: 'recall-http-recovery', retrievalItemIds: ['recall-http-recovery'] },
    ],
  };
  const standaloneUnit = {
    key: 'HTTP_RECOVERY', title: 'Recover safely from a failed request', order: 0,
    conceptKey: 'web.request-recovery', summary: 'Distinguish transport, HTTP and application errors before choosing a recovery action.',
    mentalModel: 'A response is evidence about one request, not proof that a retry is safe.',
    examples: ['Keep form input after a 503 and retry the same idempotent read.'],
    counterexamples: ['Retry a charge after a timeout without checking whether it committed.'],
    misconceptions: ['Fetch rejects for every non-2xx response.'], tradeoffs: ['Keeping stale data improves continuity but must be marked stale.'],
    verificationCues: ['Check response.ok and the operation idempotency before retrying.'],
    prerequisiteKeys: [], assessmentBlueprint: { claims: ['web.request-recovery'], rubric: [{ criterion: 'Recovery decision', evidence: 'Classify failure and justify retry safety.' }] },
    sourceReferences: [{ title: 'MDN Fetch API', uri: 'https://developer.mozilla.org/en-US/docs/Web/API/Fetch_API/Using_Fetch', version: 'reviewed-2026-09-27', reviewedAt: '2026-09-27T00:00:00.000Z' }],
    freshnessAt: '2026-09-27T00:00:00.000Z', estimatedMinutes: 20,
  };

  it('accepts standalone claims without pretending they map to a Course outcome', () => {
    expect(validateGoalPackOutcomeContract([standaloneRequirement], [{ key: 'HTTP_RECOVERY', courseId: null, courseVersionId: null }])).toEqual([]);
  });

  it('creates standalone Goal Pack drafts while preserving the paired Course reference invariant', async () => {
    const version = { id: 'standalone-v1', packId: 'standalone-pack', version: 1, goalId: 'FOUNDATION', title: 'Web/API recovery', description: null, status: 'DRAFT', ownerId: 'owner-1', publishedAt: null, updatedAt: new Date(), _count: { units: 1 } };
    const tx: any = {
      goalLearningPack: {
        findUnique: vi.fn().mockResolvedValue(null),
        create: vi.fn().mockResolvedValue({ id: 'standalone-pack', ownerId: 'owner-1' }),
        update: vi.fn().mockResolvedValue({ id: 'standalone-pack' }),
      },
      courseVersion: { findMany: vi.fn().mockResolvedValue([]) },
      goalLearningPackVersion: { create: vi.fn().mockResolvedValue(version) },
    };
    const prisma: any = { $transaction: vi.fn(async (fn: (tx: any) => unknown) => fn(tx)) };
    const res = response();

    await new GoalPackController(prisma).createCreatorDraft({
      body: {
        key: 'PUBLIC_WEB_API_RECOVERY', title: 'Web/API recovery', goalId: 'FOUNDATION', targetClaims: ['web.request-recovery'],
        requirements: [standaloneRequirement], prerequisites: ['JavaScript cơ bản'], sourceReferences: standaloneUnit.sourceReferences, units: [standaloneUnit],
      },
      headers: { 'x-user-id': 'owner-1', 'x-user-role': 'CREATOR', 'x-trace-id': 'trace-standalone-draft' },
    } as any, res);

    expect(res.statusCode).toBe(201);
    expect(tx.courseVersion.findMany).not.toHaveBeenCalled();
    expect(tx.goalLearningPackVersion.create).toHaveBeenCalledWith(expect.objectContaining({
      data: expect.objectContaining({ units: { create: [expect.objectContaining({ courseId: null, courseVersionId: null, lessonVersionId: null })] } }),
    }));
  });

  it('publishes standalone content only after the usual learning producer preflight passes', async () => {
    vi.mocked(fetchGoalPackProducerPreflight).mockResolvedValueOnce({ available: true, status: 'READY', blockers: [], resolved: { objective: [], practical: ['practical-http-recovery'], retrieval: ['recall-http-recovery'] } });
    const version = publishableVersion({
      id: 'standalone-v1', targetClaims: ['web.request-recovery'], requirements: [standaloneRequirement],
      units: [{ ...standaloneUnit, courseId: null, courseVersionId: null, lessonVersionId: null, course: null, courseVersion: null, lessonVersion: null }],
    });
    const prisma: any = {
      goalLearningPackVersion: {
        findUnique: vi.fn().mockResolvedValue(version), findMany: vi.fn().mockResolvedValue([]), updateMany: vi.fn().mockResolvedValue({ count: 1 }),
        findUniqueOrThrow: vi.fn().mockResolvedValue({ id: 'standalone-v1', version: 1, status: 'PUBLISHED', publishedAt: new Date() }),
      },
      goalLearningPack: { update: vi.fn().mockResolvedValue({ id: 'standalone-pack' }) },
      $transaction: vi.fn(async (fn: (tx: any) => unknown) => fn(prisma)),
    };
    const res = response();

    await new GoalPackController(prisma).publishPack({
      params: { versionId: 'standalone-v1' }, headers: { 'x-user-id': 'owner-1', 'x-user-role': 'CREATOR', 'x-trace-id': 'trace-standalone-publish' },
    } as any, res);

    expect(res.statusCode).toBe(200);
    expect(fetchGoalPackProducerPreflight).toHaveBeenLastCalledWith({
      objective: [], practical: [{ definitionId: 'practical-http-recovery', goalId: undefined, rubricKeys: ['HTTP_RECOVERY_RUBRIC'] }],
      retrieval: [{ definitionId: 'recall-http-recovery', itemIds: ['recall-http-recovery'] }],
    }, 'trace-standalone-publish');
    expect(res.body.data.status).toBe('PUBLISHED');
  });

  it('serves published standalone units publicly and keeps Course-bound content gated', async () => {
    const prisma: any = { learningUnit: { findFirst: vi.fn() } };
    const controller = new GoalPackController(prisma);
    prisma.learningUnit.findFirst.mockResolvedValueOnce({
      id: 'unit-public', courseId: null, courseVersionId: null, lessonVersionId: null, packVersionId: 'pack-v1', key: 'HTTP_RECOVERY', order: 0,
      title: standaloneUnit.title, conceptKey: standaloneUnit.conceptKey, summary: standaloneUnit.summary, mentalModel: standaloneUnit.mentalModel,
      examples: standaloneUnit.examples, counterexamples: standaloneUnit.counterexamples, misconceptions: standaloneUnit.misconceptions,
      tradeoffs: standaloneUnit.tradeoffs, verificationCues: standaloneUnit.verificationCues, prerequisiteKeys: [], sourceReferences: standaloneUnit.sourceReferences,
      freshnessAt: new Date(standaloneUnit.freshnessAt), estimatedMinutes: 20, packVersion: {
        id: 'pack-v1', version: 1, goalId: 'FOUNDATION', targetClaims: ['web.request-recovery'],
        requirements: [{ claimKey: 'web.request-recovery', description: 'Kiểm chứng request recovery bằng identity và retry policy.', unitKeys: ['HTTP_RECOVERY'] }],
        pack: { key: 'PUBLIC_WEB_API_RECOVERY', title: 'Web/API recovery' },
      },
    }).mockResolvedValueOnce({ id: 'unit-course-bound', courseId: 'paid-course', packVersion: { status: 'PUBLISHED', pack: { key: 'PAID' } } });
    const publicResponse = response();
    await controller.getPublicLearningUnit({ params: { unitId: 'unit-public' }, headers: { 'x-trace-id': 'trace-public-unit' } } as any, publicResponse);
    expect(publicResponse.statusCode).toBe(200);
    expect(publicResponse.body.data.examples).toEqual(standaloneUnit.examples);
    expect(publicResponse.body.data.outcomes).toEqual(['Kiểm chứng request recovery bằng identity và retry policy.']);

    const gatedResponse = response();
    await controller.getPublicLearningUnit({ params: { unitId: 'unit-course-bound' }, headers: { 'x-trace-id': 'trace-paid-unit' } } as any, gatedResponse);
    expect(gatedResponse.statusCode).toBe(403);
  });

  it('includes a replacement notice when a public Foundation unit is retired', async () => {
    const prisma: any = {
      learningUnit: {
        findFirst: vi.fn()
          .mockResolvedValueOnce({
            id: 'unit-v3', courseId: null, courseVersionId: null, lessonVersionId: null, packVersionId: 'pack-v3', key: 'HTTP_RECOVERY', order: 0,
            title: 'Request recovery', conceptKey: 'web.request-recovery', summary: 'Retry by contract.', mentalModel: 'Keep identity stable.',
            examples: [], counterexamples: [], misconceptions: [], tradeoffs: [], verificationCues: [], prerequisiteKeys: [],
            sourceReferences: [], freshnessAt: null, estimatedMinutes: 20,
            packVersion: {
              id: 'pack-v3', packId: 'pack-1', version: 3, status: 'RETIRED', goalId: 'FOUNDATION', targetClaims: [], requirements: [],
              replacementVersionId: 'pack-v4', changeSummary: 'Correction published in v4.', pack: { key: 'PUBLIC_WEB_API_RECOVERY', title: 'Web/API recovery', isFoundation: true },
            },
          })
          .mockResolvedValueOnce({ id: 'unit-v4', key: 'HTTP_RECOVERY', title: 'Request recovery, corrected' }),
      },
      goalLearningPackVersion: { findFirst: vi.fn().mockResolvedValue({ id: 'pack-v4', version: 4, status: 'PUBLISHED' }) },
    };
    const res = response();

    await new GoalPackController(prisma).getPublicLearningUnit({
      params: { unitId: 'unit-v3' }, headers: { 'x-trace-id': 'trace-retired-foundation-unit' },
    } as any, res);

    expect(res.statusCode).toBe(200);
    expect(res.body.data.kind).toBe('LEARNING_UNIT');
    expect(res.body.data.continuityNotice).toEqual({
      status: 'RETIRED',
      contentAvailable: true,
      reason: 'Correction published in v4.',
      replacement: {
        unitId: 'unit-v4', key: 'HTTP_RECOVERY', title: 'Request recovery, corrected', version: 4, href: '/learn/unit/unit-v4',
        status: 'PUBLISHED', contentAvailable: true, packVersionId: 'pack-v4',
      },
    });
  });

  it('preserves an unavailable recorded replacement and does not substitute the latest published version', async () => {
    const prisma: any = {
      learningUnit: {
        findFirst: vi.fn()
          .mockResolvedValueOnce({
            id: 'unit-v3', courseId: null, courseVersionId: null, lessonVersionId: null, packVersionId: 'pack-v3', key: 'HTTP_RECOVERY', order: 0,
            title: 'Request recovery', conceptKey: 'web.request-recovery', summary: 'Retry by contract.', mentalModel: 'Keep identity stable.',
            examples: [], counterexamples: [], misconceptions: [], tradeoffs: [], verificationCues: [], prerequisiteKeys: [],
            sourceReferences: [], freshnessAt: null, estimatedMinutes: 20,
            packVersion: {
              id: 'pack-v3', packId: 'pack-1', version: 3, status: 'WITHDRAWN', goalId: 'FOUNDATION', targetClaims: [], requirements: [],
              replacementVersionId: 'pack-v4', withdrawalReason: 'Temporary withdrawal reason.', pack: { key: 'PUBLIC_WEB_API_RECOVERY', title: 'Web/API recovery', isFoundation: true },
            },
          })
          .mockResolvedValueOnce({ id: 'unit-v4', key: 'HTTP_RECOVERY', title: 'Request recovery, corrected' }),
      },
      goalLearningPackVersion: { findFirst: vi.fn().mockResolvedValue({ id: 'pack-v4', version: 4, status: 'WITHDRAWN' }) },
    };
    const res = response();

    await new GoalPackController(prisma).getPublicLearningUnit({
      params: { unitId: 'unit-v3' }, headers: { 'x-trace-id': 'trace-restored-foundation-unit' },
    } as any, res);

    expect(res.statusCode).toBe(200);
    expect(res.body.data.kind).toBe('CONTINUITY_NOTICE');
    expect(res.body.data.continuityNotice).toEqual({
      status: 'WITHDRAWN',
      contentAvailable: false,
      reason: 'Temporary withdrawal reason.',
      replacement: {
        unitId: 'unit-v4', key: 'HTTP_RECOVERY', title: 'Request recovery, corrected', version: 4, href: null,
        status: 'WITHDRAWN', contentAvailable: false, packVersionId: 'pack-v4',
      },
    });
    expect(prisma.goalLearningPackVersion.findFirst).toHaveBeenCalledOnce();
    expect(prisma.goalLearningPackVersion.findFirst).toHaveBeenCalledWith({
      where: { id: 'pack-v4', packId: 'pack-1' },
      select: { id: true, version: true, status: true },
    });
  });

  it('does not infer a replacement from the latest published version when none was recorded', async () => {
    const prisma: any = {
      learningUnit: {
        findFirst: vi.fn().mockResolvedValueOnce({
          id: 'unit-v3', courseId: null, courseVersionId: null, lessonVersionId: null, packVersionId: 'pack-v3', key: 'HTTP_RECOVERY', order: 0,
          title: 'Request recovery', conceptKey: 'web.request-recovery', summary: 'Retry by contract.', mentalModel: 'Keep identity stable.',
          examples: [], counterexamples: [], misconceptions: [], tradeoffs: [], verificationCues: [], prerequisiteKeys: [],
          sourceReferences: [], freshnessAt: null, estimatedMinutes: 20,
          packVersion: {
            id: 'pack-v3', packId: 'pack-1', version: 3, status: 'WITHDRAWN', goalId: 'FOUNDATION', targetClaims: [], requirements: [],
            replacementVersionId: null, withdrawalReason: 'No replacement was recorded.', pack: { key: 'PUBLIC_WEB_API_RECOVERY', title: 'Web/API recovery', isFoundation: true },
          },
        }),
      },
      goalLearningPackVersion: { findFirst: vi.fn() },
    };
    const res = response();

    await new GoalPackController(prisma).getPublicLearningUnit({
      params: { unitId: 'unit-v3' }, headers: { 'x-trace-id': 'trace-no-recorded-replacement' },
    } as any, res);

    expect(res.statusCode).toBe(200);
    expect(res.body.data.kind).toBe('CONTINUITY_NOTICE');
    expect(res.body.data.continuityNotice.replacement).toBeNull();
    expect(prisma.goalLearningPackVersion.findFirst).not.toHaveBeenCalled();
    expect(prisma.learningUnit.findFirst).toHaveBeenCalledOnce();
  });

  it('returns prerequisite keys with public pack unit summaries', async () => {
    const prisma: any = {
      goalLearningPackVersion: {
        findFirst: vi.fn().mockResolvedValue({
          id: 'standalone-v1', version: 1, goalId: 'FOUNDATION', title: 'Web/API recovery', description: 'Learn request handling.',
          publishedAt: new Date('2026-09-27T00:00:00.000Z'), targetClaims: ['web.api.ui-states'], requirements: [], prerequisites: ['JavaScript basics'],
          pack: { key: 'PUBLIC_WEB_API_RECOVERY' },
          units: [{
            id: 'unit-ui-states', key: 'WEB_API_UI_STATES', title: 'API UI states', order: 1, conceptKey: 'web.api.ui-states',
            summary: 'Keep empty and error distinct.', estimatedMinutes: 25, courseId: null, prerequisiteKeys: ['WEB_HTTP_BOUNDARY'],
          }],
        }),
      },
    };
    const res = response();

    await new GoalPackController(prisma).getPublicPack({
      params: { key: 'PUBLIC_WEB_API_RECOVERY' }, headers: { 'x-trace-id': 'trace-public-pack-prerequisites' },
    } as any, res);

    expect(res.statusCode).toBe(200);
    expect(prisma.goalLearningPackVersion.findFirst).toHaveBeenCalledWith(expect.objectContaining({
      include: expect.objectContaining({
        units: expect.objectContaining({ select: expect.objectContaining({ prerequisiteKeys: true }) }),
      }),
    }));
    expect(res.body.data.units[0].prerequisiteKeys).toEqual(['WEB_HTTP_BOUNDARY']);
  });

  it('includes prerequisites and omits development and acceptance packs from discovery and direct links', async () => {
    const prisma: any = {
      goalLearningPackVersion: {
        findFirst: vi.fn().mockResolvedValue({
          id: 'creator-acceptance-v3', version: 3, goalId: 'FOUNDATION', title: 'Creator acceptance pack', description: 'Acceptance content.',
          publishedAt: new Date('2026-09-27T00:00:00.000Z'), targetClaims: [], requirements: [], prerequisites: [],
          pack: { key: 'P2_CREATOR_PUBLIC_HTTP_RETRY' }, units: [],
        }),
        findMany: vi.fn().mockResolvedValue([
          {
            id: 'fixture-v1', version: 1, goalId: 'INTERVIEW', title: 'Development interview fixture', description: 'Fixture only.',
            publishedAt: new Date('2026-09-27T00:00:00.000Z'), targetClaims: ['fixture.claim'], requirements: [], prerequisites: [],
            pack: { key: 'nexedu-canonical-pack-interview' }, units: [],
          },
          {
            id: 'creator-acceptance-v3', version: 3, goalId: 'FOUNDATION', title: 'Creator acceptance pack', description: 'Acceptance content.',
            publishedAt: new Date('2026-09-27T00:00:00.000Z'), targetClaims: [], requirements: [], prerequisites: [],
            pack: { key: 'P2_CREATOR_PUBLIC_HTTP_RETRY' }, units: [],
          },
          {
            id: 'standalone-v1', version: 1, goalId: 'FOUNDATION', title: 'Web/API recovery', description: 'Learn request handling.',
            publishedAt: new Date('2026-09-27T00:00:00.000Z'), targetClaims: ['web.api.request-race'], requirements: [], prerequisites: ['JavaScript basics'],
            pack: { key: 'PUBLIC_WEB_API_RECOVERY' },
            units: [{ id: 'unit-request-race', key: 'WEB_API_REQUEST_RACE', title: 'Request race', order: 2, conceptKey: 'REQUEST_RACE', summary: 'Keep current request context.', estimatedMinutes: 20, courseId: null, prerequisiteKeys: ['WEB_API_UI_STATES'] }],
          },
        ]),
      },
    };
    const res = response();

    await new GoalPackController(prisma).listPublicPacks({ query: {}, headers: { 'x-trace-id': 'trace-public-pack-list-prerequisites' } } as any, res);

    expect(res.statusCode).toBe(200);
    expect(prisma.goalLearningPackVersion.findMany).toHaveBeenCalledWith(expect.objectContaining({
      include: expect.objectContaining({
        units: expect.objectContaining({ select: expect.objectContaining({ prerequisiteKeys: true }) }),
      }),
    }));
    expect(res.body.data.map((pack: { key: string }) => pack.key)).toEqual(['PUBLIC_WEB_API_RECOVERY']);
    expect(res.body.data[0].units[0].prerequisiteKeys).toEqual(['WEB_API_UI_STATES']);

    const goalSelectionResponse = response();
    await new GoalPackController(prisma).listPublishedPacks({ query: {}, headers: { 'x-trace-id': 'trace-goal-pack-selection' } } as any, goalSelectionResponse);

    expect(goalSelectionResponse.statusCode).toBe(200);
    expect(goalSelectionResponse.body.data.map((pack: { key: string }) => pack.key)).toEqual(['PUBLIC_WEB_API_RECOVERY']);

    const directResponse = response();
    await new GoalPackController(prisma).getPublicPack({
      params: { key: 'P2_CREATOR_PUBLIC_HTTP_RETRY' }, headers: { 'x-trace-id': 'trace-creator-acceptance-direct' },
    } as any, directResponse);

    expect(directResponse.statusCode).toBe(404);
  });
});

describe('Goal pack publish safety', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('blocks a pending Creator before any producer or publish mutation', async () => {
    vi.mocked(fetchCreatorEligibility).mockResolvedValueOnce({ eligible: false, role: 'CREATOR', applicationStatus: 'pending', applicationId: 'application-1' });
    const prisma: any = {
      goalLearningPackVersion: { findUnique: vi.fn().mockResolvedValue({ id: 'version-1', status: 'DRAFT', pack: { ownerId: 'owner-1' }, units: [] }) },
      $transaction: vi.fn(),
    };
    const res = response();

    await new GoalPackController(prisma).publishPack({
      params: { versionId: 'version-1' },
      headers: { 'x-user-id': 'owner-1', 'x-user-role': 'CREATOR', 'x-trace-id': 'trace-pending' },
    } as any, res);

    expect(res.statusCode).toBe(403);
    expect(prisma.$transaction).not.toHaveBeenCalled();
    expect(fetchGoalPackProducerPreflight).not.toHaveBeenCalled();
  });

  it('blocks a revoked Creator before content publication', async () => {
    vi.mocked(fetchCreatorEligibility).mockResolvedValueOnce({ eligible: false, role: 'CREATOR', applicationStatus: 'revoked', applicationId: 'application-1' });
    const prisma: any = {
      goalLearningPackVersion: { findUnique: vi.fn().mockResolvedValue({ id: 'version-1', status: 'DRAFT', pack: { ownerId: 'owner-1' }, units: [] }) },
      $transaction: vi.fn(),
    };
    const res = response();

    await new GoalPackController(prisma).publishPack({
      params: { versionId: 'version-1' },
      headers: { 'x-user-id': 'owner-1', 'x-user-role': 'CREATOR', 'x-trace-id': 'trace-revoked' },
    } as any, res);

    expect(res.statusCode).toBe(403);
    expect(prisma.$transaction).not.toHaveBeenCalled();
  });

  it('keeps a draft when a producer is withdrawn or otherwise blocked', async () => {
    vi.mocked(fetchGoalPackProducerPreflight).mockResolvedValueOnce({
      available: true,
      status: 'BLOCKED',
      blockers: [{ source: 'RETRIEVAL', referenceId: 'retrieval-1', reason: 'Definition is withdrawn' }],
      resolved: { objective: [], practical: [], retrieval: [] },
    });
    const prisma: any = {
      goalLearningPackVersion: { findUnique: vi.fn().mockResolvedValue(publishableVersion()) },
      $transaction: vi.fn(),
    };
    const res = response();

    await new GoalPackController(prisma).publishPack({
      params: { versionId: 'version-publishable' },
      headers: { 'x-user-id': 'owner-1', 'x-user-role': 'CREATOR', 'x-trace-id': 'trace-withdrawn' },
    } as any, res);

    expect(res.statusCode).toBe(400);
    expect(res.body.data.blockers).toContainEqual(expect.objectContaining({ source: 'PRODUCER', code: 'RETRIEVAL_PRODUCER_NOT_READY', reason: 'Definition is withdrawn' }));
    expect(prisma.$transaction).not.toHaveBeenCalled();
  });

  it('returns conflict on a duplicate publish after the first request commits', async () => {
    const prisma: any = {
      goalLearningPackVersion: {
        findUnique: vi.fn()
          .mockResolvedValueOnce(publishableVersion({ id: 'version-publishable' }))
          .mockResolvedValueOnce(publishableVersion({ id: 'version-publishable', status: 'PUBLISHED' })),
        updateMany: vi.fn().mockResolvedValue({ count: 1 }),
        update: vi.fn().mockResolvedValue({ id: 'version-publishable', version: 1, status: 'PUBLISHED', publishedAt: new Date() }),
        findMany: vi.fn().mockResolvedValue([]),
        findUniqueOrThrow: vi.fn().mockResolvedValue({ id: 'version-publishable', version: 1, status: 'PUBLISHED', publishedAt: new Date() }),
      },
      goalLearningPack: { update: vi.fn().mockResolvedValue({ id: 'pack-1' }) },
      $transaction: vi.fn(async (callback: (tx: any) => Promise<unknown>) => callback(prisma)),
    };
    const controller = new GoalPackController(prisma);
    const request = {
      params: { versionId: 'version-publishable' },
      headers: { 'x-user-id': 'owner-1', 'x-user-role': 'CREATOR', 'x-trace-id': 'trace-duplicate' },
    } as any;

    const first = response();
    await controller.publishPack(request, first);
    const second = response();
    await controller.publishPack(request, second);

    expect(first.statusCode).toBe(200);
    expect(second.statusCode).toBe(409);
    expect(prisma.goalLearningPackVersion.updateMany).toHaveBeenCalledTimes(1);
  });

  it('allows only one of two concurrent publish requests to commit', async () => {
    const prisma: any = {
      goalLearningPackVersion: {
        findUnique: vi.fn().mockResolvedValue(publishableVersion({ id: 'version-concurrent' })),
        findMany: vi.fn().mockResolvedValue([]),
        updateMany: vi.fn()
          .mockResolvedValueOnce({ count: 1 })
          .mockResolvedValueOnce({ count: 0 })
          .mockResolvedValue({ count: 1 }),
        update: vi.fn().mockResolvedValue({ id: 'version-concurrent', version: 1, status: 'PUBLISHED', publishedAt: new Date() }),
        findUniqueOrThrow: vi.fn().mockResolvedValue({ id: 'version-concurrent', version: 1, status: 'PUBLISHED', publishedAt: new Date() }),
      },
      goalLearningPack: { update: vi.fn().mockResolvedValue({ id: 'pack-1' }) },
      $transaction: vi.fn(async (callback: (tx: any) => Promise<unknown>) => callback(prisma)),
    };
    const controller = new GoalPackController(prisma);
    const request = {
      params: { versionId: 'version-concurrent' },
      headers: { 'x-user-id': 'owner-1', 'x-user-role': 'CREATOR', 'x-trace-id': 'trace-concurrent' },
    } as any;

    const [first, second] = await Promise.all([Promise.resolve(response()), Promise.resolve(response())]);
    await Promise.all([
      controller.publishPack(request, first),
      controller.publishPack(request, second),
    ]);

    expect([first.statusCode, second.statusCode].sort()).toEqual([200, 409]);
  });
});
