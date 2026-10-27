import { describe, expect, it } from 'vitest';
import type { GoalLearningPackDto } from '@/app/actions/learning';
import { canonicalCreatorSupplements } from './creator-supplement-presentation';

function pack(relation: Record<string, unknown>, status: 'ACCEPTED' | 'PENDING' = 'ACCEPTED'): GoalLearningPackDto {
  return {
    versionId: 'pack-v3', key: 'CREATOR_GUIDE', title: 'Creator guide', description: 'A supplemental guide.', goalId: 'JAVA_FOUNDATION', version: 3,
    isFoundation: false, publishedAt: '2026-10-09T00:00:00.000Z', targetClaims: [], prerequisites: [], units: [],
    contributionMetadata: {
      schemaVersion: 1, author: { kind: 'CREATOR', id: 'creator-1', displayName: 'Creator' }, scopeSummary: 'Supplemental',
      rights: { basis: 'ORIGINAL_CREATOR_CONTENT', evidenceReference: 'Attestation', hostingGranted: true, retainPublishedVersions: true, maintenanceAllowed: false, terms: 'Allowed' },
      relations: [relation as never],
    },
    contributionReview: { authority: 'NEXEDU_EDITORIAL', reviewedAt: '2026-10-09T00:00:00.000Z', contentHash: 'exact-hash', relationDecisions: [{ relationIndex: 0, status }] },
  };
}

describe('public canonical Creator supplements', () => {
  const knowledgeTarget = { nodeId: 'unit.java-types', nodeKind: 'UNIT', graphRevision: 7 };

  it('shows only accepted, supplemental exact-version relations for the current node', () => {
    const supplements = canonicalCreatorSupplements('unit.java-types', [
      pack({ kind: 'ADDITIONAL_PRACTICE', knowledgeTarget, rationale: 'Adds practice.' }),
      pack({ kind: 'ALTERNATIVE_EXPLANATION', knowledgeTarget: { ...knowledgeTarget, nodeId: 'unit.other' }, rationale: 'Other target.' }),
      pack({ kind: 'ADDITIONAL_PRACTICE', knowledgeTarget, rationale: 'Pending.' }, 'PENDING'),
      { ...pack({ kind: 'ADDITIONAL_PRACTICE', knowledgeTarget, rationale: 'Foundation.' }), isFoundation: true },
    ]);

    expect(supplements).toHaveLength(1);
    expect(supplements[0]).toMatchObject({
      versionId: 'pack-v3',
      relation: { knowledgeTarget: { nodeId: 'unit.java-types', graphRevision: 7 } },
      href: '/learning-packs/CREATOR_GUIDE?versionId=pack-v3&returnTo=%2Fknowledge%2Funit.java-types',
    });
  });

  it.each(['CORRECTION_PROPOSAL', 'OUTSIDE_SUPPORTED_SCOPE'] as const)('keeps %s as a proposal, not a public supplement', (kind) => {
    expect(canonicalCreatorSupplements('unit.java-types', [pack({ kind, knowledgeTarget, rationale: 'Needs review.' })])).toEqual([]);
  });

  it('does not expose packs without a valid editorial review', () => {
    const candidate = pack({ kind: 'ADDITIONAL_PRACTICE', knowledgeTarget, rationale: 'Adds practice.' });
    expect(canonicalCreatorSupplements('unit.java-types', [{ ...candidate, contributionReview: null }])).toEqual([]);
  });
});
