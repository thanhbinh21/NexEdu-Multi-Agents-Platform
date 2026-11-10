import { describe, expect, it } from 'vitest';
import {
  draftAssistanceProposalSchema,
  draftAssistanceRequestSchema,
  hasUnsafeModelText,
  sourceIdForReference,
} from '../../src/modules/creator-assistance/draft-assistance/draft-assistance.schema.js';

const fields = {
  summary: 'A concise summary grounded in the approved source excerpt.',
  mentalModel: 'Use a bounded mental model that explains the main causal relationship.',
  examples: ['A concrete example from the source.'],
  counterexamples: ['A case where the rule should not be applied.'],
  misconceptions: ['A common misconception to check during review.'],
  tradeoffs: ['The main tradeoff a Creator should make explicit.'],
  verificationCues: ['Ask the learner to verify the claim against the source.'],
};

describe('Phase 23 draft assistance contract', () => {
  it('derives stable source IDs from pinned reference coordinates', () => {
    expect(sourceIdForReference('https://example.com/a', 'v1', 'p. 3')).toBe(sourceIdForReference('https://example.com/a', 'v1', 'p. 3'));
    expect(sourceIdForReference('https://example.com/a', 'v1', 'p. 3')).not.toBe(sourceIdForReference('https://example.com/a', 'v2', 'p. 3'));
  });

  it('rejects output fields outside the server allowlist', () => {
    const result = draftAssistanceProposalSchema.safeParse({ fields: { ...fields, requirement: 'must not be applied' }, citations: [{ sourceId: 'a'.repeat(64) }] });
    expect(result.success).toBe(false);
  });

  it('rejects unsafe model text and unpinned citation shapes', () => {
    expect(hasUnsafeModelText({ fields: { summary: '<script>alert(1)</script>' } })).toBe(true);
    const result = draftAssistanceProposalSchema.safeParse({ fields, citations: [{ sourceId: 'b'.repeat(64), locator: 'page 1' }] });
    expect(result.success).toBe(true);
    expect(draftAssistanceRequestSchema.safeParse({
      packVersionId: 'version-1',
      unitId: 'unit-1',
      expectedUpdatedAt: '2026-09-20T10:00:00.000Z',
      claim: 'Explain the claim clearly',
      learnerLevel: 'BEGINNER',
      unitOutline: 'A short outline',
      sourceBundle: [{ title: 'Source', uri: 'https://example.com/source', version: 'v1', excerpt: 'An approved source excerpt long enough for validation.' }],
    }).success).toBe(true);
  });
});
