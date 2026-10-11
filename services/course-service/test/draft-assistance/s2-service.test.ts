import crypto from 'node:crypto';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { PrismaService } from '../../src/prisma/prisma.service.js';
import { DraftAssistanceError, DraftAssistanceService } from '../../src/draft-assistance/draft-assistance.service.js';
import { sourceBundleHash, sourceBundleMetadata, sourceIdForReference, type DraftAssistanceFields } from '../../src/draft-assistance/draft-assistance.schema.js';
import { buildSourceQuoteSpans } from '../../src/draft-assistance/source-quote-spans.js';

const now = new Date('2026-10-04T10:00:00.000Z');
const ownerId = 'creator-s2';
const metadata = {
  title: 'Reservation handling',
  uri: 'https://example.com/reservation-handling',
  version: 'v4',
  locator: 'section 4.2',
};
const sourceId = sourceIdForReference(metadata.uri, metadata.version, metadata.locator);
const excerpt = 'The platform stores a request reservation before contacting the provider. It reuses identical requests and rejects replays whose input differs. A successful response must cite an approved source and remain a review proposal until its owner decides to apply it.';
const source = { ...metadata, excerpt };
function supportFor(selectedSource: typeof source, includedText: string, overrides: { sourceId?: string; version?: string; locator?: string } = {}) {
  const selectedSourceId = sourceIdForReference(selectedSource.uri, selectedSource.version, selectedSource.locator);
  const excerptHash = crypto.createHash('sha256').update(selectedSource.excerpt).digest('hex');
  const span = buildSourceQuoteSpans([{ ...selectedSource, sourceId: selectedSourceId, excerptHash }])
    .find((candidate) => candidate.text.includes(includedText));
  if (!span) throw new Error(`No quote span contains: ${includedText}`);
  return {
    sourceId: overrides.sourceId ?? span.sourceId,
    version: overrides.version ?? span.version,
    locator: overrides.locator ?? span.locator ?? '',
    spanId: span.spanId,
  };
}
const existingFields: DraftAssistanceFields = {
  summary: 'The current summary describes request reservation behavior.',
  mentalModel: 'A stored reservation keeps duplicate provider work under control.',
  examples: ['The server stores a reservation before contacting the provider.'],
  counterexamples: ['A replay with changed input is rejected instead of reused.'],
  misconceptions: ['A reviewed source does not authorize publishing a draft.'],
  tradeoffs: ['Reservation checks stop duplicate calls but require a database transaction.'],
  verificationCues: ['Check that the reservation exists before contacting a provider.'],
};
const summaryClaim = 'The platform stores a reservation before contacting the provider.';
const generationOutput = {
  claims: [{
    claimId: 'claim-summary-1',
    field: 'summary',
    text: summaryClaim,
    supports: [supportFor(source, 'The platform stores a request reservation before contacting the provider.')],
  }],
  digest: { status: 'NONE', missingTopics: [], conflicts: [] },
};
const supportedVerdicts = { verdicts: [{ claimId: 'claim-summary-1', status: 'SUPPORTED' }] };

function sourceReference(baseline = false, sourceExcerpt = excerpt) {
  return {
    ...metadata,
    reviewedAt: now.toISOString(),
    useBasis: 'ORIGINAL_PLATFORM_CONTENT',
    attribution: 'NexEdu source author',
    aiProcessing: {
      authority: 'NEXEDU_EDITORIAL',
      reviewerId: 'editor-1',
      reviewedAt: now.toISOString(),
      dataClass: 'PUBLIC_REVIEWED_RIGHTS_VERIFIED',
      excerpt: sourceExcerpt,
      excerptHash: crypto.createHash('sha256').update(sourceExcerpt).digest('hex'),
      referenceId: sourceId,
      externalProcessingAllowed: true,
      providers: ['gemini', 'groq'],
      rightsConfirmed: true,
      ownerId,
      grantedBy: ownerId,
      grantedAt: now.toISOString(),
      ...(baseline ? {
        reviewedBaselineFields: [{ field: 'summary', value: existingFields.summary, valueHash: fieldHash('summary', existingFields.summary) }],
      } : {}),
    },
  };
}

