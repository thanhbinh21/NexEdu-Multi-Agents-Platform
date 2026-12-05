import { beforeEach, describe, expect, it, vi } from 'vitest';

const clients = vi.hoisted(() => ({
  getCourseById: vi.fn(),
  getCourseVersionById: vi.fn(),
  getCreatorCourseCatalog: vi.fn(),
  getUsersBatch: vi.fn(),
  checkCreatorMutationEligibility: vi.fn(),
}));

vi.mock('../../../infrastructure/clients/course-client.js', () => ({
  getCourseById: clients.getCourseById,
  getCourseVersionById: clients.getCourseVersionById,
  getCreatorCourseCatalog: clients.getCreatorCourseCatalog,
}));
vi.mock('../../../infrastructure/clients/auth-client.js', () => ({
  getUsersBatch: clients.getUsersBatch,
  checkCreatorMutationEligibility: clients.checkCreatorMutationEligibility,
}));

import { CreatorPracticeSubmissionService, CreatorPracticeSubmissionServiceError } from './creator-practice-submission.service.js';

const creatorId = 'creator-1';
const learnerId = 'learner-1';
const courseId = 'content-1';
const courseVersionId = 'content-version-1';
const lessonVersionId = 'lesson-version-1';
const practiceKey = 'practice:sort';
const submittedAt = new Date('2026-12-05T10:00:00.000Z');

function fixtureRow(overrides: Record<string, unknown> = {}) {
  return {
    id: 'submission-1',
    enrollmentId: 'enrollment-1',
    enrollment: { userId: learnerId },
    courseId,
    courseVersionId,
    lessonVersionId,
    practiceKey,
    creatorId,
    courseTitle: 'Bubble Sort',
    practiceTitle: 'Explain the algorithm',
    practicePrompt: 'Explain how this algorithm sorts values.',
    practiceSuccessCriteria: ['Explain the loop invariant.'],
    attemptNumber: 1,
    textContent: 'It compares adjacent values.',
    linkUrl: null,
    requestHash: 'hash-1',
    submissionIdempotencyKey: 'request-00000001',
    status: 'SUBMITTED',
    reviewerId: null,
    reviewNotes: null,
    submittedAt,
    reviewedAt: null,
    createdAt: submittedAt,
    updatedAt: submittedAt,
    ...overrides,
  };
}

function createPrisma(initialRows: ReturnType<typeof fixtureRow>[] = []) {
  const rows = [...initialRows];
  const enrollment = { id: 'enrollment-1', userId: learnerId, courseId, courseVersionId, revokedAt: null };
  const matches = (actual: unknown, expected: unknown) => actual instanceof Date && expected instanceof Date
    ? actual.getTime() === expected.getTime()
    : actual === expected;
  const findOne = (where: Record<string, unknown>) => {
    if ('id' in where) return rows.find((row) => row.id === where.id) ?? null;
    if ('submissionIdempotencyKey' in where) return rows.find((row) => row.submissionIdempotencyKey === where.submissionIdempotencyKey) ?? null;
    return null;
  };
  const model = {
    findUnique: vi.fn(async ({ where }: { where: Record<string, unknown> }) => findOne(where)),
    findFirst: vi.fn(async ({ where }: { where: Record<string, unknown> }) => rows
      .filter((row) => Object.entries(where).every(([key, value]) => matches((row as any)[key], value)))
      .sort((a, b) => b.attemptNumber - a.attemptNumber)[0] ?? null),
    findMany: vi.fn(async ({ where }: { where: Record<string, unknown> }) => rows
      .filter((row) => Object.entries(where).every(([key, value]) => matches((row as any)[key], value)))
      .sort((a, b) => b.attemptNumber - a.attemptNumber)),
    create: vi.fn(async ({ data }: { data: Record<string, unknown> }) => {
      const row = fixtureRow({ ...data, id: `submission-${rows.length + 1}`, submittedAt: new Date(), createdAt: new Date(), updatedAt: new Date() });
      rows.push(row as ReturnType<typeof fixtureRow>);
      return row;
    }),
    updateMany: vi.fn(async ({ where, data }: { where: Record<string, unknown>; data: Record<string, unknown> }) => {
      const row = rows.find((candidate) => Object.entries(where).every(([key, value]) => matches((candidate as any)[key], value)));
      if (!row) return { count: 0 };
      Object.assign(row, data);
      return { count: 1 };
    }),
  };
  const prisma = {
    enrollment: { findUnique: vi.fn().mockResolvedValue(enrollment) },
    creatorPracticeSubmission: model,
    $queryRaw: vi.fn(async () => []),
    $transaction: vi.fn(async (work: (tx: unknown) => Promise<unknown>) => work({
      enrollment: { findUnique: vi.fn().mockResolvedValue(enrollment) },
      creatorPracticeSubmission: model,
    })),
  };
  return { prisma, rows, model };
}

