import { describe, expect, it, vi } from 'vitest';
vi.mock('../../src/infrastructure/clients/auth-client.js', () => ({ checkCreatorMutationEligibility: vi.fn(async () => ({ allowed: true })) }));
vi.mock('../../src/infrastructure/clients/learning-client.js', () => ({ fetchGoalPackProducerPreflight: vi.fn() }));
import { GoalPackController } from '../../src/modules/legacy-compat/goal-pack/goal-pack.controller.js';
import { creatorContributionContentHash } from '../../src/modules/legacy-compat/goal-pack/contribution-review.js';
import { fetchGoalPackProducerPreflight } from '../../src/infrastructure/clients/learning-client.js';

function version(): any {
  const source = { uri: 'https://example.test/reference', title: 'Reference', version: '1', reviewedAt: '2026-10-03T00:00:00.000Z', useBasis: 'REFERENCE_LINK_ONLY', attribution: 'External linked source' };
  const v: any = {
    id: 'contribution-v1', packId: 'pack', version: 1, status: 'DRAFT', updatedAt: new Date('2026-10-03T15:00:00.000Z'),
    pack: { id: 'pack', key: 'CONTRIBUTION', ownerId: 'creator', isFoundation: false }, title: 'Contribution', description: null,
    goalId: 'FOUNDATION', targetClaims: [], requirements: [], prerequisites: [], sourceReferences: [source], lifecycleEvents: [],
    contributionMetadata: { schemaVersion: 1, author: { kind: 'CREATOR', id: 'creator', displayName: 'Creator' }, scopeSummary: 'Optional explanation',
      rights: { basis: 'ORIGINAL_CREATOR_CONTENT', evidenceReference: 'Attestation', hostingGranted: true, retainPublishedVersions: true, maintenanceAllowed: false, terms: 'Retain revisions while lawful' },
      relations: [{ kind: 'ALTERNATIVE_EXPLANATION', foundationPackVersionId: 'foundation-v6', foundationUnitId: 'foundation-o3', rationale: 'Exact O3 alternative' }] },
    units: [{ id: 'unit', key: 'EXAMPLE', order: 0, prerequisiteKeys: [], sourceReferences: [source], assessmentBlueprint: { claims: [], rubric: [] }, courseId: null, courseVersionId: null, lessonVersionId: null }],
  };
  v.internalReview = { authority: 'NEXEDU_EDITORIAL', reviewerId: 'admin', reviewedAt: '2026-10-03T15:00:00.000Z', contentHash: creatorContributionContentHash(v), note: 'Exact technical fixture review', relationDecisions: [{ relationIndex: 0, status: 'ACCEPTED', note: 'Exact relation' }] };
  return v;
}
function response(): any {
  const r: any = { statusCode: 0, body: null }; r.status = (code: number) => { r.statusCode = code; return r; }; r.json = (body: unknown) => { r.body = body; return r; }; return r;
}
function setup(initial: any, current = initial, targetAvailable = true) {
  const events: string[] = [];
  const tx: any = {
    $queryRaw: vi.fn(async () => { events.push('parent-locks'); return []; }),
    goalLearningPack: { update: vi.fn(async () => ({})) },
    goalLearningPackVersion: {
      findUnique: vi.fn(async () => { events.push('fresh-snapshot'); return current; }),
      findMany: vi.fn(async ({ where }: any) => where.id?.in ? (targetAvailable ? [{ id: 'foundation-v6', status: 'PUBLISHED', pack: { isFoundation: true }, units: [{ id: 'foundation-o3' }] }] : []) : [{ id: 'prior-v0', lifecycleEvents: [] }]),
      updateMany: vi.fn(async () => { events.push('publication'); return { count: 1 }; }),
      update: vi.fn(async () => ({})),
      findUniqueOrThrow: vi.fn(async () => ({ ...current, status: 'PUBLISHED' })),
    },
  };
  const prisma: any = { goalLearningPackVersion: { findUnique: vi.fn(async () => initial) }, $transaction: vi.fn(async (fn: any) => fn(tx)) };
  const req: any = { params: { versionId: initial.id }, headers: { 'x-user-id': 'creator', 'x-user-role': 'CREATOR' }, body: { expectedUpdatedAt: initial.updatedAt.toISOString() } };
  return { controller: new GoalPackController(prisma), prisma, tx, events, req, res: response() };
}
describe('Exact contribution publication transaction', () => {
  it('locks parents before fresh snapshot and publishes only reviewed claimless bytes with explicit replacement lineage', async () => {
    const s = setup(version()); await s.controller.publishPack(s.req, s.res);
    expect(s.res.statusCode).toBe(200); expect(s.events).toEqual(['parent-locks', 'fresh-snapshot', 'publication']);
    expect(s.tx.goalLearningPackVersion.updateMany).toHaveBeenCalledWith(expect.objectContaining({ where: expect.objectContaining({ updatedAt: s.req.body.expectedUpdatedAt ? new Date(s.req.body.expectedUpdatedAt) : undefined }) }));
    expect(s.tx.goalLearningPackVersion.update).toHaveBeenCalledWith(expect.objectContaining({ data: expect.objectContaining({ status: 'RETIRED', replacementVersionId: 'contribution-v1' }) }));
    expect(fetchGoalPackProducerPreflight).not.toHaveBeenCalled();
  });
  it.each(['timestamp', 'bytes', 'review', 'relation'])('denies changed %s after preflight without a publication write', async (kind) => {
    const initial = version(); const current = structuredClone(initial);
    if (kind === 'timestamp') current.updatedAt = new Date('2026-10-03T15:00:01.000Z');
    if (kind === 'bytes') current.title = 'Concurrent edit';
    if (kind === 'review') current.internalReview = {};
    const s = setup(initial, current, kind !== 'relation'); await s.controller.publishPack(s.req, s.res);
    expect(s.res.statusCode).toBe(kind === 'relation' ? 400 : 409);
    expect(s.tx.goalLearningPackVersion.updateMany).not.toHaveBeenCalled();
    expect(s.tx.goalLearningPack.update).not.toHaveBeenCalled();
  });
  it.each(['missing-review', 'unknown-rights', 'claimful', 'stale'])('holds %s before transaction and producer calls', async (kind) => {
    const v = version(); if (kind === 'missing-review') v.internalReview = {};
    if (kind === 'unknown-rights') v.contributionMetadata.rights.basis = 'UNKNOWN';
    if (kind === 'claimful') v.targetClaims = ['mastery'];
    const s = setup(v); if (kind === 'stale') s.req.body.expectedUpdatedAt = '2000-01-01T00:00:00.000Z';
    await s.controller.publishPack(s.req, s.res);
    expect(s.res.statusCode).toBe(['unknown-rights', 'claimful'].includes(kind) ? 400 : 409);
    expect(s.prisma.$transaction).not.toHaveBeenCalled(); expect(fetchGoalPackProducerPreflight).not.toHaveBeenCalled();
  });
});