function version(baseline = false, sourceExcerpt = excerpt) {
  return {
    id: 'version-s2',
    status: 'DRAFT',
    updatedAt: now,
    pack: { ownerId, key: 'public-pack' },
    units: [{
      id: 'unit-s2',
      title: 'PRIVATE TITLE: local editor state',
      conceptKey: 'reservation',
      ...existingFields,
      sourceReferences: [sourceReference(baseline, sourceExcerpt)],
    }],
  };
}

function input(operation: 'summary' | 'rewrite' = 'summary', selectedSource = source, expectedUpdatedAt = now.toISOString()) {
  return {
    packVersionId: 'version-s2',
    unitId: 'unit-s2',
    expectedUpdatedAt,
    operation,
    claim: 'PRIVATE CLAIM: never send this text to a provider',
    learnerLevel: 'BEGINNER' as const,
    unitOutline: 'PRIVATE OUTLINE: never send this text to a provider',
    sourceBundle: [selectedSource],
    ...(operation === 'rewrite' ? { selectedField: 'summary', editIntent: 'SHORTEN', allowSelectedFieldProcessing: true } : {}),
  };
}

function fieldHash(field: keyof DraftAssistanceFields, value: DraftAssistanceFields[typeof field]) {
  return crypto.createHash('sha256').update(JSON.stringify([field, value])).digest('hex');
}

function providerResponse(text: string): Response {
  return new Response(JSON.stringify({
    steps: [{ type: 'model_output', content: [{ type: 'text', text }] }],
    usage: { total_tokens: 18 },
  }), { status: 200, headers: { 'content-type': 'application/json' } });
}

function groqProviderResponse(text: string): Response {
  return new Response(JSON.stringify({
    choices: [{ message: { content: text, refusal: null } }],
    usage: { total_tokens: 18 },
  }), { status: 200, headers: { 'content-type': 'application/json' } });
}

function createHarness(options: { baseline?: boolean; sourceExcerpt?: string } = {}) {
  const liveVersion = version(options.baseline, options.sourceExcerpt);
  const rows: any[] = [];
  const updateUnit = vi.fn(async ({ data }: any) => {
    Object.assign(liveVersion.units[0], data);
    return { id: 'unit-s2' };
  });
  const proposalModel = {
    findUnique: vi.fn(async ({ where, include }: any) => {
      if (where.requestId) return rows.find((row) => row.requestId === where.requestId) || null;
      const row = rows.find((item) => item.id === where.id);
      return row && include ? { ...row, packVersion: liveVersion } : row || null;
    }),
    findUniqueOrThrow: vi.fn(async ({ where }: any) => rows.find((row) => row.id === where.id)),
    create: vi.fn(async ({ data }: any) => {
      const row = { id: 'proposal-s2', ...data, appliedAt: null, appliedUpdatedAt: null, createdAt: now, updatedAt: now };
      rows.push(row);
      return row;
    }),
    updateMany: vi.fn(async ({ where, data }: any) => {
      const row = rows.find((item) => item.id === where.id);
      if (where.id && (!row || (where.status && row.status !== where.status))) return { count: 0 };
      const matching = where.id ? [row] : rows.filter((item) => item.ownerId === where.ownerId && item.status === where.status);
      for (const item of matching) Object.assign(item, data, { updatedAt: new Date() });
      return { count: matching.length };
    }),
    count: vi.fn(async ({ where }: any) => rows.filter((row) => {
      if (where.ownerId && row.ownerId !== where.ownerId) return false;
      if (where.status && row.status !== where.status) return false;
      if (where.createdAt?.gte && row.createdAt < where.createdAt.gte) return false;
      return true;
    }).length),
  };
  const tx: any = {
    $queryRaw: vi.fn(async () => []),
    goalLearningPackVersion: {
      findUnique: vi.fn(async () => liveVersion),
      updateMany: vi.fn(async () => ({ count: 1 })),
      update: vi.fn(async ({ data }: any) => {
        Object.assign(liveVersion, data);
        return { updatedAt: liveVersion.updatedAt };
      }),
    },
    learningUnit: { update: updateUnit },
    draftAssistanceProposal: proposalModel,
  };
  const prisma: any = {
    ...tx,
    $transaction: vi.fn(async (callback: (transaction: any) => Promise<unknown>) => callback(tx)),
  };
  return { prisma, tx, liveVersion, rows, updateUnit };
}

