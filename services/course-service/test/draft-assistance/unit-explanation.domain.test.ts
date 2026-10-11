import crypto from 'node:crypto';
import { describe, expect, it } from 'vitest';
import type { ApprovedSourceResolution } from '../../src/draft-assistance/source-policy.js';
import {
  UNIT_ASSISTANCE_PROVIDER_SCHEMA,
  boundedUnitRejectedClaims,
  buildUnitQuoteSpans,
  buildUnitAssistancePrompt,
  publicUnitClaims,
  resolveUnitAnswerQuoteSpans,
  unitAnswerFromClaims,
  validateUnitAnswer,
} from '../../src/draft-assistance/unit-explanation.domain.js';

const excerpt = 'Máy chủ xử lý yêu cầu của ứng dụng rồi gửi phản hồi.';
const source = {
  sourceId: 'a'.repeat(64),
  title: 'HTTP căn bản',
  uri: 'https://example.org/http-vn',
  version: 'v3',
  locator: 'Mục 2',
  excerpt,
  excerptHash: crypto.createHash('sha256').update(excerpt).digest('hex'),
};
const approved: ApprovedSourceResolution = {
  sources: [source],
  dataClass: 'PUBLIC_REVIEWED_RIGHTS_VERIFIED',
  providers: ['gemini'],
};
const generatedText = 'Sau khi xử lý yêu cầu từ ứng dụng, máy chủ gửi lại phản hồi.';
const generatedOutput = JSON.stringify({
  claims: [{
    text: generatedText,
    supports: [{ sourceId: source.sourceId, version: source.version, locator: source.locator, quote: excerpt }],
  }],
});

