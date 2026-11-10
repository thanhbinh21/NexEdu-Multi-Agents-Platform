import { describe, expect, it } from 'vitest';
import {
  creatorContributionContentHash,
  parseContributionEditorialReview,
  projectPublicContributionEditorialReview,
  validatedPublicContributionEditorialReview,
} from '../../src/modules/legacy-compat/goal-pack/contribution-review.js';

const metadata = {
  schemaVersion: 1 as const,
  author: { kind: 'CREATOR' as const, id: 'creator-1', displayName: 'Creator One' },
  scopeSummary: 'A standalone guide to HTTP behavior.',
  rights: {
    basis: 'ORIGINAL_CREATOR_CONTENT' as const,
    evidenceReference: 'Creator attestation',
    hostingGranted: true,
    retainPublishedVersions: true,
    maintenanceAllowed: false,
    terms: 'Host this version while available.',
  },
  relations: [{ kind: 'ALTERNATIVE_EXPLANATION' as const, foundationPackVersionId: 'foundation-v6', foundationUnitId: 'foundation-unit-v6', rationale: 'Uses a request recovery example.' }],
};

const review = {
  authority: 'NEXEDU_EDITORIAL' as const,
  reviewerId: 'admin-1',
  reviewedAt: '2026-10-03T10:00:00.000Z',
  contentHash: 'a'.repeat(64),
  note: 'Checked the source and request recovery example.',
  relationDecisions: [{ relationIndex: 0, status: 'ACCEPTED' as const, note: 'The exact Unit is relevant.' }],
};

function contributionVersion(overrides: Record<string, unknown> = {}) {
  return {
    id: 'pack-version-1',
    version: 1,
    pack: { key: 'CREATOR_HTTP_PACK', isFoundation: false },
    goalId: 'FOUNDATION',
    title: 'Creator HTTP pack',
    description: 'A guide to safe request recovery.',
    targetClaims: [],
    requirements: [],
    prerequisites: ['JavaScript basics'],
    sourceReferences: [{ title: 'HTTP reference', uri: 'https://example.test/http', version: '2026-10', reviewedAt: '2026-10-01T00:00:00.000Z', useBasis: 'REFERENCE_LINK_ONLY' }],
    contributionMetadata: metadata,
    units: [{
      id: 'unit-1',
      key: 'UNIT_A', title: 'Retry safely', order: 0, conceptKey: 'http.retry',
      summary: 'Classify an HTTP failure before retrying.', mentalModel: 'A retry repeats one operation.',
      examples: ['Retry a safe read.'], counterexamples: ['Retry a charge without checking its status.'],
      misconceptions: ['Every timeout means the server failed.'], tradeoffs: ['A retry may duplicate work.'],
      verificationCues: ['Check the operation identity and idempotency.'], prerequisiteKeys: [],
      assessmentBlueprint: { claims: [], rubric: [] }, workedExample: null, practiceItems: [],
      sourceReferences: [{ title: 'HTTP reference', uri: 'https://example.test/http', version: '2026-10', reviewedAt: '2026-10-01T00:00:00.000Z' }],
      freshnessAt: '2026-10-01T00:00:00.000Z', estimatedMinutes: 10,
      courseId: null, courseVersionId: null, lessonVersionId: null,
    }],
    internalReview: review,
    lifecycleEvents: [{ action: 'DRAFT_CREATED' }],
    status: 'DRAFT',
    ...overrides,
  };
}

describe('Creator contribution editorial review projection', () => {
  it('parses only the exact editorial authority and complete server review shape', () => {
    expect(parseContributionEditorialReview(review)).toEqual(review);
    expect(parseContributionEditorialReview({ ...review, authority: 'NEXEDU_INTERNAL' })).toBeNull();
    expect(parseContributionEditorialReview({ ...review, relationDecisions: [{ relationIndex: 0, status: 'ACCEPTED' }] })).toBeNull();
  });

  it('omits reviewer identity and private notes from learner-facing review projections', () => {
    expect(projectPublicContributionEditorialReview(review)).toEqual({
      authority: 'NEXEDU_EDITORIAL',
      reviewedAt: '2026-10-03T10:00:00.000Z',
      contentHash: 'a'.repeat(64),
      relationDecisions: [{ relationIndex: 0, status: 'ACCEPTED' }],
    });
    expect(projectPublicContributionEditorialReview(review)).not.toHaveProperty('reviewerId');
    expect(JSON.stringify(projectPublicContributionEditorialReview(review))).not.toContain('Checked the source');
  });

});