describe('Contribution editorial command authority', () => {
  it('binds the Admin reviewer and content hash after locking the exact relation parents', async () => {
    const v = version(); const s = setup(v);
    s.req.headers['x-user-id'] = 'admin'; s.req.headers['x-user-role'] = 'ADMIN';
    s.req.body = { expectedUpdatedAt: v.updatedAt.toISOString(), note: 'Technical fixture exact revision review', relationDecisions: v.internalReview.relationDecisions };
    await s.controller.reviewContributionDraft(s.req, s.res);
    expect(s.res.statusCode).toBe(200);
    expect(s.events).toEqual(['parent-locks', 'fresh-snapshot', 'publication']);
    expect(s.tx.goalLearningPackVersion.updateMany).toHaveBeenCalledWith(expect.objectContaining({ data: expect.objectContaining({ internalReview: expect.objectContaining({ reviewerId: 'admin', authority: 'NEXEDU_EDITORIAL', contentHash: creatorContributionContentHash(v) }) }) }));
  });
  it.each(['self', 'stale', 'invalid-target'])('denies %s editorial review without recording approval', async (kind) => {
    const v = version(); const s = setup(v, v, kind !== 'invalid-target');
    s.req.headers['x-user-id'] = kind === 'self' ? 'creator' : 'admin'; s.req.headers['x-user-role'] = 'ADMIN';
    s.req.body = { expectedUpdatedAt: kind === 'stale' ? '2000-01-01T00:00:00.000Z' : v.updatedAt.toISOString(), note: 'Technical fixture exact revision review', relationDecisions: v.internalReview.relationDecisions };
    await s.controller.reviewContributionDraft(s.req, s.res);
    expect(s.res.statusCode).toBe(kind === 'self' ? 403 : kind === 'stale' ? 409 : 400);
    expect(s.tx.goalLearningPackVersion.updateMany).not.toHaveBeenCalled();
  });
});
