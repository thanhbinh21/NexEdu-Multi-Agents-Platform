import crypto from 'node:crypto';
import { describe, expect, it, vi, afterEach } from 'vitest';
import { PrismaService } from '../../src/prisma/prisma.service.js';
import { DraftAssistanceError, DraftAssistanceService } from '../../src/draft-assistance/draft-assistance.service.js';
import { sourceBundleHash, sourceBundleMetadata, sourceIdForReference } from '../../src/draft-assistance/draft-assistance.schema.js';

const now = new Date('2026-09-20T10:00:00.000Z');
const ownerId = 'creator-a';
const excerpt = [
  'The platform stores the request reservation before it contacts the provider.',
  'The client sends only the reviewed excerpt for processing.',
  'A private claim and unit outline stay inside the platform.',
  'A successful response must cite the approved source.',
  'Every generated field must be an exact quotation from reviewed material.',
].join(' ');
const referenceMetadata = {
  title: 'Approved source',
  uri: 'https://example.com/source',
  version: 'v1',
  locator: 'section 2.1',
};
const referenceId = sourceIdForReference(referenceMetadata.uri, referenceMetadata.version, referenceMetadata.locator);
const trustedReference = {
  ...referenceMetadata,
  reviewedAt: now.toISOString(),
  useBasis: 'ORIGINAL_PLATFORM_CONTENT',
  attribution: 'NexEdu source author',
  aiProcessing: {
    authority: 'NEXEDU_EDITORIAL',
    reviewerId: 'editor-1',
    reviewedAt: now.toISOString(),
    dataClass: 'PUBLIC_REVIEWED_RIGHTS_VERIFIED',
    excerpt,
    excerptHash: crypto.createHash('sha256').update(excerpt).digest('hex'),
    referenceId,
    externalProcessingAllowed: true,
    providers: ['gemini', 'groq'],
    rightsConfirmed: true,
    ownerId,
    grantedBy: ownerId,
    grantedAt: now.toISOString(),
  },
};
const source = { ...referenceMetadata, excerpt };
const sourceId = referenceId;
const fields = {
  summary: 'The platform stores the request reservation before it contacts the provider.',
  mentalModel: 'The client sends only the reviewed excerpt for processing.',
  examples: ['A successful response must cite the approved source.'],
  counterexamples: ['Every generated field must be an exact quotation from reviewed material.'],
  misconceptions: ['A private claim and unit outline stay inside the platform.'],
  tradeoffs: ['The platform stores the request reservation before it contacts the provider.'],
  verificationCues: ['A successful response must cite the approved source.'],
};
const fieldEvidence: Record<keyof typeof fields, string> = {
  summary: 'The platform stores the request reservation before it contacts the provider.',
  mentalModel: 'The client sends only the reviewed excerpt for processing.',
  examples: 'A successful response must cite the approved source.',
  counterexamples: 'Every generated field must be an exact quotation from reviewed material.',
  misconceptions: 'A private claim and unit outline stay inside the platform.',
  tradeoffs: 'The platform stores the request reservation before it contacts the provider.',
  verificationCues: 'A successful response must cite the approved source.',
};

function input(overrides: Record<string, unknown> = {}) {
  return {
    packVersionId: 'version-1',
    unitId: 'unit-1',
    expectedUpdatedAt: now.toISOString(),
    claim: 'PRIVATE CLAIM: explain the claim clearly',
    learnerLevel: 'BEGINNER',
    unitOutline: 'PRIVATE OUTLINE: a short unit outline',
    sourceBundle: [source],
    ...overrides,
  };
}

function version() {
  return {
    id: 'version-1',
    status: 'DRAFT',
    updatedAt: now,
    pack: { ownerId, key: 'public-pack' },
    units: [{
      id: 'unit-1',
      title: 'PRIVATE TITLE: internal lesson heading',
      conceptKey: 'private-concept',
      sourceReferences: [structuredClone(trustedReference)],
    }],
  };
}

function outputForFields(responseFields: unknown = fields): unknown {
  if (!responseFields || typeof responseFields !== 'object' || Array.isArray(responseFields)) return responseFields;
  const claims = Object.entries(responseFields).flatMap(([field, value]) => {
    const values = Array.isArray(value) ? value : [value];
    return values.map((text, index) => ({
      claimId: `claim-${field}-${index}`,
      field,
      text,
      supports: [{
        sourceId,
        version: referenceMetadata.version,
        locator: referenceMetadata.locator,
        quote: fieldEvidence[field as keyof typeof fieldEvidence],
      }],
    }));
  });
  return { claims, digest: { status: 'NONE', missingTopics: [], conflicts: [] } };
}

