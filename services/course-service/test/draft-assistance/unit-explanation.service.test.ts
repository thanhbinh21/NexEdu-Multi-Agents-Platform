import crypto from 'node:crypto';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { sourceIdForReference } from '../../src/draft-assistance/draft-assistance.schema.js';

let UnitExplanationServiceUnderTest: typeof import('../../src/draft-assistance/unit-explanation.service.js').UnitExplanationService;

const unitId = 'unit-public-1';
const ownerId = 'creator-owner';
const now = new Date('2026-10-04T10:00:00.000Z');
const excerpt = 'The server returns a response after it processes a client request.';
const source = {
  title: 'Reviewed HTTP source',
  uri: 'https://example.org/http',
  version: 'v1',
  locator: 'Section 2',
  reviewedAt: '2026-10-01T00:00:00.000Z',
  useBasis: 'ORIGINAL_CREATOR_CONTENT',
  attribution: 'Example author',
};
const sourceId = sourceIdForReference(source.uri, source.version, source.locator);
const excerptHash = crypto.createHash('sha256').update(excerpt).digest('hex');
const spanId = `${sourceId}:span:${excerptHash.slice(0, 16)}:1`;
const generatedAnswer = 'In plain terms, the server processes a client request, then returns its response.';
const generatedClaim = {
  text: generatedAnswer,
  supports: [{ sourceId, version: 'v1', locator: 'Section 2', spanId }],
};
const publicGeneratedClaim = {
  text: generatedAnswer,
  supports: [{ sourceId, uri: source.uri, version: 'v1', locator: 'Section 2', excerptHash, quote: excerpt }],
};

function publicReference(overrides: Record<string, unknown> = {}) {
  return {
    ...source,
    ...overrides,
    aiProcessing: {
      authority: 'NEXEDU_EDITORIAL',
      reviewerId: 'editor-1',
      reviewedAt: '2026-10-02T00:00:00.000Z',
      dataClass: 'PUBLIC_REVIEWED_RIGHTS_VERIFIED',
      excerpt,
      excerptHash,
      referenceId: sourceId,
      externalProcessingAllowed: true,
      providers: ['gemini', 'groq'],
      rightsConfirmed: true,
      ownerId,
      grantedBy: ownerId,
      grantedAt: '2026-10-03T00:00:00.000Z',
    },
  };
}

function publishedUnit(overrides: Record<string, unknown> = {}) {
  return {
    id: unitId,
    packVersionId: 'pack-version-1',
    key: 'http-response',
    title: 'PRIVATE UNIT TITLE',
    summary: 'PRIVATE SUMMARY MUST NOT LEAVE THE OWNER SERVICE',
    updatedAt: now,
    sourceReferences: [publicReference()],
    courseId: null,
    courseVersionId: null,
    lessonVersionId: null,
    assessmentBlueprint: { secret: 'ASSESSMENT KEY MUST NOT LEAVE' },
    packVersion: {
      id: 'pack-version-1',
      status: 'PUBLISHED',
      version: 2,
      publishedAt: now,
      updatedAt: now,
      ownerId,
      pack: { key: 'public-http-pack', isFoundation: false },
    },
    ...overrides,
  };
}

function database(findUnit = vi.fn(async () => publishedUnit())) {
  return { learningUnit: { findFirst: findUnit } };
}

function enableProvider() {
  vi.stubEnv('UNIT_EXPLANATION_ENABLED', 'true');
  vi.stubEnv('UNIT_EXPLANATION_PROVIDER_CANDIDATES', JSON.stringify([
    { provider: 'gemini', model: 'gemini-3.8-flash' },
  ]));
  vi.stubEnv('GEMINI_API_KEY', 'development-test-key');
}

function providerResponse(text: string) {
  return new Response(JSON.stringify({
    status: 'completed',
    steps: [{ type: 'model_output', content: [{ type: 'text', text }] }],
    usage: { input_tokens: 12, output_tokens: 8, total_tokens: 20 },
  }), { status: 200, headers: { 'content-type': 'application/json' } });
}

