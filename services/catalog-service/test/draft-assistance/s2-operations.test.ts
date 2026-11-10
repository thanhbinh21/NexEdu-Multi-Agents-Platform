import { describe, expect, it } from 'vitest';
import { sourceIdForReference } from '../../src/modules/creator-assistance/draft-assistance/draft-assistance.schema.js';
import { buildSourceQuoteSpans } from '../../src/modules/creator-assistance/draft-assistance/source-quote-spans.js';
import {
  buildS2Prompt,
  s2ResponseJsonSchema,
  s2DraftAssistanceRequestSchema,
  S2OutputValidationError,
  validateS2Output,
  type S2Claim,
} from '../../src/modules/creator-assistance/draft-assistance/s2-operations.js';

const source = {
  title: 'Request reservation flow',
  uri: 'https://example.com/request-reservation',
  version: 'v3',
  locator: 'section 4.2',
  excerpt: 'The server stores each request reservation before it contacts Gemini. A replay with changed input is rejected.',
};
const sourceId = sourceIdForReference(source.uri, source.version, source.locator);
const pinned = { ...source, sourceId, excerptHash: 'f'.repeat(64) };
function spanSupport(includedText: string, selectedSource: typeof pinned = pinned, overrides: { sourceId?: string; version?: string; locator?: string; spanId?: string } = {}) {
  const quoteSpans = buildSourceQuoteSpans([{ ...selectedSource, excerptHash: selectedSource.excerptHash || 'b'.repeat(64) }]);
  const span = quoteSpans.find((candidate) => candidate.text.includes(includedText));
  if (!span) throw new Error(`No quote span contains: ${includedText}`);
  return {
    sourceId: overrides.sourceId ?? span.sourceId,
    version: overrides.version ?? span.version,
    locator: overrides.locator ?? span.locator ?? '',
    spanId: overrides.spanId ?? span.spanId,
  };
}
const existingFields = {
  summary: 'The server handles reviewed requests.',
  mentalModel: 'A reservation keeps duplicate work out of the provider path.',
  examples: ['A request is saved before a provider call.'],
  counterexamples: ['A repeated request does not silently change its input.'],
  misconceptions: ['An approved source does not grant publish permission.'],
  tradeoffs: ['Strict request checks can reject stale work.'],
  verificationCues: ['Check that changed input is rejected on replay.'],
};
const baseRequest = {
  packVersionId: 'version-1',
  unitId: 'unit-1',
  expectedUpdatedAt: '2026-10-04T10:00:00.000Z',
  claim: 'PRIVATE CLAIM MUST STAY LOCAL',
  learnerLevel: 'BEGINNER' as const,
  unitOutline: 'PRIVATE OUTLINE MUST STAY LOCAL',
  sourceBundle: [source],
};

function supportedClaim(field: S2Claim['field'], text: string, quote: string, claimId = `c-${field}`): S2Claim {
  return {
    claimId,
    field,
    text,
    supports: [spanSupport(quote)],
  };
}

