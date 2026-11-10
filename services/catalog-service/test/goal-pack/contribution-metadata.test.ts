import { describe, expect, it } from 'vitest';
import {
  creatorContributionDraftMetadataSchema,
  parseCreatorContributionMetadata,
} from '../../src/modules/legacy-compat/goal-pack/contribution-metadata.js';

const validCreatorDraft = {
  schemaVersion: 1,
  author: { kind: 'CREATOR' },
  scopeSummary: 'A standalone guide to request and response behavior.',
  rights: {
    basis: 'ORIGINAL_CREATOR_CONTENT',
    evidenceReference: 'Creator attestation for this draft',
    hostingGranted: true,
    retainPublishedVersions: true,
    maintenanceAllowed: false,
    terms: 'NexEdu may host this published version while it remains available.',
  },
  relations: [{ kind: 'ADDITIONAL_PRACTICE', foundationPackVersionId: 'foundation-v6', rationale: 'Adds hands-on practice.' }],
};

describe('Creator contribution metadata contract', () => {
  it('accepts original Creator content and keeps the selected kind separate from server identity', () => {
    expect(creatorContributionDraftMetadataSchema.safeParse(validCreatorDraft).success).toBe(true);
  });

  it('rejects client-supplied identity and editorial review fields', () => {
    const forgedIdentity = creatorContributionDraftMetadataSchema.safeParse({
      ...validCreatorDraft,
      author: { kind: 'CREATOR', id: 'another-creator', displayName: 'Someone else' },
    });
    const forgedReview = creatorContributionDraftMetadataSchema.safeParse({
      ...validCreatorDraft,
      reviewerId: 'editor-1',
      status: 'ACCEPTED',
      contentHash: 'sha256:forged',
    });

    expect(forgedIdentity.success).toBe(false);
    expect(forgedReview.success).toBe(false);
  });

  it('rejects original-content basis that attributes platform work to a Creator', () => {
    const parsed = creatorContributionDraftMetadataSchema.safeParse({
      ...validCreatorDraft,
      rights: { ...validCreatorDraft.rights, basis: 'ORIGINAL_PLATFORM_CONTENT' },
    });

    expect(parsed.success).toBe(false);
  });

  it.each([
    ['MODULE', 7],
    ['UNIT', 9],
  ] as const)('accepts an exact canonical %s target on a relation', (nodeKind, graphRevision) => {
    const parsed = creatorContributionDraftMetadataSchema.safeParse({
      ...validCreatorDraft,
      relations: [{
        kind: 'ADDITIONAL_PRACTICE',
        rationale: 'Adds practice to the exact canonical target.',
        knowledgeTarget: { nodeId: 'unit.java-types', nodeKind, graphRevision },
      }],
    });

    expect(parsed.success).toBe(true);
  });

  it('requires a relation to select either a Foundation target or a canonical Knowledge target', () => {
    const parsed = creatorContributionDraftMetadataSchema.safeParse({
      ...validCreatorDraft,
      relations: [{
        ...validCreatorDraft.relations[0],
        knowledgeTarget: { nodeId: 'unit.java-types', nodeKind: 'UNIT', graphRevision: 7 },
      }],
    });

    expect(parsed.success).toBe(false);
  });

  it('keeps canonical node IDs within the Knowledge Graph node contract', () => {
    const parsed = creatorContributionDraftMetadataSchema.safeParse({
      ...validCreatorDraft,
      relations: [{
        kind: 'ADDITIONAL_PRACTICE',
        knowledgeTarget: { nodeId: `unit.${'a'.repeat(120)}`, nodeKind: 'UNIT', graphRevision: 7 },
        rationale: 'Adds practice to the exact canonical Unit.',
      }],
    });

    expect(parsed.success).toBe(false);
  });

  it.each([
    { nodeId: 'unit.java-types', nodeKind: 'ROLE', graphRevision: 7 },
    { nodeId: 'unit.java-types', nodeKind: 'UNIT', graphRevision: 0 },
    { nodeId: 'unit.java-types', nodeKind: 'UNIT' },
  ])('rejects malformed canonical targets: %o', (knowledgeTarget) => {
    const parsed = creatorContributionDraftMetadataSchema.safeParse({
      ...validCreatorDraft,
      relations: [{ ...validCreatorDraft.relations[0], knowledgeTarget }],
    });

    expect(parsed.success).toBe(false);
  });

  it('keeps legacy relations without a canonical target readable', () => {
    const legacy = {
      ...validCreatorDraft,
      author: { kind: 'CREATOR', id: 'creator-1', displayName: 'Creator One' },
    };

    expect(parseCreatorContributionMetadata(legacy)?.relations[0]).not.toHaveProperty('knowledgeTarget');
  });

  it('projects only the exact persisted metadata shape and treats legacy null as unknown', () => {
    const stored = {
      ...validCreatorDraft,
      author: { kind: 'CREATOR', id: 'creator-1', displayName: 'Creator One' },
      internalReview: { reviewerId: 'editor-1', contentHash: 'private-hash' },
    };

    expect(parseCreatorContributionMetadata(null)).toBeNull();
    expect(parseCreatorContributionMetadata(stored)).toBeNull();
    expect(parseCreatorContributionMetadata({
      schemaVersion: 1,
      author: { kind: 'CREATOR', id: 'creator-1', displayName: 'Creator One' },
      scopeSummary: validCreatorDraft.scopeSummary,
      rights: validCreatorDraft.rights,
      relations: validCreatorDraft.relations,
    })).toEqual({
      schemaVersion: 1,
      author: { kind: 'CREATOR', id: 'creator-1', displayName: 'Creator One' },
      scopeSummary: validCreatorDraft.scopeSummary,
      rights: validCreatorDraft.rights,
      relations: validCreatorDraft.relations,
    });
  });
});
