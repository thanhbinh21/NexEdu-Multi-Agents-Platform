import { beforeEach, describe, expect, it, vi } from 'vitest';
vi.mock('../../src/lib/auth-client.js', () => ({
  checkCreatorMutationEligibility: vi.fn(async () => ({ allowed: true })),
  fetchCreatorEligibility: vi.fn(async () => ({ eligible: true, role: 'CREATOR', applicationStatus: 'approved', applicationId: 'application-1' })),
}));
vi.mock('../../src/lib/learning-client.js', () => ({
  fetchGoalPackProducerPreflight: vi.fn(async () => ({ available: true, status: 'READY', blockers: [], resolved: { objective: ['assessment-version-1'], practical: [], retrieval: [] } })),
}));
import { GoalPackController, hasPrerequisiteCycle, validateGoalPackOutcomeContract, validateGoalPackReadiness, validateStructuredRequirements } from '../../src/goal-pack/goal-pack.controller.js';
import { creatorContributionContentHash } from '../../src/goal-pack/contribution-review.js';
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

function contributionDraftVersion(overrides: Record<string, unknown> = {}) {
  const sourceReference = {
    title: 'HTTP semantics', uri: 'https://example.com/http', version: '2026',
    reviewedAt: '2026-10-03T00:00:00.000Z', useBasis: 'REFERENCE_LINK_ONLY', attribution: 'HTTP Semantics',
  };
  return {
    id: 'contribution-v1', packId: 'contribution-pack', version: 1, goalId: 'FOUNDATION', title: 'Request recovery guide',
    description: 'A Course-free contribution.', status: 'DRAFT', ownerId: 'creator-1', updatedAt: new Date('2026-10-03T10:00:00.000Z'),
    targetClaims: [], requirements: [], prerequisites: [], sourceReferences: [sourceReference], internalReview: {}, lifecycleEvents: [],
    contributionMetadata: {
      schemaVersion: 1, author: { kind: 'CREATOR', id: 'creator-1', displayName: 'Creator One' },
      scopeSummary: 'A guide to retrying a request safely.',
      rights: { basis: 'ORIGINAL_CREATOR_CONTENT', evidenceReference: 'Creator attestation', hostingGranted: true, retainPublishedVersions: true, maintenanceAllowed: false, terms: 'Host this published version.' },
      relations: [],
    },
    pack: { id: 'contribution-pack', key: 'CREATOR_REQUEST_GUIDE', ownerId: 'creator-1', isFoundation: false },
    units: [{
      id: 'contribution-unit-1', key: 'REQUEST_RECOVERY', title: 'Recover a request', order: 0, conceptKey: 'request.recovery',
      summary: 'Identify whether a request can be safely repeated after a failure.', mentalModel: 'A timeout leaves the operation outcome unknown until verified.',
      examples: ['Repeat an idempotent read after recovery.'], counterexamples: ['Do not retry a payment write blindly.'],
      misconceptions: ['Every timeout means the server did not execute the request.'], tradeoffs: ['Retrying recovers transient faults but can duplicate writes.'],
      verificationCues: ['Check the original operation status before retrying.'], prerequisiteKeys: [],
      assessmentBlueprint: { claims: [], rubric: [] }, workedExample: null, practiceItems: [], sourceReferences: [sourceReference],
      freshnessAt: new Date('2026-10-03T00:00:00.000Z'), estimatedMinutes: 15, courseId: null, courseVersionId: null, lessonVersionId: null,
    }],
    ...overrides,
  };
}