function createVersion() {
  return {
    id: courseVersionId,
    courseId,
    versionNumber: 1,
    status: 'PUBLISHED',
    title: 'Bubble Sort',
    description: null,
    completionPolicy: { schemaVersion: 1, evaluatorVersion: 'v1', requiredLessonKeys: [], requiredAssessmentKeys: [] },
    creatorContentDocument: {
      title: 'Bubble Sort',
      description: 'A lesson about sorting.',
      priceVnd: 0,
      lesson: { stableLessonKey: 'lesson:bubble-sort', title: 'Bubble Sort', format: 'ARTICLE', source: { kind: 'TEXT', body: 'Lesson text.' } },
      attachments: [],
      practice: [{
        key: practiceKey,
        title: 'Explain the algorithm',
        prompt: 'Explain how this algorithm sorts values.',
        successCriteria: ['Explain the loop invariant.'],
        starterMaterials: [],
        order: 0,
      }],
    },
    sections: [{ id: 'section-1', stableSectionKey: 'section:main', title: 'Main', order: 0, lessons: [{
      id: lessonVersionId,
      stableLessonKey: 'lesson:bubble-sort',
      title: 'Bubble Sort',
      order: 0,
      type: 'ARTICLE',
      videoSource: null,
      mediaAssetId: null,
      videoUrl: null,
      content: 'Lesson text.',
      duration: 1,
      isRequired: true,
      isFree: true,
      completionRule: { type: 'ACKNOWLEDGE' },
    }] }],
  };
}

function serviceWithRows(initialRows: ReturnType<typeof fixtureRow>[] = []) {
  const state = createPrisma(initialRows);
  return { ...state, service: new CreatorPracticeSubmissionService(state.prisma as never) };
}

function submissionInput(overrides: Record<string, unknown> = {}) {
  return {
    actorId: learnerId,
    courseId,
    practiceKey,
    idempotencyKey: 'request-00000001',
    traceId: 'practice-submit-test',
    input: { courseVersionId, lessonVersionId, textContent: 'It compares adjacent values.' },
    ...overrides,
  } as any;
}