const generationOutput = outputForFields();

function supportedVerdicts(output: unknown, unsupportedClaimId?: string) {
  const claims = output && typeof output === 'object' && 'claims' in output && Array.isArray(output.claims) ? output.claims : [];
  return {
    verdicts: claims.flatMap((claim: any) => typeof claim?.claimId === 'string' ? [{
      claimId: claim.claimId,
      status: claim.claimId === unsupportedClaimId ? 'UNSUPPORTED' : 'SUPPORTED',
    }] : []),
  };
}

function providerResponse(output: unknown = generationOutput) {
  return new Response(JSON.stringify({
    status: 'completed',
    steps: [{ type: 'model_output', content: [{ type: 'text', text: JSON.stringify(output) }] }],
    usage: { input_tokens: 12, output_tokens: 8, total_tokens: 20 },
  }), { status: 200, headers: { 'content-type': 'application/json' } });
}

function createProviderFetch(generation: unknown = generationOutput, verification: unknown = supportedVerdicts(generation)) {
  return vi.fn(async (_url: string | URL | Request, init?: RequestInit) => {
    const body = JSON.parse(String(init?.body));
    const verificationCall = String(body.input).includes('Check factual entailment');
    return providerResponse(verificationCall ? verification : generation);
  });
}

function enableProvider(fallback = false) {
  vi.stubEnv('DRAFT_ASSISTANCE_ENABLED', 'true');
  vi.stubEnv('DRAFT_ASSISTANCE_PROVIDER', 'gemini');
  vi.stubEnv('GEMINI_API_KEY', 'unit-test-key');
  vi.stubEnv('DRAFT_ASSISTANCE_GEMINI_API_KEY', 'unit-test-key');
  vi.stubEnv('DRAFT_ASSISTANCE_FALLBACK_ENABLED', String(fallback));
  vi.stubEnv('GROQ_API_KEY', fallback ? 'unit-test-fallback-key' : '');
}

function createHarness(options: { forceProposalCasMiss?: boolean } = {}) {
  const liveVersion = version();
  const rows: any[] = [];
  const unitUpdate = vi.fn(async () => ({ id: 'unit-1' }));
  const findUnique = vi.fn(async ({ where }: any) => {
    if (where.requestId) return rows.find((row) => row.requestId === where.requestId) || null;
    return rows.find((row) => row.id === where.id) || null;
  });
  const updateProposalMany = vi.fn(async ({ where, data }: any) => {
    const row = rows.find((item) => item.id === where.id);
    if (where.id && (!row || (where.status && row.status !== where.status) || (where.ownerId && row.ownerId !== where.ownerId))) return { count: 0 };
    if (where.id && options.forceProposalCasMiss && where.status === 'PROPOSED') {
      row.status = 'REJECTED';
      return { count: 0 };
    }
    const matching = where.id ? [row] : rows.filter((item) => {
      if (where.ownerId && item.ownerId !== where.ownerId) return false;
      if (where.status && item.status !== where.status) return false;
      if (where.createdAt?.lt && item.createdAt >= where.createdAt.lt) return false;
      return true;
    });
    for (const item of matching) Object.assign(item, data, { updatedAt: new Date() });
    return { count: matching.length };
  });
  const proposalModel = {
    findUnique,
    findUniqueOrThrow: vi.fn(async ({ where }: any) => {
      const row = rows.find((item) => item.id === where.id);
      if (!row) throw new Error('Proposal not found');
      return row;
    }),
    create: vi.fn(async ({ data }: any) => {
      const row = {
        id: `proposal-${rows.length + 1}`,
        ...data,
        appliedAt: null,
        appliedUpdatedAt: null,
        createdAt: now,
        updatedAt: now,
      };
      rows.push(row);
      return row;
    }),
    updateMany: updateProposalMany,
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
    },
    learningUnit: { update: unitUpdate },
    draftAssistanceProposal: proposalModel,
  };
  const prisma: any = {
    ...tx,
    $transaction: vi.fn(async (callback: (transaction: any) => Promise<unknown>) => callback(tx)),
  };
  return { prisma, tx, liveVersion, rows, unitUpdate };
}