describe('Unit explanation domain', () => {
  it('accepts a grounded paraphrase in the reviewed source language and returns server-pinned citation metadata', () => {
    const claims = validateUnitAnswer(generatedOutput, approved);

    expect(unitAnswerFromClaims(claims)).toBe(generatedText);
    expect(publicUnitClaims(claims, approved.sources)).toEqual([{
      text: generatedText,
      supports: [{
        sourceId: source.sourceId,
        uri: source.uri,
        version: source.version,
        locator: source.locator,
        excerptHash: source.excerptHash,
        quote: excerpt,
      }],
    }]);
  });

  it('keeps the provider prompt and schema aligned for strict claim JSON generation', () => {
    const quoteSpans = buildUnitQuoteSpans(approved);
    const prompt = buildUnitAssistancePrompt({
      intent: 'QA_HOW',
      question: 'How does the process described in this Unit work?',
      approved,
      quoteSpans,
    });

    const schema = UNIT_ASSISTANCE_PROVIDER_SCHEMA as unknown as {
      properties: {
        claims: {
          items: {
            properties: {
              supports: {
                items: {
                  properties: Record<string, unknown>;
                  required: string[];
                };
              };
            };
          };
        };
      };
    };
    const supportSchema = schema.properties.claims.items.properties.supports.items;
    expect(supportSchema.required).toEqual(['sourceId', 'version', 'locator', 'spanId']);
    expect(supportSchema.properties.spanId).toMatchObject({ type: 'string', minLength: 1, maxLength: 96 });
    expect(supportSchema.properties).not.toHaveProperty('quote');
    expect(prompt).toContain(JSON.stringify(UNIT_ASSISTANCE_PROVIDER_SCHEMA));
    expect(prompt).toContain('m5-unit-explanation-grounding-v6');
    expect(prompt).toContain('Include every source span needed to support each part of the complete claim');
    const suppliedSpans = JSON.parse(prompt.slice(prompt.lastIndexOf('\n\n') + 2)) as unknown;
    expect(suppliedSpans).toEqual(quoteSpans.map((span) => ({
      spanId: span.spanId,
      sourceId: span.sourceId,
      version: span.version,
      locator: span.locator ?? '',
      text: span.text,
    })));
  });

  it('advertises the same claim and citation bounds enforced by owner validation', () => {
    const schema = UNIT_ASSISTANCE_PROVIDER_SCHEMA as unknown as {
      properties: {
        claims: {
          maxItems?: number;
          items: { properties: {
            text: Record<string, unknown>;
            supports: {
              minItems?: number;
              maxItems?: number;
              items: { properties: Record<string, unknown> };
            };
          } };
        };
      };
    };
    const claim = schema.properties.claims.items.properties;
    const support = claim.supports.items.properties;

    expect(schema.properties.claims.maxItems).toBe(8);
    expect(claim.text).toMatchObject({ type: 'string', minLength: 15, maxLength: 700 });
    expect(claim.supports).toMatchObject({ type: 'array', minItems: 1, maxItems: 3 });
    expect(support.sourceId).toMatchObject({ type: 'string', pattern: '^[a-f0-9]{64}$' });
    expect(support.version).toMatchObject({ type: 'string', minLength: 1, maxLength: 120 });
    expect(support.locator).toMatchObject({ type: 'string', maxLength: 800 });
    expect(support.spanId).toMatchObject({ type: 'string', minLength: 1, maxLength: 96 });
    expect(support).not.toHaveProperty('quote');
  });

  it('gives each fixed intent a useful bounded task while preserving source vocabulary for strict grounding', () => {
    const quoteSpans = buildUnitQuoteSpans(approved);
    const summary = buildUnitAssistancePrompt({ intent: 'SUMMARY', question: 'What are the key ideas in this Unit?', approved, quoteSpans });
    const explain = buildUnitAssistancePrompt({ intent: 'EXPLAIN', question: 'What is the central idea in this Unit?', approved, quoteSpans });
    const qa = buildUnitAssistancePrompt({ intent: 'QA_MEANING', question: 'What does the main idea in this Unit mean?', approved, quoteSpans });

    expect(summary).toContain('Summarize the most important distinct ideas');
    expect(explain).toContain('Explain a central relationship');
    expect(qa).toContain('Answer the fixed question directly');
    for (const [prompt, intent] of [[summary, 'SUMMARY'], [explain, 'EXPLAIN'], [qa, 'QA_MEANING']] as const) {
      expect(prompt).toContain(`Selected task: ${intent}`);
      expect(prompt).toContain(source.version);
      expect(prompt).toContain(source.locator);
    }
  });

  it('segments sources into stable exact contiguous sentence spans', () => {
    const multiSentence = 'A request has a method and target. A response reports status and may include a body.';
    const englishSource = {
      ...source,
      sourceId: 'd'.repeat(64),
      uri: 'https://example.org/http-spans',
      version: 'v5',
      locator: 'Section 4',
      excerpt: multiSentence,
      excerptHash: crypto.createHash('sha256').update(multiSentence).digest('hex'),
    };
    const englishApproved = { ...approved, sources: [englishSource] };
    const first = buildUnitQuoteSpans(englishApproved);
    const second = buildUnitQuoteSpans(englishApproved);

    expect(first).toEqual(second);
    expect(first.map((span) => span.text)).toEqual([
      'A request has a method and target.',
      'A response reports status and may include a body.',
    ]);
    expect(first.every((span) => englishSource.excerpt.includes(span.text))).toBe(true);
    expect(first.every((span) => span.sourceId === englishSource.sourceId && span.version === englishSource.version)).toBe(true);
    expect(first[0]!.spanId).toContain(englishSource.excerptHash.slice(0, 16));
  });

  it('keeps every server-owned quote span within the public citation limit', () => {
    const longSentence = `${Array.from({ length: 260 }, (_, index) => `token${index}`).join(' ')}.`;
    const longSource = {
      ...source,
      sourceId: 'f'.repeat(64),
      uri: 'https://example.org/long-sentence',
      excerpt: longSentence,
      excerptHash: crypto.createHash('sha256').update(longSentence).digest('hex'),
    };
    const spans = buildUnitQuoteSpans({ ...approved, sources: [longSource] });

    expect(spans.length).toBeGreaterThan(1);
    expect(spans.every((span) => span.text.length <= 1_000 && span.text.length >= 12)).toBe(true);
    expect(spans.map((span) => span.text).join(' ')).toBe(longSentence);
  });

  it('resolves provider span IDs to server-owned quotes before the unchanged claim validator', () => {
    const quoteSpans = buildUnitQuoteSpans(approved);
    const raw = JSON.stringify({ claims: [{
      text: generatedText,
      supports: [{ sourceId: source.sourceId, version: source.version, locator: source.locator, spanId: quoteSpans[0]!.spanId }],
    }] });

    const resolved = resolveUnitAnswerQuoteSpans(raw, approved, quoteSpans);
    const claims = validateUnitAnswer(resolved, approved);

    expect(claims[0]).toEqual({ claimId: 'unit-claim-1', text: generatedText, supports: [{
      sourceId: source.sourceId, version: source.version, locator: source.locator, quote: excerpt,
    }] });
    expect(JSON.parse(resolved).claims[0].supports[0]).not.toHaveProperty('spanId');
  });

  it('bounds rejected candidate claims and retains submitted support metadata without source quotations', () => {
    const quoteSpans = buildUnitQuoteSpans(approved);
    const raw = JSON.stringify({ claims: Array.from({ length: 8 }, (_, index) => ({
      text: `Candidate ${index}: ${'explanation '.repeat(100)}`,
      supports: [
        { sourceId: source.sourceId, version: source.version, locator: source.locator, spanId: quoteSpans[0]!.spanId, quote: excerpt },
        { sourceId: source.sourceId, version: source.version, locator: source.locator, spanId: 'provider-invented-span' },
        { sourceId: source.sourceId, version: 'wrong-version', locator: source.locator, spanId: quoteSpans[0]!.spanId },
        { sourceId: source.sourceId, version: source.version, locator: source.locator, spanId: quoteSpans[0]!.spanId },
      ],
    })) });

    const bounded = boundedUnitRejectedClaims(raw);
    const output = JSON.parse(bounded ?? 'null') as {
      claims: Array<{ text: string; supports: Array<Record<string, string>> }>;
      truncated: { claims: boolean; text: boolean; supports: boolean; metadata: boolean };
    };

    expect(output.claims).toHaveLength(8);
    expect(output.claims.every((claim) => claim.text.length <= 700)).toBe(true);
    expect(output.claims[0]!.supports).toEqual([
      { sourceId: source.sourceId, version: source.version, locator: source.locator, spanId: quoteSpans[0]!.spanId },
      { sourceId: source.sourceId, version: source.version, locator: source.locator, spanId: 'provider-invented-span' },
      { sourceId: source.sourceId, version: 'wrong-version', locator: source.locator, spanId: quoteSpans[0]!.spanId },
    ]);
    expect(output.truncated).toEqual({ claims: false, text: true, supports: true, metadata: false });
    expect(bounded).not.toContain(excerpt);
    expect(output.claims[0]!.supports.every((support) => Object.values(support).every((value) => value.length <= 120))).toBe(true);
  });

  it('omits malformed rejected output from bounded diagnostics', () => {
    expect(boundedUnitRejectedClaims('not-json')).toBeUndefined();
    expect(boundedUnitRejectedClaims(JSON.stringify({ claims: [] }))).toBeUndefined();
  });

  it('rejects unknown span IDs before a model verdict', () => {
    const quoteSpans = buildUnitQuoteSpans(approved);
    const raw = JSON.stringify({ claims: [{
      text: generatedText,
      supports: [{ sourceId: source.sourceId, version: source.version, locator: source.locator, spanId: 'not-a-span' }],
    }] });

    expect(() => resolveUnitAnswerQuoteSpans(raw, approved, quoteSpans)).toThrowError(
      expect.objectContaining({ diagnostic: { stage: 'CITATION_VALIDATION', reason: 'QUOTE_SPAN_NOT_FOUND' } }),
    );
  });

  it('rejects provider-authored quotation text instead of accepting it as a span reference', () => {
    const quoteSpans = buildUnitQuoteSpans(approved);
    const raw = JSON.stringify({ claims: [{
      text: generatedText,
      supports: [{ sourceId: source.sourceId, version: source.version, locator: source.locator, quote: excerpt }],
    }] });

    expect(() => resolveUnitAnswerQuoteSpans(raw, approved, quoteSpans)).toThrowError(
      expect.objectContaining({ diagnostic: { stage: 'OUTPUT_VALIDATION', reason: 'INVALID_SCHEMA' } }),
    );
  });

  it('rejects a span ID paired with a different source or version before a model verdict', () => {
    const quoteSpans = buildUnitQuoteSpans(approved);
    const spanId = quoteSpans[0]!.spanId;
    const crossSource = JSON.stringify({ claims: [{ text: generatedText, supports: [{
      sourceId: 'e'.repeat(64), version: 'v6', locator: 'Section 5', spanId,
    }] }] });
    const changedVersion = JSON.stringify({ claims: [{ text: generatedText, supports: [{
      sourceId: source.sourceId, version: 'v9', locator: source.locator, spanId,
    }] }] });
    const changedLocator = JSON.stringify({ claims: [{ text: generatedText, supports: [{
      sourceId: source.sourceId, version: source.version, locator: 'Section 9', spanId,
    }] }] });

    expect(() => resolveUnitAnswerQuoteSpans(crossSource, approved, quoteSpans)).toThrowError(
      expect.objectContaining({ diagnostic: { stage: 'CITATION_VALIDATION', reason: 'SOURCE_NOT_FOUND' } }),
    );
    expect(() => resolveUnitAnswerQuoteSpans(changedVersion, approved, quoteSpans)).toThrowError(
      expect.objectContaining({ diagnostic: { stage: 'CITATION_VALIDATION', reason: 'VERSION_MISMATCH' } }),
    );
    expect(() => resolveUnitAnswerQuoteSpans(changedLocator, approved, quoteSpans)).toThrowError(
      expect.objectContaining({ diagnostic: { stage: 'CITATION_VALIDATION', reason: 'LOCATOR_MISMATCH' } }),
    );
  });

  it('reports a safe local-gate diagnostic without returning rejected text', () => {
    const unsupported = JSON.stringify({ claims: [{
      text: 'The server always returns a response after it processes a client request.',
      supports: [{ sourceId: source.sourceId, version: source.version, locator: source.locator, quote: excerpt }],
    }] });

    try {
      validateUnitAnswer(unsupported, approved);
      throw new Error('expected local grounding rejection');
    } catch (error) {
      expect(error).toMatchObject({
        code: 'GROUNDING_FAIL',
        diagnostic: { stage: 'LEXICAL_SUPPORT', reason: 'UNSUPPORTED_SCOPE' },
      });
      expect((error as Error).message).not.toContain('encrypts');
    }
  });

  it('accepts the observed verify/check and display/render paraphrase while retaining its exact citation', () => {
    const sourceText = 'A client should check the status and parse the body before rendering records.';
    const caseSource = {
      ...source,
      excerpt: sourceText,
      excerptHash: crypto.createHash('sha256').update(sourceText).digest('hex'),
    };
    const caseApproved = { ...approved, sources: [caseSource] };
    const paraphrase = 'Clients should verify the response status and parse the body before displaying records.';
    const output = JSON.stringify({ claims: [{
      text: paraphrase,
      supports: [{ sourceId: caseSource.sourceId, version: caseSource.version, locator: caseSource.locator, quote: sourceText }],
    }] });

    expect(validateUnitAnswer(output, caseApproved).map((claim) => claim.text)).toEqual([paraphrase]);
  });

  it('keeps lexical support checks for unsupported substitutions and changed negation', () => {
    const sourceText = 'A client should check the status and parse the body before rendering records.';
    const caseSource = {
      ...source,
      excerpt: sourceText,
      excerptHash: crypto.createHash('sha256').update(sourceText).digest('hex'),
    };
    const caseApproved = { ...approved, sources: [caseSource] };
    const unsupported = JSON.stringify({ claims: [{
      text: 'A client should encrypt the status and transfer the payload before rendering records.',
      supports: [{ sourceId: caseSource.sourceId, version: caseSource.version, locator: caseSource.locator, quote: sourceText }],
    }] });
    const changedNegation = JSON.stringify({ claims: [{
      text: 'A client should not check the status and parse the body before rendering records.',
      supports: [{ sourceId: caseSource.sourceId, version: caseSource.version, locator: caseSource.locator, quote: sourceText }],
    }] });

    expect(() => validateUnitAnswer(unsupported, caseApproved)).toThrowError(
      expect.objectContaining({ diagnostic: { stage: 'LEXICAL_SUPPORT', reason: 'LOW_CONTENT_TERM_OVERLAP' } }),
    );
    expect(() => validateUnitAnswer(changedNegation, caseApproved)).toThrowError(
      expect.objectContaining({ diagnostic: { stage: 'LEXICAL_SUPPORT', reason: 'NEGATION_MISMATCH' } }),
    );
  });

  it.each([
    ['invented number', 'Máy chủ xử lý chính xác 12 yêu cầu của ứng dụng rồi gửi phản hồi.'],
    ['changed negation', 'Máy chủ không xử lý yêu cầu của ứng dụng rồi gửi phản hồi.'],
    ['unsupported universal scope', 'Máy chủ luôn xử lý yêu cầu của ứng dụng rồi gửi phản hồi.'],
  ])('rejects %s even when the source quote is an exact citation', (_name, text) => {
    const malformedOrUnsupported = JSON.stringify({
      claims: [{ text, supports: [{ sourceId: source.sourceId, version: source.version, locator: source.locator, quote: excerpt }] }],
    });

    expect(() => validateUnitAnswer(malformedOrUnsupported, approved)).toThrowError();
  });

  it('rejects a generated proper name absent from the reviewed source excerpt', () => {
    const englishExcerpt = 'The server returns a response after it processes a client request.';
    const englishSource = {
      ...source,
      sourceId: 'b'.repeat(64),
      uri: 'https://example.org/http-en',
      version: 'v1',
      locator: 'Section 2',
      excerpt: englishExcerpt,
      excerptHash: crypto.createHash('sha256').update(englishExcerpt).digest('hex'),
    };
    const englishApproved = { ...approved, sources: [englishSource] };
    const output = JSON.stringify({ claims: [{
      text: 'NexEdu server processes a client request, then returns a response.',
      supports: [{ sourceId: englishSource.sourceId, version: englishSource.version, locator: englishSource.locator, quote: englishExcerpt }],
    }] });

    expect(() => validateUnitAnswer(output, englishApproved)).toThrowError();
  });

  it('accepts a source-backed noun capitalized at the start of a generated sentence', () => {
    const englishExcerpt = 'A request arrives at a server, which returns a response.';
    const englishSource = {
      ...source,
      sourceId: 'c'.repeat(64),
      uri: 'https://example.org/http-sentence-start',
      version: 'v4',
      locator: 'Section 3',
      excerpt: englishExcerpt,
      excerptHash: crypto.createHash('sha256').update(englishExcerpt).digest('hex'),
    };
    const englishApproved = { ...approved, sources: [englishSource] };
    const output = JSON.stringify({ claims: [{
      text: 'Request arrives at a server, which returns a response.',
      supports: [{ sourceId: englishSource.sourceId, version: englishSource.version, locator: englishSource.locator, quote: englishExcerpt }],
    }] });

    expect(validateUnitAnswer(output, englishApproved)).toHaveLength(1);
  });
});
