import { describe, expect, it, vi, afterEach } from 'vitest';
import { PrismaService } from '../../src/prisma/prisma.service.js';
import { DraftAssistanceError, DraftAssistanceService } from '../../src/draft-assistance/draft-assistance.service.js';
import { sourceIdForReference } from '../../src/draft-assistance/draft-assistance.schema.js';

const source = { title: 'Approved source', uri: 'https://example.com/source', version: 'v1', excerpt: 'An approved source excerpt with enough detail for a bounded proposal.' };
const now = new Date('2026-09-20T10:00:00.000Z');
const applyFields = {
  summary: 'A grounded summary that explains the central claim in clear terms.',
  mentalModel: 'Use a bounded mental model to show how the main idea works.',
  examples: ['A concrete example tied to the approved source.'],
  counterexamples: ['A case where the idea should not be applied.'],
  misconceptions: ['A common misconception to check during review.'],
  tradeoffs: ['The main tradeoff the learner should understand.'],
  verificationCues: ['Ask the learner to verify the claim against the source.'],
};

function input(overrides: Record<string, unknown> = {}) {
  return {
    packVersionId: 'version-1',
    unitId: 'unit-1',
    expectedUpdatedAt: now.toISOString(),
    claim: 'Explain the claim clearly',
    learnerLevel: 'BEGINNER',
    unitOutline: 'A short unit outline',
    sourceBundle: [source],
    ...overrides,
  };
}

function version() {
  return {
    id: 'version-1',
    status: 'DRAFT',
    updatedAt: now,
    pack: { ownerId: 'creator-a' },
    units: [{ id: 'unit-1', title: 'Unit', conceptKey: 'concept', sourceReferences: [{ title: source.title, uri: source.uri, version: source.version }] }],
  };
}

function applyProposalFixture(casCount = 1) {
  const internalReview = {
    authority: 'NEXEDU_EDITORIAL', reviewerId: 'editor-1', reviewedAt: now.toISOString(), contentHash: 'a'.repeat(64),
    note: 'Review for the previous content revision.', relationDecisions: [{ relationIndex: 0, status: 'ACCEPTED', note: 'Reviewed relation.' }],
  };
  const packVersion = { status: 'DRAFT', description: 'draft', internalReview };
  const proposal = {
    id: 'proposal-apply', requestId: 'request-apply', packVersionId: 'version-1', unitId: 'unit-1', ownerId: 'creator-a',
    baseDraftUpdatedAt: now, sourceBundleHash: 'hash', sourceBundle: [], fields: applyFields, citations: [{ sourceId: 'a'.repeat(64) }], status: 'PROPOSED',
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
      updateMany: vi.fn(async ({ data }: any) => {
        operations.push('version-cas');
        if (casCount === 1) Object.assign(packVersion, data);
        return { count: casCount };
      }),
    },
    learningUnit: {
      update: vi.fn(async () => {
        operations.push('unit-write');
        return { id: 'unit-1' };
      }),
    },
    draftAssistanceProposal: {
      update: vi.fn(async ({ data }: any) => {
        operations.push('proposal-update');
        return { ...proposal, ...data };
      }),
    },
  };
  const prisma: any = {
    draftAssistanceProposal: { findUnique: vi.fn(async () => proposal) },
    $transaction: vi.fn(async (callback: (transaction: any) => Promise<unknown>) => callback(tx)),
  };
  return { prisma, tx, proposal, packVersion, operations, internalReview };
}

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

