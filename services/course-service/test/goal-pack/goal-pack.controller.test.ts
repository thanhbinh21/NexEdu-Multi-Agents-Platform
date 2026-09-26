import { beforeEach, describe, expect, it, vi } from 'vitest';
vi.mock('../../src/lib/auth-client.js', () => ({
  fetchCreatorEligibility: vi.fn(async () => ({ eligible: true, role: 'CREATOR', applicationStatus: 'approved', applicationId: 'application-1' })),
}));
vi.mock('../../src/lib/learning-client.js', () => ({
  fetchGoalPackProducerPreflight: vi.fn(async () => ({ available: true, status: 'READY', blockers: [], resolved: { objective: ['assessment-version-1'], practical: [], retrieval: [] } })),
}));
import { GoalPackController, hasPrerequisiteCycle, validateGoalPackOutcomeContract, validateGoalPackReadiness, validateStructuredRequirements } from '../../src/goal-pack/goal-pack.controller.js';
import { fetchCreatorEligibility } from '../../src/lib/auth-client.js';
import { fetchGoalPackProducerPreflight } from '../../src/lib/learning-client.js';

function response() {
  const result: any = { statusCode: 0, body: null };
  result.status = (code: number) => { result.statusCode = code; return result; };
  result.json = (body: unknown) => { result.body = body; return body; };
  return result;
}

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
        updateMany: vi.fn(async () => ({ count: 1 })),
        update: vi.fn(async () => ({ id: 'version-2', version: 2, status: 'PUBLISHED', publishedAt: new Date('2026-09-06T00:00:00.000Z') })),
        findUniqueOrThrow: vi.fn(async () => ({ id: 'version-2', version: 2, status: 'PUBLISHED', publishedAt: new Date('2026-09-06T00:00:00.000Z') })),
      },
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
    expect(prisma.goalLearningPackVersion.updateMany).toHaveBeenCalledWith({ where: { packId: 'pack-1', status: 'PUBLISHED', id: { not: 'version-2' } }, data: { status: 'RETIRED' } });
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

  it('rejects an unsupported criterion source instead of treating it as retrieval', () => {
    expect(validateStructuredRequirements([{
      claimKey: 'claim-a', unitKeys: ['UNIT_A'], criteria: [{ key: 'criterion-a', source: 'AI', retrievalItemIds: ['Q1'] }],
    }], new Set(['UNIT_A']), new Set(['claim-a']))).toContain('source');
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
        findUniqueOrThrow: vi.fn().mockResolvedValue({ id: 'version-publishable', version: 1, status: 'PUBLISHED', publishedAt: new Date() }),
      },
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
    expect(prisma.goalLearningPackVersion.updateMany).toHaveBeenCalledTimes(2);
  });

  it('allows only one of two concurrent publish requests to commit', async () => {
    const prisma: any = {
      goalLearningPackVersion: {
        findUnique: vi.fn().mockResolvedValue(publishableVersion({ id: 'version-concurrent' })),
        updateMany: vi.fn()
          .mockResolvedValueOnce({ count: 1 })
          .mockResolvedValueOnce({ count: 0 })
          .mockResolvedValue({ count: 1 }),
        update: vi.fn().mockResolvedValue({ id: 'version-concurrent', version: 1, status: 'PUBLISHED', publishedAt: new Date() }),
        findUniqueOrThrow: vi.fn().mockResolvedValue({ id: 'version-concurrent', version: 1, status: 'PUBLISHED', publishedAt: new Date() }),
      },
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
