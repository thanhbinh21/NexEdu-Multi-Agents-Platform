import crypto from 'node:crypto';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { PrismaService } from '../../src/infrastructure/database/prisma.service.js';

const aiClient = vi.hoisted(() => ({ getCapabilityProfile: vi.fn(), getCapabilityRequest: vi.fn() }));
vi.mock('../../src/infrastructure/clients/ai-client.js', () => ({ aiProviderClient: aiClient }));

import { DraftAssistanceError, DraftAssistanceService } from '../../src/modules/creator-assistance/draft-assistance/draft-assistance.service.js';
import { sourceBundleHash, sourceIdForReference, type DraftAssistanceFields } from '../../src/modules/creator-assistance/draft-assistance/draft-assistance.schema.js';

const now = new Date('2026-10-04T10:00:00.000Z');
const ownerId = 'creator-s2';
const metadata = { title: 'Reservation handling', uri: 'https://example.com/reservation-handling', version: 'v4', locator: 'section 4.2' };
const sourceId = sourceIdForReference(metadata.uri, metadata.version, metadata.locator);
const excerpt = 'The platform stores a request reservation before contacting the provider. It reuses identical requests and rejects replays whose input differs.';
const existingFields: DraftAssistanceFields = {
  summary: 'The current summary describes request reservation behavior.',
  mentalModel: 'A stored reservation keeps duplicate provider work under control.',
  examples: ['The server stores a reservation before contacting the provider.'],
  counterexamples: ['A replay with changed input is rejected instead of reused.'],
  misconceptions: ['A reviewed source does not authorize publishing a draft.'],
  tradeoffs: ['Reservation checks stop duplicate calls but require a database transaction.'],
  verificationCues: ['Check that the reservation exists before contacting a provider.'],
};

function fieldHash(field: keyof DraftAssistanceFields, value: DraftAssistanceFields[typeof field]) {
  return crypto.createHash('sha256').update(JSON.stringify([field, value])).digest('hex');
}

function sourceReference(baseline = false) {
  return {
    ...metadata,
    reviewedAt: now.toISOString(), useBasis: 'ORIGINAL_PLATFORM_CONTENT', attribution: 'NexEdu source author',
    aiProcessing: {
      authority: 'NEXEDU_EDITORIAL', reviewerId: 'editor-1', reviewedAt: now.toISOString(),
      dataClass: 'PUBLIC_REVIEWED_RIGHTS_VERIFIED', excerpt,
      excerptHash: crypto.createHash('sha256').update(excerpt).digest('hex'), referenceId: sourceId,
      externalProcessingAllowed: true, providers: ['gemini'], rightsConfirmed: true, ownerId,
      grantedBy: ownerId, grantedAt: now.toISOString(),
      ...(baseline ? { reviewedBaselineFields: [{ field: 'summary', value: existingFields.summary, valueHash: fieldHash('summary', existingFields.summary) }] } : {}),
    },
  };
}

function version(baseline = true) {
  return {
    id: 'version-s2', status: 'DRAFT', updatedAt: now,
    pack: { ownerId, key: 'public-pack' },
    units: [{ id: 'unit-s2', title: 'Draft title', conceptKey: 'reservation', ...existingFields, sourceReferences: [sourceReference(baseline)] }],
  };
}

function input(expectedUpdatedAt = now.toISOString()) {
  return {
    packVersionId: 'version-s2', unitId: 'unit-s2', expectedUpdatedAt, operation: 'rewrite',
    claim: 'Explain the reviewed reservation behavior.', learnerLevel: 'BEGINNER', unitOutline: 'A request reservation is stored before provider dispatch.',
    selectedField: 'summary', editIntent: 'SHORTEN', allowSelectedFieldProcessing: true,
    sourceBundle: [{ ...metadata, excerpt }],
  };
}

function createHarness(options: { baseline?: boolean; owner?: string } = {}) {
  const liveVersion = version(options.baseline ?? true);
  if (options.owner) liveVersion.pack.ownerId = options.owner;
  const rows: any[] = [];
  const proposalModel = {
    findUnique: vi.fn(async ({ where }: any) => rows.find((row) => row.requestId === where.requestId || row.id === where.id) ?? null),
    create: vi.fn(async ({ data }: any) => { const row = { id: 'proposal-s2', ...data }; rows.push(row); return row; }),
    updateMany: vi.fn(async () => ({ count: 0 })),
    count: vi.fn(async () => 0),
  };
  const tx: any = {
    $queryRaw: vi.fn(async () => []),
    goalLearningPackVersion: { findUnique: vi.fn(async () => liveVersion) },
    learningUnit: { update: vi.fn(async ({ data }: any) => { Object.assign(liveVersion.units[0], data); return liveVersion.units[0]; }) },
    draftAssistanceProposal: proposalModel,
  };
  tx.goalLearningPackVersion.update = vi.fn(async ({ data }: any) => { Object.assign(liveVersion, data); return { updatedAt: liveVersion.updatedAt }; });
  tx.goalLearningPackVersion.updateMany = vi.fn(async () => ({ count: 0 }));
  const prisma: any = { ...tx, $transaction: vi.fn(async (callback: (transaction: any) => Promise<unknown>) => callback(tx)) };
  return { prisma, tx, rows, liveVersion };
}