function applyProposalFixture(versionCasCount = 1, proposalCasCount = 1) {
  const internalReview = {
    authority: 'NEXEDU_EDITORIAL', reviewerId: 'editor-1', reviewedAt: now.toISOString(), contentHash: 'a'.repeat(64),
    note: 'Review for the previous content revision.', relationDecisions: [{ relationIndex: 0, status: 'ACCEPTED', note: 'Reviewed relation.' }],
  };
  const packVersion = { status: 'DRAFT', description: 'draft', internalReview };
  const unitVersion = version();
  const bundle = [{ ...source }];
  const proposal = {
    id: 'proposal-apply', requestId: 'request-apply', packVersionId: 'version-1', unitId: 'unit-1', ownerId,
    baseDraftUpdatedAt: now, sourceBundleHash: sourceBundleHash(bundle), sourceBundle: sourceBundleMetadata(bundle), fields, citations: [{ sourceId }], status: 'PROPOSED',
    provider: 'gemini', model: 'model', promptVersion: 'prompt', schemaVersion: 'schema', usage: {}, appliedAt: null, appliedUpdatedAt: null,
    createdAt: now, updatedAt: now, packVersion,
  };
  const operations: string[] = [];
  const tx: any = {
    $queryRaw: vi.fn(async () => {
      operations.push('pack-lock');
      return [{ id: 'pack-1' }];
    }),
    goalLearningPackVersion: {
      findUnique: vi.fn(async () => unitVersion),
      updateMany: vi.fn(async ({ where, data }: any) => {
        operations.push('version-cas');
        expect(where).toMatchObject({ status: 'DRAFT', updatedAt: now });
        if (versionCasCount === 1) Object.assign(packVersion, data);
        return { count: versionCasCount };
      }),
    },
    learningUnit: {
      update: vi.fn(async () => {
        operations.push('unit-write');
        return { id: 'unit-1' };
      }),
    },
    draftAssistanceProposal: {
      findUnique: vi.fn(async () => proposal),
      updateMany: vi.fn(async ({ where, data }: any) => {
        operations.push('proposal-cas');
        if (proposalCasCount === 1 && proposal.status === where.status) Object.assign(proposal, data);
        return { count: proposalCasCount };
      }),
      findUniqueOrThrow: vi.fn(async () => proposal),
    },
  };
  const prisma: any = {
    draftAssistanceProposal: {
      findUnique: vi.fn(async () => proposal),
    },
    $transaction: vi.fn(async (callback: (transaction: any) => Promise<unknown>) => callback(tx)),
  };
  return { prisma, tx, proposal, packVersion, unitVersion, operations, internalReview };
}

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