function reviewedContributionDraft(overrides: Record<string, unknown> = {}) {
  const metadata = contributionDraftVersion().contributionMetadata as Record<string, any>;
  const version = contributionDraftVersion({
    contributionMetadata: {
      ...metadata,
      relations: [{
        kind: 'ALTERNATIVE_EXPLANATION', foundationPackVersionId: 'foundation-v6', foundationUnitId: 'foundation-o3',
        rationale: 'Optional explanation for the exact Foundation unit.',
      }],
    },
    ...overrides,
  });
  version.internalReview = {
    authority: 'NEXEDU_EDITORIAL', reviewerId: 'editor-1', reviewedAt: '2026-10-03T10:01:00.000Z',
    contentHash: creatorContributionContentHash(version), note: 'Exact contribution bytes and relation reviewed.',
    relationDecisions: [{ relationIndex: 0, status: 'ACCEPTED', note: 'Supports the exact Foundation unit.' }],
  };
  return version;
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

  it('keeps an exact authenticated historical version available for a legacy acceptance pack', async () => {
    const historicalVersion = {
      id: 'creator-mutation-outcome-v1', version: 1, status: 'RETIRED', goalId: 'FOUNDATION',
      title: 'Historical Creator mutation outcome companion', description: 'Historical evidence context.',
      publishedAt: new Date('2026-04-01T00:00:00.000Z'), targetClaims: [], requirements: [], prerequisites: [],
      pack: { key: 'CREATOR_MUTATION_OUTCOME_COMPANION', isFoundation: false }, units: [],
    };
    const findFirst = vi.fn().mockResolvedValue(historicalVersion);
    const controller = new GoalPackController({ goalLearningPackVersion: { findFirst } } as any);
    const res = response();

    await controller.getPublishedPack({
      params: { key: 'CREATOR_MUTATION_OUTCOME_COMPANION' }, query: { versionId: historicalVersion.id },
      headers: { 'x-user-id': 'learner-1', 'x-user-role': 'STUDENT', 'x-trace-id': 'trace-legacy-pack-history' },
    } as any, res);

    expect(res.statusCode).toBe(200);
    expect(res.body.data).toMatchObject({
      versionId: historicalVersion.id,
      key: 'CREATOR_MUTATION_OUTCOME_COMPANION',
      status: 'RETIRED',
    });
    expect(findFirst).toHaveBeenCalledWith(expect.objectContaining({
      where: expect.objectContaining({
        id: historicalVersion.id,
        status: { in: ['PUBLISHED', 'RETIRED'] },
        pack: { key: 'CREATOR_MUTATION_OUTCOME_COMPANION' },
      }),
    }));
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
      $queryRaw: vi.fn().mockResolvedValue([]),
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
      $queryRaw: vi.fn().mockResolvedValue([]),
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

  it('projects exact contribution attribution on public and protected Unit reads without exposing practice answers', async () => {
    const metadata = {
      schemaVersion: 1 as const,
      author: { kind: 'CREATOR' as const, id: 'creator-1', displayName: 'Creator One' },
      scopeSummary: 'A standalone guide to request recovery.',
      rights: {
        basis: 'ORIGINAL_CREATOR_CONTENT' as const, evidenceReference: 'Creator attestation', hostingGranted: true,
        retainPublishedVersions: true, maintenanceAllowed: false, terms: 'Host this published version.',
      },
      relations: [],
    };
    const practiceItems = [{ key: 'CHECK_HTTP', type: 'TEXT', prompt: 'Which response indicates a conflict?', expectedAnswer: '409', explanation: 'A conflict means the request conflicts with the current resource state.' }];
    const hashedUnit = {
      id: 'unit-contribution', key: 'HTTP_RECOVERY', title: standaloneUnit.title, order: 0, conceptKey: standaloneUnit.conceptKey,
      summary: standaloneUnit.summary, mentalModel: standaloneUnit.mentalModel, examples: standaloneUnit.examples,
      counterexamples: standaloneUnit.counterexamples, misconceptions: standaloneUnit.misconceptions, tradeoffs: standaloneUnit.tradeoffs,
      verificationCues: standaloneUnit.verificationCues, prerequisiteKeys: [], assessmentBlueprint: standaloneUnit.assessmentBlueprint,
      workedExample: null, practiceItems, sourceReferences: standaloneUnit.sourceReferences,
      freshnessAt: new Date(standaloneUnit.freshnessAt), estimatedMinutes: 20,
      courseId: null, courseVersionId: null, lessonVersionId: null,
    };
    const contentSnapshot = {
      id: 'pack-v1', version: 1, pack: { key: 'CREATOR_HTTP_PACK' }, title: 'Creator HTTP pack', description: 'A standalone guide to request recovery.',
      goalId: 'FOUNDATION', targetClaims: [], requirements: [], prerequisites: [], sourceReferences: standaloneUnit.sourceReferences,
      contributionMetadata: metadata, units: [hashedUnit],
    };
    const internalReview = {
      authority: 'NEXEDU_EDITORIAL', reviewerId: 'editor-private-id', reviewedAt: '2026-10-02T10:00:00.000Z',
      contentHash: creatorContributionContentHash(contentSnapshot), note: 'PRIVATE_UNIT_REVIEW_NOTE', relationDecisions: [],
    };
    const unit = {
      id: 'unit-contribution', courseId: null, courseVersionId: null, lessonVersionId: null, packVersionId: 'pack-v1', key: 'HTTP_RECOVERY', order: 0,
      title: standaloneUnit.title, conceptKey: standaloneUnit.conceptKey, summary: standaloneUnit.summary, mentalModel: standaloneUnit.mentalModel,
      examples: standaloneUnit.examples, counterexamples: standaloneUnit.counterexamples, misconceptions: standaloneUnit.misconceptions,
      tradeoffs: standaloneUnit.tradeoffs, verificationCues: standaloneUnit.verificationCues, prerequisiteKeys: [], sourceReferences: standaloneUnit.sourceReferences,
      assessmentBlueprint: standaloneUnit.assessmentBlueprint, workedExample: null, practiceItems,
      freshnessAt: new Date(standaloneUnit.freshnessAt), estimatedMinutes: 20,
      packVersion: {
        ...contentSnapshot, status: 'PUBLISHED', internalReview,
        pack: { key: 'CREATOR_HTTP_PACK', title: 'Creator HTTP pack', isFoundation: false },
      },
      courseVersion: null,
    };
    const prisma: any = { learningUnit: { findFirst: vi.fn().mockResolvedValue(unit) } };
    const controller = new GoalPackController(prisma);
    const publicResponse = response();
    const protectedResponse = response();

    await controller.getPublicLearningUnit({ params: { unitId: unit.id }, headers: { 'x-trace-id': 'trace-public-attribution' } } as any, publicResponse);
    await controller.getLearningUnit({ params: { unitId: unit.id }, headers: { 'x-trace-id': 'trace-protected-attribution' } } as any, protectedResponse);

    expect(publicResponse.statusCode).toBe(200);
    expect(publicResponse.body.data.pack.contributionMetadata).toEqual(metadata);
    expect(publicResponse.body.data.pack.isFoundation).toBe(false);
    expect(publicResponse.body.data.pack.contributionReview).toMatchObject({
      authority: 'NEXEDU_EDITORIAL', reviewedAt: internalReview.reviewedAt, contentHash: internalReview.contentHash, relationDecisions: [],
    });
    expect(publicResponse.body.data.practiceItems[0]).not.toHaveProperty('expectedAnswer');
    expect(JSON.stringify(publicResponse.body.data)).not.toContain('PRIVATE_UNIT_REVIEW_NOTE');
    expect(protectedResponse.statusCode).toBe(200);
    expect(protectedResponse.body.data.pack.contributionMetadata).toEqual(metadata);
    expect(protectedResponse.body.data.pack.isFoundation).toBe(false);
    expect(protectedResponse.body.data.pack.contributionReview).toEqual(publicResponse.body.data.pack.contributionReview);
    expect(protectedResponse.body.data.practiceItems[0]).not.toHaveProperty('expectedAnswer');
    expect(JSON.stringify(protectedResponse.body.data)).not.toContain('PRIVATE_UNIT_REVIEW_NOTE');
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
            id: 'creator-mutation-outcome-v1', version: 1, goalId: 'FOUNDATION', title: 'NexEdu M4 Development Creator', description: 'Legacy development acceptance content.',
            publishedAt: new Date('2026-04-01T00:00:00.000Z'), targetClaims: [], requirements: [], prerequisites: [],
            pack: { key: 'CREATOR_MUTATION_OUTCOME_COMPANION' }, units: [],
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
    expect(res.body.data.map((pack: { key: string }) => pack.key)).toEqual(['PUBLIC_WEB_API_RECOVERY']);
    expect(res.body.data[0].units[0].prerequisiteKeys).toEqual(['WEB_API_UI_STATES']);

    const goalSelectionResponse = response();
    await new GoalPackController(prisma).listPublishedPacks({ query: {}, headers: { 'x-trace-id': 'trace-goal-pack-selection' } } as any, goalSelectionResponse);

    expect(goalSelectionResponse.statusCode).toBe(200);
    expect(goalSelectionResponse.body.data.map((pack: { key: string }) => pack.key)).toEqual(['PUBLIC_WEB_API_RECOVERY']);

    const directResponse = response();
    await new GoalPackController(prisma).getPublicPack({
      params: { key: 'CREATOR_MUTATION_OUTCOME_COMPANION' }, headers: { 'x-trace-id': 'trace-creator-acceptance-direct' },
    } as any, directResponse);

    expect(directResponse.statusCode).toBe(404);
  });
});

describe('Goal pack publish safety', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('blocks a pending Creator before any producer or publish mutation', async () => {
    vi.mocked(checkCreatorMutationEligibility).mockResolvedValueOnce({ allowed: false, statusCode: 403, message: 'Creator account or credential is not eligible for mutation' });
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
    vi.mocked(checkCreatorMutationEligibility).mockResolvedValueOnce({ allowed: false, statusCode: 403, message: 'Creator account or credential is not eligible for mutation' });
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

  it('returns 503 and leaves Goal Pack unpublished when eligibility cannot be confirmed', async () => {
    vi.mocked(checkCreatorMutationEligibility).mockResolvedValueOnce({
      allowed: false, statusCode: 503, message: 'Creator eligibility service is unavailable; mutation remains blocked',
    });
    const prisma: any = {
      goalLearningPackVersion: { findUnique: vi.fn().mockResolvedValue({ id: 'version-1', status: 'DRAFT', pack: { ownerId: 'owner-1' }, units: [] }) },
      $transaction: vi.fn(),
    };
    const res = response();

    await new GoalPackController(prisma).publishPack({
      params: { versionId: 'version-1' },
      headers: { 'x-user-id': 'owner-1', 'x-user-role': 'CREATOR', 'x-trace-id': 'trace-eligibility-unavailable' },
    } as any, res);

    expect(res.statusCode).toBe(503);
    expect(prisma.$transaction).not.toHaveBeenCalled();
    expect(fetchGoalPackProducerPreflight).not.toHaveBeenCalled();
  });

  it('checks the requested revision before content readiness or producer preflight', async () => {
    const expectedUpdatedAt = new Date('2026-10-03T10:00:00.000Z');
    const version = publishableVersion({
      id: 'version-stale-before-readiness', updatedAt: new Date(expectedUpdatedAt.getTime() + 1000),
      targetClaims: [], requirements: [], units: [],
    });
    const prisma: any = {
      goalLearningPackVersion: { findUnique: vi.fn().mockResolvedValue(version) },
      $transaction: vi.fn(),
    };
    const res = response();

    await new GoalPackController(prisma).publishPack({
      params: { versionId: version.id }, body: { expectedUpdatedAt: expectedUpdatedAt.toISOString() },
      headers: { 'x-user-id': 'owner-1', 'x-user-role': 'CREATOR', 'x-trace-id': 'trace-stale-publish-before-readiness' },
    } as any, res);

    expect(res.statusCode).toBe(409);
    expect(prisma.$transaction).not.toHaveBeenCalled();
    expect(fetchGoalPackProducerPreflight).not.toHaveBeenCalled();
  });

  it('allows only one concurrent publication of the same reviewed claimless contribution revision', async () => {
    const initial = reviewedContributionDraft({ updatedAt: new Date('2026-10-03T10:00:00.000Z') });
    let current = { ...initial };
    const queryRaw = vi.fn(async () => []);
    const findUnique = vi.fn(async (args: any) => args.include?.pack ? { ...current } : { ...initial });
    const findMany = vi.fn(async ({ where }: any) => where.id?.in
      ? [{ id: 'foundation-v6', status: 'PUBLISHED', pack: { isFoundation: true }, units: [{ id: 'foundation-o3' }] }]
      : []);
    const updateMany = vi.fn(async ({ where }: any) => {
      if (current.status !== 'DRAFT' || current.updatedAt.getTime() !== where.updatedAt.getTime()) return { count: 0 };
      current = { ...current, status: 'PUBLISHED' };
      return { count: 1 };
    });
    const tx: any = {
      $queryRaw: queryRaw,
      goalLearningPack: { update: vi.fn().mockResolvedValue({ id: current.packId }) },
      goalLearningPackVersion: {
        findUnique,
        findMany,
        updateMany,
        update: vi.fn().mockResolvedValue({}),
        findUniqueOrThrow: vi.fn(async () => ({ ...current, publishedAt: new Date() })),
      },
    };
    const prisma: any = {
      goalLearningPackVersion: { findUnique: vi.fn(async () => ({ ...initial })) },
      $transaction: vi.fn(async (callback: (db: any) => Promise<unknown>) => callback(tx)),
    };
    const controller = new GoalPackController(prisma);
    const request = {
      params: { versionId: initial.id }, body: { expectedUpdatedAt: initial.updatedAt.toISOString() },
      headers: { 'x-user-id': 'creator-1', 'x-user-role': 'CREATOR', 'x-trace-id': 'trace-concurrent-contribution' },
    } as any;
    const first = response();
    const second = response();

    await Promise.all([controller.publishPack(request, first), controller.publishPack(request, second)]);

    expect([first.statusCode, second.statusCode].sort()).toEqual([200, 409]);
    expect(updateMany).toHaveBeenCalledTimes(2);
    expect(queryRaw).toHaveBeenCalledTimes(2);
    expect(fetchGoalPackProducerPreflight).not.toHaveBeenCalled();
  });
});

describe('Creator contribution editorial review command', () => {
  it('binds the server reviewer and exact revision hash after locking its Pack', async () => {
    const version = contributionDraftVersion();
    const saved = { ...version, updatedAt: new Date('2026-10-03T10:01:00.000Z'), internalReview: {} };
    const order: string[] = [];
    const tx: any = {
      $queryRaw: vi.fn(async () => { order.push('lock'); return []; }),
      goalLearningPackVersion: {
        findUnique: vi.fn(async () => { order.push('revision-read'); return version; }),
        updateMany: vi.fn().mockResolvedValue({ count: 1 }),
        findUniqueOrThrow: vi.fn().mockResolvedValue(saved),
      },
    };
    const prisma: any = {
      goalLearningPackVersion: { findUnique: vi.fn().mockResolvedValue({ updatedAt: version.updatedAt, contributionMetadata: version.contributionMetadata }) },
      $transaction: vi.fn(async (callback: (db: any) => Promise<unknown>) => callback(tx)),
    };
    const res = response();

    await (new GoalPackController(prisma) as any).reviewContributionDraft({
      params: { versionId: version.id },
      body: { expectedUpdatedAt: version.updatedAt.toISOString(), note: 'Sources and rights reviewed for this revision.', relationDecisions: [] },
      headers: { 'x-user-id': 'admin-1', 'x-user-role': 'ADMIN', 'x-trace-id': 'trace-contribution-review' },
    }, res);

    expect(res.statusCode).toBe(200);
    expect(order).toEqual(['lock', 'revision-read']);
    expect(tx.goalLearningPackVersion.updateMany).toHaveBeenCalledWith(expect.objectContaining({
      where: { id: version.id, status: 'DRAFT', updatedAt: version.updatedAt },
      data: expect.objectContaining({ internalReview: expect.objectContaining({ authority: 'NEXEDU_EDITORIAL', reviewerId: 'admin-1', note: 'Sources and rights reviewed for this revision.' }) }),
    }));
    expect(res.body.data.internalReview).not.toHaveProperty('reviewedBy');
  });

  it('does not allow an Admin account to editorially review its own authored contribution', async () => {
    const version = contributionDraftVersion({
      contributionMetadata: {
        ...contributionDraftVersion().contributionMetadata,
        author: { kind: 'CREATOR', id: 'admin-1', displayName: 'Admin Author' },
      },
    });
    const transaction = vi.fn();
    const prisma: any = {
      goalLearningPackVersion: { findUnique: vi.fn().mockResolvedValue({ updatedAt: version.updatedAt, contributionMetadata: version.contributionMetadata }) },
      $transaction: transaction,
    };
    const res = response();

    await (new GoalPackController(prisma) as any).reviewContributionDraft({
      params: { versionId: version.id },
      body: { expectedUpdatedAt: version.updatedAt.toISOString(), note: 'Review this exact revision for publication.', relationDecisions: [] },
      headers: { 'x-user-id': 'admin-1', 'x-user-role': 'ADMIN', 'x-trace-id': 'trace-self-review' },
    }, res);

    expect(res.statusCode).toBe(403);
    expect(transaction).not.toHaveBeenCalled();
  });
});

describe('Foundation withdrawal transaction response', () => {
  it('does not report withdrawal success before the database transaction commits', async () => {
    const version = {
      id: 'foundation-v1', packId: 'foundation-pack', status: 'PUBLISHED',
      updatedAt: new Date('2026-10-03T10:00:00.000Z'), replacementVersionId: 'foundation-v2',
      withdrawalReason: null, lifecycleEvents: [], pack: { isFoundation: true },
    };
    const statuses: number[] = [];
    const order: string[] = [];
    const res: any = {
      status(code: number) { statuses.push(code); return this; },
      json(body: unknown) { this.body = body; return body; },
    };
    const tx: any = {
      $queryRaw: vi.fn(async () => { order.push('pack-lock'); return []; }),
      goalLearningPackVersion: {
        findUnique: vi.fn(async () => { order.push('version-read'); return version; }),
        findFirst: vi.fn(async () => { order.push('replacement-read'); return { id: 'foundation-v2' }; }),
        updateMany: vi.fn(async () => { order.push('revision-cas'); return { count: 1 }; }),
      },
    };
    const prisma: any = {
      $transaction: vi.fn(async (callback: (db: any) => Promise<unknown>) => {
        await callback(tx);
        throw new Error('simulated commit failure');
      }),
    };

    await new GoalPackController(prisma).withdrawAdminFoundationVersion({
      params: { versionId: version.id },
      body: {
        expectedUpdatedAt: version.updatedAt.toISOString(),
        reason: 'Withdraw this version after a verified correction.',
        commandId: 'withdraw-commit-failure-1',
      },
      headers: { 'x-user-id': 'admin-1', 'x-user-role': 'ADMIN', 'x-trace-id': 'trace-withdraw-commit-failure' },
    } as any, res);

    expect(statuses).not.toContain(200);
    expect(statuses.at(-1)).toBe(500);
    expect(order).toEqual(['pack-lock', 'version-read', 'replacement-read', 'revision-cas']);
    expect(tx.goalLearningPackVersion.updateMany).toHaveBeenCalledWith(expect.objectContaining({
      where: { id: version.id, status: 'PUBLISHED', updatedAt: version.updatedAt },
    }));
  });
});