const disabledProfile = {
  capability: 'draft-assistance', configured: false, enabled: false, provider: 'disabled', model: null,
  routeVersion: null, profileVersion: 'draft-assistance-off-v1', termsVersion: null,
  disclosure: 'Draft assistance is disabled.', maxOutputTokens: 0,
};

beforeEach(() => {
  vi.clearAllMocks();
  aiClient.getCapabilityProfile.mockResolvedValue(disabledProfile);
  aiClient.getCapabilityRequest.mockResolvedValue(undefined);
  vi.stubEnv('NODE_ENV', 'development');
  vi.stubEnv('DRAFT_ASSISTANCE_ENABLED', 'true');
});
afterEach(() => { vi.restoreAllMocks(); vi.unstubAllEnvs(); vi.unstubAllGlobals(); });

describe('Course draft assistance central provider boundary', () => {
  it('advertises the legacy rewrite profile as disabled even with stale local provider switches', () => {
    vi.stubEnv('DRAFT_ASSISTANCE_PROVIDER', 'gemini');
    vi.stubEnv('DRAFT_ASSISTANCE_GEMINI_MODEL', 'caller-model');
    const service = new DraftAssistanceService({} as PrismaService);

    expect(service.getConfig()).toMatchObject({
      enabled: false, provider: 'disabled', model: 'disabled',
      operationDisposition: { rewrite: 'SAFE_OFF', draft: 'SAFE_OFF' },
    });
  });

  it('validates owner source grants before consulting the disabled central profile', async () => {
    const harness = createHarness({ baseline: false });
    const service = new DraftAssistanceService(harness.prisma as PrismaService);

    await expect(service.createProposal(input(), { userId: ownerId, role: 'CREATOR', requestId: 's2-no-baseline' }))
      .rejects.toMatchObject({ code: 'S2_REWRITE_SOURCE_NOT_AUTHORIZED', status: 403 });
    expect(aiClient.getCapabilityProfile).not.toHaveBeenCalled();
    expect(harness.tx.draftAssistanceProposal.create).not.toHaveBeenCalled();
  });

  it('checks actual pack ownership before the profile or any provider call', async () => {
    const harness = createHarness({ owner: 'different-owner' });
    const service = new DraftAssistanceService(harness.prisma as PrismaService);

    await expect(service.createProposal(input(), { userId: ownerId, role: 'CREATOR', requestId: 's2-owner-check' }))
      .rejects.toMatchObject({ code: 'DRAFT_OWNER_MISMATCH', status: 403 });
    expect(aiClient.getCapabilityProfile).not.toHaveBeenCalled();
    expect(harness.tx.draftAssistanceProposal.create).not.toHaveBeenCalled();
  });

  it('keeps the Admin review and explicit owner grant separate from generation', async () => {
    const harness = createHarness();
    const service = new DraftAssistanceService(harness.prisma as PrismaService);
    const reviewed = await service.reviewSource({
      expectedUpdatedAt: now.toISOString(), referenceId: sourceId, excerpt,
      dataClass: 'PUBLIC_REVIEWED_RIGHTS_VERIFIED', rightsConfirmed: true,
      externalProcessingAllowed: true, providers: ['gemini'],
      reviewedFields: [{ field: 'summary', valueHash: fieldHash('summary', existingFields.summary) }],
    }, { userId: 'editor-1', role: 'ADMIN' }, 'version-s2', 'unit-s2');
    const granted = await service.grantSource({
      expectedUpdatedAt: reviewed.updatedAt.toISOString(), referenceId: sourceId,
      expectedExcerptHash: crypto.createHash('sha256').update(excerpt).digest('hex'), allow: true,
    }, { userId: ownerId, role: 'CREATOR' }, 'version-s2', 'unit-s2');

    expect(reviewed).toMatchObject({ reviewed: true, reviewedFields: ['summary'], ownerGrantRequired: true });
    expect(granted).toMatchObject({ allowed: true });
    expect((harness.liveVersion.units[0].sourceReferences[0] as any).aiProcessing.reviewedBaselineFields).toEqual([{
      field: 'summary', value: existingFields.summary, valueHash: fieldHash('summary', existingFields.summary),
    }]);
    expect((harness.liveVersion.units[0].sourceReferences[0] as any).aiProcessing.grantedBy).toBe(ownerId);

    await expect(service.createProposal(input(harness.liveVersion.updatedAt.toISOString()), {
      userId: ownerId, role: 'CREATOR', requestId: 's2-central-disabled-after-grant',
    })).rejects.toMatchObject({ code: 'POLICY_DENIED', status: 409 });
    expect(aiClient.getCapabilityProfile).toHaveBeenCalledWith('draft-assistance');
    expect(harness.tx.draftAssistanceProposal.create).not.toHaveBeenCalled();
  });

  it('keeps selected-field proposal CAS rejection before any Unit write', async () => {
    const harness = createHarness();
    const bundle = [{ ...metadata, excerpt }];
    harness.rows.push({
      id: 'proposal-s2', requestId: 'request-s2', packVersionId: 'version-s2', unitId: 'unit-s2', ownerId,
      baseDraftUpdatedAt: now, sourceBundleHash: sourceBundleHash(bundle),
      sourceBundle: [{ sourceId }], fields: existingFields,
      citations: [{ claimId: 'summary-claim', claim: 'Reservation behavior', field: 'summary', sourceId,
        version: metadata.version, locator: metadata.locator, quote: 'The platform stores a request reservation before contacting the provider.' }],
      status: 'PROPOSED', provider: 'gemini', model: 'gemini-3.5-flash-lite', promptVersion: 'prompt-v1', schemaVersion: 'schema-v1',
      usage: { operation: 'rewrite', selectedField: 'summary' }, packVersion: { status: 'DRAFT' },
      appliedAt: null, appliedUpdatedAt: null, createdAt: now, updatedAt: now,
    });
    const service = new DraftAssistanceService(harness.prisma as PrismaService);

    await expect(service.applyProposal('proposal-s2', { expectedUpdatedAt: now.toISOString() }, { userId: ownerId, role: 'CREATOR' }))
      .rejects.toMatchObject({ code: 'STALE_PROPOSAL', status: 409 });
    expect(harness.tx.goalLearningPackVersion.updateMany).toHaveBeenCalledWith(expect.objectContaining({
      where: { id: 'version-s2', status: 'DRAFT', updatedAt: now },
    }));
    expect(harness.tx.draftAssistanceProposal.updateMany).not.toHaveBeenCalled();
    expect(harness.tx.learningUnit.update).not.toHaveBeenCalled();
  });

  it('fails closed on the disabled central profile without reserving a proposal or sending source data', async () => {
    const harness = createHarness();
    const service = new DraftAssistanceService(harness.prisma as PrismaService);
    const fetcher = vi.fn();
    vi.stubGlobal('fetch', fetcher);

    await expect(service.createProposal(input(), { userId: ownerId, role: 'CREATOR', requestId: 's2-disabled-profile' }))
      .rejects.toMatchObject({ code: 'POLICY_DENIED', status: 409 });
    expect(aiClient.getCapabilityProfile).toHaveBeenCalledWith('draft-assistance');
    expect(aiClient.getCapabilityRequest).not.toHaveBeenCalled();
    expect(harness.tx.draftAssistanceProposal.create).not.toHaveBeenCalled();
    expect(harness.tx.draftAssistanceProposal.updateMany).not.toHaveBeenCalled();
    expect(fetcher).not.toHaveBeenCalled();
  });

  it('returns a safe manual fallback when the profile service cannot be reached', async () => {
    const harness = createHarness();
    aiClient.getCapabilityProfile.mockRejectedValueOnce(new Error('secret provider diagnostics'));
    const service = new DraftAssistanceService(harness.prisma as PrismaService);

    await expect(service.createProposal(input(), { userId: ownerId, role: 'CREATOR', requestId: 's2-profile-unavailable' }))
      .rejects.toMatchObject({ code: 'AI_SERVICE_UNAVAILABLE', status: 503, message: 'Không thể kết nối dịch vụ hỗ trợ nội dung. Bạn vẫn có thể soạn thủ công.' });
    expect(harness.tx.draftAssistanceProposal.create).not.toHaveBeenCalled();
  });

  it('requires a stable request id before touching owner or source state', async () => {
    const prisma = { $transaction: vi.fn() };
    const service = new DraftAssistanceService(prisma as unknown as PrismaService);

    await expect(service.createProposal(input(), { userId: ownerId, role: 'CREATOR', requestId: '' }))
      .rejects.toMatchObject({ code: 'IDEMPOTENCY_KEY_REQUIRED', status: 400 });
    expect(prisma.$transaction).not.toHaveBeenCalled();
  });
});
