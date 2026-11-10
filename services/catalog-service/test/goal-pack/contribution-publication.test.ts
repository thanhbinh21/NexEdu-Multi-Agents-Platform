import { describe, expect, it, vi } from 'vitest';
import { contributionContentIssue, contributionReviewIssue, contributionRelationIssue } from '../../src/modules/legacy-compat/goal-pack/contribution-publication.js';
import { creatorContributionContentHash } from '../../src/modules/legacy-compat/goal-pack/contribution-review.js';

function version() {
  const source = { uri: 'https://example.test/reference', title: 'Reference', version: '1', reviewedAt: '2026-10-03T00:00:00.000Z', useBasis: 'REFERENCE_LINK_ONLY', attribution: 'External linked source' };
  return {
    id: 'contribution-v1', version: 1, pack: { key: 'CONTRIBUTION' }, title: 'Contribution', description: null,
    goalId: 'FOUNDATION', targetClaims: [], requirements: [], prerequisites: [], sourceReferences: [source],
    contributionMetadata: { schemaVersion: 1, author: { kind: 'CREATOR', id: 'creator', displayName: 'Creator' }, scopeSummary: 'Optional alternative explanation',
      rights: { basis: 'ORIGINAL_CREATOR_CONTENT', evidenceReference: 'Author attestation', hostingGranted: true, retainPublishedVersions: true, maintenanceAllowed: false, terms: 'Retain published revisions while lawful' },
      relations: [{ kind: 'ALTERNATIVE_EXPLANATION', foundationPackVersionId: 'foundation-v6', foundationUnitId: 'foundation-o3', rationale: 'Exact O3 alternative example' }] },
    units: [{ id: 'unit', order: 0, key: 'EXAMPLE', sourceReferences: [source], assessmentBlueprint: { claims: [], rubric: [] }, courseId: null, courseVersionId: null, lessonVersionId: null }],
  };
}
function review(v: ReturnType<typeof version>) {
  return { authority: 'NEXEDU_EDITORIAL', reviewerId: 'admin', reviewedAt: '2026-10-03T00:00:00.000Z', contentHash: creatorContributionContentHash(v), note: 'Reviewed exact alternative and sources', relationDecisions: [{ relationIndex: 0, status: 'PENDING', note: 'Public exploration only' }] };
}
describe('Contribution publication boundaries', () => {
  it('allows claimless Course-free content with explicit lawful rights and attributed sources', () => { expect(contributionContentIssue(version())).toBeNull(); });
  it.each(['rights', 'claims', 'rubric', 'course', 'source'])('holds invalid %s without promoting contribution authority', (kind) => {
    const v: any = version();
    if (kind === 'rights') v.contributionMetadata.rights.basis = 'UNKNOWN';
    if (kind === 'claims') v.targetClaims = ['mastery'];
    if (kind === 'rubric') v.units[0].assessmentBlueprint.rubric = [{ criterion: 'producer' }];
    if (kind === 'course') v.units[0].courseVersionId = 'paid-course-v1';
    if (kind === 'source') delete v.units[0].sourceReferences[0].attribution;
    expect(contributionContentIssue(v)).not.toBeNull();
  });
  it('permits pending relation public exploration while binding exact review bytes', () => {
    const v = version(); expect(contributionReviewIssue(v, review(v))).toBeNull();
    expect(contributionReviewIssue({ ...v, title: 'Changed' }, review(v))).not.toBeNull();
  });
  it.each(['duplicate', 'missing', 'foreign'])('rejects %s editorial relation decisions', (kind) => {
    const v = version(); const r: any = review(v);
    if (kind === 'duplicate') r.relationDecisions.push(r.relationDecisions[0]);
    if (kind === 'missing') r.relationDecisions = [];
    if (kind === 'foreign') r.relationDecisions[0].relationIndex = 1;
    expect(contributionReviewIssue(v, r)).not.toBeNull();
  });
  it.each(['valid', 'foreign-unit', 'non-foundation', 'withdrawn'])('validates exact immutable Foundation relation (%s)', async (kind) => {
    const v = version();
    const tx: any = { goalLearningPackVersion: { findMany: vi.fn().mockResolvedValue(kind === 'withdrawn' ? [] : [{ id: 'foundation-v6', status: 'PUBLISHED', pack: { isFoundation: kind !== 'non-foundation' }, units: [{ id: kind === 'foreign-unit' ? 'other' : 'foundation-o3' }] }]) } };
    expect(await contributionRelationIssue(tx, v.contributionMetadata)).toEqual(kind === 'valid' ? null : expect.any(String));
  });

  it.each([
    ['current target at a different graph revision', 7, 8, true, 'UNIT', 'UNIT', null],
    ['target absent from current graph', 7, 8, false, 'UNIT', 'UNIT', 'Knowledge target does not match its current published snapshot'],
    ['target kind changed', 7, 8, true, 'MODULE', 'UNIT', 'Knowledge target is not currently published or its kind no longer matches'],
    ['pinned target snapshot missing', 7, 8, true, 'UNIT', 'UNIT', 'Knowledge target pinned snapshot is unavailable or does not match'],
  ] as const)('validates canonical target availability: %s', async (_name, pinnedRevision, currentRevision, currentExists, currentKind, pinnedKind, issue) => {
    const v = version();
    v.contributionMetadata.relations[0] = { kind: 'ALTERNATIVE_EXPLANATION', rationale: 'Exact canonical target.', knowledgeTarget: { nodeId: 'unit.java-types', nodeKind: 'UNIT', graphRevision: pinnedRevision } };
    const currentPublication = currentExists ? [{ snapshot: { id: 'unit.java-types', kind: currentKind, status: 'PUBLISHED', graphRevision: currentRevision } }] : [];
    const pinnedPublication = issue?.startsWith('Knowledge target pinned snapshot')
      ? []
      : [{ snapshot: { id: 'unit.java-types', kind: pinnedKind, status: 'PUBLISHED', graphRevision: pinnedRevision } }];
    const tx: any = {
      goalLearningPackVersion: { findMany: vi.fn().mockResolvedValue([{
        id: 'foundation-v6', status: 'PUBLISHED', pack: { isFoundation: true }, units: [{ id: 'foundation-o3' }],
      }]) },
      knowledgeGraphState: { findUnique: vi.fn().mockResolvedValue({ publishedRevision: currentRevision }) },
      knowledgeNode: { findUnique: vi.fn().mockResolvedValue({ status: 'PUBLISHED', kind: currentKind }) },
      knowledgeNodePublication: { findFirst: vi.fn()
        .mockResolvedValueOnce(currentPublication[0] ?? null)
        .mockResolvedValueOnce(pinnedPublication[0] ?? null) },
    };

    expect(await contributionRelationIssue(tx, v.contributionMetadata)).toBe(issue);
    if (currentKind === 'UNIT' && currentExists) {
      expect(tx.knowledgeNodePublication.findFirst).toHaveBeenCalledWith(expect.objectContaining({
        where: { nodeId: 'unit.java-types', graphRevision: currentRevision },
      }));
      expect(tx.knowledgeNodePublication.findFirst).toHaveBeenCalledWith(expect.objectContaining({
        where: { nodeId: 'unit.java-types', graphRevision: pinnedRevision },
      }));
    }
  });

  it('fails closed for archived canonical targets and never writes canonical content', async () => {
    const v = version();
    v.contributionMetadata.relations[0] = { kind: 'ALTERNATIVE_EXPLANATION', rationale: 'Exact canonical target.', knowledgeTarget: { nodeId: 'unit.java-types', nodeKind: 'UNIT', graphRevision: 7 } };
    const tx: any = {
      goalLearningPackVersion: { findMany: vi.fn().mockResolvedValue([{ id: 'foundation-v6', status: 'PUBLISHED', pack: { isFoundation: true }, units: [{ id: 'foundation-o3' }] }]) },
      knowledgeGraphState: { findUnique: vi.fn().mockResolvedValue({ publishedRevision: 8 }) },
      knowledgeNode: { findUnique: vi.fn().mockResolvedValue({ status: 'ARCHIVED', kind: 'UNIT' }) },
      knowledgeNodePublication: { findFirst: vi.fn().mockResolvedValue({ snapshot: { id: 'unit.java-types', kind: 'UNIT', status: 'PUBLISHED', graphRevision: 8 } }) },
    };

    expect(await contributionRelationIssue(tx, v.contributionMetadata)).toContain('not currently published');
    expect(tx.knowledgeNode.create).toBeUndefined();
    expect(tx.knowledgeNode.update).toBeUndefined();
    expect(tx.knowledgeNodePublication.create).toBeUndefined();
  });
});