function providerFetch(generation: unknown = generationOutput, verdicts: unknown = supportedVerdicts) {
  return vi.fn(async (_url: string | URL | Request, init?: RequestInit) => {
    const body = JSON.parse(String(init?.body));
    const prompt = String(body.input ?? body.messages?.[0]?.content);
    const verifierCall = prompt.includes('Check factual entailment');
    const text = JSON.stringify(verifierCall ? verdicts : generation);
    return String(_url).includes('groq') ? groqProviderResponse(text) : providerResponse(text);
  });
}

function enableProvider() {
  vi.stubEnv('DRAFT_ASSISTANCE_ENABLED', 'true');
  vi.stubEnv('DRAFT_ASSISTANCE_PROVIDER', 'gemini');
  vi.stubEnv('DRAFT_ASSISTANCE_FALLBACK_ENABLED', 'false');
  vi.stubEnv('GEMINI_API_KEY', 's2-test-key');
  vi.stubEnv('DRAFT_ASSISTANCE_GEMINI_API_KEY', 's2-test-key');
  vi.stubEnv('GROQ_API_KEY', 's2-test-fallback-key');
}

function enableGroqPrimary() {
  enableProvider();
  vi.stubEnv('DRAFT_ASSISTANCE_PROVIDER', 'groq');
  vi.stubEnv('DRAFT_ASSISTANCE_GROQ_MODEL', 'openai/gpt-oss-120b');
}

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