describe('DraftAssistanceService', () => {
  it('keeps the kill switch safe and leaves the database untouched when disabled', async () => {
    vi.stubEnv('DRAFT_ASSISTANCE_ENABLED', 'false');
    const prisma: any = { draftAssistanceProposal: { findUnique: vi.fn(async () => null) } };
    const service = new DraftAssistanceService(prisma as PrismaService);

    await expect(service.createProposal(input(), { userId: 'creator-a', role: 'CREATOR', requestId: 'request-1' })).rejects.toMatchObject<DraftAssistanceError>({ code: 'FEATURE_DISABLED', status: 409 });
    expect(prisma.draftAssistanceProposal.findUnique).not.toHaveBeenCalled();
  });

  it('blocks a source bundle that is not pinned to the draft unit', async () => {
    vi.stubEnv('DRAFT_ASSISTANCE_ENABLED', 'true');
    vi.stubEnv('DRAFT_ASSISTANCE_PROVIDER', 'gemini');
    vi.stubEnv('DRAFT_ASSISTANCE_GEMINI_API_KEY', 'test-key');
    const prisma: any = {
      draftAssistanceProposal: { findUnique: vi.fn(async () => null) },
      goalLearningPackVersion: { findUnique: vi.fn(async () => version()) },
    };
    const service = new DraftAssistanceService(prisma as PrismaService);

    await expect(service.createProposal(input({ sourceBundle: [{ ...source, version: 'unapproved' }] }), { userId: 'creator-a', role: 'CREATOR', requestId: 'request-2' })).rejects.toMatchObject<DraftAssistanceError>({ code: 'SOURCE_NOT_PINNED', status: 400 });
  });

  it('validates a provider response before persisting a normalized proposal', async () => {
    vi.stubEnv('DRAFT_ASSISTANCE_ENABLED', 'true');
    vi.stubEnv('DRAFT_ASSISTANCE_PROVIDER', 'gemini');
    vi.stubEnv('DRAFT_ASSISTANCE_GEMINI_API_KEY', 'test-key');
    const sourceId = sourceIdForReference(source.uri, source.version);
    const created = {
      id: 'proposal-1', requestId: 'request-4', packVersionId: 'version-1', unitId: 'unit-1', ownerId: 'creator-a', baseDraftUpdatedAt: now,
      sourceBundleHash: 'hash', sourceBundle: [{ sourceId }], fields: {
        summary: 'A concise summary grounded in the approved source excerpt.',
        mentalModel: 'Use a bounded mental model that explains the main causal relationship.',
        examples: ['A concrete example from the source.'], counterexamples: ['A case where the rule should not be applied.'],
        misconceptions: ['A common misconception to check during review.'], tradeoffs: ['The main tradeoff a Creator should make explicit.'],
        verificationCues: ['Ask the learner to verify the claim against the source.'],
      }, citations: [{ sourceId }], status: 'PROPOSED', provider: 'gemini', model: 'gemini-test', promptVersion: 'p', schemaVersion: 's', usage: {},
      appliedAt: null, appliedUpdatedAt: null, createdAt: now, updatedAt: now,
    };
    vi.stubGlobal('fetch', vi.fn(async () => ({ ok: true, status: 200, json: async () => ({ candidates: [{ content: { parts: [{ text: JSON.stringify({ fields: created.fields, citations: created.citations }) }] } }], usageMetadata: { totalTokenCount: 12 } }) })));
    const prisma: any = {
      draftAssistanceProposal: { findUnique: vi.fn(async () => null), create: vi.fn(async () => created) },
      goalLearningPackVersion: { findUnique: vi.fn(async () => version()) },
    };
    const service = new DraftAssistanceService(prisma as PrismaService);

    const result = await service.createProposal(input(), { userId: 'creator-a', role: 'CREATOR', requestId: 'request-4' });

    expect(result.id).toBe('proposal-1');
    expect(prisma.draftAssistanceProposal.create).toHaveBeenCalledTimes(1);
    expect(fetch).toHaveBeenCalledTimes(1);
    const [requestUrl, requestInit] = vi.mocked(fetch).mock.calls[0] || [];
    expect(String(requestUrl)).not.toContain('key=');
    expect(new Headers((requestInit as RequestInit | undefined)?.headers).get('x-goog-api-key')).toBe('test-key');
    expect(JSON.parse(String((requestInit as RequestInit | undefined)?.body)).generationConfig.maxOutputTokens).toBe(4000);
  });

  it('classifies provider project or credential access denial without exposing the credential', async () => {
    vi.stubEnv('DRAFT_ASSISTANCE_ENABLED', 'true');
    vi.stubEnv('DRAFT_ASSISTANCE_PROVIDER', 'gemini');
    vi.stubEnv('DRAFT_ASSISTANCE_GEMINI_API_KEY', 'test-key');
    vi.stubGlobal('fetch', vi.fn(async () => ({ ok: false, status: 403, json: async () => ({}) })));
    const prisma: any = {
      draftAssistanceProposal: { findUnique: vi.fn(async () => null) },
      goalLearningPackVersion: { findUnique: vi.fn(async () => version()) },
    };
    const service = new DraftAssistanceService(prisma as PrismaService);

    await expect(service.createProposal(input(), { userId: 'creator-a', role: 'CREATOR', requestId: 'request-5' })).rejects.toMatchObject<DraftAssistanceError>({ code: 'PROVIDER_ACCESS_DENIED', status: 502 });
  });

  it('does not apply a proposal against a stale draft revision', async () => {
    const proposal = {
      id: 'proposal-1', requestId: 'request-1', packVersionId: 'version-1', unitId: 'unit-1', ownerId: 'creator-a',
      baseDraftUpdatedAt: now, sourceBundleHash: 'hash', sourceBundle: [], fields: {}, citations: [], status: 'PROPOSED',
      provider: 'gemini', model: 'model', promptVersion: 'prompt', schemaVersion: 'schema', usage: {}, appliedAt: null, appliedUpdatedAt: null,
      createdAt: now, updatedAt: now, packVersion: { status: 'DRAFT', description: 'draft' },
    };
    const prisma: any = { draftAssistanceProposal: { findUnique: vi.fn(async () => proposal) } };
    const service = new DraftAssistanceService(prisma as PrismaService);

    await expect(service.applyProposal('proposal-1', { expectedUpdatedAt: new Date(now.getTime() + 1000).toISOString() }, { userId: 'creator-a', role: 'CREATOR', requestId: 'request-3' })).rejects.toMatchObject<DraftAssistanceError>({ code: 'STALE_PROPOSAL', status: 409 });
  });

  it('clears the internal review when applying a proposal', async () => {
    const { prisma, packVersion, internalReview } = applyProposalFixture();
    const service = new DraftAssistanceService(prisma as PrismaService);

    await service.applyProposal('proposal-apply', { expectedUpdatedAt: now.toISOString() }, { userId: 'creator-a', role: 'CREATOR', requestId: 'request-apply' });

    expect(packVersion.internalReview).toEqual({});
    expect(packVersion.internalReview).not.toEqual(internalReview);
  });

  it('locks the parent pack before the version CAS and unit write', async () => {
    const { prisma, tx, operations } = applyProposalFixture();
    const service = new DraftAssistanceService(prisma as PrismaService);

    await service.applyProposal('proposal-apply', { expectedUpdatedAt: now.toISOString() }, { userId: 'creator-a', role: 'CREATOR', requestId: 'request-apply' });

    expect(tx.$queryRaw).toHaveBeenCalledTimes(1);
    const [queryParts, versionId] = tx.$queryRaw.mock.calls[0] as [TemplateStringsArray, string];
    expect(queryParts.join('?')).toContain('FROM goal_learning_packs AS pack');
    expect(queryParts.join('?')).toContain('FOR UPDATE OF pack');
    expect(versionId).toBe('version-1');
    expect(operations.indexOf('pack-lock')).toBeLessThan(operations.indexOf('version-cas'));
    expect(operations.indexOf('version-cas')).toBeLessThan(operations.indexOf('unit-write'));
  });

  it('does not write the unit or accept a review when the version CAS is stale', async () => {
    const { prisma, tx, packVersion, internalReview, operations } = applyProposalFixture(0);
    const service = new DraftAssistanceService(prisma as PrismaService);

    await expect(service.applyProposal('proposal-apply', { expectedUpdatedAt: now.toISOString() }, { userId: 'creator-a', role: 'CREATOR', requestId: 'request-apply' })).rejects.toMatchObject<DraftAssistanceError>({ code: 'STALE_PROPOSAL', status: 409 });

    expect(operations).toEqual(['pack-lock', 'version-cas']);
    expect(tx.learningUnit.update).not.toHaveBeenCalled();
    expect(tx.draftAssistanceProposal.update).not.toHaveBeenCalled();
    expect(packVersion.internalReview).toEqual(internalReview);
  });

  it('uses the same source identity contract as the provider citation validator', () => {
    expect(sourceIdForReference(source.uri, source.version)).toHaveLength(64);
  });
});