describe('DraftAssistanceService', () => {
  it('retains every provider attempt when a retried response fails grounding', async () => {
    enableProvider();
    const harness = createHarness();
    const failedGeneration = outputForFields({ ...fields, summary: 'An unsupported sentence describes a private cache before contacting the provider.' });
    const failedClaimId = 'claim-summary-0';
    const responseFetcher = createProviderFetch(failedGeneration, supportedVerdicts(failedGeneration, failedClaimId));
    const providerCall = vi.fn()
      .mockResolvedValueOnce(new Response('{}', { status: 503, headers: { 'retry-after': '0' } }))
      .mockImplementation(responseFetcher);
    vi.stubGlobal('fetch', providerCall);
    const service = new DraftAssistanceService(harness.prisma as PrismaService);
    await expect(service.createProposal(input(), { userId: ownerId, role: 'INSTRUCTOR', requestId: 'grounding-ledger' }))
      .rejects.toMatchObject({ code: 'GROUNDING_FAIL' });
    expect(harness.rows[0].status).toBe('FAILED');
    expect(harness.rows[0].usage).toMatchObject({
      failureCode: 'GROUNDING_FAIL', attemptCount: 3,
      attempts: [{ provider: 'gemini', status: 503 }, { provider: 'gemini', status: 200 }, { provider: 'gemini', status: 200 }],
    });
    expect(providerCall).toHaveBeenCalledTimes(3);
  });
  it('keeps the kill switch safe and leaves the database untouched when disabled', async () => {
    vi.stubEnv('DRAFT_ASSISTANCE_ENABLED', 'false');
    const prisma: any = { draftAssistanceProposal: { findUnique: vi.fn(async () => null) } };
    const service = new DraftAssistanceService(prisma as PrismaService);

    await expect(service.createProposal(input(), { userId: ownerId, role: 'CREATOR', requestId: 'request-1' })).rejects.toMatchObject<DraftAssistanceError>({ code: 'FEATURE_DISABLED', status: 409 });
    expect(prisma.draftAssistanceProposal.findUnique).not.toHaveBeenCalled();
  });

  it('blocks a source bundle that is not pinned to the draft unit', async () => {
    enableProvider();
    const prisma: any = {
      $transaction: vi.fn(async (callback: (transaction: any) => Promise<unknown>) => callback({
        $queryRaw: vi.fn(async () => []),
        goalLearningPackVersion: { findUnique: vi.fn(async () => ({ ...version(), units: [{ ...version().units[0], sourceReferences: [] }] })) },
        draftAssistanceProposal: { findUnique: vi.fn(async () => null) },
      })),
    };
    const service = new DraftAssistanceService(prisma as PrismaService);
    vi.stubGlobal('fetch', vi.fn());

    await expect(service.createProposal(input({ sourceBundle: [{ ...source, version: 'unapproved' }] }), { userId: ownerId, role: 'CREATOR', requestId: 'request-2' })).rejects.toMatchObject<DraftAssistanceError>({ code: 'SOURCE_NOT_PINNED', status: 403 });
    expect(fetch).not.toHaveBeenCalled();
  });

  it('persists a reservation before provider generation and sends only the reviewed excerpt', async () => {
    enableProvider();
    const harness = createHarness();
    const statusesAtProviderCalls: Array<string | undefined> = [];
    const responseFetcher = createProviderFetch();
    const providerFetch = vi.fn(async (_url: string | URL | Request, init?: RequestInit) => {
      statusesAtProviderCalls.push(harness.rows[0]?.status);
      return responseFetcher(_url, init);
    });
    vi.stubGlobal('fetch', providerFetch);
    const service = new DraftAssistanceService(harness.prisma as PrismaService);

    const result = await service.createProposal(input(), { userId: ownerId, role: 'CREATOR', requestId: 'request-4' });

    expect(result.id).toBe('proposal-1');
    expect(statusesAtProviderCalls).toEqual(['GENERATING', 'GENERATING']);
    expect(harness.rows[0].status).toBe('PROPOSED');
    expect(harness.prisma.draftAssistanceProposal.create).toHaveBeenCalledTimes(1);
    expect(providerFetch).toHaveBeenCalledTimes(2);
    const [requestUrl, requestInit] = providerFetch.mock.calls[0] || [];
    expect(String(requestUrl)).not.toContain('key=');
    expect(new Headers(requestInit?.headers).get('x-goog-api-key')).toBe('unit-test-key');
    const postBody = JSON.parse(String(requestInit?.body));
    expect(postBody.generation_config.max_output_tokens).toBe(2000);
    expect(postBody.response_format).toEqual({ type: 'text', mime_type: 'application/json' });
    const prompt = postBody.input as string;
    expect(prompt).toContain(excerpt);
    expect(prompt).toContain('Output JSON schema:');
    expect(JSON.stringify(postBody)).not.toContain('PRIVATE CLAIM');
    expect(JSON.stringify(postBody)).not.toContain('PRIVATE TITLE');
    expect(JSON.stringify(postBody)).not.toContain('PRIVATE OUTLINE');

    const [verifierUrl, verifierInit] = providerFetch.mock.calls[1] || [];
    expect(verifierUrl).toBe(requestUrl);
    expect(new Headers(verifierInit?.headers).get('x-goog-api-key')).toBe('unit-test-key');
    const verifierBody = JSON.parse(String(verifierInit?.body));
    expect(verifierBody.model).toBe(postBody.model);
    expect(verifierBody.input).toContain('Check factual entailment');
    expect(verifierBody.response_format).toEqual(postBody.response_format);
    expect(JSON.stringify([postBody, verifierBody])).not.toContain('unit-test-key');
    expect(JSON.stringify(verifierBody)).not.toContain('PRIVATE CLAIM');
    expect(JSON.stringify(verifierBody)).not.toContain('PRIVATE TITLE');
    expect(JSON.stringify(verifierBody)).not.toContain('PRIVATE OUTLINE');
  });

  it('rejects a changed fingerprint for a reused request ID without another provider call', async () => {
    enableProvider();
    const harness = createHarness();
    const providerFetch = createProviderFetch();
    vi.stubGlobal('fetch', providerFetch);
    const service = new DraftAssistanceService(harness.prisma as PrismaService);

    await service.createProposal(input(), { userId: ownerId, role: 'CREATOR', requestId: 'stable-request-id' });
    await expect(service.createProposal(input({ claim: 'PRIVATE CLAIM: changed content with same identifier' }), { userId: ownerId, role: 'CREATOR', requestId: 'stable-request-id' }))
      .rejects.toMatchObject<DraftAssistanceError>({ code: 'REQUEST_REPLAY_MISMATCH', status: 409 });

    expect(providerFetch).toHaveBeenCalledTimes(2);
    expect(harness.prisma.draftAssistanceProposal.create).toHaveBeenCalledTimes(1);
  });

  it.each([
    { name: 'schema', generation: { claims: [], digest: { status: 'NONE', missingTopics: [], conflicts: [] } }, expectedCode: 'S2_OUTPUT_INVALID', expectedCalls: 1 },
    { name: 'grounding', generation: outputForFields({ ...fields, summary: 'An unsupported claim describes a private cache before each provider request.' }), expectedCode: 'GROUNDING_FAIL', expectedCalls: 2 },
  ])('marks a $name failure FAILED without trying a fallback provider', async ({ generation, expectedCode, expectedCalls }) => {
    enableProvider(true);
    const harness = createHarness();
    const failedClaimId = 'claim-summary-0';
    const providerFetch = createProviderFetch(generation, supportedVerdicts(generation, expectedCode === 'GROUNDING_FAIL' ? failedClaimId : undefined));
    vi.stubGlobal('fetch', providerFetch);
    const service = new DraftAssistanceService(harness.prisma as PrismaService);

    await expect(service.createProposal(input(), { userId: ownerId, role: 'CREATOR', requestId: `request-${expectedCode}` }))
      .rejects.toMatchObject<DraftAssistanceError>({ code: expectedCode, status: 422 });

    expect(providerFetch).toHaveBeenCalledTimes(expectedCalls);
    expect(harness.rows).toHaveLength(1);
    expect(harness.rows[0].status).toBe('FAILED');
    expect(harness.rows[0].usage.failureCode).toBe(expectedCode);
  });

  it('rejects a source grant change before storing the generated proposal', async () => {
    enableProvider();
    const harness = createHarness();
    const responseFetcher = createProviderFetch();
    const providerFetch = vi.fn(async (_url: string | URL | Request, init?: RequestInit) => {
      const grant = harness.liveVersion.units[0].sourceReferences[0].aiProcessing;
      const body = JSON.parse(String(init?.body));
      if (!String(body.input).includes('Check factual entailment')) {
        grant.grantedBy = null;
        grant.grantedAt = null;
      }
      return responseFetcher(_url, init);
    });
    vi.stubGlobal('fetch', providerFetch);
    const service = new DraftAssistanceService(harness.prisma as PrismaService);

    await expect(service.createProposal(input(), { userId: ownerId, role: 'CREATOR', requestId: 'request-grant-change' }))
      .rejects.toMatchObject<DraftAssistanceError>({ code: 'SOURCE_POLICY_CHANGED', status: 409 });

    expect(providerFetch).toHaveBeenCalledTimes(2);
    expect(harness.rows[0].status).toBe('FAILED');
    expect(harness.rows[0].usage.failureCode).toBe('SOURCE_POLICY_CHANGED');
  });

  it('does not apply a proposal against a stale draft revision', async () => {
    const proposal = {
      id: 'proposal-1', requestId: 'request-1', packVersionId: 'version-1', unitId: 'unit-1', ownerId,
      baseDraftUpdatedAt: now, sourceBundleHash: sourceBundleHash([source]), sourceBundle: sourceBundleMetadata([source]), fields, citations: [{ sourceId }], status: 'PROPOSED',
      provider: 'gemini', model: 'model', promptVersion: 'prompt', schemaVersion: 'schema', usage: {}, appliedAt: null, appliedUpdatedAt: null,
      createdAt: now, updatedAt: now, packVersion: { status: 'DRAFT', description: 'draft' },
    };
    const prisma: any = { draftAssistanceProposal: { findUnique: vi.fn(async () => proposal) } };
    const service = new DraftAssistanceService(prisma as PrismaService);

    await expect(service.applyProposal('proposal-1', { expectedUpdatedAt: new Date(now.getTime() + 1000).toISOString() }, { userId: ownerId, role: 'CREATOR', requestId: 'request-3' })).rejects.toMatchObject<DraftAssistanceError>({ code: 'STALE_PROPOSAL', status: 409 });
  });

  it('clears the internal review when applying a proposal', async () => {
    const { prisma, packVersion, internalReview } = applyProposalFixture();
    const service = new DraftAssistanceService(prisma as PrismaService);

    await service.applyProposal('proposal-apply', { expectedUpdatedAt: now.toISOString() }, { userId: ownerId, role: 'CREATOR', requestId: 'request-apply' });

    expect(packVersion.internalReview).toEqual({});
    expect(packVersion.internalReview).not.toEqual(internalReview);
  });

  it('locks the parent pack before the version CAS and unit write', async () => {
    const { prisma, tx, operations } = applyProposalFixture();
    const service = new DraftAssistanceService(prisma as PrismaService);

    await service.applyProposal('proposal-apply', { expectedUpdatedAt: now.toISOString() }, { userId: ownerId, role: 'CREATOR', requestId: 'request-apply' });

    expect(tx.$queryRaw).toHaveBeenCalledTimes(1);
    const [queryParts, versionId] = tx.$queryRaw.mock.calls[0] as [TemplateStringsArray, string];
    expect(queryParts.join('?')).toContain('FROM goal_learning_packs AS pack');
    expect(queryParts.join('?')).toContain('FOR UPDATE OF pack');
    expect(versionId).toBe('version-1');
    expect(operations.indexOf('pack-lock')).toBeLessThan(operations.indexOf('version-cas'));
    expect(operations.indexOf('version-cas')).toBeLessThan(operations.indexOf('proposal-cas'));
    expect(operations.indexOf('proposal-cas')).toBeLessThan(operations.indexOf('unit-write'));
  });

  it('does not write the unit when the draft version CAS is stale', async () => {
    const { prisma, tx, packVersion, internalReview, operations } = applyProposalFixture(0);
    const service = new DraftAssistanceService(prisma as PrismaService);

    await expect(service.applyProposal('proposal-apply', { expectedUpdatedAt: now.toISOString() }, { userId: ownerId, role: 'CREATOR', requestId: 'request-apply' })).rejects.toMatchObject<DraftAssistanceError>({ code: 'STALE_PROPOSAL', status: 409 });

    expect(operations).toEqual(['pack-lock', 'version-cas']);
    expect(tx.learningUnit.update).not.toHaveBeenCalled();
    expect(tx.draftAssistanceProposal.updateMany).not.toHaveBeenCalled();
    expect(packVersion.internalReview).toEqual(internalReview);
  });

  it('uses conditional proposal status updates to prevent apply and reject races', async () => {
    const applyRace = applyProposalFixture(1, 0);
    const applyService = new DraftAssistanceService(applyRace.prisma as PrismaService);
    await expect(applyService.applyProposal('proposal-apply', { expectedUpdatedAt: now.toISOString() }, { userId: ownerId, role: 'CREATOR' }))
      .rejects.toMatchObject<DraftAssistanceError>({ code: 'PROPOSAL_NOT_APPLICABLE', status: 409 });
    expect(applyRace.tx.draftAssistanceProposal.updateMany.mock.calls[0]?.[0].where).toMatchObject({ id: 'proposal-apply', status: 'PROPOSED' });
    expect(applyRace.tx.learningUnit.update).not.toHaveBeenCalled();

    const rejectRace = applyProposalFixture();
    rejectRace.tx.draftAssistanceProposal.updateMany.mockResolvedValueOnce({ count: 0 } as any);
    const rejectService = new DraftAssistanceService(rejectRace.prisma as PrismaService);
    await expect(rejectService.rejectProposal('proposal-apply', { userId: ownerId, role: 'CREATOR' }))
      .rejects.toMatchObject<DraftAssistanceError>({ code: 'PROPOSAL_NOT_REJECTABLE', status: 409 });
    expect(rejectRace.tx.draftAssistanceProposal.updateMany.mock.calls[0]?.[0].where).toMatchObject({ id: 'proposal-apply', ownerId, status: 'PROPOSED' });
    expect(rejectRace.tx.draftAssistanceProposal.findUniqueOrThrow).not.toHaveBeenCalled();
  });

  it('uses the same source identity contract as the provider citation validator', () => {
    expect(sourceIdForReference(source.uri, source.version, source.locator)).toHaveLength(64);
  });
});