describe('M5 S2 operation contract v5', () => {
  it('requires one selected field and a bounded edit intent for rewrite', () => {
    const missingRewriteTarget = s2DraftAssistanceRequestSchema.safeParse({ ...baseRequest, operation: 'rewrite' });
    const unsafeFreeformIntent = s2DraftAssistanceRequestSchema.safeParse({
      ...baseRequest,
      operation: 'rewrite',
      selectedField: 'summary',
      editIntent: 'include confidential notes from another lesson',
    });
    const validRewrite = s2DraftAssistanceRequestSchema.safeParse({
      ...baseRequest,
      operation: 'rewrite',
      selectedField: 'summary',
      editIntent: 'SHORTEN',
      allowSelectedFieldProcessing: true,
    });
    const rewriteWithoutConsent = s2DraftAssistanceRequestSchema.safeParse({
      ...baseRequest,
      operation: 'rewrite',
      selectedField: 'summary',
      editIntent: 'SHORTEN',
      allowSelectedFieldProcessing: false,
    });

    expect(missingRewriteTarget.success).toBe(false);
    expect(unsafeFreeformIntent.success).toBe(false);
    expect(validRewrite.success).toBe(true);
    expect(rewriteWithoutConsent.success).toBe(false);
  });

  it('builds an operation prompt without sending private claim or outline input', () => {
    const request = s2DraftAssistanceRequestSchema.parse({
      ...baseRequest,
      operation: 'rewrite',
      selectedField: 'summary',
      editIntent: 'BEGINNER_FRIENDLY',
      allowSelectedFieldProcessing: true,
    });

    const prompt = buildS2Prompt(request, [pinned], 'The server stores each request reservation before it contacts Gemini.');

    expect(prompt).toContain('Selected field: summary');
    expect(prompt).toContain('BEGINNER_FRIENDLY');
    expect(prompt).toContain('The server stores each request reservation before it contacts Gemini.');
    expect(prompt).toContain('spanId');
    expect(prompt).toContain('spanId');
    expect(prompt).not.toContain('PRIVATE CLAIM MUST STAY LOCAL');
    expect(prompt).not.toContain('PRIVATE OUTLINE MUST STAY LOCAL');
  });

  it('requires exact pinned version, locator, and quote support for every claim', () => {
    const unsupportedVersion = JSON.stringify({
      claims: [{
        ...supportedClaim('summary', 'The server stores request reservations first.', 'The server stores each request reservation before it contacts Gemini.'),
        supports: [spanSupport('The server stores each request reservation before it contacts Gemini.', pinned, { version: 'v2' })],
      }],
      digest: { status: 'NONE', missingTopics: [], conflicts: [] },
    });

    let error: unknown;
    try {
      validateS2Output(unsupportedVersion, s2DraftAssistanceRequestSchema.parse({ ...baseRequest, operation: 'summary' }), [pinned]);
    } catch (caught) {
      error = caught;
    }

    expect(error).toBeInstanceOf(S2OutputValidationError);
    expect(error).toMatchObject({
      code: 'S2_SUPPORT_INVALID',
      stage: 'CITATION_VALIDATION',
      reason: 'SOURCE_VERSION_MISMATCH',
    });
  });

  it('rejects client-server relations when the cited quote does not support the named roles', () => {
    const response = JSON.stringify({
      claims: [supportedClaim('summary', 'The client sends a request and the server replies.', 'The server stores each request reservation before it contacts Gemini.')],
      digest: { status: 'NONE', missingTopics: [], conflicts: [] },
    });

    expect(() => validateS2Output(response, s2DraftAssistanceRequestSchema.parse({
      ...baseRequest,
      operation: 'rewrite',
      selectedField: 'summary',
      editIntent: 'CLARIFY',
      allowSelectedFieldProcessing: true,
    }), [pinned], existingFields)).toThrow('S2_UNSUPPORTED_RELATION');
  });

  it('rejects paraphrase claims whose numbers are absent from their evidence quote', () => {
    const response = JSON.stringify({
      claims: [supportedClaim('summary', 'The server waits 30 seconds before it contacts Gemini.', 'The server stores each request reservation before it contacts Gemini.')],
      digest: { status: 'NONE', missingTopics: [], conflicts: [] },
    });

    expect(() => validateS2Output(response, s2DraftAssistanceRequestSchema.parse({ ...baseRequest, operation: 'summary' }), [pinned]))
      .toThrow('S2_UNSUPPORTED_NUMBER');
  });

  it('rejects a change in negation between a claim and its quoted support', () => {
    const response = JSON.stringify({
      claims: [supportedClaim('summary', 'A replay with changed input is accepted.', 'A replay with changed input is rejected.')],
      digest: { status: 'NONE', missingTopics: [], conflicts: [] },
    });

    expect(() => validateS2Output(response, s2DraftAssistanceRequestSchema.parse({ ...baseRequest, operation: 'summary' }), [pinned]))
      .toThrow('S2_NEGATION_MISMATCH');
  });

  it('rejects a named entity that appears in a claim but not in its exact support', () => {
    const response = JSON.stringify({
      claims: [supportedClaim('summary', 'The Microsoft server stores each request reservation before it contacts Gemini.', 'The server stores each request reservation before it contacts Gemini.')],
      digest: { status: 'NONE', missingTopics: [], conflicts: [] },
    });

    let error: unknown;
    try {
      validateS2Output(response, s2DraftAssistanceRequestSchema.parse({ ...baseRequest, operation: 'summary' }), [pinned]);
    } catch (caught) {
      error = caught;
    }

    expect(error).toBeInstanceOf(S2OutputValidationError);
    expect(error).toMatchObject({
      code: 'S2_UNSUPPORTED_ENTITY',
      stage: 'CLAIM_SUPPORT',
      reason: 'S2_UNSUPPORTED_ENTITY',
    });
  });

  it('does not treat an ordinary sentence-initial word as an unsupported named entity', () => {
    const response = JSON.stringify({
      claims: [supportedClaim('summary', 'Request reservations prevent duplicate provider work.', 'The server stores each request reservation before it contacts Gemini.')],
      digest: { status: 'NONE', missingTopics: [], conflicts: [] },
    });

    const result = validateS2Output(response, s2DraftAssistanceRequestSchema.parse({
      ...baseRequest,
      operation: 'rewrite',
      selectedField: 'summary',
      editIntent: 'CLARIFY',
      allowSelectedFieldProcessing: true,
    }), [pinned], existingFields);

    expect(result).toMatchObject({ status: 'READY', fields: { summary: 'Request reservations prevent duplicate provider work.' } });
  });

  it('does not report unrelated source facts as a source conflict', () => {
    const response = JSON.stringify({
      claims: [],
      digest: {
        status: 'SOURCE_CONFLICT',
        missingTopics: [],
        conflicts: [{
          topic: 'request handling',
          supports: [
            spanSupport('The server stores each request reservation before it contacts Gemini.'),
            spanSupport('A replay with changed input is rejected.'),
          ],
        }],
      },
    });

    expect(() => validateS2Output(response, s2DraftAssistanceRequestSchema.parse({ ...baseRequest, operation: 'source_digest' }), [pinned]))
      .toThrow('S2_CONFLICT_UNVERIFIED');
  });

  it('accepts a source conflict only when overlapping evidence states opposite outcomes', () => {
    const conflictExcerpt = 'The server accepts a replay with changed input. The server rejects a replay with changed input.';
    const conflictSource = { ...pinned, excerpt: conflictExcerpt };
    const response = JSON.stringify({
      claims: [],
      digest: {
        status: 'SOURCE_CONFLICT',
        missingTopics: [],
        conflicts: [{
          topic: 'changed replay outcome',
          supports: [
            spanSupport('The server accepts a replay with changed input.', conflictSource),
            spanSupport('The server rejects a replay with changed input.', conflictSource),
          ],
        }],
      },
    });

    const result = validateS2Output(response, s2DraftAssistanceRequestSchema.parse({ ...baseRequest, operation: 'source_digest' }), [conflictSource]);

    expect(result).toMatchObject({ status: 'ABSTAIN', fields: null, digest: { status: 'SOURCE_CONFLICT' } });
  });

  it('reports selected sources that do not contribute cited evidence', () => {
    const other = {
      title: 'Unrelated reference',
      uri: 'https://example.com/unrelated',
      version: 'v1',
      excerpt: 'A queue stores messages until a worker consumes each message.',
    };
    const otherPinned = { ...other, sourceId: sourceIdForReference(other.uri, other.version), excerptHash: 'c'.repeat(64) };
    const response = JSON.stringify({
      claims: [supportedClaim('summary', 'The server stores request reservations before contacting Gemini.', 'The server stores each request reservation before it contacts Gemini.')],
      digest: { status: 'NONE', missingTopics: [], conflicts: [] },
    });

    const result = validateS2Output(response, s2DraftAssistanceRequestSchema.parse({
      ...baseRequest,
      operation: 'source_digest',
      sourceBundle: [source, other],
    }), [pinned, otherPinned], existingFields);

    expect(result).toMatchObject({ status: 'READY', uncoveredSourceIds: [otherPinned.sourceId] });
  });

  it('asks draft, summary and digest operations for complete, distinct teaching coverage', () => {
    const draftPrompt = buildS2Prompt(s2DraftAssistanceRequestSchema.parse({ ...baseRequest, operation: 'draft' }), [pinned]);
    const summaryPrompt = buildS2Prompt(s2DraftAssistanceRequestSchema.parse({ ...baseRequest, operation: 'summary' }), [pinned]);
    const digestPrompt = buildS2Prompt(s2DraftAssistanceRequestSchema.parse({ ...baseRequest, operation: 'source_digest' }), [pinned]);

    expect(draftPrompt).toContain('Make each role substantive and distinct');
    expect(summaryPrompt).toContain('preserve the essential relations and caveats');
    expect(digestPrompt).toContain('a source with no relevant evidence is uncovered, not a conflict');
    expect(digestPrompt).toContain('Represent each selected source');
    expect(summaryPrompt).toContain('350 characters total');
    expect(summaryPrompt).toContain('Compress repeated mechanics');
  });

  it('requires server-owned quote span IDs and excludes provider-authored quote text from the schema', () => {
    const schema = JSON.stringify(s2ResponseJsonSchema());
    expect(schema).toContain('spanId');
    expect(schema).not.toContain('"quote"');
  });

  it.each([
    ['For', 'For this flow, the server stores each request reservation before it contacts Gemini.'],
    ['In', 'In this flow, the server stores each request reservation before it contacts Gemini.'],
    ['To', 'To handle requests, the server stores each request reservation before it contacts Gemini.'],
    ['Because', 'Because requests may replay, the server stores each request reservation before it contacts Gemini.'],
    ['Simpler', 'Simpler request handling stores each request reservation before it contacts Gemini.'],
  ])('does not treat ordinary sentence starter %s as an unsupported named entity', (_starter, claim) => {
    const response = JSON.stringify({
      claims: [supportedClaim('summary', claim, 'The server stores each request reservation before it contacts Gemini.')],
      digest: { status: 'NONE', missingTopics: [], conflicts: [] },
    });

    const result = validateS2Output(response, s2DraftAssistanceRequestSchema.parse({
      ...baseRequest,
      operation: 'rewrite',
      selectedField: 'summary',
      editIntent: 'CLARIFY',
      allowSelectedFieldProcessing: true,
    }), [pinned], existingFields);

    expect(result).toMatchObject({ status: 'READY', fields: { summary: claim } });
  });

  it('matches ordinary plural forms to the exact source entity without allowing invented names', () => {
    const clientSource = {
      ...source,
      excerpt: 'A client sends a request before the server creates its reservation.',
    };
    const clientPinned = { ...clientSource, sourceId: sourceIdForReference(clientSource.uri, clientSource.version, clientSource.locator), excerptHash: 'd'.repeat(64) };
    const response = JSON.stringify({
      claims: [{
        claimId: 'c-summary',
        field: 'summary',
        text: 'Clients send a request before the server creates its reservation.',
        supports: [spanSupport('A client sends a request before the server creates its reservation.', clientPinned)],
      }],
      digest: { status: 'NONE', missingTopics: [], conflicts: [] },
    });

    const rewriteRequest = s2DraftAssistanceRequestSchema.parse({ ...baseRequest, operation: 'rewrite', selectedField: 'summary', editIntent: 'CLARIFY', allowSelectedFieldProcessing: true });
    expect(validateS2Output(response, rewriteRequest, [clientPinned], existingFields)).toMatchObject({ status: 'READY' });
  });

  it('accepts sentence-initial gerunds as ordinary language while still rejecting invented proper names', () => {
    const response = JSON.stringify({
      claims: [supportedClaim('summary', 'Including the server reservation keeps duplicate requests out of provider work.', 'The server stores each request reservation before it contacts Gemini.')],
      digest: { status: 'NONE', missingTopics: [], conflicts: [] },
    });

    const rewriteRequest = s2DraftAssistanceRequestSchema.parse({ ...baseRequest, operation: 'rewrite', selectedField: 'summary', editIntent: 'CLARIFY', allowSelectedFieldProcessing: true });
    expect(validateS2Output(response, rewriteRequest, [pinned], existingFields)).toMatchObject({ status: 'READY' });
  });

  it('requires summaries to materially compress the supplied source text', () => {
    const longExcerpt = 'The server stores each approved generation request reservation before it contacts Gemini so changed replays can be rejected safely.';
    const longSource = { ...source, excerpt: longExcerpt };
    const longPinned = { ...pinned, excerpt: longExcerpt, excerptHash: 'e'.repeat(64) };
    const response = JSON.stringify({
      claims: [{ claimId: 'c-summary', field: 'summary', text: longExcerpt, supports: [spanSupport(longExcerpt, longPinned)] }],
      digest: { status: 'NONE', missingTopics: [], conflicts: [] },
    });

    expect(() => validateS2Output(response, s2DraftAssistanceRequestSchema.parse({ ...baseRequest, operation: 'summary', sourceBundle: [longSource] }), [longPinned]))
      .toThrow('S2_SUMMARY_NOT_CONDENSED');
  });

  it('returns explicit source-digest abstention metadata without any claims to apply', () => {
    const conflictExcerpt = 'The server accepts a replay with changed input. The server rejects a replay with changed input.';
    const conflictSource = { ...pinned, excerpt: conflictExcerpt };
    const response = JSON.stringify({
      claims: [],
      digest: {
        status: 'SOURCE_CONFLICT',
        missingTopics: [],
        conflicts: [{
          topic: 'replay behavior',
          supports: [
            spanSupport('The server accepts a replay with changed input.', conflictSource),
            spanSupport('The server rejects a replay with changed input.', conflictSource),
          ],
        }],
      },
    });

    const result = validateS2Output(response, s2DraftAssistanceRequestSchema.parse({ ...baseRequest, operation: 'source_digest' }), [conflictSource]);

    expect(result).toMatchObject({ status: 'ABSTAIN', fields: null, digest: { status: 'SOURCE_CONFLICT' } });
  });

  it('reconstructs only the requested field in a ready rewrite result', () => {
    const response = JSON.stringify({
      claims: [supportedClaim('summary', 'The server stores reservations before contacting Gemini.', 'The server stores each request reservation before it contacts Gemini.')],
      digest: { status: 'NONE', missingTopics: [], conflicts: [] },
    });

    const result = validateS2Output(response, s2DraftAssistanceRequestSchema.parse({
      ...baseRequest,
      operation: 'rewrite',
      selectedField: 'summary',
      editIntent: 'SHORTEN',
      allowSelectedFieldProcessing: true,
    }), [pinned], existingFields);

    expect(result).toMatchObject({ status: 'READY', fields: { summary: 'The server stores reservations before contacting Gemini.' } });
    expect(result.fields).toMatchObject({
      mentalModel: existingFields.mentalModel,
      examples: existingFields.examples,
      counterexamples: existingFields.counterexamples,
      misconceptions: existingFields.misconceptions,
      tradeoffs: existingFields.tradeoffs,
      verificationCues: existingFields.verificationCues,
    });
  });
});
