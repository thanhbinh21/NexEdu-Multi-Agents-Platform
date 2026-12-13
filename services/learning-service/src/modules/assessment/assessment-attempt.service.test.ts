import { ConflictException } from '@nestjs/common';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const courseClient = vi.hoisted(() => ({ getCourseVersionById: vi.fn() }));
vi.mock('../../infrastructure/clients/course-client.js', async importOriginal => ({
  ...await importOriginal<typeof import('../../infrastructure/clients/course-client.js')>(),
  getCourseVersionById: courseClient.getCourseVersionById,
}));

import { AssessmentAttemptService } from './assessment-attempt.service.js';
import { DeterministicGradingService } from './deterministic-grading.service.js';

function fixture(options: {
  status?: string;
  purpose?: string;
  answers?: Array<{ itemKey: string; selectedKey: string; revision: number }>;
  isPassed?: boolean | null;
  expiresAt?: Date | null;
  submittedAt?: Date | null;
} = {}) {
  const now = new Date('2026-01-01T00:00:00Z');
  const enrollment = { id: 'enrollment-1', userId: 'learner-1', courseId: 'course-1', courseVersionId: 'course-version-1', revokedAt: null };
  const version = {
    id: 'version-1', assessmentId: 'assessment-1', versionNumber: 1, title: 'Assessment', description: null,
    status: 'PUBLISHED', purpose: options.purpose ?? 'KNOWLEDGE_CHECK', contentUnitKey: 'unit-1', conceptKeys: ['concept-1'],
    skillKeys: [], definitionVersion: 'v1', sourceReferences: [], feedbackPolicy: 'ON_SUBMIT', passScore: 80,
    attemptLimit: 3, retryDelaySec: 0, timeLimitSec: null,
    assessment: { courseId: 'course-1' },
    items: [{ id: 'item-1', assessmentVersionId: 'version-1', itemKey: 'Q1', order: 0, prompt: 'Question',
      choices: [{ key: 'A', text: 'A' }, { key: 'B', text: 'B' }], correctKey: 'B', rationale: 'Reason', points: 10 }],
  };
  const attempts: any[] = [{
    id: 'attempt-1', enrollmentId: enrollment.id, assessmentVersionId: version.id, attemptNumber: 1,
    status: options.status ?? 'IN_PROGRESS', scoreEarned: null, totalPoints: null, percentage: null,
    isPassed: options.isPassed ?? null, startedAt: now,
    submittedAt: options.submittedAt === undefined
      ? (['SUBMITTED', 'GRADED'].includes(options.status ?? '') ? now : null)
      : options.submittedAt,
    expiresAt: options.expiresAt ?? null,
    createdAt: now, updatedAt: now,
  }];
  const answers: any[] = (options.answers ?? []).map((answer, index) => ({
    id: `answer-${index + 1}`, attemptId: 'attempt-1', ...answer, savedAt: now,
  }));
  const decisions: any[] = [];
  const objectiveEvidence: any[] = [];
  const queryOrders: string[][] = [];
  const lockTails = new Map<string, Promise<void>>();

  const acquire = async (key: string) => {
    const previous = lockTails.get(key) ?? Promise.resolve();
    let release!: () => void;
    const held = new Promise<void>(resolve => { release = resolve; });
    lockTails.set(key, previous.then(() => held));
    await previous;
    return release;
  };
  const latest = (where: any = {}) => attempts
    .filter(attempt => (!where.enrollmentId || attempt.enrollmentId === where.enrollmentId)
      && (!where.assessmentVersionId || attempt.assessmentVersionId === where.assessmentVersionId))
    .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime())[0] ?? null;
  const readAttempt = (id: string) => {
    const attempt = attempts.find(candidate => candidate.id === id);
    return attempt ? {
      ...attempt,
      enrollment: { ...enrollment },
      assessmentVersion: { ...version, items: version.items.map(item => ({ ...item })) },
      answers: answers.filter(answer => answer.attemptId === id).map(answer => ({ ...answer })),
      gradingDecisions: decisions.filter(decision => decision.attemptId === id).slice().reverse(),
      objectiveEvidence: objectiveEvidence.filter(evidence => evidence.attemptId === id).slice().reverse(),
    } : null;
  };
  const findAttempt = vi.fn(async ({ where, select }: any) => {
    const attempt = attempts.find(candidate => candidate.id === where.id);
    if (!attempt) return null;
    return select?.enrollmentId ? { enrollmentId: attempt.enrollmentId } : readAttempt(where.id);
  });
  const findAnswer = vi.fn(async ({ where }: any) => {
    const key = where.attemptId_itemKey;
    return answers.find(answer => answer.attemptId === key.attemptId && answer.itemKey === key.itemKey) ?? null;
  });
  const createAnswer = vi.fn(async ({ data }: any) => {
    const row = { id: `answer-${answers.length + 1}`, savedAt: now, ...data };
    answers.push(row);
    return { ...row };
  });
  const updateAnswer = vi.fn(async ({ where, data }: any) => {
    const key = where.attemptId_itemKey;
    const row = answers.find(answer => answer.attemptId === key.attemptId && answer.itemKey === key.itemKey)!;
    row.selectedKey = data.selectedKey;
    row.revision += data.revision?.increment ?? 0;
    row.savedAt = data.savedAt ?? now;
    return { ...row };
  });
  const upsertAnswer = vi.fn(async ({ where, create, update }: any) => {
    const key = where.attemptId_itemKey;
    const row = answers.find(answer => answer.attemptId === key.attemptId && answer.itemKey === key.itemKey);
    if (!row) return createAnswer({ data: create });
    return updateAnswer({ where, data: update });
  });
  const createAttempt = vi.fn(async ({ data }: any) => {
    const attempt = { id: `attempt-${attempts.length + 1}`, ...data, createdAt: new Date(), updatedAt: new Date() };
    attempts.push(attempt);
    return { ...attempt };
  });
  const createDecision = vi.fn(async ({ data }: any) => {
    const decision = { id: `decision-${decisions.length + 1}`, gradedAt: new Date(), ...data };
    decisions.push(decision);
    return { ...decision };
  });

  const transaction = vi.fn(async (callback: (tx: any) => unknown) => {
    const releases: Array<() => void> = [];
    const order: string[] = [];
    queryOrders.push(order);
    const tx = {
      $queryRaw: vi.fn(async (strings: TemplateStringsArray) => {
        const sql = strings.join('');
        const table = sql.includes('"enrollments"') ? 'enrollments' : 'assessment_attempts';
        order.push(table);
        releases.push(await acquire(`${table}:${table === 'enrollments' ? enrollment.id : 'attempt-1'}`));
        return [];
      }),
      enrollment: { findUnique: vi.fn(async () => ({ ...enrollment })) },
      assessmentVersion: { findUnique: vi.fn(async () => ({ ...version })) },
      assessmentAttempt: {
        findUnique: findAttempt,
        findFirst: vi.fn(async ({ where }: any) => latest(where)),
        count: vi.fn(async ({ where }: any) => attempts.filter(attempt => attempt.enrollmentId === where.enrollmentId
          && attempt.assessmentVersionId === where.assessmentVersionId).length),
        create: createAttempt,
        update: vi.fn(async ({ where, data }: any) => {
          const attempt = attempts.find(candidate => candidate.id === where.id)!;
          Object.assign(attempt, data);
          return { ...attempt };
        }),
        updateMany: vi.fn(async ({ where, data }: any) => {
          const attempt = attempts.find(candidate => candidate.id === where.id);
          if (!attempt || (where.status?.in && !where.status.in.includes(attempt.status))) return { count: 0 };
          Object.assign(attempt, data);
          return { count: 1 };
        }),
      },
      attemptAnswer: { findUnique: findAnswer, create: createAnswer, update: updateAnswer, upsert: upsertAnswer },
      gradingDecision: {
        findFirst: vi.fn(async ({ where }: any) => decisions.filter(decision => decision.attemptId === where.attemptId).at(-1) ?? null),
        create: createDecision,
      },
      objectiveAssessmentEvidence: {
        findFirst: vi.fn(async () => objectiveEvidence.at(-1) ?? null),
        update: vi.fn(async ({ where, data }: any) => {
          const evidence = objectiveEvidence.find(row => row.id === where.id)!;
          Object.assign(evidence, data);
          return evidence;
        }),
        create: vi.fn(async ({ data }: any) => {
          const evidence = { id: `evidence-${objectiveEvidence.length + 1}`, createdAt: new Date(), ...data };
          objectiveEvidence.push(evidence);
          return evidence;
        }),
      },
    };
    try {
      return await callback(tx);
    } finally {
      for (const release of releases.reverse()) release();
    }
  });
  const prisma = {
    $transaction: transaction,
    enrollment: { findUnique: vi.fn(async () => ({ ...enrollment })) },
    assessmentVersion: { findUnique: vi.fn(async () => ({ ...version })) },
    assessmentAttempt: {
      findUnique: findAttempt,
      findFirst: vi.fn(async ({ where }: any) => latest(where)),
      count: vi.fn(async ({ where }: any) => attempts.filter(attempt => attempt.enrollmentId === where.enrollmentId
        && attempt.assessmentVersionId === where.assessmentVersionId).length),
      create: createAttempt,
      updateMany: vi.fn(async ({ where, data }: any) => {
        const attempt = attempts.find(candidate => candidate.id === where.id);
        if (!attempt || (where.status?.in && !where.status.in.includes(attempt.status))) return { count: 0 };
        Object.assign(attempt, data);
        return { count: 1 };
      }),
    },
    attemptAnswer: { findUnique: findAnswer, upsert: upsertAnswer },
    gradingDecision: { findFirst: vi.fn(async ({ where }: any) => decisions.filter(decision => decision.attemptId === where.attemptId).at(-1) ?? null) },
  };
  return { prisma, state: { enrollment, version, attempts, answers, decisions, objectiveEvidence }, queryOrders, createAttempt, createAnswer, updateAnswer, createDecision };
}