function generationResponse(claims = [generatedClaim]) {
  return providerResponse(JSON.stringify({ claims }));
}

function verifierResponse(status: 'SUPPORTED' | 'UNSUPPORTED' | 'UNCERTAIN' = 'SUPPORTED') {
  return providerResponse(JSON.stringify({ verdicts: [{ claimId: 'unit-claim-1', status }] }));
}

function enabledFetch(generation = generationResponse(), verification = verifierResponse()) {
  return vi.fn()
    .mockResolvedValueOnce(generation)
    .mockResolvedValueOnce(verification);
}

beforeEach(async () => {
  vi.resetModules();
  UnitExplanationServiceUnderTest = (await import('../../src/draft-assistance/unit-explanation.service.js')).UnitExplanationService;
  vi.stubEnv('UNIT_EXPLANATION_DEV_FIXTURE_ENABLED', 'false');
  vi.stubEnv('UNIT_EXPLANATION_ENABLED', 'false');
  vi.stubEnv('GEMINI_API_KEY', 'development-test-key');
  vi.stubEnv('GROQ_API_KEY', 'development-test-key');
  vi.stubGlobal('fetch', vi.fn(() => { throw new Error('UNMOCKED_PROVIDER_CALL'); }));
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

describe('UnitExplanationService', () => {
  it('keeps the learner on the deterministic Unit reading path while safe-off', async () => {
    vi.stubEnv('UNIT_EXPLANATION_ENABLED', 'false');
    const fetcher = vi.fn();
    vi.stubGlobal('fetch', fetcher);
    const db = database();
    const service = new UnitExplanationServiceUnderTest(db as never);

    const result = await service.assist(unitId, { intent: 'SUMMARY' }, { userId: 'learner-1', role: 'LEARNER' });

    expect(result).toMatchObject({
      intent: 'SUMMARY', answer: '', claims: [], status: 'DISABLED',
      fallback: { kind: 'READ_UNIT', unitId },
    });
    expect(fetcher).not.toHaveBeenCalled();
    expect(db.learningUnit.findFirst).toHaveBeenCalledWith(expect.objectContaining({
      where: expect.objectContaining({ id: unitId, courseId: null, courseVersionId: null, lessonVersionId: null, packVersion: { status: 'PUBLISHED' } }),
    }));
  });

  it('hard-disables Unit assistance in production despite public sources and enabled development flags', async () => {
    enableProvider();
    vi.stubEnv('NODE_ENV', 'production');
    vi.stubEnv('UNIT_EXPLANATION_DEV_FIXTURE_ENABLED', 'true');
    const fetcher = vi.fn();
    vi.stubGlobal('fetch', fetcher);
    const service = new UnitExplanationServiceUnderTest(database() as never);

    const result = await service.assist(unitId, { intent: 'SUMMARY' }, { userId: 'learner-1', role: 'LEARNER' });

    expect(result).toMatchObject({ intent: 'SUMMARY', answer: '', claims: [], status: 'DISABLED', fallback: { kind: 'READ_UNIT', unitId } });
    expect(fetcher).not.toHaveBeenCalled();
  });

  it('rejects free-form questions and extra client context before database or provider work', async () => {
    const findUnit = vi.fn();
    const fetcher = vi.fn();
    vi.stubGlobal('fetch', fetcher);
    const service = new UnitExplanationServiceUnderTest(database(findUnit) as never);

    await expect(service.assist(unitId, { intent: 'QA_HOW', question: 'Tell me how to pass the assessment' }, { userId: 'learner-1', role: 'STUDENT' }))
      .rejects.toMatchObject({ code: 'INVALID_REQUEST', status: 400 });
    expect(findUnit).not.toHaveBeenCalled();
    expect(fetcher).not.toHaveBeenCalled();
  });

  it('hides development-only packs unless the explicit nonproduction fixture path is enabled', async () => {
    const fixture = publishedUnit({ packVersion: { ...publishedUnit().packVersion, pack: { key: 'M5_AI_ACCEPTANCE', isFoundation: false } } });
    const service = new UnitExplanationServiceUnderTest(database(vi.fn(async () => fixture)) as never);

    await expect(service.assist(unitId, { intent: 'EXPLAIN' }, { userId: 'learner-1', role: 'LEARNER' }))
      .rejects.toMatchObject({ code: 'UNIT_NOT_FOUND', status: 404 });

    vi.stubEnv('UNIT_EXPLANATION_DEV_FIXTURE_ENABLED', 'true');
    const allowed = new UnitExplanationServiceUnderTest(database(vi.fn(async () => fixture)) as never);
    const result = await allowed.assist(unitId, { intent: 'EXPLAIN' }, { userId: 'learner-1', role: 'LEARNER' });
    expect(result.status).toBe('DISABLED');

    vi.stubEnv('NODE_ENV', 'production');
    await expect(allowed.assist(unitId, { intent: 'EXPLAIN' }, { userId: 'learner-1', role: 'LEARNER' }))
      .rejects.toMatchObject({ code: 'UNIT_NOT_FOUND', status: 404 });
  });

  it('answers a bounded public QA intent with generated prose and source-bound claims', async () => {
    enableProvider();
    const fetcher = enabledFetch();
    vi.stubGlobal('fetch', fetcher);
    const service = new UnitExplanationServiceUnderTest(database() as never);

    const result = await service.assist(unitId, { intent: 'QA_HOW' }, { userId: 'learner-1', role: 'STUDENT' });

    expect(result).toMatchObject({
      intent: 'QA_HOW',
      question: 'How does the process described in this Unit work?',
      answer: generatedAnswer,
      claims: [publicGeneratedClaim],
      status: 'PROPOSED',
      provider: 'gemini',
      model: 'gemini-3.8-flash',
      fallback: { kind: 'READ_UNIT', unitId },
    });
    expect(fetcher).toHaveBeenCalledTimes(2);
    const generationBody = JSON.parse(String((fetcher.mock.calls[0][1] as RequestInit).body));
    expect(generationBody.response_format).toEqual({ type: 'text', mime_type: 'application/json' });
    expect(generationBody.input).toContain(spanId);
    expect(generationBody.input).toContain('Each span ID resolves to one server-owned exact contiguous source span.');
    const sentBodies = fetcher.mock.calls.map(([, init]) => JSON.stringify(JSON.parse(String((init as RequestInit).body))));
    expect(sentBodies.join('\n')).toContain(excerpt);
    expect(sentBodies.join('\n')).toContain('How does the process described in this Unit work?');
    expect(sentBodies.join('\n')).toContain('Answer the fixed question directly with only the process and ordering');
    expect(sentBodies.join('\n')).toContain('Keep key source nouns and named entities in generated claims');
    expect(sentBodies.join('\n')).not.toContain('PRIVATE UNIT TITLE');
    expect(sentBodies.join('\n')).not.toContain('PRIVATE SUMMARY');
    expect(sentBodies.join('\n')).not.toContain('ASSESSMENT KEY');
    expect(sentBodies.join('\n')).not.toContain('Tell me how to pass the assessment');
  });

  it('uses only public source snapshots and never exports private Unit fields', async () => {
    enableProvider();
    const fetcher = enabledFetch();
    vi.stubGlobal('fetch', fetcher);
    const service = new UnitExplanationServiceUnderTest(database() as never);

    const result = await service.assist(unitId, { intent: 'EXPLAIN' }, { userId: 'learner-1', role: 'LEARNER' });

    expect(result.status).toBe('PROPOSED');
    const sentBodies = fetcher.mock.calls.map(([, init]) => JSON.stringify(JSON.parse(String((init as RequestInit).body))));
    expect(sentBodies.join('\n')).toContain(excerpt);
    expect(sentBodies.join('\n')).not.toContain('PRIVATE UNIT TITLE');
    expect(sentBodies.join('\n')).not.toContain('PRIVATE SUMMARY');
    expect(sentBodies.join('\n')).not.toContain('ASSESSMENT KEY');
  });

  it('returns only allowlisted diagnostics when local grounding rejects generated text', async () => {
    enableProvider();
    const secretOutput = {
      text: 'In plain terms, responses are encrypted instantly before processing starts.',
      supports: [{ sourceId, version: 'v1', locator: 'Section 2', spanId }],
    };
    const fetcher = enabledFetch(generationResponse([secretOutput]));
    vi.stubGlobal('fetch', fetcher);
    const service = new UnitExplanationServiceUnderTest(database() as never);

    const result = await service.assist(unitId, { intent: 'SUMMARY' }, { userId: 'learner-1', role: 'LEARNER' });

    expect(result).toMatchObject({
      status: 'FALLBACK', reason: 'GROUNDING_FAIL', answer: '', claims: [],
      diagnostic: { stage: 'LEXICAL_SUPPORT', reason: 'LOW_CONTENT_TERM_OVERLAP' },
      fallback: { kind: 'READ_UNIT', unitId },
    });
    expect(JSON.stringify(result)).not.toContain(secretOutput.text);
    expect(fetcher).toHaveBeenCalledTimes(1);
  });

  it('returns bounded rejected model claims and span IDs only with explicit development diagnostics enabled', async () => {
    vi.stubEnv('NODE_ENV', 'development');
    vi.stubEnv('M5_REJECTED_OUTPUT_DIAGNOSTICS_ENABLED', 'true');
    enableProvider();
    const rejectedClaim = {
      text: 'In plain terms, responses are encrypted instantly before processing starts.',
      supports: [{ sourceId, version: 'v1', locator: 'Section 2', spanId }],
    };
    const fetcher = enabledFetch(generationResponse([rejectedClaim]));
    vi.stubGlobal('fetch', fetcher);
    const service = new UnitExplanationServiceUnderTest(database() as never);

    const result = await service.assist(unitId, { intent: 'SUMMARY' }, { userId: 'learner-1', role: 'LEARNER' });

    expect(result).toMatchObject({
      status: 'FALLBACK', reason: 'GROUNDING_FAIL', answer: '', claims: [],
      diagnostic: { stage: 'LEXICAL_SUPPORT', reason: 'LOW_CONTENT_TERM_OVERLAP' },
      developmentDiagnostic: {
        kind: 'DEVELOPMENT_REJECTED_OUTPUT',
        stage: 'LEXICAL_SUPPORT',
        reason: 'LOW_CONTENT_TERM_OVERLAP',
      },
      fallback: { kind: 'READ_UNIT', unitId },
    });
    expect(result.developmentDiagnostic?.output).toContain(rejectedClaim.text);
    expect(result.developmentDiagnostic?.output).toContain(spanId);
    expect(result.developmentDiagnostic?.output).not.toContain(excerpt);
    expect(result.developmentDiagnostic?.output).not.toContain('PRIVATE UNIT TITLE');
    expect(result.developmentDiagnostic?.output).not.toContain('ASSESSMENT KEY');
    expect(fetcher).toHaveBeenCalledTimes(1);
  });

  it.each([
    ['without explicit opt-in', 'development', 'false'],
    ['outside development', 'production', 'true'],
  ])('omits rejected model output %s', async (_case, nodeEnv, diagnosticsEnabled) => {
    vi.stubEnv('NODE_ENV', nodeEnv);
    vi.stubEnv('M5_REJECTED_OUTPUT_DIAGNOSTICS_ENABLED', diagnosticsEnabled);
    enableProvider();
    const rejectedClaim = {
      text: 'In plain terms, responses are encrypted instantly before processing starts.',
      supports: [{ sourceId, version: 'v1', locator: 'Section 2', spanId }],
    };
    const fetcher = enabledFetch(generationResponse([rejectedClaim]));
    vi.stubGlobal('fetch', fetcher);
    const service = new UnitExplanationServiceUnderTest(database() as never);

    const result = await service.assist(unitId, { intent: 'SUMMARY' }, { userId: 'learner-1', role: 'LEARNER' });

    expect(result).toMatchObject({ status: nodeEnv === 'production' ? 'DISABLED' : 'FALLBACK', answer: '', claims: [] });
    expect(result).not.toHaveProperty('developmentDiagnostic');
    expect(JSON.stringify(result)).not.toContain(rejectedClaim.text);
    expect(fetcher).toHaveBeenCalledTimes(nodeEnv === 'production' ? 0 : 1);
  });

  it('attaches the model candidate and semantic verifier rejection reason to development diagnostics', async () => {
    vi.stubEnv('NODE_ENV', 'development');
    vi.stubEnv('M5_REJECTED_OUTPUT_DIAGNOSTICS_ENABLED', 'true');
    enableProvider();
    const fetcher = enabledFetch(generationResponse(), verifierResponse('UNSUPPORTED'));
    vi.stubGlobal('fetch', fetcher);
    const service = new UnitExplanationServiceUnderTest(database() as never);

    const result = await service.assist(unitId, { intent: 'SUMMARY' }, { userId: 'learner-1', role: 'LEARNER' });

    expect(result).toMatchObject({
      status: 'FALLBACK', answer: '', claims: [],
      diagnostic: { stage: 'SEMANTIC_SUPPORT', reason: 'VERIFIER_UNSUPPORTED' },
      developmentDiagnostic: {
        kind: 'DEVELOPMENT_REJECTED_OUTPUT',
        stage: 'SEMANTIC_SUPPORT',
        reason: 'VERIFIER_UNSUPPORTED',
      },
    });
    expect(result.developmentDiagnostic?.output).toContain(generatedAnswer);
    expect(result.developmentDiagnostic?.output).toContain(spanId);
    expect(result.developmentDiagnostic?.output).not.toContain(excerpt);
    expect(fetcher).toHaveBeenCalledTimes(2);
  });

  it('keeps invalid submitted citation identifiers in bounded development diagnostics for mismatch diagnosis', async () => {
    vi.stubEnv('NODE_ENV', 'development');
    vi.stubEnv('M5_REJECTED_OUTPUT_DIAGNOSTICS_ENABLED', 'true');
    enableProvider();
    const rejectedClaim = {
      text: generatedAnswer,
      supports: [{ sourceId: 'b'.repeat(64), version: 'wrong-version', locator: 'Wrong section', spanId: 'provider-invented-span' }],
    };
    const fetcher = enabledFetch(generationResponse([rejectedClaim]));
    vi.stubGlobal('fetch', fetcher);
    const service = new UnitExplanationServiceUnderTest(database() as never);

    const result = await service.assist(unitId, { intent: 'SUMMARY' }, { userId: 'learner-1', role: 'LEARNER' });
    const developmentOutput = result.developmentDiagnostic?.output ?? '';

    expect(result).toMatchObject({
      status: 'FALLBACK', answer: '', claims: [],
      diagnostic: { stage: 'CITATION_VALIDATION', reason: 'SOURCE_NOT_FOUND' },
      developmentDiagnostic: { kind: 'DEVELOPMENT_REJECTED_OUTPUT', stage: 'CITATION_VALIDATION', reason: 'SOURCE_NOT_FOUND' },
    });
    expect(developmentOutput).toContain('provider-invented-span');
    expect(developmentOutput).toContain('wrong-version');
    expect(developmentOutput).toContain('Wrong section');
    expect(developmentOutput).not.toContain(excerpt);
    expect(fetcher).toHaveBeenCalledTimes(1);
  });

  it('reports truncated support count when the provider exceeds the existing three-span owner limit', async () => {
    vi.stubEnv('NODE_ENV', 'development');
    vi.stubEnv('M5_REJECTED_OUTPUT_DIAGNOSTICS_ENABLED', 'true');
    enableProvider();
    const rejectedClaim = {
      text: generatedAnswer,
      supports: Array.from({ length: 4 }, () => ({ sourceId, version: 'v1', locator: 'Section 2', spanId })),
    };
    const fetcher = enabledFetch(generationResponse([rejectedClaim]));
    vi.stubGlobal('fetch', fetcher);
    const service = new UnitExplanationServiceUnderTest(database() as never);

    const result = await service.assist(unitId, { intent: 'SUMMARY' }, { userId: 'learner-1', role: 'LEARNER' });
    const diagnostic = JSON.parse(result.developmentDiagnostic?.output ?? 'null') as {
      claims: Array<{ supports: unknown[] }>;
      truncated: { supports: boolean };
    };

    expect(result).toMatchObject({
      status: 'FALLBACK', answer: '', claims: [],
      diagnostic: { stage: 'OUTPUT_VALIDATION', reason: 'INVALID_SCHEMA' },
      developmentDiagnostic: { stage: 'OUTPUT_VALIDATION', reason: 'INVALID_SCHEMA' },
    });
    expect(diagnostic.claims[0]!.supports).toHaveLength(3);
    expect(diagnostic.truncated.supports).toBe(true);
    expect(result.developmentDiagnostic?.output).not.toContain(excerpt);
    expect(fetcher).toHaveBeenCalledTimes(1);
  });

  it.each([
    ['invalid JSON', '{"claims":', 'INVALID_JSON'],
    ['invalid schema without claims', '{"unexpected":"candidate"}', 'INVALID_SCHEMA'],
  ])('preserves bounded sanitized output for %s when no claims can be extracted', async (_case, rejectedOutput, reason) => {
    vi.stubEnv('NODE_ENV', 'development');
    vi.stubEnv('M5_REJECTED_OUTPUT_DIAGNOSTICS_ENABLED', 'true');
    enableProvider();
    const fetcher = enabledFetch(providerResponse(rejectedOutput));
    vi.stubGlobal('fetch', fetcher);
    const service = new UnitExplanationServiceUnderTest(database() as never);

    const result = await service.assist(unitId, { intent: 'SUMMARY' }, { userId: 'learner-1', role: 'LEARNER' });
    const developmentOutput = JSON.parse(result.developmentDiagnostic?.output ?? 'null') as { unparsedOutput: string; truncated: boolean };

    expect(result).toMatchObject({
      status: 'FALLBACK', answer: '', claims: [],
      diagnostic: { stage: 'OUTPUT_VALIDATION', reason },
      developmentDiagnostic: { stage: 'OUTPUT_VALIDATION', reason },
    });
    expect(developmentOutput.unparsedOutput).toBe(rejectedOutput);
    expect(developmentOutput.truncated).toBe(false);
    expect(fetcher).toHaveBeenCalledTimes(1);
  });

  it('falls back when an output claim has weak lexical support even if the verifier would approve it', async () => {
    enableProvider();
    const unsupportedClaim = {
      text: 'In plain terms, responses are encrypted instantly before processing starts.',
      supports: [{ sourceId, version: 'v1', locator: 'Section 2', spanId }],
    };
    const fetcher = enabledFetch(generationResponse([unsupportedClaim]), verifierResponse());
    vi.stubGlobal('fetch', fetcher);
    const service = new UnitExplanationServiceUnderTest(database() as never);

    const result = await service.assist(unitId, { intent: 'SUMMARY' }, { userId: 'learner-1', role: 'LEARNER' });

    expect(result).toMatchObject({
      status: 'FALLBACK', reason: 'GROUNDING_FAIL', answer: '', claims: [], fallback: { kind: 'READ_UNIT', unitId },
      diagnostic: { stage: 'LEXICAL_SUPPORT', reason: 'LOW_CONTENT_TERM_OVERLAP' },
    });
    expect(fetcher).toHaveBeenCalledTimes(1);
  });

  it('fails closed when the independent same-provider entailment check rejects a claim', async () => {
    enableProvider();
    const fetcher = enabledFetch(generationResponse(), verifierResponse('UNSUPPORTED'));
    vi.stubGlobal('fetch', fetcher);
    const service = new UnitExplanationServiceUnderTest(database() as never);

    const result = await service.assist(unitId, { intent: 'SUMMARY' }, { userId: 'learner-1', role: 'LEARNER' });

    expect(result).toMatchObject({
      status: 'FALLBACK', reason: 'GROUNDING_FAIL', answer: '', claims: [], fallback: { kind: 'READ_UNIT', unitId },
      diagnostic: { stage: 'SEMANTIC_SUPPORT', reason: 'VERIFIER_UNSUPPORTED' },
    });
    expect(fetcher).toHaveBeenCalledTimes(2);
  });

  it('uses READ_UNIT when generation abstains because the source cannot answer', async () => {
    enableProvider();
    const fetcher = enabledFetch(providerResponse(JSON.stringify({ claims: [] })), verifierResponse());
    vi.stubGlobal('fetch', fetcher);
    const service = new UnitExplanationServiceUnderTest(database() as never);

    const result = await service.assist(unitId, { intent: 'QA_WHY' }, { userId: 'learner-1', role: 'LEARNER' });

    expect(result).toMatchObject({ status: 'FALLBACK', reason: 'GROUNDING_FAIL', answer: '', claims: [], fallback: { kind: 'READ_UNIT', unitId } });
    expect(fetcher).toHaveBeenCalledTimes(1);
  });

  it('rejects universal claims that add scope absent from the supporting source', async () => {
    enableProvider();
    const universalClaim = {
      text: 'The server always returns a response after it processes a client request.',
      supports: [{ sourceId, version: 'v1', locator: 'Section 2', spanId }],
    };
    const fetcher = enabledFetch(generationResponse([universalClaim]), verifierResponse());
    vi.stubGlobal('fetch', fetcher);
    const service = new UnitExplanationServiceUnderTest(database() as never);

    const result = await service.assist(unitId, { intent: 'EXPLAIN' }, { userId: 'learner-1', role: 'LEARNER' });

    expect(result).toMatchObject({ status: 'FALLBACK', reason: 'GROUNDING_FAIL', answer: '', claims: [], fallback: { kind: 'READ_UNIT', unitId } });
    expect(fetcher).toHaveBeenCalledTimes(1);
  });

  it('uses the reading baseline when canonical review or owner processing grant is missing', async () => {
    enableProvider();
    const unit = publishedUnit({ sourceReferences: [{ ...source, aiProcessing: undefined }] });
    const fetcher = vi.fn();
    vi.stubGlobal('fetch', fetcher);
    const service = new UnitExplanationServiceUnderTest(database(vi.fn(async () => unit)) as never);

    const result = await service.assist(unitId, { intent: 'SUMMARY' }, { userId: 'learner-1', role: 'LEARNER' });

    expect(result).toMatchObject({ status: 'FALLBACK', reason: 'SOURCE_GRANT_REQUIRED', answer: '', claims: [], fallback: { kind: 'READ_UNIT', unitId } });
    expect(fetcher).not.toHaveBeenCalled();
  });

  it.each([
    ['unknown source identity', 'not-a-pinned-source', generatedAnswer, excerpt],
    ['unsupported paraphrase', sourceId, 'Every response is encrypted instantly before any request begins.', excerpt],
    ['markup in generated prose', sourceId, 'The server uses <em>private data</em> to return a response.', 'The server uses <em>private data</em> to return a response safely.'],
  ])('fails closed on %s without starting verification or switching providers', async (_name, citedSourceId, claimText, sourceExcerpt) => {
    enableProvider();
    vi.stubEnv('UNIT_EXPLANATION_PROVIDER_CANDIDATES', JSON.stringify([
      { provider: 'gemini', model: 'gemini-3.8-flash' },
      { provider: 'groq', model: 'openai/gpt-oss-120b' },
    ]));
    vi.stubEnv('GROQ_API_KEY', 'groq-development-test-key');
    const reference = publicReference({ aiProcessing: undefined });
    const changedReference = {
      ...reference,
      aiProcessing: {
        ...publicReference().aiProcessing,
        excerpt: sourceExcerpt,
        excerptHash: crypto.createHash('sha256').update(sourceExcerpt).digest('hex'),
      },
    };
    const unit = publishedUnit({ sourceReferences: [changedReference] });
    const invalidClaim = {
      text: claimText,
      supports: [{ sourceId: citedSourceId, version: 'v1', locator: 'Section 2', spanId: `${citedSourceId}:span:${crypto.createHash('sha256').update(sourceExcerpt).digest('hex').slice(0, 16)}:1` }],
    };
    const fetcher = enabledFetch(generationResponse([invalidClaim]));
    vi.stubGlobal('fetch', fetcher);
    const service = new UnitExplanationServiceUnderTest(database(vi.fn(async () => unit)) as never);

    const result = await service.assist(unitId, { intent: 'SUMMARY' }, { userId: 'learner-1', role: 'LEARNER' });

    expect(result).toMatchObject({ status: 'FALLBACK', answer: '', claims: [], fallback: { kind: 'READ_UNIT', unitId } });
    expect(fetcher).toHaveBeenCalledTimes(1);
  });

  it('discards verified claims when Unit lifecycle or approved source hash changes during generation', async () => {
    enableProvider();
    const fetcher = enabledFetch();
    vi.stubGlobal('fetch', fetcher);
    const changed = publishedUnit({ packVersion: { ...publishedUnit().packVersion, updatedAt: new Date(now.getTime() + 1_000) } });
    const findUnit = vi.fn().mockResolvedValueOnce(publishedUnit()).mockResolvedValueOnce(changed);
    const service = new UnitExplanationServiceUnderTest(database(findUnit) as never);

    const result = await service.assist(unitId, { intent: 'EXPLAIN' }, { userId: 'learner-1', role: 'LEARNER' });

    expect(result).toMatchObject({ status: 'FALLBACK', answer: '', claims: [], fallback: { kind: 'READ_UNIT', unitId } });
    expect(findUnit).toHaveBeenCalledTimes(2);
    expect(fetcher).toHaveBeenCalledTimes(2);
  });

  it('limits the owner process to one in-flight provider request', async () => {
    enableProvider();
    let releaseGeneration: ((response: Response) => void) | undefined;
    const fetcher = vi.fn((_url: string, _init: RequestInit) => {
      if (fetcher.mock.calls.length === 1) return new Promise<Response>((resolve) => { releaseGeneration = resolve; });
      return Promise.resolve(verifierResponse());
    });
    vi.stubGlobal('fetch', fetcher);
    const service = new UnitExplanationServiceUnderTest(database() as never);
    const first = service.assist(unitId, { intent: 'SUMMARY' }, { userId: 'learner-1', role: 'LEARNER' });
    await vi.waitFor(() => expect(fetcher).toHaveBeenCalledTimes(1));

    const second = await service.assist(unitId, { intent: 'SUMMARY' }, { userId: 'learner-2', role: 'LEARNER' });
    expect(second).toMatchObject({ status: 'FALLBACK', reason: 'CONCURRENCY_LIMIT', answer: '', claims: [] });
    expect(fetcher).toHaveBeenCalledTimes(1);

    releaseGeneration?.(generationResponse());
    expect((await first).status).toBe('PROPOSED');
    expect(fetcher).toHaveBeenCalledTimes(2);
  });

  it('stops before dispatch when the process-wide provider-attempt budget is exhausted', async () => {
    enableProvider();
    vi.stubEnv('UNIT_EXPLANATION_MAX_PROVIDER_ATTEMPTS_PER_DAY', '1');
    const fetcher = vi.fn();
    vi.stubGlobal('fetch', fetcher);
    const service = new UnitExplanationServiceUnderTest(database() as never);

    const result = await service.assist(unitId, { intent: 'EXPLAIN' }, { userId: 'learner-last', role: 'LEARNER' });

    expect(result).toMatchObject({ status: 'FALLBACK', reason: 'DAILY_PROVIDER_BUDGET', answer: '', claims: [] });
    expect(fetcher).not.toHaveBeenCalled();
  });
});
