import { describe, expect, it, vi } from 'vitest';
import { GoalPackController, hasPrerequisiteCycle, validateGoalPackReadiness, validateStructuredRequirements } from '../../src/goal-pack/goal-pack.controller.js';

function response() {
  const result: any = { statusCode: 0, body: null };
  result.status = (code: number) => { result.statusCode = code; return result; };
  result.json = (body: unknown) => { result.body = body; return body; };
  return result;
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
            courseVersion: { id: 'course-version-1', courseId: 'course-1', status: 'PUBLISHED' },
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
          requirements: [{ claimKey: 'claim-a', unitKeys: ['UNIT_A'], criteria: [{ key: 'criterion-a', source: 'OBJECTIVE', itemKeys: ['Q1'] }] }],
          pack: { ownerId: 'owner-1' },
          units: [{
            key: 'UNIT_A', prerequisiteKeys: [], courseId: 'course-1', courseVersionId: 'course-version-1',
            course: { id: 'course-1', status: 'PUBLISHED' },
            courseVersion: { id: 'course-version-1', courseId: 'course-1', status: 'PUBLISHED' },
            assessmentBlueprint: { claims: ['claim-a'], rubric: [{ criterion: 'x', evidence: 'y' }] },
            sourceReferences: [{ uri: 'https://example.com/source', version: '2026' }],
          }],
        }),
        updateMany: vi.fn(async () => ({ count: 1 })),
        update: vi.fn(async () => ({ id: 'version-2', version: 2, status: 'PUBLISHED', publishedAt: new Date('2026-09-06T00:00:00.000Z') })),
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
    expect(prisma.goalLearningPackVersion.updateMany).toHaveBeenCalledWith({ where: { packId: 'pack-1', status: 'PUBLISHED' }, data: { status: 'RETIRED' } });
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
