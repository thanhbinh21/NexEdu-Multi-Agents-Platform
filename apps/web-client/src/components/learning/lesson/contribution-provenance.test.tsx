import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import type { CreatorContributionMetadata, PublicContributionEditorialReview } from '@lms/types';
import { ContributionProvenance } from './contribution-provenance';

const baseMetadata = {
  schemaVersion: 1,
  author: { kind: 'CREATOR', id: 'creator-1', displayName: 'Creator One' },
  scopeSummary: 'A supplemental explanation.',
  rights: {
    basis: 'ORIGINAL_CREATOR_CONTENT', evidenceReference: 'attestation', hostingGranted: true,
    retainPublishedVersions: true, maintenanceAllowed: false, terms: 'Allowed.',
  },
} satisfies Omit<CreatorContributionMetadata, 'relations'>;

describe('Creator contribution provenance', () => {
  it('links canonical Knowledge targets and shows their pinned graph revision', () => {
    const metadata: CreatorContributionMetadata = {
      ...baseMetadata,
      relations: [{
        kind: 'ADDITIONAL_PRACTICE',
        rationale: 'Adds a grounded practice.',
        knowledgeTarget: { nodeId: 'unit.java-types', nodeKind: 'UNIT', graphRevision: 7 },
      }],
    };
    const review: PublicContributionEditorialReview = {
      authority: 'NEXEDU_EDITORIAL', reviewedAt: '2026-10-09T00:00:00.000Z', contentHash: 'hash',
      relationDecisions: [{ relationIndex: 0, status: 'ACCEPTED' }],
    };

    const html = renderToStaticMarkup(<ContributionProvenance
      metadata={metadata}
      review={review}
      version={3}
      versionId="pack-v3"
      returnTo="/learning-packs/CREATOR_GUIDE?versionId=pack-v3"
    />);

    expect(html).toContain('href="/knowledge/unit.java-types?returnTo=%2Flearning-packs%2FCREATOR_GUIDE%3FversionId%3Dpack-v3"');
    expect(html).toContain('Knowledge UNIT');
    expect(html).toContain('unit.java-types');
    expect(html).toContain('Knowledge Graph revision r7');
  });
});