describe('CreatorPracticeSubmissionService', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    clients.getCourseById.mockResolvedValue({
      id: courseId, title: 'Bubble Sort', instructorId: creatorId, creatorResourceKind: 'CONTENT', servingStatus: 'AVAILABLE',
    });
    clients.getCourseVersionById.mockResolvedValue(createVersion());
    clients.getCreatorCourseCatalog.mockResolvedValue([{ id: courseId, title: 'Bubble Sort' }]);
    clients.getUsersBatch.mockResolvedValue({ [learnerId]: { name: 'Learner One', email: 'learner@example.test', username: null, role: 'LEARNER' } });
    clients.checkCreatorMutationEligibility.mockResolvedValue({ allowed: true });
  });

  it('creates an answer against the learner enrollment and exact published practice snapshot', async () => {
    const { service, prisma, rows } = serviceWithRows();

    const result = await service.submit(submissionInput());

    expect(result).toMatchObject({ submission: {
      courseId,
      courseVersionId,
      lessonVersionId,
      practiceKey,
      attemptNumber: 1,
      status: 'SUBMITTED',
      textContent: 'It compares adjacent values.',
    }, replayed: false });
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ creatorId, practiceTitle: 'Explain the algorithm', practicePrompt: 'Explain how this algorithm sorts values.' });
    expect(prisma.$transaction).toHaveBeenCalledWith(expect.any(Function), { isolationLevel: 'Serializable', maxWait: 10_000, timeout: 10_000 });
  });

  it('accepts a published practice update without repinning the enrollment', async () => {
    const { service, rows } = serviceWithRows();
    const latest = { ...createVersion(), id: 'latest-version', sections: createVersion().sections.map(section => ({ ...section, lessons: section.lessons.map(lesson => ({ ...lesson, id: 'latest-lesson' })) })) };
    clients.getCourseVersionById.mockImplementation(async (id: string) => id === 'latest-version' ? latest : createVersion());
    const result = await service.submit(submissionInput({ input: { courseVersionId: 'latest-version', lessonVersionId: 'latest-lesson', textContent: 'The updated answer.' } }));
    expect(result.submission).toMatchObject({ courseVersionId: 'latest-version', lessonVersionId: 'latest-lesson', status: 'SUBMITTED' });
    expect(rows[0].enrollmentId).toBe('enrollment-1');
  });

  it('replays the exact idempotent request but rejects key reuse with a different answer', async () => {
    const { service } = serviceWithRows();

    const first = await service.submit(submissionInput());
    await expect(service.submit(submissionInput())).resolves.toMatchObject({ submission: { id: first.submission.id }, replayed: true });
    await expect(service.submit(submissionInput({ input: { courseVersionId, lessonVersionId, textContent: 'A different answer.' } })))
      .rejects.toMatchObject({ statusCode: 409, code: 'IDEMPOTENCY_CONFLICT' });
  });

  it('allows a new immutable attempt only after revision is requested', async () => {
    const prior = fixtureRow({ status: 'NEEDS_REVISION', reviewNotes: 'Explain why adjacent values are compared.' });
    const { service, rows } = serviceWithRows([prior]);

    const result = await service.submit(submissionInput({ idempotencyKey: 'request-00000002', input: { courseVersionId, lessonVersionId, textContent: 'The scan keeps the larger value at the end.' } }));

    expect(result).toMatchObject({ submission: { attemptNumber: 2, status: 'SUBMITTED' }, replayed: false });
    expect(rows[0]).toMatchObject({ id: prior.id, attemptNumber: 1, status: 'NEEDS_REVISION', textContent: 'It compares adjacent values.' });
  });

  it('rejects resubmission while the latest answer is awaiting review', async () => {
    const { service } = serviceWithRows([fixtureRow()]);

    await expect(service.submit(submissionInput({ idempotencyKey: 'request-00000002' })))
      .rejects.toMatchObject({ statusCode: 409, code: 'SUBMISSION_NOT_REVISABLE' });
  });

  it('rejects a source when the enrolled Content snapshot cannot be verified', async () => {
    const { service, prisma } = serviceWithRows();
    prisma.enrollment.findUnique.mockResolvedValueOnce({ id: 'enrollment-1', userId: learnerId, courseId, courseVersionId: 'other-version', revokedAt: null });

    await expect(service.submit(submissionInput())).rejects.toMatchObject({ statusCode: 404, code: 'PRACTICE_NOT_FOUND' });
  });

  it('reviews with a status and note, using an updatedAt compare-and-set without scores', async () => {
    const row = fixtureRow();
    const { service, rows } = serviceWithRows([row]);

    const result = await service.review({
      actorId: creatorId,
      submissionId: row.id,
      traceId: 'practice-review-test',
      input: { status: 'NEEDS_REVISION', reviewNotes: 'Add a test case.', expectedUpdatedAt: row.updatedAt.toISOString() },
    });

    expect(result).toMatchObject({ status: 'NEEDS_REVISION', reviewNotes: 'Add a test case.', attemptNumber: 1 });
    expect(rows[0]).toMatchObject({ status: 'NEEDS_REVISION', reviewNotes: 'Add a test case.', reviewerId: creatorId });
  });

  it('rejects stale review revisions and cross-Creator review', async () => {
    const row = fixtureRow();
    const { service } = serviceWithRows([row]);
    await expect(service.review({
      actorId: creatorId,
      submissionId: row.id,
      traceId: 'practice-review-test',
      input: { status: 'PASSED', expectedUpdatedAt: '2026-12-05T10:00:01.000Z' },
    })).rejects.toMatchObject({ statusCode: 409, code: 'SUBMISSION_CHANGED' });

    clients.getCreatorCourseCatalog.mockResolvedValueOnce([]);
    await expect(service.review({
      actorId: 'other-creator',
      submissionId: row.id,
      traceId: 'practice-review-test',
      input: { status: 'PASSED', expectedUpdatedAt: row.updatedAt.toISOString() },
    })).rejects.toMatchObject({ statusCode: 403, code: 'CREATOR_OWNERSHIP_REQUIRED' });
  });

  it('returns latest-first learner history and a cursor for further queue pages', async () => {
    const older = fixtureRow({ id: 'submission-1', attemptNumber: 1, status: 'NEEDS_REVISION' });
    const latest = fixtureRow({ id: 'submission-2', attemptNumber: 2, status: 'SUBMITTED', updatedAt: new Date('2026-12-05T10:02:00.000Z') });
    const { service, prisma } = serviceWithRows([older, latest]);
    prisma.$queryRaw.mockResolvedValueOnce([
      { ...latest, learnerId, practiceSuccessCriteria: ['Explain the loop invariant.'] },
      { ...fixtureRow({ id: 'submission-3', submittedAt: new Date('2026-12-05T10:03:00.000Z') }), practiceSuccessCriteria: ['Explain the loop invariant.'] },
    ]);

    await expect(service.listMine({ actorId: learnerId, courseId, practiceKey, courseVersionId, lessonVersionId }))
      .resolves.toMatchObject([{ id: 'submission-2', attemptNumber: 2 }, { id: 'submission-1', attemptNumber: 1 }]);
    await expect(service.listCreatorQueue({ actorId: creatorId, traceId: 'practice-queue-test', status: 'SUBMITTED', limit: 1 }))
      .resolves.toMatchObject({ items: [{ learnerName: 'Learner One' }], nextCursor: expect.any(String) });
  });

  it('returns complete version-bound attempt history to the current owning Creator', async () => {
    const older = fixtureRow({ id: 'submission-1', attemptNumber: 1, status: 'NEEDS_REVISION', reviewNotes: 'Add more detail.' });
    const latest = fixtureRow({ id: 'submission-2', attemptNumber: 2, status: 'SUBMITTED', textContent: 'Revised answer.' });
    const { service } = serviceWithRows([older, latest]);

    await expect(service.listCreatorHistory({ actorId: creatorId, submissionId: latest.id, traceId: 'practice-history-test' }))
      .resolves.toMatchObject([
        { id: 'submission-2', attemptNumber: 2, textContent: 'Revised answer.', status: 'SUBMITTED' },
        { id: 'submission-1', attemptNumber: 1, status: 'NEEDS_REVISION', reviewNotes: 'Add more detail.' },
      ]);
  });
});