const answerInput = (selectedKey: string, revision: number) => ({ itemKey: 'Q1', selectedKey, revision });

describe('assessment attempt concurrency and recovery', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    courseClient.getCourseVersionById.mockResolvedValue({ courseId: 'course-1', completionPolicy: { requiredAssessmentKeys: ['version-1'] } });
  });

  it.each([
    { name: 'first answer insert', initial: [], revision: 0, expectedRevision: 1 },
    { name: 'existing answer update', initial: [{ itemKey: 'Q1', selectedKey: 'A', revision: 1 }], revision: 1, expectedRevision: 2 },
  ])('allows only one concurrent save to claim a revision ($name)', async ({ initial, revision, expectedRevision }) => {
    const db = fixture({ answers: initial });
    const service = new AssessmentAttemptService(db.prisma as never, {} as never, {} as never);

    const results = await Promise.allSettled([
      service.saveAnswer('learner-1', 'attempt-1', answerInput('A', revision)),
      service.saveAnswer('learner-1', 'attempt-1', answerInput('B', revision)),
    ]);

    expect(results.filter(result => result.status === 'fulfilled')).toHaveLength(1);
    const rejected = results.find(result => result.status === 'rejected') as PromiseRejectedResult;
    expect(rejected.reason).toBeInstanceOf(ConflictException);
    expect(db.state.answers).toHaveLength(1);
    expect(db.state.answers[0].revision).toBe(expectedRevision);
    expect(db.queryOrders).toHaveLength(2);
    expect(db.queryOrders.every(order => order.join(',') === 'enrollments,assessment_attempts')).toBe(true);
  });

  it('grades the answer saved before submit, and rejects a save that loses the submit lock', async () => {
    const db = fixture({ purpose: 'KNOWLEDGE_CHECK', answers: [{ itemKey: 'Q1', selectedKey: 'A', revision: 1 }] });
    const gradedAnswers: Array<Array<{ itemKey: string; selectedKey: string }>> = [];
    const grader = { gradeAttempt: vi.fn(async (_id: string, answers: Array<{ itemKey: string; selectedKey: string }>) => {
      gradedAnswers.push(answers);
      const attempt = db.state.attempts[0];
      attempt.status = 'GRADED';
      const decision = { id: 'decision-1', attemptId: attempt.id, totalPoints: 10, scoreEarned: 0, percentage: 0,
        isPassed: false, gradedBy: 'SYSTEM_DETERMINISTIC', supersedesDecisionId: null, itemResults: [], gradedAt: new Date().toISOString() };
      db.state.decisions.push({ ...decision, gradedAt: new Date() });
      return decision;
    }) };
    const service = new AssessmentAttemptService(db.prisma as never, grader as never, {} as never);

    const results = await Promise.allSettled([
      service.saveAnswer('learner-1', 'attempt-1', answerInput('B', 1)),
      service.submitAttempt('learner-1', 'attempt-1', 'trace-1'),
    ]);

    expect(results.some(result => result.status === 'fulfilled')).toBe(true);
    expect(gradedAnswers).toHaveLength(1);
    expect(gradedAnswers[0]).toEqual([{ itemKey: 'Q1', selectedKey: db.state.answers[0].selectedKey }]);
    expect(db.state.attempts[0].status).toBe('GRADED');
    expect(db.queryOrders.every(order => order.join(',') === 'enrollments,assessment_attempts')).toBe(true);
  });

  it('commits expiry once and never expires a graded attempt', async () => {
    const expired = fixture({ expiresAt: new Date('2025-12-31T23:59:00Z'), answers: [{ itemKey: 'Q1', selectedKey: 'B', revision: 1 }] });
    const service = new AssessmentAttemptService(expired.prisma as never, { gradeAttempt: vi.fn() } as never, {} as never);

    const results = await Promise.allSettled([
      service.saveAnswer('learner-1', 'attempt-1', answerInput('A', 1)),
      service.submitAttempt('learner-1', 'attempt-1', 'trace-1'),
    ]);

    expect(results.filter(result => result.status === 'rejected')).toHaveLength(2);
    expect(expired.state.attempts[0].status).toBe('EXPIRED');
    expect(expired.queryOrders.every(order => order.join(',') === 'enrollments,assessment_attempts')).toBe(true);

    const graded = fixture({ status: 'GRADED', purpose: 'KNOWLEDGE_CHECK', isPassed: true,
      expiresAt: new Date('2025-12-31T23:59:00Z'), answers: [{ itemKey: 'Q1', selectedKey: 'B', revision: 1 }] });
    graded.state.decisions.push({ id: 'decision-1', attemptId: 'attempt-1', totalPoints: 10, scoreEarned: 10,
      percentage: 100, isPassed: true, gradedBy: 'SYSTEM_DETERMINISTIC', supersedesDecisionId: null,
      itemResults: [], gradedAt: new Date() });
    await new AssessmentAttemptService(graded.prisma as never, { gradeAttempt: vi.fn() } as never, {} as never)
      .submitAttempt('learner-1', 'attempt-1', 'trace-1');
    expect(graded.state.attempts[0].status).toBe('GRADED');
  });

  it('retries grading for SUBMITTED and reuses GRADED results while reconciling completion', async () => {
    const submitted = fixture({ status: 'SUBMITTED', purpose: 'COURSE_COMPLETION', answers: [{ itemKey: 'Q1', selectedKey: 'B', revision: 1 }] });
    const decision = { id: 'decision-1', attemptId: 'attempt-1', totalPoints: 10, scoreEarned: 10, percentage: 100,
      isPassed: true, gradedBy: 'SYSTEM_DETERMINISTIC', supersedesDecisionId: null, itemResults: [], gradedAt: new Date().toISOString() };
    const grader = { gradeAttempt: vi.fn().mockRejectedValueOnce(new Error('temporary grader failure')).mockImplementationOnce(async () => {
      submitted.state.attempts[0].status = 'GRADED';
      submitted.state.attempts[0].isPassed = true;
      submitted.state.decisions.push({ ...decision, gradedAt: new Date() });
      return decision;
    }) };
    const completion = { reconcileEnrollment: vi.fn().mockResolvedValue({ decision: { outcome: 'COMPLETED' } }) };
    const service = new AssessmentAttemptService(submitted.prisma as never, grader as never, completion as never);

    await expect(service.submitAttempt('learner-1', 'attempt-1', 'trace-1')).rejects.toThrow('temporary grader failure');
    await service.submitAttempt('learner-1', 'attempt-1', 'trace-1');
    await service.submitAttempt('learner-1', 'attempt-1', 'trace-1');

    expect(grader.gradeAttempt).toHaveBeenCalledTimes(2);
    expect(completion.reconcileEnrollment).toHaveBeenCalledTimes(2);
    expect(submitted.state.decisions).toHaveLength(1);
    expect(submitted.state.attempts[0].status).toBe('GRADED');
  });

  it('reopens a submitted attempt for recovery and requires an explicit retry after a failed result', async () => {
    const submitted = fixture({ status: 'SUBMITTED', answers: [{ itemKey: 'Q1', selectedKey: 'B', revision: 1 }] });
    const decision = { id: 'decision-1', attemptId: 'attempt-1', totalPoints: 10, scoreEarned: 10, percentage: 100,
      isPassed: true, gradedBy: 'SYSTEM_DETERMINISTIC', supersedesDecisionId: null, itemResults: [], gradedAt: new Date().toISOString() };
    const grader = { gradeAttempt: vi.fn(async () => {
      submitted.state.attempts[0].status = 'GRADED';
      submitted.state.attempts[0].isPassed = true;
      submitted.state.decisions.push({ ...decision, gradedAt: new Date() });
      return decision;
    }) };
    const service = new AssessmentAttemptService(submitted.prisma as never, grader as never, {} as never);

    const recovered = await service.startAttempt('learner-1', 'version-1');

    expect(recovered.attempt).toMatchObject({ id: 'attempt-1', status: 'GRADED' });
    expect(submitted.state.attempts).toHaveLength(1);
    expect(grader.gradeAttempt).toHaveBeenCalledOnce();

    const failed = fixture({ status: 'GRADED', isPassed: false });
    failed.state.decisions.push({ id: 'decision-1', attemptId: 'attempt-1', totalPoints: 10, scoreEarned: 0,
      percentage: 0, isPassed: false, gradedBy: 'SYSTEM_DETERMINISTIC', supersedesDecisionId: null,
      itemResults: [], gradedAt: new Date() });
    const retryService = new AssessmentAttemptService(failed.prisma as never, {} as never, {} as never);
    const existing = await retryService.startAttempt('learner-1', 'version-1');
    const retried = await retryService.startAttempt('learner-1', 'version-1', true);

    expect(existing.attempt).toMatchObject({ id: 'attempt-1', status: 'GRADED' });
    expect(retried.attempt).toMatchObject({ id: 'attempt-2', status: 'IN_PROGRESS', attemptNumber: 2 });
    expect(failed.state.attempts).toHaveLength(2);

    const passed = fixture({ status: 'GRADED', isPassed: true });
    const passedRetry = new AssessmentAttemptService(passed.prisma as never, {} as never, {} as never);
    await passedRetry.startAttempt('learner-1', 'version-1', true);
    expect(passed.state.attempts).toHaveLength(2);
  });
});