describe('Creator contribution content hash', () => {
  it.each([
    ['revision ID', (version: any) => ({ ...version, id: 'pack-version-2' })],
    ['revision number', (version: any) => ({ ...version, version: 2 })],
    ['content', (version: any) => ({ ...version, title: 'Changed title' })],
    ['source reference', (version: any) => ({ ...version, sourceReferences: [{ ...version.sourceReferences[0], version: '2026-11' }] })],
    ['authorship', (version: any) => ({ ...version, contributionMetadata: { ...metadata, author: { ...metadata.author, displayName: 'Renamed creator' } } })],
    ['rights', (version: any) => ({ ...version, contributionMetadata: { ...metadata, rights: { ...metadata.rights, retainPublishedVersions: false } } })],
    ['scope', (version: any) => ({ ...version, contributionMetadata: { ...metadata, scopeSummary: 'A different scope.' } })],
    ['relation', (version: any) => ({ ...version, contributionMetadata: { ...metadata, relations: [{ ...metadata.relations[0], rationale: 'A changed rationale.' }] } })],
    ['Unit ID', (version: any) => ({ ...version, units: [{ ...version.units[0], id: 'unit-2' }] })],
    ['Unit content', (version: any) => ({ ...version, units: [{ ...version.units[0], summary: 'A different explanation of HTTP failures.' }] })],
  ])('changes when %s changes', (_name, mutate) => {
    expect(creatorContributionContentHash(mutate(contributionVersion()))).not.toBe(creatorContributionContentHash(contributionVersion()));
  });

  it('ignores editorial and lifecycle envelopes while binding the version-local content', () => {
    const version = contributionVersion();
    const envelopeOnly = {
      ...version,
      status: 'PUBLISHED',
      internalReview: { ...review, note: 'A later private note.' },
      lifecycleEvents: [{ action: 'PUBLISHED', actorId: 'admin-2' }],
    };

    expect(creatorContributionContentHash(envelopeOnly)).toBe(creatorContributionContentHash(version));
  });

  it('uses the same timestamp hash before and after Prisma converts ISO values to Date objects', () => {
    const isoVersion = contributionVersion();
    const unit = isoVersion.units[0];
    const dateVersion = {
      ...isoVersion,
      units: [{ ...unit, freshnessAt: new Date(unit.freshnessAt) }],
    };

    expect(creatorContributionContentHash(dateVersion)).toBe(creatorContributionContentHash(isoVersion));
  });
});

describe('validated public Creator contribution review', () => {
  it('projects a complete review only for the exact revision and relation set', () => {
    const version = contributionVersion();
    const currentReview = { ...review, contentHash: creatorContributionContentHash(version) };
    const projected = validatedPublicContributionEditorialReview({ ...version, internalReview: currentReview });

    expect(projected).toMatchObject({
      authority: 'NEXEDU_EDITORIAL',
      contentHash: currentReview.contentHash,
      relationDecisions: [{ relationIndex: 0, status: 'ACCEPTED' }],
    });
    expect(projected).not.toHaveProperty('reviewerId');
    expect(JSON.stringify(projected)).not.toContain('Checked the source');
  });

  it('suppresses stale content and malformed review envelopes', () => {
    const version = contributionVersion();
    const matchingReview = { ...review, contentHash: creatorContributionContentHash(version) };
    expect(validatedPublicContributionEditorialReview({ ...version, title: 'Changed after review', internalReview: matchingReview })).toBeNull();
    expect(validatedPublicContributionEditorialReview({ ...version, internalReview: { ...matchingReview, authority: 'NEXEDU_INTERNAL' } })).toBeNull();
    expect(validatedPublicContributionEditorialReview({ ...version, internalReview: { ...matchingReview, contentHash: 'b'.repeat(64) } })).toBeNull();
  });

  it.each([
    ['duplicate relation indexes', [review.relationDecisions[0], review.relationDecisions[0]]],
    ['out-of-range relation indexes', [{ ...review.relationDecisions[0], relationIndex: 1 }]],
    ['missing relation decisions', []],
  ])('suppresses %s', (_name, relationDecisions) => {
    const version = contributionVersion();
    const metadataWithTwoRelations = {
      ...metadata,
      relations: [metadata.relations[0], { ...metadata.relations[0], kind: 'ADDITIONAL_PRACTICE' as const }],
    };
    const candidate = { ...version, contributionMetadata: metadataWithTwoRelations };
    const currentReview = {
      ...review,
      relationDecisions,
      contentHash: creatorContributionContentHash(candidate),
    };

    expect(validatedPublicContributionEditorialReview({ ...candidate, internalReview: currentReview })).toBeNull();
  });
});
