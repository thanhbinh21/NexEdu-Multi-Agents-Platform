import { describe, expect, it, vi } from 'vitest';

vi.mock('../../src/infrastructure/clients/learning-client.js', () => ({
  fetchGoalPackProducerPreflight: vi.fn(),
}));

import { fetchGoalPackProducerPreflight } from '../../src/infrastructure/clients/learning-client.js';
import { GoalPackController } from '../../src/modules/legacy-compat/goal-pack/goal-pack.controller.js';

function response() {
  const result: any = { statusCode: 0, body: null };
  result.status = (code: number) => { result.statusCode = code; return result; };
  result.json = (body: unknown) => { result.body = body; return body; };
  return result;
}

function request() {
  return {
    params: { versionId: 'version-1' },
    headers: { 'x-user-id': 'creator-a', 'x-user-role': 'CREATOR', 'x-trace-id': 'trace-preflight' },
    query: {}, method: 'GET', url: '/api/creator/goal-pack-versions/version-1/preflight',
  } as any;
}

function version(criteria: Record<string, unknown>) {
  return {
    id: 'version-1', packId: 'pack-1', version: 1, goalId: 'FOUNDATION', title: 'Pack', description: null,
    status: 'DRAFT', targetClaims: ['claim-a'], requirements: [{ claimKey: 'claim-a', courseOutcome: 'Outcome A', unitKeys: ['UNIT_A'], criteria: [criteria] }],
    pack: { key: 'PACK', ownerId: 'creator-a' },
    units: [{
      key: 'UNIT_A', courseId: 'course-1', courseVersionId: 'course-version-1',
      courseVersion: { id: 'course-version-1', courseId: 'course-1', status: 'PUBLISHED', completionPolicy: { outcomeMappings: [{ outcome: 'Outcome A', lessonKeys: ['lesson:a'] }] } },
      lessonVersion: { stableLessonKey: 'lesson:a', sectionVersion: { courseVersionId: 'course-version-1' } },
      assessmentBlueprint: { claims: ['claim-a'], rubric: [{ criterion: 'criterion', evidence: 'evidence' }] },
      sourceReferences: [{ uri: 'https://example.com', version: 'v1' }],
    }],
  };
}

describe('Creator goal pack preflight', () => {
  it('blocks a locally complete claim when producer identity is missing', async () => {
    const prisma: any = { goalLearningPackVersion: { findUnique: vi.fn(async () => version({ key: 'criterion-a', source: 'OBJECTIVE', itemKeys: ['Q1'] })) } };
    const controller = new GoalPackController(prisma);
    const res = response();

    await controller.preflightCreatorDraft(request(), res);

    expect(res.statusCode).toBe(200);
    expect(res.body.data.status).toBe('BLOCKED');
    expect(res.body.data.blockers.some((item: { code?: string; reason: string }) => item.code === 'OBJECTIVE_PRODUCER_VERSION_REQUIRED' && item.reason.includes('producerVersionId'))).toBe(true);
    expect(fetchGoalPackProducerPreflight).not.toHaveBeenCalled();
  });

  it('keeps stale or withdrawn producer versions blocked with a structured reason', async () => {
    vi.mocked(fetchGoalPackProducerPreflight).mockResolvedValue({
      available: true,
      status: 'BLOCKED',
      blockers: [{ source: 'OBJECTIVE', referenceId: 'assessment-version-1', reason: 'Published assessment version không tồn tại hoặc đã bị withdraw' }],
      resolved: { objective: [], practical: [], retrieval: [] },
    });
    const prisma: any = { goalLearningPackVersion: { findUnique: vi.fn(async () => version({ key: 'criterion-a', source: 'OBJECTIVE', producerVersionId: 'assessment-version-1', itemKeys: ['Q1'] })) } };
    const res = response();

    await new GoalPackController(prisma).preflightCreatorDraft(request(), res);

    expect(res.statusCode).toBe(200);
    expect(res.body.data.status).toBe('BLOCKED');
    expect(res.body.data.blockers).toContainEqual(expect.objectContaining({ source: 'OBJECTIVE', referenceId: 'assessment-version-1', code: 'OBJECTIVE_PRODUCER_NOT_READY' }));
  });

  it('returns READY only when the Learning producer contract resolves the pinned reference', async () => {
    vi.mocked(fetchGoalPackProducerPreflight).mockResolvedValue({
      available: true, status: 'READY', blockers: [], resolved: { objective: ['assessment-version-1'], practical: [], retrieval: [] },
    });
    const prisma: any = { goalLearningPackVersion: { findUnique: vi.fn(async () => ({ ...version({ key: 'criterion-a', source: 'OBJECTIVE', producerVersionId: 'assessment-version-1', itemKeys: ['Q1'] }), updatedAt: new Date() })) } };
    const controller = new GoalPackController(prisma);
    const res = response();

    await controller.preflightCreatorDraft(request(), res);

    expect(res.statusCode).toBe(200);
    expect(res.body.data.status).toBe('READY');
    expect(vi.mocked(fetchGoalPackProducerPreflight)).toHaveBeenCalledWith({
      objective: [{ versionId: 'assessment-version-1', courseId: 'course-1', courseVersionId: 'course-version-1', unitKeys: ['UNIT_A'], itemKeys: ['Q1'] }],
      practical: [], retrieval: [],
    }, 'trace-preflight');
  });
});