describe('deterministic assessment grading', () => {
  it('creates one system decision from the persisted answer snapshot under concurrent retries', async () => {
    const db = fixture({ status: 'SUBMITTED', purpose: 'COURSE_COMPLETION', answers: [{ itemKey: 'Q1', selectedKey: 'B', revision: 1 }] });
    const grader = new DeterministicGradingService(db.prisma as never);

    const results = await Promise.all([
      grader.gradeAttempt('attempt-1', [{ itemKey: 'Q1', selectedKey: 'A' }]),
      grader.gradeAttempt('attempt-1', [{ itemKey: 'Q1', selectedKey: 'A' }]),
    ]);

    expect(db.state.decisions).toHaveLength(1);
    expect(results[0].id).toBe(results[1].id);
    expect(results[0]).toMatchObject({ scoreEarned: 10, percentage: 100, isPassed: true });
    expect((results[0].itemResults as any[])[0]).toMatchObject({ itemKey: 'Q1', selectedKey: 'B', isCorrect: true });
    expect(db.queryOrders.every(order => order.join(',') === 'enrollments,assessment_attempts')).toBe(true);
  });

  it('keeps instructor regrades append-only and links the prior decision', async () => {
    const db = fixture({ status: 'GRADED', purpose: 'COURSE_COMPLETION', answers: [{ itemKey: 'Q1', selectedKey: 'B', revision: 1 }] });
    db.state.decisions.push({ id: 'system-decision', attemptId: 'attempt-1', totalPoints: 10, scoreEarned: 10,
      percentage: 100, isPassed: true, gradedBy: 'SYSTEM_DETERMINISTIC', supersedesDecisionId: null,
      itemResults: [], gradedAt: new Date() });
    const grader = new DeterministicGradingService(db.prisma as never);

    await grader.gradeAttempt('attempt-1', [{ itemKey: 'Q1', selectedKey: 'A' }], 'INSTRUCTOR_REGRADE');

    expect(db.state.decisions).toHaveLength(2);
    expect(db.state.decisions[0].id).toBe('system-decision');
    expect(db.state.decisions[1]).toMatchObject({ gradedBy: 'INSTRUCTOR_REGRADE', supersedesDecisionId: 'system-decision' });
  });

  it('requires a persisted submission timestamp when the enrollment is revoked', async () => {
    const accepted = fixture({ status: 'SUBMITTED', purpose: 'COURSE_COMPLETION', answers: [{ itemKey: 'Q1', selectedKey: 'B', revision: 1 }] });
    accepted.state.enrollment.revokedAt = new Date();
    const grader = new DeterministicGradingService(accepted.prisma as never);

    const result = await grader.gradeAttempt('attempt-1', []);

    expect(result).toMatchObject({ percentage: 100, isPassed: true });
    expect(accepted.state.decisions).toHaveLength(1);

    const unsubmitted = fixture({ status: 'SUBMITTED', purpose: 'COURSE_COMPLETION', submittedAt: null });
    unsubmitted.state.enrollment.revokedAt = new Date();
    const blocked = new DeterministicGradingService(unsubmitted.prisma as never);
    await expect(blocked.gradeAttempt('attempt-1', [])).rejects.toMatchObject({ status: 403 });
    expect(unsubmitted.state.decisions).toHaveLength(0);
  });
});