describe('M5 S2 draft-assistance service v4', () => {
  it('advertises only selected-field rewrite and rejects other operations before reservation or provider calls', async () => {
    enableProvider();
    const harness = createHarness();
    const fetcher = providerFetch();
    vi.stubGlobal('fetch', fetcher);
    const service = new DraftAssistanceService(harness.prisma as PrismaService);

    expect(service.getConfig()).toMatchObject({
      enabled: true,
      supportedOperations: ['rewrite'],
      operationDisposition: {
        rewrite: 'ON', draft: 'SAFE_OFF', summary: 'REJECT', source_digest: 'REJECT',
      },
    });
    await expect(service.createProposal(input('summary'), { userId: ownerId, role: 'CREATOR', requestId: 's2-summary-safeoff' }))
      .rejects.toMatchObject({ status: 409, code: 'S2_OPERATION_UNAVAILABLE' });
    expect(harness.prisma.$transaction).not.toHaveBeenCalled();
    expect(fetcher).not.toHaveBeenCalled();
  });

  it('creates a selected-field rewrite proposal with claim-level pinned evidence and a separate verifier call', async () => {
    enableProvider();
    const harness = createHarness({ baseline: true });
    const fetcher = providerFetch();
    vi.stubGlobal('fetch', fetcher);
    const service = new DraftAssistanceService(harness.prisma as PrismaService);

    const proposal = await service.createProposal(input('rewrite'), { userId: ownerId, role: 'CREATOR', requestId: 's2-rewrite' });

    expect(proposal.status).toBe('PROPOSED');
    expect(proposal.fields).toMatchObject({
      summary: summaryClaim,
      mentalModel: existingFields.mentalModel,
      examples: existingFields.examples,
      counterexamples: existingFields.counterexamples,
      misconceptions: existingFields.misconceptions,
      tradeoffs: existingFields.tradeoffs,
      verificationCues: existingFields.verificationCues,
    });
    expect(proposal.citations).toEqual([{
      sourceId,
      version: metadata.version,
      locator: metadata.locator,
      quote: 'The platform stores a request reservation before contacting the provider.',
      field: 'summary',
      claimId: 'claim-summary-1',
      claim: summaryClaim,
    }]);
    expect(fetcher).toHaveBeenCalledTimes(2);
    const sentBodies = fetcher.mock.calls.map(([, init]) => JSON.parse(String(init?.body)));
    expect(sentBodies[0].response_format).toMatchObject({ type: 'text', mime_type: 'application/json' });
    expect(sentBodies[0].input).toContain('The platform stores a request reservation before contacting the provider.');
    expect(sentBodies[0].input).toContain('spanId');
    expect(sentBodies[0].input).not.toContain('PRIVATE CLAIM');
    expect(sentBodies[0].input).not.toContain('PRIVATE OUTLINE');
    expect(sentBodies[1].input).toContain('Check factual entailment');
    expect(harness.rows[0].usage).toMatchObject({
      operation: 'rewrite',
      s2: { claimCount: 1, verifier: 'same_provider_model_all_supported' },
      attemptCount: 2,
    });

    const applied = await service.applyProposal(proposal.id, { expectedUpdatedAt: proposal.baseDraftUpdatedAt.toISOString() }, { userId: ownerId, role: 'CREATOR' });
    expect(applied.status).toBe('APPLIED');
    expect(harness.updateUnit).toHaveBeenCalledTimes(1);
    expect(harness.updateUnit.mock.calls[0]?.[0].data.summary).toBe(summaryClaim);
    const replay = await service.applyProposal(proposal.id, { expectedUpdatedAt: proposal.baseDraftUpdatedAt.toISOString() }, { userId: ownerId, role: 'CREATOR' });
    expect(replay.status).toBe('APPLIED');
    expect(harness.updateUnit).toHaveBeenCalledTimes(1);
  });

  it('does not apply a selected rewrite after losing the exact draft revision CAS', async () => {
    enableProvider();
    const harness = createHarness({ baseline: true });
    vi.stubGlobal('fetch', providerFetch());
    const service = new DraftAssistanceService(harness.prisma as PrismaService);
    const proposal = await service.createProposal(input('rewrite'), { userId: ownerId, role: 'CREATOR', requestId: 's2-stale-apply' });
    harness.tx.goalLearningPackVersion.updateMany.mockResolvedValueOnce({ count: 0 });
    await expect(service.applyProposal(proposal.id, { expectedUpdatedAt: proposal.baseDraftUpdatedAt.toISOString() }, { userId: ownerId, role: 'CREATOR' }))
      .rejects.toMatchObject({ status: 409, code: 'STALE_PROPOSAL' });
    expect(harness.tx.goalLearningPackVersion.updateMany).toHaveBeenCalledWith(expect.objectContaining({ where: { id: proposal.packVersionId, status: 'DRAFT', updatedAt: proposal.baseDraftUpdatedAt } }));
    expect(harness.updateUnit).not.toHaveBeenCalled();
    expect(harness.rows[0].status).toBe('PROPOSED');
  });

  it('rejects apply edits to unselected fields and preserves them when applying the selected rewrite', async () => {
    enableProvider();
    const harness = createHarness({ baseline: true });
    vi.stubGlobal('fetch', providerFetch());
    const service = new DraftAssistanceService(harness.prisma as PrismaService);
    const proposal = await service.createProposal(input('rewrite'), { userId: ownerId, role: 'CREATOR', requestId: 's2-unselected-apply' });
    const tamperedFields = { ...proposal.fields, mentalModel: 'A changed unselected field that must not be applied.' };

    await expect(service.applyProposal(proposal.id, {
      expectedUpdatedAt: proposal.baseDraftUpdatedAt.toISOString(),
      fields: tamperedFields,
    }, { userId: ownerId, role: 'CREATOR' })).rejects.toMatchObject({ code: 'S2_UNSELECTED_FIELD_CHANGED' });
    expect(harness.updateUnit).not.toHaveBeenCalled();

    const applied = await service.applyProposal(proposal.id, { expectedUpdatedAt: proposal.baseDraftUpdatedAt.toISOString() }, { userId: ownerId, role: 'CREATOR' });
    expect(applied.status).toBe('APPLIED');
    expect(harness.updateUnit.mock.calls[0]?.[0].data).toEqual({ summary: summaryClaim });
    expect(harness.liveVersion.units[0]).toMatchObject({
      summary: summaryClaim,
      mentalModel: existingFields.mentalModel,
      examples: existingFields.examples,
      counterexamples: existingFields.counterexamples,
      misconceptions: existingFields.misconceptions,
      tradeoffs: existingFields.tradeoffs,
      verificationCues: existingFields.verificationCues,
    });
  });

  it('blocks rewrite of an unclassified private draft field before reserving or calling a provider', async () => {
    enableProvider();
    const harness = createHarness();
    const fetcher = providerFetch();
    vi.stubGlobal('fetch', fetcher);
    const service = new DraftAssistanceService(harness.prisma as PrismaService);

    await expect(service.createProposal(input('rewrite'), { userId: ownerId, role: 'CREATOR', requestId: 's2-private-rewrite' }))
      .rejects.toMatchObject<DraftAssistanceError>({ status: 403, code: 'S2_REWRITE_SOURCE_NOT_AUTHORIZED' });

    expect(fetcher).not.toHaveBeenCalled();
    expect(harness.prisma.draftAssistanceProposal.create).not.toHaveBeenCalled();
  });

  it('allows rewrite only when the exact current field matches the reviewed hashed baseline', async () => {
    enableProvider();
    const harness = createHarness({ baseline: true });
    const rewriteOutput = {
      claims: [{
        ...generationOutput.claims[0],
        text: 'The platform stores reservations before contacting the provider.',
      }],
      digest: { status: 'NONE', missingTopics: [], conflicts: [] },
    };
    const fetcher = providerFetch(rewriteOutput);
    vi.stubGlobal('fetch', fetcher);
    const service = new DraftAssistanceService(harness.prisma as PrismaService);

    const proposal = await service.createProposal(input('rewrite'), { userId: ownerId, role: 'CREATOR', requestId: 's2-baseline-rewrite' });

    expect(proposal.fields).toMatchObject({
      summary: 'The platform stores reservations before contacting the provider.',
      mentalModel: existingFields.mentalModel,
      examples: existingFields.examples,
    });
    expect(JSON.parse(String(fetcher.mock.calls[0]?.[1]?.body)).input).toContain(existingFields.summary);
    expect(fetcher).toHaveBeenCalledTimes(2);
  });

  it('captures only Admin-reviewed public field baselines, then permits explicit owner-consented rewrite', async () => {
    enableProvider();
    const harness = createHarness();
    const fetcher = providerFetch({
      claims: [{
        ...generationOutput.claims[0],
        text: 'The platform stores reservations before contacting the provider.',
      }],
      digest: { status: 'NONE', missingTopics: [], conflicts: [] },
    });
    vi.stubGlobal('fetch', fetcher);
    const service = new DraftAssistanceService(harness.prisma as PrismaService);

    const reviewed = await service.reviewSource({
      expectedUpdatedAt: now.toISOString(),
      referenceId: sourceId,
      excerpt,
      dataClass: 'PUBLIC_REVIEWED_RIGHTS_VERIFIED',
      rightsConfirmed: true,
      externalProcessingAllowed: true,
      providers: ['gemini'],
      reviewedFields: [{ field: 'summary', valueHash: fieldHash('summary', existingFields.summary) }],
    }, { userId: 'editor-1', role: 'ADMIN' }, 'version-s2', 'unit-s2');
    expect(reviewed).toMatchObject({ reviewedFields: ['summary'], ownerGrantRequired: true });

    const grant = await service.grantSource({
      expectedUpdatedAt: harness.liveVersion.updatedAt.toISOString(),
      referenceId: sourceId,
      expectedExcerptHash: crypto.createHash('sha256').update(excerpt).digest('hex'),
      allow: true,
    }, { userId: ownerId, role: 'CREATOR' }, 'version-s2', 'unit-s2');
    expect(grant).toMatchObject({ allowed: true });

    const aiProcessing = (harness.liveVersion.units[0].sourceReferences[0] as any).aiProcessing;
    expect(aiProcessing.reviewedBaselineFields).toEqual([{
      field: 'summary',
      value: existingFields.summary,
      valueHash: fieldHash('summary', existingFields.summary),
    }]);
    expect(aiProcessing.reviewedBaselineFields[0]).not.toHaveProperty('mentalModel');

    const proposal = await service.createProposal(input('rewrite', source, harness.liveVersion.updatedAt.toISOString()), {
      userId: ownerId,
      role: 'CREATOR',
      requestId: 's2-public-reviewed-rewrite',
    });

    expect(proposal.status).toBe('PROPOSED');
    expect(proposal.fields.summary).toBe('The platform stores reservations before contacting the provider.');
    expect(JSON.parse(String(fetcher.mock.calls[0]?.[1]?.body)).input).toContain(existingFields.summary);
    expect(JSON.parse(String(fetcher.mock.calls[0]?.[1]?.body)).input).not.toContain(existingFields.mentalModel);
  });

  it('reviews an excerpt without requiring unrelated incomplete draft fields to be valid', async () => {
    enableProvider();
    const harness = createHarness();
    harness.liveVersion.units[0].mentalModel = '';
    const service = new DraftAssistanceService(harness.prisma as PrismaService);

    const reviewed = await service.reviewSource({
      expectedUpdatedAt: now.toISOString(),
      referenceId: sourceId,
      excerpt,
      dataClass: 'PUBLIC_REVIEWED_RIGHTS_VERIFIED',
      rightsConfirmed: true,
      externalProcessingAllowed: true,
      providers: ['gemini'],
    }, { userId: 'editor-1', role: 'ADMIN' }, 'version-s2', 'unit-s2');

    expect(reviewed).toMatchObject({ reviewed: true, reviewedFields: [], ownerGrantRequired: true });
  });

  it('requires an explicit selected-field processing consent on rewrite', async () => {
    enableProvider();
    const harness = createHarness({ baseline: true });
    const fetcher = providerFetch();
    vi.stubGlobal('fetch', fetcher);
    const service = new DraftAssistanceService(harness.prisma as PrismaService);

    await expect(service.createProposal({ ...input('rewrite'), allowSelectedFieldProcessing: false }, {
      userId: ownerId,
      role: 'CREATOR',
      requestId: 's2-rewrite-no-consent',
    })).rejects.toMatchObject<DraftAssistanceError>({ status: 400, code: 'INVALID_REQUEST' });

    expect(fetcher).not.toHaveBeenCalled();
    expect(harness.prisma.draftAssistanceProposal.create).not.toHaveBeenCalled();
  });

  it('does not let a synthetic development source authorize a reviewed-field rewrite', async () => {
    enableProvider();
    const harness = createHarness({ baseline: true });
    harness.liveVersion.pack.key = 'M5_AI_ACCEPTANCE';
    (harness.liveVersion.units[0].sourceReferences[0] as any).aiProcessing.dataClass = 'SYNTHETIC';
    const fetcher = providerFetch();
    vi.stubGlobal('fetch', fetcher);
    const service = new DraftAssistanceService(harness.prisma as PrismaService);

    await expect(service.createProposal(input('rewrite'), { userId: ownerId, role: 'CREATOR', requestId: 's2-synthetic-rewrite' }))
      .rejects.toMatchObject<DraftAssistanceError>({ status: 403, code: 'S2_REWRITE_SOURCE_NOT_AUTHORIZED' });

    expect(fetcher).not.toHaveBeenCalled();
    expect(harness.prisma.draftAssistanceProposal.create).not.toHaveBeenCalled();
  });

  it('rejects source digest before any provider call or persistence', async () => {
    enableProvider();
    const conflictExcerpt = 'The platform accepts a replay with changed input. The platform rejects a replay with changed input.';
    const harness = createHarness({ sourceExcerpt: conflictExcerpt });
    const conflict = {
      claims: [],
      digest: {
        status: 'SOURCE_CONFLICT',
        missingTopics: [],
        conflicts: [{
          topic: 'replay behavior',
          supports: [
            supportFor({ ...source, excerpt: conflictExcerpt }, 'The platform accepts a replay with changed input.'),
            supportFor({ ...source, excerpt: conflictExcerpt }, 'The platform rejects a replay with changed input.'),
          ],
        }],
      },
    };
    const fetcher = providerFetch(conflict);
    vi.stubGlobal('fetch', fetcher);
    const service = new DraftAssistanceService(harness.prisma as PrismaService);

    await expect(service.createProposal({ ...input(), operation: 'source_digest' }, { userId: ownerId, role: 'CREATOR', requestId: 's2-conflict' }))
      .rejects.toMatchObject<DraftAssistanceError>({ status: 409, code: 'S2_OPERATION_UNAVAILABLE', details: { disposition: 'REJECT' } });
    expect(fetcher).not.toHaveBeenCalled();
    expect(harness.rows).toHaveLength(0);
  });

  it('uses configured Groq as primary for generation and the same-provider verifier', async () => {
    enableGroqPrimary();
    const harness = createHarness({ baseline: true });
    const grant = (harness.liveVersion.units[0].sourceReferences[0] as any).aiProcessing;
    grant.providers = ['groq'];
    const fetcher = providerFetch();
    vi.stubGlobal('fetch', fetcher);
    const service = new DraftAssistanceService(harness.prisma as PrismaService);

    expect(service.getConfig()).toMatchObject({ provider: 'groq', model: 'openai/gpt-oss-120b' });
    const proposal = await service.createProposal(input('rewrite'), { userId: ownerId, role: 'CREATOR', requestId: 's2-groq-primary' });

    expect(proposal.provider).toBe('groq');
    expect(proposal.model).toBe('openai/gpt-oss-120b');
    expect(fetcher).toHaveBeenCalledTimes(2);
    expect(fetcher.mock.calls.every(([url]) => String(url) === 'https://api.groq.com/openai/v1/chat/completions')).toBe(true);
  });

  it('keeps seven-field draft generation safe-off before provider calls or persistence', async () => {
    enableProvider();
    vi.stubEnv('NODE_ENV', 'development');
    vi.stubEnv('M5_REJECTED_OUTPUT_DIAGNOSTICS_ENABLED', 'true');
    const harness = createHarness();
    const fetcher = providerFetch(generationOutput, { verdicts: [{ claimId: 'claim-summary-1', status: 'UNSUPPORTED' }] });
    vi.stubGlobal('fetch', fetcher);
    const service = new DraftAssistanceService(harness.prisma as PrismaService);
    let failure: unknown;

    try {
      await service.createProposal({ ...input(), operation: 'draft' }, { userId: ownerId, role: 'CREATOR', requestId: 's2-draft-safeoff' });
    } catch (error) {
      failure = error;
    }

    expect(failure).toMatchObject<DraftAssistanceError>({
      status: 409,
      code: 'S2_OPERATION_UNAVAILABLE',
      details: { disposition: 'SAFE_OFF', operation: 'draft' },
    });
    expect(fetcher).not.toHaveBeenCalled();
    expect(harness.rows).toHaveLength(0);
  });

  it('returns and persists bounded diagnostics for rejected public-reviewed output only after explicit development opt-in', async () => {
    enableProvider();
    vi.stubEnv('NODE_ENV', 'development');
    vi.stubEnv('M5_REJECTED_OUTPUT_DIAGNOSTICS_ENABLED', 'true');
    const harness = createHarness({ baseline: true });
    const rejectedOutput = {
      claims: [{
        claimId: 'claim-diagnostic',
        field: 'summary',
        text: 'Microsoft uses s2-test-fallback-key before contacting Gemini.',
        supports: [supportFor(source, 'The platform stores a request reservation before contacting the provider.')],
      }],
      digest: { status: 'NONE', missingTopics: [], conflicts: [] },
    };
    vi.stubGlobal('fetch', providerFetch(rejectedOutput));
    const service = new DraftAssistanceService(harness.prisma as PrismaService);
    let failure: unknown;

    try {
      await service.createProposal(input('rewrite'), { userId: ownerId, role: 'CREATOR', requestId: 's2-diagnostic-public' });
    } catch (error) {
      failure = error;
    }

    expect(failure).toBeInstanceOf(DraftAssistanceError);
    expect(failure).toMatchObject({
      code: 'S2_UNSUPPORTED_ENTITY',
      details: {
        developmentDiagnostic: {
          kind: 'DEVELOPMENT_REJECTED_OUTPUT',
          stage: 'CLAIM_SUPPORT',
          reason: 'S2_UNSUPPORTED_ENTITY',
        },
      },
    });
    const diagnostic = (failure as DraftAssistanceError).details?.developmentDiagnostic as { output: string };
    expect(diagnostic.output).toContain('Microsoft uses');
    expect(diagnostic.output).not.toContain('s2-test-fallback-key');
    expect(diagnostic.output).not.toContain('PRIVATE CLAIM');
    expect(harness.rows[0].usage).toMatchObject({
      failureCode: 'S2_UNSUPPORTED_ENTITY',
      developmentDiagnostic: {
        stage: 'CLAIM_SUPPORT',
        reason: 'S2_UNSUPPORTED_ENTITY',
      },
    });
    expect(JSON.stringify(harness.rows[0].usage)).not.toContain('s2-test-fallback-key');
  });

  it('returns rejected rewrite diagnostics only for the exact reviewed selected field with explicit consent', async () => {
    enableProvider();
    vi.stubEnv('NODE_ENV', 'development');
    vi.stubEnv('M5_REJECTED_OUTPUT_DIAGNOSTICS_ENABLED', 'true');
    const harness = createHarness({ baseline: true });
    const rejectedOutput = {
      claims: [{
        claimId: 'claim-rewrite-diagnostic',
        field: 'summary',
        text: 'Microsoft stores a request reservation before contact.',
        supports: [supportFor(source, 'The platform stores a request reservation before contacting the provider.')],
      }],
      digest: { status: 'NONE', missingTopics: [], conflicts: [] },
    };
    vi.stubGlobal('fetch', providerFetch(rejectedOutput));
    const service = new DraftAssistanceService(harness.prisma as PrismaService);
    let failure: unknown;

    try {
      await service.createProposal(input('rewrite'), { userId: ownerId, role: 'CREATOR', requestId: 's2-diagnostic-rewrite' });
    } catch (error) {
      failure = error;
    }

    expect(failure).toMatchObject({
      code: 'S2_UNSUPPORTED_ENTITY',
      details: { developmentDiagnostic: { stage: 'CLAIM_SUPPORT', reason: 'S2_UNSUPPORTED_ENTITY' } },
    });
    expect(harness.rows[0].usage).toMatchObject({
      failureCode: 'S2_UNSUPPORTED_ENTITY',
      dataClass: 'PUBLIC_REVIEWED_RIGHTS_VERIFIED',
      developmentDiagnostic: { stage: 'CLAIM_SUPPORT', reason: 'S2_UNSUPPORTED_ENTITY' },
    });
    expect(harness.rows[0].fields).toEqual({});
  });
});
