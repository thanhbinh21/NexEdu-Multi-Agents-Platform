import { describe, expect, it, vi } from 'vitest';
import { contributionContentIssue, contributionReviewIssue, contributionRelationIssue } from '../../src/goal-pack/contribution-publication.js';
import { creatorContributionContentHash } from '../../src/goal-pack/contribution-review.js';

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
});
