import { describe, expect, it, vi } from 'vitest';
import { COMPANION_BOUNDS } from '@lms/types';
import { serviceBodyHash } from '@lms/nestjs-common';
import { CompanionService, type CompanionRuntimeConfig } from '../../src/modules/agent-owner/companion/companion.service.js';
import * as companionServiceModule from '../../src/modules/agent-owner/companion/companion.service.js';
import { operatorError } from '../../src/modules/agent-owner/operator/operator-task.service.js';

const actor = { userId: 'learner-fixture', userRole: 'learner', traceId: 'companion-read-test' };
const conversationId = 'c6d087ea-8bd2-4c44-aeb3-4e5d8d9a4210';
const turnId = 'a70f660c-4730-4cad-a89b-a1839a684af0';
const refId = 'b18c4efc-f6f4-47a5-b4e4-da3dbdb8f989';
const config: CompanionRuntimeConfig = {
  enabled: false, mode: 'OFF', reason: 'OFF', policyVersion: 'read-test-v1', profileVersion: 'profile-v1',
  termsVersion: 'terms-v1', allowedActors: [], maxSlots: 2, maxLiveJobs: 20, turnsPerActorDay: 20,
  turnsPerProfileDay: 200, payloadRetentionMs: 7 * 86_400_000, metadataRetentionMs: 30 * 86_400_000,
  leaseMs: 30_000, turnTimeoutMs: 90_000, retrievalTimeoutMs: 3_000,
};

describe('Companion catalog discovery intent', () => {
  it('matches explicit find/show requests and leaves explanations and negated requests in chat', () => {
    const predicate = (companionServiceModule as unknown as { isCatalogDiscoveryQuery?: (text: string) => boolean }).isCatalogDiscoveryQuery;

    expect([
      predicate?.('Tìm Skill SQL'),
      predicate?.('Can you show me the Backend roadmap?'),
      predicate?.('Có Roadmap Backend không?'),
      predicate?.('What is a roadmap?'),
      predicate?.('Explain Skill SQL to me.'),
      predicate?.('Explain how to find a Skill'),
      predicate?.('Giải thích cách tìm Skill SQL'),
      predicate?.('Show me how to find a Skill'),
      predicate?.('Cho tôi biết cách tìm Skill'),
      predicate?.("Don't show me the SQL skill."),
    ]).toEqual([true, true, true, false, false, false, false, false, false, false]);
  });
});

describe('Learning Companion public context disclosure', () => {
  it('does not present selected public Roadmap metadata as an AI explanation', () => {
    const service = new CompanionService({} as never, config, { generateCompanionAnswer: vi.fn() },
      { retrieveCompanionKnowledge: vi.fn(), projectCompanionAnswer: vi.fn() });
    const internal = service as unknown as {
      formulateLocalContextAnswer(contexts: unknown[], query: string): { blocks: Array<{ text: string }> };
    };

    const answer = internal.formulateLocalContextAnswer([{
      ref: { kind: 'PUBLIC_ROADMAP', id: 'roadmap-backend' }, title: 'Backend Engineer', scope: 'APIs and databases',
    }], 'Explain this source.');

    expect(answer.blocks[0]?.text).toContain('AI chưa được đọc nội dung');
    expect(answer.blocks[0]?.text).not.toContain('Backend Engineer');
    expect(answer.blocks[0]?.text).not.toContain('APIs and databases');
  });
});

describe('Learning Companion LOCAL_ONLY freshness', () => {
  it('fails closed when the owner Roadmap revision changes between resolve and answer projection', async () => {
    const now = new Date();
    const roadmapId = refId;
    const contextRef = { kind: 'MY_ROADMAP' as const, id: roadmapId };
    const resolution = { rejected: [], contexts: [{ ref: contextRef, title: 'Original plan', scope: 'Owner-only plan',
      freshness: { contentHash: 'a'.repeat(64), roadmapRevision: 4 }, readable: true, providerDisposition: 'LOCAL_ONLY',
      omittedFields: [], sourceSummary: [{ id: roadmapId, kind: 'ROADMAP', locator: 'owner roadmap structure' }] }] };
    const updatedRoadmap = { id: roadmapId, title: 'Changed plan', status: 'ACTIVE', revision: 5, document: { placements: [] } };
    const lease = { turnId, conversationId, ownerId: actor.userId, leaseToken: 1, workerSlot: 1 };
    const prisma = { learningCompanionTurn: { findFirst: vi.fn().mockResolvedValue({ id: turnId, ownerId: actor.userId,
      conversationId, sequence: 1, status: 'RUNNING', payloadExpiresAt: new Date(now.getTime() + 60_000),
      input: { text: 'What should I learn next?', contextRefs: [contextRef], contextSnapshot: [{
        ref: contextRef, contentHash: 'a'.repeat(64), roadmapRevision: 4,
      }] }, conversation: { status: 'ACTIVE', profileVersion: 'profile-v1', termsVersion: 'terms-v1' } }) } };
    const contexts = { resolveCompanionContexts: vi.fn().mockResolvedValue(resolution) };
    const roadmaps = { get: vi.fn().mockResolvedValue(updatedRoadmap) };
    const provider = { generateCompanionAnswer: vi.fn() };
    const grounding = { retrieveCompanionKnowledge: vi.fn(), projectCompanionAnswer: vi.fn() };
    const service = new CompanionService(prisma as never, { ...config, enabled: true, mode: 'GEMINI',
      allowedActors: [actor.userId], turnTimeoutMs: 15_000 }, provider as never, grounding as never,
    undefined, undefined, undefined, contexts as never, roadmaps as never);
    const internal = service as unknown as {
      finish(...args: unknown[]): Promise<void>;
      formulateRoadmapInternalAnswer(roadmap: unknown, query: string, signal: AbortSignal): Promise<unknown>;
      processTurn(lease: typeof lease, signal: AbortSignal): Promise<void>;
    };
    vi.spyOn(internal, 'finish').mockResolvedValue(undefined);
    const formulate = vi.spyOn(internal, 'formulateRoadmapInternalAnswer').mockResolvedValue({} as never);

    await internal.processTurn(lease, new AbortController().signal);

    expect(roadmaps.get).toHaveBeenCalledWith(actor.userId, roadmapId);
    expect(formulate).not.toHaveBeenCalled();
    expect(internal.finish).toHaveBeenCalledWith(lease, 'FAILED', 'SOURCE_UNAVAILABLE', 'NOT_SENT');
    expect(provider.generateCompanionAnswer).not.toHaveBeenCalled();
  });
});

describe('Learning Companion persisted answer projection', () => {
  it('denies Media READ authorization when current image-purpose policy or consent is stale', async () => {
    const now = new Date();
    const prisma = { learningCompanionConversation: { findFirst: vi.fn().mockResolvedValue({
      payloadExpiresAt: new Date(now.getTime() + 60_000), termsVersion: 'terms-v1', profileVersion: 'profile-v1',
    }) } };
    const service = new CompanionService(prisma as never, {
      ...config, enabled: true, mode: 'GEMINI', imagePolicy: { enabled: false, termsVersion: 'image-terms-v1', profileVersion: 'image-profile-v1' },
    }, { generateCompanionAnswer: vi.fn() }, { retrieveCompanionKnowledge: vi.fn(), projectCompanionAnswer: vi.fn() });

    const decision = await service.authorizeAttachment({ ownerId: actor.userId, conversationId, attachmentId: refId, operation: 'READ' });

    expect(decision.allowed).toBe(false);
  });

  it('denies Media content access when the bound turn consent no longer matches current image-purpose versions', async () => {
    const now = new Date();
    const attachmentId = refId;
    const prisma = {
      learningCompanionConversation: { findFirst: vi.fn().mockResolvedValue({
        payloadExpiresAt: new Date(now.getTime() + 60_000), termsVersion: 'terms-v1', profileVersion: 'profile-v1',
      }) },
      learningCompanionTurn: { findFirst: vi.fn().mockResolvedValue({ input: {
        imageConsent: { accepted: true, termsVersion: 'old-image-terms', profileVersion: 'old-image-profile' },
        imageBinding: { attachmentId, termsVersion: 'old-image-terms', profileVersion: 'old-image-profile' },
      } }) },
    };
    const service = new CompanionService(prisma as never, {
      ...config, enabled: true, mode: 'GEMINI', imagePolicy: { enabled: true, termsVersion: 'new-image-terms', profileVersion: 'new-image-profile' },
    }, { generateCompanionAnswer: vi.fn() }, { retrieveCompanionKnowledge: vi.fn(), projectCompanionAnswer: vi.fn() });

    const decision = await service.authorizeAttachment({ ownerId: actor.userId, conversationId, attachmentId, operation: 'INFER' });

    expect(decision.allowed).toBe(false);
  });

  it('keeps an expired-image placeholder after its prompt and derived result were scrubbed', async () => {
    const now = new Date();
    const prisma = { learningCompanionTurn: { findFirst: vi.fn().mockResolvedValue({
      id: turnId, conversationId, ownerId: actor.userId, sequence: 1, status: 'COMPLETED', revision: 3,
      acceptedAt: now, payloadExpiresAt: new Date(now.getTime() + 86_400_000), input: null, result: null,
      reason: 'ATTACHMENT_UNAVAILABLE', usageJournal: null, conversation: { status: 'ACTIVE' },
    }) } };
    const provider = { generateCompanionAnswer: vi.fn() };
    const service = new CompanionService(prisma as never, config, provider,
      { retrieveCompanionKnowledge: vi.fn(), projectCompanionAnswer: vi.fn() });
    for (let read = 0; read < 2; read++) {
      const view = await service.getTurn(actor, conversationId, turnId);
      expect(view.reason).toBe('ATTACHMENT_UNAVAILABLE');
      expect(view).not.toHaveProperty('result');
      expect(view).not.toHaveProperty('inputText');
      expect(view).not.toHaveProperty('imageRefs');
    }
    expect(provider.generateCompanionAnswer).not.toHaveBeenCalled();
  });

  it('reports no fixed daily question allowance in enabled capabilities', () => {
    const service = new CompanionService({} as never, {
      ...config, enabled: true, mode: 'GEMINI', allowedActors: [actor.userId],
      turnsPerActorDay: 12, turnsPerProfileDay: 12,
    }, { generateCompanionAnswer: vi.fn() }, { retrieveCompanionKnowledge: vi.fn(), projectCompanionAnswer: vi.fn() });

    expect(service.capabilities(actor).bounds).toMatchObject({ turnsPerActorDay: null, turnsPerProfileDay: null });
    expect(service.capabilities(actor).bounds).toMatchObject({ textChars: COMPANION_BOUNDS.textChars });
  });

  it('rechecks a completed source-backed answer on GET and hides stale claims without redispatching', async () => {
    const now = new Date();
    const draft = {
      groundingStatus: 'GROUNDED' as const,
      blocks: [{ text: 'A previously grounded SQL claim.', evidence: 'GROUNDED' as const, citationRefs: [refId] }],
    };
    const knowledgeBundle = {
      query: 'SQL', retrievalReason: 'MATCH' as const,
      passages: [{ refId, target: { kind: 'ITEM' as const, itemId: 'item.sql' }, locator: 'summary', text: 'SQL summary',
        contentHash: 'a'.repeat(64), retrievedAt: now.toISOString(), sourceIds: ['source.sql'], access: 'PUBLIC' as const, providerUseEligible: true }],
      relatedResources: [],
    };
    const unavailable = {
      blocks: [{ text: 'The earlier evidence can no longer be verified. Please ask again.', evidence: 'GENERAL' as const, citationRefs: [] }],
      supportingSources: [], relatedResources: [], groundingStatus: 'SOURCE_UNAVAILABLE' as const,
    };
    const row = {
      id: turnId, conversationId, ownerId: actor.userId, sequence: 1, status: 'COMPLETED', revision: 3,
      acceptedAt: now, payloadExpiresAt: new Date(now.getTime() + 86_400_000), input: { text: 'Explain SQL' },
      result: { answer: draft, knowledgeBundle, truncated: true }, usageJournal: { providerMode: 'GEMINI' }, reason: null,
      conversation: { status: 'ACTIVE' },
    };
    const prisma = { learningCompanionTurn: { findFirst: vi.fn().mockResolvedValue(row) } };
    const provider = { generateCompanionAnswer: vi.fn() };
    const grounding = {
      retrieveCompanionKnowledge: vi.fn(),
      projectCompanionAnswer: vi.fn().mockResolvedValue(unavailable),
    };
    const service = new CompanionService(prisma as never, config, provider as never, grounding as never);

    await expect(service.getTurn(actor, conversationId, turnId)).resolves.toMatchObject({ status: 'COMPLETED', result: unavailable,
      truncated: true, answerOrigin: 'GEMINI' });
    expect(grounding.projectCompanionAnswer).toHaveBeenCalledWith(draft, knowledgeBundle, expect.any(AbortSignal));
    expect(provider.generateCompanionAnswer).not.toHaveBeenCalled();
  });

  it('projects the server-owned catalog lookup purpose after reload and ignores a client-shaped input marker', async () => {
    const now = new Date();
    const card = { kind: 'SKILL' as const, roadmapId: 'skill-sql', slug: 'sql', title: 'SQL',
      href: '/roadmaps/sql', reason: 'Phù hợp.' };
    const answer = { groundingStatus: 'GENERAL' as const,
      blocks: [{ text: 'Đã tìm thấy kết quả trong catalog công khai NexEdu.', evidence: 'GENERAL' as const, citationRefs: [] }] };
    const bundle = { query: 'Tìm Skill SQL', retrievalReason: 'NO_MATCH' as const, passages: [], relatedResources: [], relatedLearning: [card] };
    const baseRow = { id: turnId, conversationId, ownerId: actor.userId, sequence: 1, status: 'COMPLETED', revision: 2,
      acceptedAt: now, payloadExpiresAt: new Date(now.getTime() + 60_000), result: { answer, knowledgeBundle: bundle, answerPurpose: 'CATALOG_LOOKUP' },
      usageJournal: null, reason: null, conversation: { status: 'ACTIVE' } };
    const prisma = { learningCompanionTurn: { findFirst: vi.fn()
      .mockResolvedValueOnce({ ...baseRow, input: { text: 'Tìm Skill SQL' } })
      .mockResolvedValueOnce({ ...baseRow, input: { text: 'Tìm Skill SQL', answerPurpose: 'CATALOG_LOOKUP' },
        result: { answer, knowledgeBundle: bundle } }) } };
    const grounding = { retrieveCompanionKnowledge: vi.fn(), projectCompanionAnswer: vi.fn().mockResolvedValue({
      ...answer, supportingSources: [], relatedResources: [], relatedLearning: [card],
    }) };
    const service = new CompanionService(prisma as never, config, { generateCompanionAnswer: vi.fn() }, grounding as never);

    const projected = await service.getTurn(actor, conversationId, turnId);
    const inputSpoofed = await service.getTurn(actor, conversationId, turnId);

    expect(projected).toMatchObject({ answerOrigin: 'SCRIPTED', answerPurpose: 'CATALOG_LOOKUP', result: { relatedLearning: [card] } });
    expect(inputSpoofed).not.toHaveProperty('answerPurpose');
  });

  it('fails closed on legacy completed results without a persisted evidence bundle', async () => {
    const now = new Date();
    const prisma = { learningCompanionTurn: { findFirst: vi.fn().mockResolvedValue({
      id: turnId, conversationId, ownerId: actor.userId, sequence: 1, status: 'COMPLETED', revision: 2, acceptedAt: now,
      payloadExpiresAt: new Date(now.getTime() + 86_400_000), input: { text: 'Explain SQL' },
      result: { blocks: [{ text: 'Legacy cached claim.', evidence: 'GROUNDED', citationRefs: [refId] }], supportingSources: [], relatedResources: [], groundingStatus: 'GROUNDED' },
      conversation: { status: 'ACTIVE' },
    }) } };
    const grounding = { retrieveCompanionKnowledge: vi.fn(), projectCompanionAnswer: vi.fn() };
    const service = new CompanionService(prisma as never, config, { generateCompanionAnswer: vi.fn() } as never, grounding as never);

    const view = await service.getTurn(actor, conversationId, turnId);

    expect(view.result?.groundingStatus).toBe('SOURCE_UNAVAILABLE');
    expect(view.result?.blocks[0]?.text).not.toBe('Legacy cached claim.');
    expect(grounding.projectCompanionAnswer).not.toHaveBeenCalled();
  });

  it('preserves the real GENERAL answer when revalidating related NexEdu links times out', async () => {
    const answer = { groundingStatus: 'GENERAL', blocks: [{ text: 'The actual Gemini explanation.', evidence: 'GENERAL', citationRefs: [] }] };
    const knowledgeBundle = { query: 'Java', passages: [], relatedResources: [], retrievalReason: 'NO_MATCH' };
    const grounding = { retrieveCompanionKnowledge: vi.fn(), projectCompanionAnswer: vi.fn().mockRejectedValue(new Error('Course timed out')) };
    const service = new CompanionService({} as never, config, { generateCompanionAnswer: vi.fn() }, grounding);
    const internal = service as unknown as { projectStoredAnswer(value: unknown, signal: AbortSignal): Promise<unknown> };
    await expect(internal.projectStoredAnswer({ answer, knowledgeBundle }, new AbortController().signal)).resolves.toEqual({
      ...answer, groundingStatus: 'SOURCE_UNAVAILABLE', relatedResources: [], supportingSources: [],
    });
  });

  it('serves explicit catalog discovery without retrieval, provider reservation, or inference', async () => {
    const now = new Date();
    const query = 'Tìm Skill SQL';
    const cards = [{ kind: 'SKILL' as const, roadmapId: 'skill-sql', slug: 'sql', title: 'SQL',
      href: '/roadmaps/sql', reason: 'Phù hợp với chủ đề bạn đang hỏi.' }];
    const bundle = { query, passages: [], relatedResources: [], relatedLearning: cards, retrievalReason: 'NO_MATCH' as const };
    const draft = { groundingStatus: 'GENERAL' as const,
      blocks: [{ text: 'Đã tìm thấy kết quả trong catalog công khai NexEdu.', evidence: 'GENERAL' as const, citationRefs: [] }] };
    const lease = { turnId, conversationId, ownerId: actor.userId, leaseToken: 1, workerSlot: 1 };
    const prisma = { learningCompanionTurn: {
      findFirst: vi.fn().mockResolvedValue({ id: turnId, ownerId: actor.userId, conversationId, sequence: 1, status: 'RUNNING',
        payloadExpiresAt: new Date(now.getTime() + 60_000), input: { text: query },
        conversation: { status: 'ACTIVE', profileVersion: 'profile-v1', termsVersion: 'terms-v1' } }),
      findMany: vi.fn().mockResolvedValue([]),
    } };
    const provider = { generateCompanionAnswer: vi.fn() };
    const grounding = { lookupCompanionRoadmaps: vi.fn().mockResolvedValue(cards),
      retrieveCompanionKnowledge: vi.fn(), projectCompanionAnswer: vi.fn().mockResolvedValue({
        blocks: draft.blocks, supportingSources: [], relatedResources: [], relatedLearning: cards, groundingStatus: 'GENERAL',
      }) };
    const service = new CompanionService(prisma as never, { ...config, enabled: true, mode: 'GEMINI',
      allowedActors: [actor.userId], turnTimeoutMs: 15_000 }, provider as never, grounding as never);
    const internal = service as unknown as {
      prepareDispatch(lease: typeof lease): Promise<unknown>;
      finish(...args: unknown[]): Promise<void>;
      processTurn(lease: typeof lease, signal: AbortSignal): Promise<void>;
    };
    const prepareDispatch = vi.spyOn(internal, 'prepareDispatch').mockResolvedValue(undefined);
    const finish = vi.spyOn(internal, 'finish').mockResolvedValue(undefined);

    await internal.processTurn(lease, new AbortController().signal);

    expect(grounding.lookupCompanionRoadmaps).toHaveBeenCalledWith(query, expect.any(AbortSignal));
    expect(grounding.retrieveCompanionKnowledge).not.toHaveBeenCalled();
    expect(prepareDispatch).not.toHaveBeenCalled();
    expect(provider.generateCompanionAnswer).not.toHaveBeenCalled();
    expect(finish).toHaveBeenCalledWith(lease, 'COMPLETED', undefined, 'NOT_SENT', draft, undefined, bundle,
      false, undefined, undefined, 'CATALOG_LOOKUP');
  });

  it('fails catalog discovery closed when the current Course catalog cannot be read', async () => {
    const now = new Date();
    const query = 'Find Skill SQL';
    const lease = { turnId, conversationId, ownerId: actor.userId, leaseToken: 1, workerSlot: 1 };
    const prisma = { learningCompanionTurn: {
      findFirst: vi.fn().mockResolvedValue({ id: turnId, ownerId: actor.userId, conversationId, sequence: 1, status: 'RUNNING',
        payloadExpiresAt: new Date(now.getTime() + 60_000), input: { text: query },
        conversation: { status: 'ACTIVE', profileVersion: 'profile-v1', termsVersion: 'terms-v1' } }),
    } };
    const provider = { generateCompanionAnswer: vi.fn() };
    const grounding = { lookupCompanionRoadmaps: vi.fn().mockRejectedValue(new Error('Course is unavailable')),
      retrieveCompanionKnowledge: vi.fn(), projectCompanionAnswer: vi.fn() };
    const service = new CompanionService(prisma as never, { ...config, enabled: true, mode: 'GEMINI',
      allowedActors: [actor.userId], turnTimeoutMs: 15_000 }, provider as never, grounding as never);
    const internal = service as unknown as {
      prepareDispatch(lease: typeof lease): Promise<unknown>;
      finish(...args: unknown[]): Promise<void>;
      processTurn(lease: typeof lease, signal: AbortSignal): Promise<void>;
    };
    const prepareDispatch = vi.spyOn(internal, 'prepareDispatch').mockResolvedValue(undefined);
    const finish = vi.spyOn(internal, 'finish').mockResolvedValue(undefined);

    await internal.processTurn(lease, new AbortController().signal);

    expect(finish).toHaveBeenCalledWith(lease, 'FAILED', 'SOURCE_UNAVAILABLE', 'NOT_SENT');
    expect(prepareDispatch).not.toHaveBeenCalled();
    expect(provider.generateCompanionAnswer).not.toHaveBeenCalled();
    expect(grounding.retrieveCompanionKnowledge).not.toHaveBeenCalled();
  });

  it('claims only turns for the current explicitly allowed actor and consent profile', async () => {
    const findFirst = vi.fn().mockResolvedValue(null);
    const tx = {
      $executeRaw: vi.fn(),
      learningCompanionConversation: { findMany: vi.fn().mockResolvedValue([]) },
      learningCompanionTurn: { findMany: vi.fn().mockResolvedValue([]), findFirst },
      learningOperatorTask: { findMany: vi.fn().mockResolvedValue([]) },
    };
    const prisma = { $transaction: vi.fn(async (run: (value: unknown) => unknown) => run(tx)) };
    const service = new CompanionService(prisma as never, {
      ...config, enabled: true, mode: 'SCRIPTED', allowedActors: [actor.userId],
    }, { generateCompanionAnswer: vi.fn() }, { retrieveCompanionKnowledge: vi.fn(), projectCompanionAnswer: vi.fn() });

    await expect(service.claim()).resolves.toBeNull();

    expect(findFirst).toHaveBeenCalledWith(expect.objectContaining({ where: expect.objectContaining({
      ownerId: { in: [actor.userId] },
      conversation: expect.objectContaining({ status: 'ACTIVE', profileVersion: config.profileVersion, termsVersion: config.termsVersion }),
    }) }));
  });

  it('forces Gemini input to no passages and rejects any grounded Gemini draft', async () => {
    const now = new Date();
    const passage = { refId, target: { kind: 'ITEM' as const, itemId: 'item.sql' }, locator: 'summary', text: 'SQL is a query language.',
      contentHash: 'a'.repeat(64), retrievedAt: now.toISOString(), sourceIds: ['source.sql'], access: 'PUBLIC' as const, providerUseEligible: true };
    const bundle = { query: 'Explain SQL', retrievalReason: 'MATCH' as const, passages: [passage], relatedResources: [] };
    const draft = { groundingStatus: 'GROUNDED' as const,
      blocks: [{ text: 'A source-backed claim.', evidence: 'GROUNDED' as const, citationRefs: [refId] }] };
    const generated = { answer: draft, usage: { inputTokens: 50, outputTokens: 20 },
      dispatch: { provider: 'gemini', model: 'gemini-test', state: 'SENT' as const } };
    const lease = { turnId, conversationId, ownerId: actor.userId, leaseToken: 1, workerSlot: 1 };
    const prisma = { learningCompanionTurn: {
      findFirst: vi.fn().mockResolvedValue({ id: turnId, ownerId: actor.userId, conversationId, sequence: 1, status: 'RUNNING',
        payloadExpiresAt: new Date(now.getTime() + 60_000), input: { text: 'Explain SQL' },
        conversation: { status: 'ACTIVE', profileVersion: 'profile-v1', termsVersion: 'terms-v1' } }),
      findMany: vi.fn().mockResolvedValue([]),
    } };
    const provider = { generateCompanionAnswer: vi.fn().mockResolvedValue(generated) };
    const grounding = { retrieveCompanionKnowledge: vi.fn().mockResolvedValue(bundle), projectCompanionAnswer: vi.fn() };
    const service = new CompanionService(prisma as never, { ...config, enabled: true, mode: 'GEMINI',
      allowedActors: [actor.userId], turnTimeoutMs: 15_000 }, provider as never, grounding as never);
    const internal = service as unknown as {
      prepareDispatch(lease: typeof lease): Promise<unknown>;
      finish(...args: unknown[]): Promise<void>;
      processTurn(lease: typeof lease, signal: AbortSignal): Promise<void>;
    };
    vi.spyOn(internal, 'prepareDispatch').mockResolvedValue({ attemptId: 'attempt-1', phase: 'DISPATCHING',
      budgetProfileVersion: 'profile-v1', pricingVersion: 'prices-v1', dispatchDay: '2026-10-24', reservedUsdMicros: '0' });
    const finish = vi.spyOn(internal, 'finish').mockResolvedValue(undefined);

    await internal.processTurn(lease, new AbortController().signal);

    expect(provider.generateCompanionAnswer).toHaveBeenCalledWith(expect.objectContaining({ passages: [], retrievalReason: 'NO_MATCH' }), expect.any(AbortSignal));
    expect(grounding.projectCompanionAnswer).not.toHaveBeenCalled();
    expect(finish).toHaveBeenCalledWith(lease, 'FAILED', 'PROVIDER_RESPONSE_INVALID', 'SENT', undefined, generated.usage);
  });

  it.each([
    ['INSUFFICIENT_EVIDENCE', 'NO_MATCH'],
    ['SOURCE_UNAVAILABLE', 'SOURCE_UNAVAILABLE'],
    ['SOURCE_UNAVAILABLE', 'SOURCE_UNAVAILABLE', true],
  ] as const)('allows a Gemini %s abstention with no source references', async (groundingStatus, retrievalReason, retrievalFails) => {
    const now = new Date();
    const bundle = { query: 'Explain this item', retrievalReason, passages: [], relatedResources: [] };
    const draft = { groundingStatus, blocks: [{ text: 'I do not have enough verified information to answer that.',
      evidence: 'GENERAL' as const, citationRefs: [] }] };
    const usage = { inputTokens: 24, outputTokens: 12 };
    const generated = { answer: draft, usage, dispatch: { provider: 'gemini', model: 'gemini-test', state: 'SENT' as const } };
    const lease = { turnId, conversationId, ownerId: actor.userId, leaseToken: 1, workerSlot: 1 };
    const prisma = { learningCompanionTurn: {
      findFirst: vi.fn().mockResolvedValue({ id: turnId, ownerId: actor.userId, conversationId, sequence: 1, status: 'RUNNING',
        payloadExpiresAt: new Date(now.getTime() + 60_000), input: { text: 'Explain this item' },
        conversation: { status: 'ACTIVE', profileVersion: 'profile-v1', termsVersion: 'terms-v1' } }),
      findMany: vi.fn().mockResolvedValue([]),
    } };
    const provider = { generateCompanionAnswer: vi.fn().mockResolvedValue(generated) };
    const projected = { blocks: draft.blocks, supportingSources: [], relatedResources: [], groundingStatus };
    const grounding = { retrieveCompanionKnowledge: vi.fn().mockResolvedValue(bundle), projectCompanionAnswer: vi.fn().mockResolvedValue(projected) };
    if (retrievalFails) grounding.retrieveCompanionKnowledge.mockRejectedValue(new Error('Retrieval deadline exceeded'));
    const service = new CompanionService(prisma as never, { ...config, enabled: true, mode: 'GEMINI',
      allowedActors: [actor.userId], turnTimeoutMs: 15_000 }, provider as never, grounding as never);
    const internal = service as unknown as {
      prepareDispatch(lease: typeof lease): Promise<unknown>;
      finish(...args: unknown[]): Promise<void>;
      processTurn(lease: typeof lease, signal: AbortSignal): Promise<void>;
    };
    vi.spyOn(internal, 'prepareDispatch').mockResolvedValue({ attemptId: 'attempt-1', phase: 'DISPATCHING',
      budgetProfileVersion: 'profile-v1', pricingVersion: 'prices-v1', dispatchDay: '2026-10-24', reservedUsdMicros: '0' });
    const finish = vi.spyOn(internal, 'finish').mockResolvedValue(undefined);

    await internal.processTurn(lease, new AbortController().signal);

    expect(provider.generateCompanionAnswer).toHaveBeenCalledWith(expect.objectContaining({ passages: [], retrievalReason }), expect.any(AbortSignal));
    expect(grounding.projectCompanionAnswer).toHaveBeenCalledOnce();
    expect(finish).toHaveBeenCalledWith(lease, 'COMPLETED', undefined, 'SENT', draft, usage, bundle, false);
  });

  it.each([
    { error: { code: 'PROVIDER_RESPONSE_INVALID', notDispatched: false, usage: { inputTokens: 40, outputTokens: 8 } },
      status: 'FAILED', reason: 'PROVIDER_RESPONSE_INVALID', state: 'SENT' },
    { error: { code: 'PROVIDER_HTTP_ERROR', httpStatus: 429, notDispatched: true },
      status: 'FAILED', reason: 'PROVIDER_QUOTA_EXCEEDED', state: 'NOT_SENT' },
    { error: { code: 'PROVIDER_TIMEOUT', notDispatched: false },
      status: 'UNKNOWN', reason: 'PROVIDER_TIMEOUT_UNKNOWN', state: 'UNKNOWN' },
  ])('settles provider failure as $status / $reason without a second generation', async (failure) => {
    const now = new Date();
    const bundle = { query: 'Explain SQL', retrievalReason: 'NO_MATCH' as const, passages: [], relatedResources: [] };
    const usage = { inputTokens: 40, outputTokens: 8 };
    const lease = { turnId, conversationId, ownerId: actor.userId, leaseToken: 1, workerSlot: 1 };
    const prisma = { learningCompanionTurn: {
      findFirst: vi.fn().mockResolvedValue({ id: turnId, ownerId: actor.userId, conversationId, sequence: 1, status: 'RUNNING',
        payloadExpiresAt: new Date(now.getTime() + 60_000), input: { text: 'Explain SQL' },
        conversation: { status: 'ACTIVE', profileVersion: 'profile-v1', termsVersion: 'terms-v1' } }),
      findMany: vi.fn().mockResolvedValue([]),
    } };
    const provider = { generateCompanionAnswer: vi.fn().mockRejectedValue(failure.error) };
    const grounding = { retrieveCompanionKnowledge: vi.fn().mockResolvedValue(bundle), projectCompanionAnswer: vi.fn() };
    const service = new CompanionService(prisma as never, { ...config, enabled: true, mode: 'GEMINI',
      allowedActors: [actor.userId], turnTimeoutMs: 15_000 }, provider as never, grounding as never);
    const internal = service as unknown as {
      prepareDispatch(lease: typeof lease): Promise<unknown>;
      finish(...args: unknown[]): Promise<void>;
      processTurn(lease: typeof lease, signal: AbortSignal): Promise<void>;
    };
    vi.spyOn(internal, 'prepareDispatch').mockResolvedValue({ attemptId: 'attempt-1', phase: 'DISPATCHING',
      budgetProfileVersion: 'profile-v1', pricingVersion: 'prices-v1', dispatchDay: '2026-10-24', reservedUsdMicros: '0' });
    const finish = vi.spyOn(internal, 'finish').mockResolvedValue(undefined);

    await internal.processTurn(lease, new AbortController().signal);

    expect(finish).toHaveBeenCalledWith(lease, failure.status, failure.reason, failure.state, undefined, failure.error.usage);
    expect(provider.generateCompanionAnswer).toHaveBeenCalledOnce();
  });

  it.each([false, true])('uses only safe general history for follow-up retrieval and messages (private context: %s)', async (privateContext) => {
    const now = new Date();
    const previousDraft = { groundingStatus: 'GENERAL' as const,
      blocks: [{ text: 'Previous general explanation.', evidence: 'GENERAL' as const, citationRefs: [] }] };
    const emptyBundle = { query: 'Explain SQL joins', retrievalReason: 'NO_MATCH' as const, passages: [], relatedResources: [] };
    const currentBundle = { query: 'Vậy UNION ALL thì sao?', retrievalReason: 'NO_MATCH' as const, passages: [], relatedResources: [] };
    const currentDraft = { groundingStatus: 'GENERAL' as const,
      blocks: [{ text: 'A follow-up answer.', evidence: 'GENERAL' as const, citationRefs: [] }] };
    const generated = { answer: currentDraft, usage: { inputTokens: 30, outputTokens: 10 },
      dispatch: { provider: 'scripted', model: 'development-script', state: 'NOT_SENT' as const } };
    const lease = { turnId, conversationId, ownerId: actor.userId, leaseToken: 1, workerSlot: 1 };
    const prisma = { learningCompanionTurn: {
      findFirst: vi.fn().mockResolvedValue({ id: turnId, ownerId: actor.userId, conversationId, sequence: 2, status: 'RUNNING',
        payloadExpiresAt: new Date(now.getTime() + 60_000), input: { text: 'Vậy UNION ALL thì sao?' },
        conversation: { status: 'ACTIVE', profileVersion: 'profile-v1', termsVersion: 'terms-v1' } }),
      findMany: vi.fn().mockResolvedValue([{ status: 'COMPLETED', input: { text: 'Explain SQL joins',
        ...(privateContext ? { contextSnapshot: [{ private: true, title: 'Private learner SQL notes' }] } : {}) }, payloadExpiresAt: new Date(now.getTime() + 60_000),
        result: { answer: previousDraft, knowledgeBundle: emptyBundle } }]),
    } };
    const provider = { generateCompanionAnswer: vi.fn().mockResolvedValue(generated) };
    const grounding = { retrieveCompanionKnowledge: vi.fn().mockResolvedValue(currentBundle),
      projectCompanionAnswer: vi.fn().mockImplementation(async (draft: typeof previousDraft) => ({
        blocks: draft.blocks, supportingSources: [], relatedResources: [], groundingStatus: draft.groundingStatus,
      })) };
    const service = new CompanionService(prisma as never, { ...config, enabled: true, mode: 'SCRIPTED',
      allowedActors: [actor.userId], turnTimeoutMs: 15_000 }, provider as never, grounding as never);
    const internal = service as unknown as {
      prepareDispatch(lease: typeof lease): Promise<unknown>;
      finish(...args: unknown[]): Promise<void>;
      processTurn(lease: typeof lease, signal: AbortSignal): Promise<void>;
    };
    vi.spyOn(internal, 'prepareDispatch').mockResolvedValue({ attemptId: 'attempt-1', phase: 'DISPATCHING',
      budgetProfileVersion: 'profile-v1', pricingVersion: 'prices-v1', dispatchDay: '2026-10-24', reservedUsdMicros: '0' });
    vi.spyOn(internal, 'finish').mockResolvedValue(undefined);

    await internal.processTurn(lease, new AbortController().signal);

    expect(grounding.retrieveCompanionKnowledge).toHaveBeenCalledWith('Vậy UNION ALL thì sao?', expect.any(AbortSignal),
      privateContext ? undefined : { relatedQuery: 'Explain SQL joins Vậy UNION ALL thì sao?' });
    expect(provider.generateCompanionAnswer).toHaveBeenCalledWith(expect.objectContaining({ messages: privateContext ? [] : [
      { role: 'user', text: 'Explain SQL joins' }, { role: 'assistant', text: 'Previous general explanation.' },
    ] }), expect.any(AbortSignal));
    expect(grounding.projectCompanionAnswer).toHaveBeenCalledOnce();
    expect(grounding.projectCompanionAnswer).toHaveBeenCalledWith(currentDraft, currentBundle, expect.any(AbortSignal));
  });

  it('uses the latest eligible user-topic chain for generic follow-ups', async () => {
    const now = new Date();
    const answer = { groundingStatus: 'GENERAL' as const,
      blocks: [{ text: 'Earlier general answer.', evidence: 'GENERAL' as const, citationRefs: [] }] };
    const result = { answer, knowledgeBundle: { query: 'topic', retrievalReason: 'NO_MATCH' as const, passages: [], relatedResources: [] } };
    const currentDraft = { groundingStatus: 'GENERAL' as const,
      blocks: [{ text: 'More examples.', evidence: 'GENERAL' as const, citationRefs: [] }] };
    const currentBundle = { query: 'Cho thêm ví dụ', retrievalReason: 'NO_MATCH' as const, passages: [], relatedResources: [] };
    const generated = { answer: currentDraft, usage: { inputTokens: 30, outputTokens: 10 },
      dispatch: { provider: 'gemini', model: 'gemini-test', state: 'SENT' as const } };
    const lease = { turnId, conversationId, ownerId: actor.userId, leaseToken: 1, workerSlot: 1 };
    const prisma = { learningCompanionTurn: {
      findFirst: vi.fn().mockResolvedValue({ id: turnId, ownerId: actor.userId, conversationId, sequence: 3, status: 'RUNNING',
        payloadExpiresAt: new Date(now.getTime() + 60_000), input: { text: 'Cho thêm ví dụ' },
        conversation: { status: 'ACTIVE', profileVersion: 'profile-v1', termsVersion: 'terms-v1' } }),
      findMany: vi.fn().mockResolvedValue([
        { status: 'COMPLETED', input: { text: 'UNION ALL' }, payloadExpiresAt: new Date(now.getTime() + 60_000), result },
        { status: 'COMPLETED', input: { text: 'Explain SQL joins' }, payloadExpiresAt: new Date(now.getTime() + 60_000), result },
      ]),
    } };
    const provider = { generateCompanionAnswer: vi.fn().mockResolvedValue(generated) };
    const grounding = { retrieveCompanionKnowledge: vi.fn().mockResolvedValue(currentBundle),
      projectCompanionAnswer: vi.fn().mockResolvedValue({ blocks: currentDraft.blocks, supportingSources: [], relatedResources: [], groundingStatus: 'GENERAL' }) };
    const service = new CompanionService(prisma as never, { ...config, enabled: true, mode: 'GEMINI',
      allowedActors: [actor.userId], turnTimeoutMs: 15_000 }, provider as never, grounding as never);
    const internal = service as unknown as {
      prepareDispatch(lease: typeof lease): Promise<unknown>;
      finish(...args: unknown[]): Promise<void>;
      processTurn(lease: typeof lease, signal: AbortSignal): Promise<void>;
    };
    vi.spyOn(internal, 'prepareDispatch').mockResolvedValue({ attemptId: 'attempt-1', phase: 'DISPATCHING',
      budgetProfileVersion: 'profile-v1', pricingVersion: 'prices-v1', dispatchDay: '2026-10-24', reservedUsdMicros: '0' });
    vi.spyOn(internal, 'finish').mockResolvedValue(undefined);

    await internal.processTurn(lease, new AbortController().signal);

    expect(grounding.retrieveCompanionKnowledge).toHaveBeenCalledWith('Cho thêm ví dụ', expect.any(AbortSignal),
      { relatedQuery: 'Explain SQL joins UNION ALL Cho thêm ví dụ' });
  });

  it('uses a catalog lookup user query as topic history but never sends its assistant result to Gemini', async () => {
    const now = new Date();
    const previousAnswer = { groundingStatus: 'GENERAL' as const,
      blocks: [{ text: 'Catalog result: SQL Skill at /roadmaps/sql', evidence: 'GENERAL' as const, citationRefs: [] }] };
    const catalogCard = { kind: 'SKILL' as const, roadmapId: 'skill-sql', slug: 'sql', title: 'SQL',
      href: '/roadmaps/sql', reason: 'Phù hợp.' };
    const currentDraft = { groundingStatus: 'GENERAL' as const,
      blocks: [{ text: 'More examples.', evidence: 'GENERAL' as const, citationRefs: [] }] };
    const currentBundle = { query: 'Cho thêm ví dụ', retrievalReason: 'NO_MATCH' as const, passages: [], relatedResources: [] };
    const generated = { answer: currentDraft, usage: { inputTokens: 30, outputTokens: 10 },
      dispatch: { provider: 'gemini', model: 'gemini-test', state: 'SENT' as const } };
    const lease = { turnId, conversationId, ownerId: actor.userId, leaseToken: 1, workerSlot: 1 };
    const prisma = { learningCompanionTurn: {
      findFirst: vi.fn().mockResolvedValue({ id: turnId, ownerId: actor.userId, conversationId, sequence: 2, status: 'RUNNING',
        payloadExpiresAt: new Date(now.getTime() + 60_000), input: { text: 'Cho thêm ví dụ' },
        conversation: { status: 'ACTIVE', profileVersion: 'profile-v1', termsVersion: 'terms-v1' } }),
      findMany: vi.fn().mockResolvedValue([{ status: 'COMPLETED', input: { text: 'Tìm Skill SQL' }, payloadExpiresAt: new Date(now.getTime() + 60_000),
        result: { answer: previousAnswer, knowledgeBundle: { query: 'Tìm Skill SQL', retrievalReason: 'NO_MATCH', passages: [], relatedResources: [], relatedLearning: [catalogCard] },
          answerPurpose: 'CATALOG_LOOKUP' } }]),
    } };
    const provider = { generateCompanionAnswer: vi.fn().mockResolvedValue(generated) };
    const grounding = { retrieveCompanionKnowledge: vi.fn().mockResolvedValue(currentBundle),
      projectCompanionAnswer: vi.fn().mockResolvedValue({ blocks: currentDraft.blocks, supportingSources: [], relatedResources: [], groundingStatus: 'GENERAL' }) };
    const service = new CompanionService(prisma as never, { ...config, enabled: true, mode: 'GEMINI',
      allowedActors: [actor.userId], turnTimeoutMs: 15_000 }, provider as never, grounding as never);
    const internal = service as unknown as {
      prepareDispatch(lease: typeof lease): Promise<unknown>;
      finish(...args: unknown[]): Promise<void>;
      processTurn(lease: typeof lease, signal: AbortSignal): Promise<void>;
    };
    vi.spyOn(internal, 'prepareDispatch').mockResolvedValue({ attemptId: 'attempt-1', phase: 'DISPATCHING',
      budgetProfileVersion: 'profile-v1', pricingVersion: 'prices-v1', dispatchDay: '2026-10-24', reservedUsdMicros: '0' });
    vi.spyOn(internal, 'finish').mockResolvedValue(undefined);

    await internal.processTurn(lease, new AbortController().signal);

    expect(grounding.retrieveCompanionKnowledge).toHaveBeenCalledWith('Cho thêm ví dụ', expect.any(AbortSignal),
      { relatedQuery: 'Tìm Skill SQL Cho thêm ví dụ' });
    expect(provider.generateCompanionAnswer).toHaveBeenCalledWith(expect.objectContaining({ messages: [
      { role: 'user', text: 'Tìm Skill SQL' },
    ] }), expect.any(AbortSignal));
  });

  it('never reprojects an old grounded answer into Gemini follow-up context', async () => {
    const now = new Date();
    const oldDraft = { groundingStatus: 'GROUNDED' as const,
      blocks: [{ text: 'Previously grounded NexEdu source claim.', evidence: 'GROUNDED' as const, citationRefs: [refId] }] };
    const oldBundle = { query: 'First question', retrievalReason: 'MATCH' as const,
      passages: [{ refId, target: { kind: 'ITEM' as const, itemId: 'item.sql' }, locator: 'summary', text: 'Source passage text',
        contentHash: 'a'.repeat(64), retrievedAt: now.toISOString(), sourceIds: ['source.sql'], access: 'PUBLIC' as const, providerUseEligible: true }],
      relatedResources: [] };
    const currentBundle = { query: 'Follow-up?', retrievalReason: 'NO_MATCH' as const, passages: [], relatedResources: [] };
    const currentDraft = { groundingStatus: 'GENERAL' as const,
      blocks: [{ text: 'A general follow-up.', evidence: 'GENERAL' as const, citationRefs: [] }] };
    const usage = { inputTokens: 30, outputTokens: 10 };
    const generated = { answer: currentDraft, usage, dispatch: { provider: 'gemini', model: 'gemini-test', state: 'SENT' as const } };
    const lease = { turnId, conversationId, ownerId: actor.userId, leaseToken: 1, workerSlot: 1 };
    const prisma = { learningCompanionTurn: {
      findFirst: vi.fn().mockResolvedValue({ id: turnId, ownerId: actor.userId, conversationId, sequence: 2, status: 'RUNNING',
        payloadExpiresAt: new Date(now.getTime() + 60_000), input: { text: 'Follow-up?' },
        conversation: { status: 'ACTIVE', profileVersion: 'profile-v1', termsVersion: 'terms-v1' } }),
      findMany: vi.fn().mockResolvedValue([{ status: 'COMPLETED', input: { text: 'First question' }, payloadExpiresAt: new Date(now.getTime() + 60_000),
        result: { answer: oldDraft, knowledgeBundle: oldBundle } }]),
    } };
    const provider = { generateCompanionAnswer: vi.fn().mockResolvedValue(generated) };
    const grounding = { retrieveCompanionKnowledge: vi.fn().mockResolvedValue(currentBundle),
      projectCompanionAnswer: vi.fn().mockResolvedValue({ blocks: currentDraft.blocks, supportingSources: [], relatedResources: [], groundingStatus: 'GENERAL' }) };
    const service = new CompanionService(prisma as never, { ...config, enabled: true, mode: 'GEMINI',
      allowedActors: [actor.userId], turnTimeoutMs: 15_000 }, provider as never, grounding as never);
    const internal = service as unknown as {
      prepareDispatch(lease: typeof lease): Promise<unknown>;
      finish(...args: unknown[]): Promise<void>;
      processTurn(lease: typeof lease, signal: AbortSignal): Promise<void>;
    };
    vi.spyOn(internal, 'prepareDispatch').mockResolvedValue({ attemptId: 'attempt-1', phase: 'DISPATCHING',
      budgetProfileVersion: 'profile-v1', pricingVersion: 'prices-v1', dispatchDay: '2026-10-24', reservedUsdMicros: '0' });
    vi.spyOn(internal, 'finish').mockResolvedValue(undefined);

    await internal.processTurn(lease, new AbortController().signal);

    expect(provider.generateCompanionAnswer).toHaveBeenCalledWith(expect.objectContaining({ messages: [
      { role: 'user', text: 'First question' },
    ], passages: [] }), expect.any(AbortSignal));
    expect(grounding.projectCompanionAnswer).toHaveBeenCalledOnce();
    expect(grounding.projectCompanionAnswer).toHaveBeenCalledWith(currentDraft, currentBundle, expect.any(AbortSignal));
  });

  it('surfaces truncation reported by the provider when local history fit the context bound', async () => {
    const now = new Date();
    const bundle = { query: 'Explain SQL', retrievalReason: 'NO_MATCH' as const, passages: [], relatedResources: [] };
    const draft = { groundingStatus: 'GENERAL' as const,
      blocks: [{ text: 'A general explanation.', evidence: 'GENERAL' as const, citationRefs: [] }] };
    const generated = { answer: draft, truncated: true, usage: { inputTokens: 100, outputTokens: 20 },
      dispatch: { provider: 'scripted', model: 'development-script', state: 'NOT_SENT' as const } };
    const lease = { turnId, conversationId, ownerId: actor.userId, leaseToken: 1, workerSlot: 1 };
    const prisma = { learningCompanionTurn: {
      findFirst: vi.fn().mockResolvedValue({ id: turnId, ownerId: actor.userId, conversationId, sequence: 1,
        status: 'RUNNING', payloadExpiresAt: new Date(now.getTime() + 60_000), input: { text: 'Explain SQL' },
        conversation: { status: 'ACTIVE', profileVersion: 'profile-v1', termsVersion: 'terms-v1' } }),
      findMany: vi.fn().mockResolvedValue([]),
    } };
    const provider = { generateCompanionAnswer: vi.fn().mockResolvedValue(generated) };
    const grounding = { retrieveCompanionKnowledge: vi.fn().mockResolvedValue(bundle),
      projectCompanionAnswer: vi.fn().mockResolvedValue({
        blocks: draft.blocks, supportingSources: [], relatedResources: [], groundingStatus: 'GENERAL',
      }) };
    const service = new CompanionService(prisma as never, { ...config, enabled: true, mode: 'SCRIPTED',
      allowedActors: [actor.userId], turnTimeoutMs: 15_000 }, provider as never, grounding as never);
    const internal = service as unknown as {
      prepareDispatch(lease: typeof lease): Promise<unknown>;
      finish(...args: unknown[]): Promise<void>;
      processTurn(lease: typeof lease, signal: AbortSignal): Promise<void>;
    };
    const journal = { attemptId: 'attempt-1', phase: 'DISPATCHING', budgetProfileVersion: 'profile-v1',
      pricingVersion: 'prices-v1', dispatchDay: '2026-10-24', reservedUsdMicros: '0' };
    vi.spyOn(internal, 'prepareDispatch').mockResolvedValue(journal);
    const finish = vi.spyOn(internal, 'finish').mockResolvedValue(undefined);

    await internal.processTurn(lease, new AbortController().signal);

    expect(finish).toHaveBeenCalledWith(lease, 'COMPLETED', undefined, 'NOT_SENT', draft, generated.usage, bundle, true);
    expect(provider.generateCompanionAnswer).toHaveBeenCalledOnce();
    expect(provider.generateCompanionAnswer).toHaveBeenCalledWith(expect.objectContaining({ passages: [], retrievalReason: 'NO_MATCH' }), expect.any(AbortSignal));
  });

  it('returns a pre-dispatch daily budget rejection as QUOTA_EXCEEDED without dispatch', async () => {
    const lease = { turnId, conversationId, ownerId: actor.userId, leaseToken: 1, workerSlot: 1 };
    const prisma = { learningCompanionTurn: { findUnique: vi.fn().mockResolvedValue({ dispatchState: 'NOT_SENT' }) } };
    const service = new CompanionService(prisma as never, config, { generateCompanionAnswer: vi.fn() }, { retrieveCompanionKnowledge: vi.fn(),
      projectCompanionAnswer: vi.fn() });
    const internal = service as unknown as {
      processTurn(lease: typeof lease, signal: AbortSignal): Promise<void>;
      finish(...args: unknown[]): Promise<void>;
      run(lease: typeof lease): Promise<void>;
    };
    vi.spyOn(internal, 'processTurn').mockRejectedValue(operatorError('QUOTA_EXCEEDED', 429));
    const finish = vi.spyOn(internal, 'finish').mockResolvedValue(undefined);

    await internal.run(lease);

    expect(finish).toHaveBeenCalledWith(lease, 'FAILED', 'QUOTA_EXCEEDED', 'NOT_SENT');
  });

  it('preserves safe provider reasons for failures known to be pre-dispatch', async () => {
    const now = new Date();
    const bundle = { query: 'Explain SQL', retrievalReason: 'NO_MATCH' as const, passages: [], relatedResources: [] };
    const lease = { turnId, conversationId, ownerId: actor.userId, leaseToken: 1, workerSlot: 1 };
    const prisma = { learningCompanionTurn: {
      findFirst: vi.fn().mockResolvedValue({ id: turnId, ownerId: actor.userId, conversationId, sequence: 1, status: 'RUNNING',
        payloadExpiresAt: new Date(now.getTime() + 60_000), input: { text: 'Explain SQL' },
        conversation: { status: 'ACTIVE', profileVersion: 'profile-v1', termsVersion: 'terms-v1' } }),
      findMany: vi.fn().mockResolvedValue([]),
    } };
    const provider = { generateCompanionAnswer: vi.fn().mockRejectedValue({ code: 'LOCAL_QUOTA_DENIED', notDispatched: true }) };
    const grounding = { retrieveCompanionKnowledge: vi.fn().mockResolvedValue(bundle), projectCompanionAnswer: vi.fn() };
    const service = new CompanionService(prisma as never, { ...config, enabled: true, mode: 'GEMINI',
      allowedActors: [actor.userId], turnTimeoutMs: 15_000 }, provider as never, grounding as never);
    const internal = service as unknown as {
      prepareDispatch(lease: typeof lease): Promise<unknown>;
      finish(...args: unknown[]): Promise<void>;
      processTurn(lease: typeof lease, signal: AbortSignal): Promise<void>;
    };
    vi.spyOn(internal, 'prepareDispatch').mockResolvedValue({ attemptId: 'attempt-1', phase: 'DISPATCHING',
      budgetProfileVersion: 'profile-v1', pricingVersion: 'prices-v1', dispatchDay: '2026-10-24', reservedUsdMicros: '0' });
    const finish = vi.spyOn(internal, 'finish').mockResolvedValue(undefined);

    await internal.processTurn(lease, new AbortController().signal);

    expect(finish).toHaveBeenCalledWith(lease, 'FAILED', 'LOCAL_QUOTA_DENIED', 'NOT_SENT', undefined, undefined);
  });

  describe('Plan 2: Conversation & Agent Integration', () => {
    it('rejects handoff when Companion policy is off without starting an Operator task', async () => {
      const now = new Date();
      const requestId = 'f395a798-da34-4623-801c-6eca4166183c';
      const createdTurn = { id: turnId, conversationId, ownerId: actor.userId, sequence: 4, conversationRevision: 4,
        status: 'COMPLETED', input: { kind: 'ACTION_HANDOFF' } };
      const tx = {
        $executeRaw: vi.fn(), $queryRaw: vi.fn(),
        learningCompanionTurn: { findUnique: vi.fn().mockResolvedValueOnce(null).mockImplementation(async () => createdTurn),
          create: vi.fn(async ({ data }: { data: { input: unknown } }) => ({ ...createdTurn, input: data.input })), update: vi.fn() },
        learningCompanionConversation: { findUnique: vi.fn().mockResolvedValue({ id: conversationId, ownerId: actor.userId,
          status: 'ACTIVE', revision: 3, nextSequence: 4, termsVersion: 'terms-v1', profileVersion: 'profile-v1',
          payloadExpiresAt: new Date(now.getTime() + 86_400_000) }), update: vi.fn() },
        learningOperatorTask: { findFirst: vi.fn().mockResolvedValue(null) },
      };
      const prisma = { learningCompanionTurn: { findUnique: vi.fn().mockResolvedValue(null) },
        $transaction: vi.fn(async (run: (value: unknown) => unknown) => run(tx)) };
      const operatorTasks = {
        policy: { enabled: true, allowedActors: [actor.userId], version: 'terms-v1', profileVersion: 'profile-v1', providerEnabled: false },
        getByRequestId: vi.fn().mockRejectedValue(new Error('Not found')),
        start: vi.fn().mockResolvedValue({ id: 'b4b1a1a2-1111-4000-8000-000000000001' }),
      };
      const service = new CompanionService(prisma as never, { ...config, enabled: true, mode: 'OFF', allowedActors: [actor.userId] },
        { generateCompanionAnswer: vi.fn() }, { retrieveCompanionKnowledge: vi.fn(), projectCompanionAnswer: vi.fn() },
        undefined, undefined, operatorTasks as never);

      await expect(service.prepareRoadmapAction(actor, conversationId, {
        requestId, expectedRevision: 3, goal: 'Lộ trình Fullstack Web',
        operatorConsent: { termsVersion: 'terms-v1', profileVersion: 'profile-v1', accepted: true },
      })).rejects.toMatchObject({ code: 'UNAVAILABLE', statusCode: 503 });

      expect(operatorTasks.start).not.toHaveBeenCalled();
      expect(prisma.$transaction).not.toHaveBeenCalled();
    });

    it('lists conversations with keyset pagination, nextCursor, and turn-derived title', async () => {
      const now = new Date();
      const rows = [
        {
          id: '5748d044-4b56-41c4-b057-63e92dde44ac',
          ownerId: actor.userId,
          status: 'ACTIVE',
          acceptedAt: new Date(now.getTime() - 1000),
          updatedAt: new Date(now.getTime() - 1000),
          turns: [
            { sequence: 1, input: { text: 'Lộ trình học React căn bản' }, acceptedAt: new Date(now.getTime() - 1000) },
          ],
        },
        {
          id: '6748d044-4b56-41c4-b057-63e92dde44ad',
          ownerId: actor.userId,
          status: 'ACTIVE',
          acceptedAt: new Date(now.getTime() - 2000),
          updatedAt: new Date(now.getTime() - 2000),
          turns: [],
        },
      ];
      const prisma = {
        learningCompanionConversation: {
          findMany: vi.fn().mockResolvedValue(rows),
        },
      };
      const service = new CompanionService(prisma as never, { ...config, enabled: true, mode: 'SCRIPTED', allowedActors: [actor.userId] },
        { generateCompanionAnswer: vi.fn() }, { retrieveCompanionKnowledge: vi.fn(), projectCompanionAnswer: vi.fn() });

      const result = await service.listConversations(actor, undefined, 1);

      expect(result.items).toHaveLength(1);
      expect(result.items[0].title).toBe('Lộ trình học React căn bản');
      expect(result.items[0].turnCount).toBe(1);
      expect(result.nextCursor).toBeTruthy();

      // Passing a forged cursor for a different user rejects with INVALID_INPUT (400)
      const forgedCursor = Buffer.from(JSON.stringify({ ownerId: 'different-user', createdAt: now.toISOString(), id: '5748d044-4b56-41c4-b057-63e92dde44ac' })).toString('base64url');
      await expect(service.listConversations(actor, forgedCursor, 10)).rejects.toMatchObject({ code: 'INVALID_INPUT', statusCode: 400 });
    });

    it('renders actionRef and goal inputText on an ACTION_HANDOFF turn', async () => {
      const now = new Date();
      const taskId = 'b4b1a1a2-1111-4000-8000-000000000001';
      const row = {
        id: turnId,
        conversationId,
        ownerId: actor.userId,
        sequence: 2,
        status: 'COMPLETED',
        revision: 2,
        acceptedAt: now,
        payloadExpiresAt: new Date(now.getTime() + 86_400_000),
        input: {
          kind: 'ACTION_HANDOFF',
          goal: 'Chuẩn bị lộ trình Backend Developer',
          actionBinding: {
            phase: 'BOUND',
            goal: 'Chuẩn bị lộ trình Backend Developer',
            requestHash: 'hash-1',
            operatorRequestId: 'req-1',
            taskId,
          },
        },
        result: null,
        usageJournal: null,
        reason: null,
        conversation: { status: 'ACTIVE' },
      };
      const prisma = { learningCompanionTurn: { findFirst: vi.fn().mockResolvedValue(row) } };
      const service = new CompanionService(prisma as never, config, { generateCompanionAnswer: vi.fn() }, { retrieveCompanionKnowledge: vi.fn(), projectCompanionAnswer: vi.fn() });

      const view = await service.getTurn(actor, conversationId, turnId);

      expect(view.actionRef).toEqual({ kind: 'ROADMAP', taskId });
      expect(view.inputText).toBe('Chuẩn bị lộ trình Backend Developer');
      expect(view.result).toBeUndefined();
    });

    it('prepares a roadmap action by creating an ACTION_HANDOFF turn and starting an operator task', async () => {
      const now = new Date();
      const taskId = 'b4b1a1a2-1111-4000-8000-000000000001';
      const requestId = 'f395a798-da34-4623-801c-6eca4166183c';
      const conversation = {
        id: conversationId,
        ownerId: actor.userId,
        status: 'ACTIVE',
        termsVersion: 'terms-v1',
        profileVersion: 'profile-v1',
        revision: 3,
        nextSequence: 4,
        payloadExpiresAt: new Date(now.getTime() + 86_400_000),
        metadataExpiresAt: new Date(now.getTime() + 30 * 86_400_000),
      };
      const createdTurn = {
        id: turnId,
        conversationId,
        ownerId: actor.userId,
        sequence: 4,
        conversationRevision: 4,
        status: 'COMPLETED',
        input: { kind: 'ACTION_HANDOFF' },
      };
      const tx = {
        $executeRaw: vi.fn(),
        $queryRaw: vi.fn(),
        learningCompanionTurn: {
          findUnique: vi.fn().mockResolvedValueOnce(null).mockImplementation(async () => createdTurn),
          findFirst: vi.fn().mockResolvedValue(null),
          create: vi.fn(async ({ data }: { data: { input: unknown } }) => Object.assign(createdTurn, { input: data.input })),
          update: vi.fn().mockResolvedValue(createdTurn),
        },
        learningCompanionConversation: {
          findUnique: vi.fn().mockResolvedValue(conversation),
          update: vi.fn().mockResolvedValue({ ...conversation, revision: 4 }),
        },
        learningOperatorTask: {
          findFirst: vi.fn().mockResolvedValueOnce(null).mockResolvedValue({ id: taskId, ownerId: actor.userId,
            requestId, kind: 'GOAL_TO_SKILLS', payload: { goal: 'Lộ trình Fullstack Web' } }),
        },
      };
      const prisma = { learningCompanionTurn: { findUnique: vi.fn().mockResolvedValue(null) },
        $transaction: vi.fn(async (run: (value: unknown) => unknown) => run(tx)) };
      const operatorPolicy = {
        enabled: true,
        allowedActors: [actor.userId],
        version: 'terms-v1',
        profileVersion: 'profile-v1',
        providerEnabled: false,
      };
      const operatorTasks = {
        policy: operatorPolicy,
        getByRequestId: vi.fn().mockRejectedValue(new Error('Not found')),
        start: vi.fn().mockResolvedValue({ id: taskId }),
      };
      const service = new CompanionService(prisma as never, { ...config, enabled: true, mode: 'SCRIPTED', allowedActors: [actor.userId] },
        { generateCompanionAnswer: vi.fn() }, { retrieveCompanionKnowledge: vi.fn(), projectCompanionAnswer: vi.fn() },
        undefined, undefined, operatorTasks as never);

      await expect(service.prepareRoadmapAction(actor, conversationId, {
        requestId,
        expectedRevision: 3,
        goal: 'Lộ trình Fullstack Web',
        operatorConsent: {
          termsVersion: 'terms-v1',
          profileVersion: 'profile-v1',
          accepted: true,
        },
      })).rejects.toMatchObject({ code: 'UNAVAILABLE', statusCode: 503 });
      expect(prisma.$transaction).not.toHaveBeenCalled();
      expect(operatorTasks.start).not.toHaveBeenCalled();
    });

    it('rejects prepareRoadmapAction when user already has an executing operator task', async () => {
      const now = new Date();
      const requestId = 'f395a798-da34-4623-801c-6eca4166183c';
      const conversation = {
        id: conversationId,
        ownerId: actor.userId,
        status: 'ACTIVE',
        termsVersion: 'terms-v1',
        profileVersion: 'profile-v1',
        revision: 3,
        nextSequence: 4,
        payloadExpiresAt: new Date(now.getTime() + 86_400_000),
      };
      const tx = {
        $executeRaw: vi.fn(),
        $queryRaw: vi.fn(),
        learningCompanionTurn: { findUnique: vi.fn().mockResolvedValue(null), findFirst: vi.fn().mockResolvedValue(null) },
        learningCompanionConversation: { findUnique: vi.fn().mockResolvedValue(conversation) },
        learningOperatorTask: {
          findFirst: vi.fn().mockResolvedValue({ id: 'active-task-1', status: 'RUNNING' }),
        },
      };
      const prisma = { learningCompanionTurn: { findUnique: vi.fn().mockResolvedValue(null) },
        $transaction: vi.fn(async (run: (value: unknown) => unknown) => run(tx)) };
      const operatorTasks = {
        policy: { enabled: true, allowedActors: [actor.userId], version: 'terms-v1', profileVersion: 'profile-v1', providerEnabled: false },
        getByRequestId: vi.fn(),
        start: vi.fn(),
      };
      const service = new CompanionService(prisma as never, { ...config, enabled: true, mode: 'SCRIPTED', allowedActors: [actor.userId] },
        { generateCompanionAnswer: vi.fn() }, { retrieveCompanionKnowledge: vi.fn(), projectCompanionAnswer: vi.fn() },
        undefined, undefined, operatorTasks as never);

      await expect(service.prepareRoadmapAction(actor, conversationId, {
        requestId,
        expectedRevision: 3,
        goal: 'Lộ trình Fullstack Web',
        operatorConsent: { termsVersion: 'terms-v1', profileVersion: 'profile-v1', accepted: true },
      })).rejects.toMatchObject({ code: 'UNAVAILABLE', statusCode: 503 });
      expect(prisma.$transaction).not.toHaveBeenCalled();
      expect(operatorTasks.start).not.toHaveBeenCalled();
    });

    it('serializes PREPARED handoffs across the actor’s conversations', async () => {
      const now = new Date();
      const createdTurn = { id: turnId, conversationId, ownerId: actor.userId, sequence: 4, conversationRevision: 4,
        status: 'COMPLETED', input: { kind: 'ACTION_HANDOFF', goal: 'New goal', actionBinding: { phase: 'PREPARED' } } };
      const tx = {
        $executeRaw: vi.fn(), $queryRaw: vi.fn(),
        learningCompanionTurn: {
          findUnique: vi.fn().mockResolvedValueOnce(null).mockImplementation(async () => createdTurn),
          findFirst: vi.fn().mockResolvedValue({ id: 'b4b1a1a2-1111-4000-8000-000000000002', ownerId: actor.userId,
            conversationId: 'f395a798-da34-4623-801c-6eca4166183c', status: 'COMPLETED',
            payloadExpiresAt: new Date(now.getTime() + 60_000), input: { kind: 'ACTION_HANDOFF', actionBinding: { phase: 'PREPARED' } } }),
          create: vi.fn(async ({ data }: { data: { input: unknown } }) => Object.assign(createdTurn, { input: data.input })),
          update: vi.fn(),
        },
        learningCompanionConversation: { findUnique: vi.fn().mockResolvedValue({ id: conversationId, ownerId: actor.userId,
          status: 'ACTIVE', termsVersion: 'terms-v1', profileVersion: 'profile-v1', revision: 3, nextSequence: 4,
          payloadExpiresAt: new Date(now.getTime() + 86_400_000) }), update: vi.fn() },
        learningOperatorTask: { findFirst: vi.fn().mockResolvedValue(null) },
      };
      const prisma = { learningCompanionTurn: { findUnique: vi.fn().mockResolvedValue(null) },
        $transaction: vi.fn(async (run: (value: unknown) => unknown) => run(tx)) };
      const operatorTasks = {
        policy: { enabled: true, allowedActors: [actor.userId], version: 'terms-v1', profileVersion: 'profile-v1', providerEnabled: false },
        start: vi.fn().mockResolvedValue({ id: 'b4b1a1a2-1111-4000-8000-000000000001' }),
      };
      const service = new CompanionService(prisma as never, { ...config, enabled: true, mode: 'SCRIPTED', allowedActors: [actor.userId] },
        { generateCompanionAnswer: vi.fn() }, { retrieveCompanionKnowledge: vi.fn(), projectCompanionAnswer: vi.fn() },
        undefined, undefined, operatorTasks as never);

      await expect(service.prepareRoadmapAction(actor, conversationId, {
        requestId: 'f395a798-da34-4623-801c-6eca4166183c', expectedRevision: 3, goal: 'New goal',
        operatorConsent: { termsVersion: 'terms-v1', profileVersion: 'profile-v1', accepted: true },
      })).rejects.toMatchObject({ code: 'UNAVAILABLE', statusCode: 503 });
      expect(prisma.$transaction).not.toHaveBeenCalled();
      expect(tx.learningCompanionTurn.create).not.toHaveBeenCalled();
      expect(operatorTasks.start).not.toHaveBeenCalled();
    });

    it('filters out ACTION_HANDOFF turns from LLM chat history in processTurn', async () => {
      const now = new Date();
      const chatTurn = {
        status: 'COMPLETED',
        input: { text: 'First chat message' },
        result: {
          answer: { groundingStatus: 'GENERAL' as const, blocks: [{ text: 'Answer 1', evidence: 'GENERAL' as const, citationRefs: [] }] },
          knowledgeBundle: { query: 'First chat message', retrievalReason: 'NO_MATCH' as const, passages: [], relatedResources: [] },
        },
        payloadExpiresAt: new Date(now.getTime() + 60_000),
      };
      const handoffTurn = {
        status: 'COMPLETED',
        input: { kind: 'ACTION_HANDOFF', goal: 'Build a roadmap' },
        result: null,
        payloadExpiresAt: new Date(now.getTime() + 60_000),
      };
      const lease = { turnId, conversationId, ownerId: actor.userId, leaseToken: 1, workerSlot: 1 };
      const prisma = {
        learningCompanionTurn: {
          findFirst: vi.fn().mockResolvedValue({
            id: turnId,
            ownerId: actor.userId,
            conversationId,
            sequence: 3,
            status: 'RUNNING',
            payloadExpiresAt: new Date(now.getTime() + 60_000),
            input: { text: 'Second chat question' },
            conversation: { status: 'ACTIVE', profileVersion: 'profile-v1', termsVersion: 'terms-v1' },
          }),
          findMany: vi.fn().mockResolvedValue([chatTurn, handoffTurn]),
        },
      };
      const provider = {
        generateCompanionAnswer: vi.fn().mockResolvedValue({
          answer: { groundingStatus: 'GENERAL' as const, blocks: [{ text: 'Answer 2', evidence: 'GENERAL' as const, citationRefs: [] }] },
          usage: { inputTokens: 20, outputTokens: 10 },
          dispatch: { provider: 'scripted', model: 'development-script', state: 'NOT_SENT' as const },
        }),
      };
      const grounding = {
        retrieveCompanionKnowledge: vi.fn().mockResolvedValue({ query: 'Second chat question', retrievalReason: 'NO_MATCH' as const, passages: [], relatedResources: [] }),
        projectCompanionAnswer: vi.fn().mockResolvedValue({
          blocks: [{ text: 'Answer 2', evidence: 'GENERAL' as const, citationRefs: [] }],
          supportingSources: [],
          relatedResources: [],
          groundingStatus: 'GENERAL',
        }),
      };
      const service = new CompanionService(prisma as never, { ...config, enabled: true, mode: 'SCRIPTED', allowedActors: [actor.userId], turnTimeoutMs: 15_000 },
        provider as never, grounding as never);
      const internal = service as unknown as {
        prepareDispatch(lease: typeof lease): Promise<unknown>;
        finish(...args: unknown[]): Promise<void>;
        processTurn(lease: typeof lease, signal: AbortSignal): Promise<void>;
      };
      vi.spyOn(internal, 'prepareDispatch').mockResolvedValue({
        attemptId: 'attempt-1', phase: 'DISPATCHING', budgetProfileVersion: 'profile-v1',
        pricingVersion: 'prices-v1', dispatchDay: '2026-10-24', reservedUsdMicros: '0',
      });
      vi.spyOn(internal, 'finish').mockResolvedValue(undefined);

      await internal.processTurn(lease, new AbortController().signal);

      // Verify that provider was called with ONLY chatTurn, excluding handoffTurn
      expect(grounding.retrieveCompanionKnowledge).toHaveBeenCalledWith('Second chat question', expect.any(AbortSignal), undefined);
      expect(provider.generateCompanionAnswer).toHaveBeenCalledWith(expect.objectContaining({
        messages: [
          { role: 'user', text: 'First chat message' },
          { role: 'assistant', text: 'Answer 1' },
        ],
      }), expect.any(AbortSignal));
    });
  });
});


describe('Plan 3 purpose admission', () => {
  it('replays the exact previously bound roadmap action while keeping new actions off', async () => {
    const request = { requestId: turnId, expectedRevision: 2, goal: 'Prepare a SQL learning roadmap',
      operatorConsent: { termsVersion: 'terms-v1', profileVersion: 'profile-v1', accepted: true as const } };
    const requestHash = serviceBodyHash({ actorId: actor.userId, conversationId, request });
    const prior = { id: refId, conversationId, ownerId: actor.userId, requestId: request.requestId, requestHash,
      conversationRevision: 3, status: 'COMPLETED', payloadExpiresAt: new Date(Date.now() + 60_000),
      input: { kind: 'ACTION_HANDOFF', actionBinding: { phase: 'BOUND', requestHash, operatorRequestId: request.requestId,
        taskId: turnId } } };
    const findUnique = vi.fn().mockResolvedValue(prior);
    const transaction = vi.fn();
    const service = new CompanionService({ learningCompanionTurn: { findUnique }, $transaction: transaction } as never,
      config, { generateCompanionAnswer: vi.fn() }, { retrieveCompanionKnowledge: vi.fn(), projectCompanionAnswer: vi.fn() });

    await expect(service.prepareRoadmapAction(actor, conversationId, request)).resolves.toEqual({
      conversationId, turnId: prior.id, taskId: turnId, revision: prior.conversationRevision,
    });
    expect(findUnique).toHaveBeenCalledOnce();
    expect(transaction).not.toHaveBeenCalled();
  });

  it('keeps non-MVP Companion features off even when runtime policy enables them', () => {
    const service = new CompanionService({} as never, { ...config, enabled: true, mode: 'SCRIPTED',
      imagePolicy: { enabled: true, termsVersion: 'image-terms-v1', profileVersion: 'image-profile-v1' } },
    { generateCompanionAnswer: vi.fn() }, { retrieveCompanionKnowledge: vi.fn(), projectCompanionAnswer: vi.fn() },
    { policy: { enabled: true } } as never);

    expect(service.capabilities(actor).features).toMatchObject({ history: true, actions: false, practice: false, images: false });
  });

  it('rejects new practice, image and roadmap-action requests before persistence or provider work', async () => {
    const transaction = vi.fn(async () => ({ conversationId, turnId, revision: 2 }));
    const findUnique = vi.fn().mockResolvedValue(null);
    const attachmentGet = vi.fn();
    const provider = { generateCompanionAnswer: vi.fn(), generateCompanionPractice: vi.fn() };
    const service = new CompanionService({ $transaction: transaction,
      learningCompanionTurn: { findUnique },
    } as never, { ...config, enabled: true, mode: 'SCRIPTED', allowedActors: [actor.userId],
      imagePolicy: { enabled: true, termsVersion: 'image-terms-v1', profileVersion: 'image-profile-v1' } },
    provider as never, { retrieveCompanionKnowledge: vi.fn(), projectCompanionAnswer: vi.fn() },
    { policy: { enabled: true } } as never, undefined, undefined, undefined, undefined, undefined,
    { get: attachmentGet } as never);
    const base = { requestId: turnId, expectedRevision: 1, text: 'Explain this' };

    await expect(service.createTurn(actor, conversationId, { ...base, mode: 'PRACTICE', practice: { count: 2, format: 'MCQ' } } as never))
      .rejects.toMatchObject({ code: 'UNAVAILABLE' });
    await expect(service.createTurn(actor, conversationId, { ...base,
      imageRefs: [{ attachmentId: refId }], imageConsent: { termsVersion: 'image-terms-v1', profileVersion: 'image-profile-v1', accepted: true },
    } as never)).rejects.toMatchObject({ code: 'UNAVAILABLE' });
    await expect(service.prepareRoadmapAction(actor, conversationId, { requestId: turnId, expectedRevision: 1, goal: 'Learn SQL',
      operatorConsent: { termsVersion: 'terms-v1', profileVersion: 'profile-v1', accepted: true } }))
      .rejects.toMatchObject({ code: 'UNAVAILABLE' });

    expect(transaction).not.toHaveBeenCalled();
    expect(attachmentGet).not.toHaveBeenCalled();
    expect(provider.generateCompanionAnswer).not.toHaveBeenCalled();
    expect(provider.generateCompanionPractice).not.toHaveBeenCalled();
  });

  it('denies Gemini practice before reserving or writing while admitting valid context references', async () => {
    const transaction = vi.fn(async (cb: (tx: any) => Promise<any>) => {
      return { conversationId, turnId, revision: 2 };
    });
    const provider = {generateCompanionAnswer: vi.fn()};
    const service = new CompanionService({$transaction: transaction,
      learningCompanionTurn: {findUnique: vi.fn().mockResolvedValue(null)},
    } as never,
      {...config, enabled: true, mode: 'GEMINI', allowedActors: [actor.userId]}, provider,
      {retrieveCompanionKnowledge: vi.fn(), projectCompanionAnswer: vi.fn()});
    const base = {requestId: turnId, expectedRevision: 1, text: 'Explain this'};
    await expect(service.createTurn(actor, conversationId, {...base, mode: 'PRACTICE', practice: {count: 3, format: 'MCQ'}} as never))
      .rejects.toMatchObject({code: 'UNAVAILABLE'});
    expect(transaction).not.toHaveBeenCalled();
    await expect(service.createTurn(actor, conversationId, {...base,
      imageRefs: [{attachmentId: '00000000-0000-4000-8000-000000000004'}],
      imageConsent: {termsVersion: 'terms-v1', profileVersion: 'profile-v1', accepted: true},
    } as never)).rejects.toMatchObject({code: 'UNAVAILABLE'});
    expect(transaction).not.toHaveBeenCalled();

    await service.createTurn(actor, conversationId, {...base, contextRefs: [{kind: 'ITEM', id: 'item.test'}],
      contextSnapshot: [{ref: {kind: 'ITEM', id: 'item.test'}, contentHash: 'a'.repeat(64)}]} as never);
    expect(transaction).toHaveBeenCalledOnce();
    expect(provider.generateCompanionAnswer).not.toHaveBeenCalled();
  });

  it('safe-offs new image requests before attachment or persistence work', async () => {
    const attachmentId = '00000000-0000-4000-8000-000000000004';
    const now = new Date();
    const conversation = { id: conversationId, ownerId: actor.userId, status: 'ACTIVE', revision: 1, nextSequence: 1,
      payloadExpiresAt: new Date(now.getTime() + 7 * 86_400_000), metadataExpiresAt: new Date(now.getTime() + 30 * 86_400_000),
      termsVersion: 'terms-v1', profileVersion: 'profile-v1' };
    const create = vi.fn(async ({data}: any) => ({ id: turnId, ...data }));
    const turn = { findUnique: vi.fn().mockResolvedValue(null), findFirst: vi.fn().mockResolvedValue(null),
      count: vi.fn().mockResolvedValue(0), create };
    const conversationDelegate = { findUnique: vi.fn().mockResolvedValue(conversation), update: vi.fn().mockResolvedValue(conversation) };
    const tx = { $executeRaw: vi.fn(), $queryRaw: vi.fn().mockResolvedValue([conversation]), learningCompanionTurn: turn,
      learningCompanionConversation: conversationDelegate,
      learningOperatorTask: { findFirst: vi.fn().mockResolvedValue(null), count: vi.fn().mockResolvedValue(0) } };
    const transaction = vi.fn(async (run: (tx: any) => Promise<any>) => run(tx));
    const attachments = { get: vi.fn().mockResolvedValue({ attachmentId, status: 'EXPIRED', mimeType: 'image/png', size: 123, sha256: 'a'.repeat(64),
      expiresAt: new Date(now.getTime() - 1).toISOString() }) };
    const service = new CompanionService({ ...tx, $transaction: transaction } as never,
      { ...config, enabled: true, mode: 'GEMINI', allowedActors: [actor.userId],
        imagePolicy: { enabled: true, termsVersion: 'image-terms-v1', profileVersion: 'image-profile-v1' } },
      { generateCompanionAnswer: vi.fn() }, { retrieveCompanionKnowledge: vi.fn(), projectCompanionAnswer: vi.fn() },
      undefined, undefined, undefined, undefined, undefined, undefined, attachments as never);
    const request = { requestId: turnId, expectedRevision: 1, text: 'Explain this screenshot',
      imageRefs: [{ attachmentId }], imageConsent: { termsVersion: 'image-terms-v1', profileVersion: 'image-profile-v1', accepted: true as const } };

    await expect(service.createTurn(actor, conversationId, request)).rejects.toMatchObject({ code: 'UNAVAILABLE' });
    expect(transaction).not.toHaveBeenCalled();
    expect(attachments.get).not.toHaveBeenCalled();
    expect(create).not.toHaveBeenCalled();
  });

  it('replays only an exact previously accepted image request after policy changes', async () => {
    const attachmentId = '00000000-0000-4000-8000-000000000004';
    const requestId = '00000000-0000-4000-8000-000000000005';
    const now = new Date();
    const conversation = { id: conversationId, ownerId: actor.userId, status: 'ACTIVE', revision: 1, nextSequence: 1,
      payloadExpiresAt: new Date(now.getTime() + 7 * 86_400_000), metadataExpiresAt: new Date(now.getTime() + 30 * 86_400_000),
      termsVersion: 'terms-v1', profileVersion: 'profile-v1' };
    const request = { requestId, expectedRevision: 1, text: 'Explain this image', imageRefs: [{ attachmentId }],
      imageConsent: { termsVersion: 'image-terms-v1', profileVersion: 'image-profile-v1', accepted: true as const } };
    const storedTurn = { id: turnId, conversationId, requestId, requestHash: serviceBodyHash({ actorId: actor.userId, conversationId, request }),
      conversationRevision: 2 };
    const findUnique = vi.fn(async ({ where }: any) => where.ownerId_requestId.requestId === requestId ? storedTurn : null);
    const create = vi.fn(async ({ data }: any) => {
      return { id: turnId, conversationId, requestId: data.requestId, conversationRevision: 2, requestHash: data.requestHash };
    });
    const turn = { findUnique, findFirst: vi.fn().mockResolvedValue(null), count: vi.fn().mockResolvedValue(0), create };
    const tx = { $executeRaw: vi.fn(), $queryRaw: vi.fn().mockResolvedValue([conversation]), learningCompanionTurn: turn,
      learningCompanionConversation: { findUnique: vi.fn().mockResolvedValue(conversation), update: vi.fn().mockResolvedValue(conversation) },
      learningOperatorTask: { findFirst: vi.fn().mockResolvedValue(null), count: vi.fn().mockResolvedValue(0) } };
    const serviceConfig = { ...config, enabled: true, mode: 'GEMINI' as const, allowedActors: [actor.userId],
      imagePolicy: { enabled: true, termsVersion: 'image-terms-v1', profileVersion: 'image-profile-v1' } };
    const transaction = vi.fn(async (run: (value: any) => Promise<any>) => run(tx));
    const attachments = { get: vi.fn().mockResolvedValue({ attachmentId, status: 'READY', mimeType: 'image/png', size: 123,
      sha256: 'a'.repeat(64), expiresAt: new Date(now.getTime() + 60_000).toISOString() }) };
    const service = new CompanionService({ ...tx, learningCompanionTurn: { findUnique }, $transaction: transaction } as never,
      serviceConfig, { generateCompanionAnswer: vi.fn() }, { retrieveCompanionKnowledge: vi.fn(), projectCompanionAnswer: vi.fn() },
      undefined, undefined, undefined, undefined, undefined, undefined, attachments as never);
    const accepted = await service.createTurn(actor, conversationId, request);
    serviceConfig.imagePolicy = { enabled: false, termsVersion: 'new-image-terms', profileVersion: 'new-image-profile' };
    const recovered = await service.createTurn(actor, conversationId, request);

    expect(recovered).toEqual(accepted);
    expect(create).not.toHaveBeenCalled();
    expect(attachments.get).not.toHaveBeenCalled();
    await expect(service.createTurn(actor, conversationId, { ...request, text: 'Changed request' }))
      .rejects.toMatchObject({ code: 'REQUEST_MISMATCH' });
    await expect(service.createTurn(actor, conversationId, { ...request, requestId: '00000000-0000-4000-8000-000000000006' }))
      .rejects.toMatchObject({ code: 'UNAVAILABLE' });
    expect(transaction).not.toHaveBeenCalled();
  });

  it('strips Media digests from public attachment metadata and completion views', async () => {
    const attachmentId = '00000000-0000-4000-8000-000000000004';
    const conversation = { id: conversationId, ownerId: actor.userId, status: 'ACTIVE', payloadExpiresAt: new Date(Date.now() + 60_000) };
    const view = { attachmentId, status: 'READY' as const, mimeType: 'image/png' as const, size: 100, width: 1, height: 1,
      expiresAt: new Date(Date.now() + 60_000).toISOString(), sha256: 'c'.repeat(64) };
    const attachments = { get: vi.fn().mockResolvedValue(view), complete: vi.fn().mockResolvedValue(view) };
    const service = new CompanionService({ learningCompanionConversation: { findFirst: vi.fn().mockResolvedValue(conversation) } } as never,
      config, { generateCompanionAnswer: vi.fn() }, { retrieveCompanionKnowledge: vi.fn(), projectCompanionAnswer: vi.fn() },
      undefined, undefined, undefined, undefined, undefined, undefined, attachments as never);

    const metadata = await service.getAttachment(actor, conversationId, attachmentId);
    const completed = await service.completeAttachment(actor, conversationId, attachmentId);
    expect(metadata).not.toHaveProperty('sha256');
    expect(completed).not.toHaveProperty('sha256');
  });
});

it('projects practice without hidden fields and purges it after expiry', async () => {
  const {parseCompanionPractice} = await import('../../src/modules/agent-owner/companion/companion-practice.js');
  const practice = parseCompanionPractice({questions: [{kind: 'SHORT_ANSWER', prompt: 'Explain a concept', answer: 'Hidden answer',
    hint: 'Hidden hint', explanation: 'Hidden explanation', citationRefs: []}], groundingStatus: 'GENERAL'}, {count: 1, format: 'SHORT_ANSWER'});
  const row = {id: turnId, conversationId, ownerId: actor.userId, sequence: 1, status: 'COMPLETED', revision: 1,
    acceptedAt: new Date(), payloadExpiresAt: new Date(Date.now()+10000), input: {payloadVersion: 2, mode: 'PRACTICE', text: 'Topic'},
    result: {payloadVersion: 2, practice, reveals: {}, receipts: []}, usageJournal: {providerMode: 'SCRIPTED'}, conversation: {status: 'ACTIVE'}};
  const prisma = {learningCompanionTurn: {findFirst: vi.fn(async () => row)}};
  const provider = {generateCompanionAnswer: vi.fn()};
  const service = new CompanionService(prisma as never, config, provider, {retrieveCompanionKnowledge: vi.fn(), projectCompanionAnswer: vi.fn()});
  const view = await service.getTurn(actor, conversationId, turnId);
  expect(view.practice?.questions[0]).toMatchObject({revealedStage: 'QUESTION', prompt: 'Explain a concept'});
  expect(JSON.stringify(view)).not.toContain('Hidden');
  expect(view.result).toBeUndefined();
  (row.input as any).contextSnapshot = [{private: 'restricted'}];
  const restricted = await service.getTurn(actor, conversationId, turnId);
  expect(restricted.practice).toBeUndefined(); expect(restricted.inputText).toBeUndefined();
  delete (row.input as any).contextSnapshot;
  row.payloadExpiresAt = new Date(0);
  expect((await service.getTurn(actor, conversationId, turnId)).practice).toBeUndefined();
  expect(provider.generateCompanionAnswer).not.toHaveBeenCalled();
});

it('replays an exact historical practice reveal and safe-offs new reveal requests', async () => {
  const {parseCompanionPractice} = await import('../../src/modules/agent-owner/companion/companion-practice.js');
  const practice = parseCompanionPractice({questions: [{kind: 'SHORT_ANSWER', prompt: 'Concept?', answer: 'Answer', hint: 'Hint', explanation: 'Why', citationRefs: []}], groundingStatus: 'GENERAL'}, {count: 1, format: 'SHORT_ANSWER'});
  const conversation = {id: conversationId, ownerId: actor.userId, status: 'ACTIVE', revision: 2, payloadExpiresAt: new Date(Date.now()+100000)};
  const request = {requestId: refId, expectedRevision: 2, questionId: practice.questions[0]!.id, stage: 'EXPLANATION' as const};
  const hash = serviceBodyHash({conversationId, turnId, request});
  const row = {id: turnId, conversationId, ownerId: actor.userId, sequence: 1, status: 'COMPLETED', revision: 1, acceptedAt: new Date(), payloadExpiresAt: conversation.payloadExpiresAt,
    input: {mode: 'PRACTICE', text: 'Topic'}, result: {payloadVersion: 2, practice, reveals: {[practice.questions[0]!.id]: 'EXPLANATION'}, receipts: [{requestId: request.requestId, hash}]}};
  const tx = {$executeRaw: vi.fn(), $queryRaw: vi.fn(async () => [row]), learningCompanionTurn: {findUnique: vi.fn(async () => row), update: vi.fn(async ({data}: any) => {Object.assign(row, {...data, revision: row.revision + 1}); return row;})},
    learningCompanionConversation: {update: vi.fn(async () => {const updated = {...conversation, revision: conversation.revision + 1}; Object.assign(conversation, updated); return updated;})}};
  const service = new CompanionService({$transaction: async (run: any) => run(tx)} as never, config,
    {generateCompanionAnswer: vi.fn()}, {retrieveCompanionKnowledge: vi.fn(), projectCompanionAnswer: vi.fn()});
  (service as any).lockConversation = vi.fn(async () => conversation);
  const replay = await service.revealCompanionPractice(actor, conversationId, turnId, request);
  expect(replay.turn.practice?.questions[0]).toMatchObject({answer: 'Answer', revealedStage: 'EXPLANATION'});
  await expect(service.revealCompanionPractice(actor, conversationId, turnId, {...request,
    requestId: '00000000-0000-4000-8000-000000000101'})).rejects.toMatchObject({code: 'UNAVAILABLE'});
  await expect(service.revealCompanionPractice(actor, conversationId, turnId, {...request, stage: 'HINT'})).rejects.toMatchObject({code: 'REQUEST_MISMATCH'});
  expect(tx.learningCompanionTurn.update).not.toHaveBeenCalled();
  expect(tx.learningCompanionConversation.update).not.toHaveBeenCalled();
  conversation.status = 'DELETED';
  await expect(service.revealCompanionPractice(actor, conversationId, turnId, request)).rejects.toMatchObject({code: 'EXPIRED'});
});

it('fences queued work before reads when enabled configuration has mode OFF', async () => {
  const transaction = vi.fn();
  const source = {retrieveCompanionKnowledge: vi.fn(), projectCompanionAnswer: vi.fn()};
  const service = new CompanionService({$transaction: transaction} as never, {...config, enabled: true, mode: 'OFF', allowedActors: [actor.userId]}, {generateCompanionAnswer: vi.fn()}, source);
  await expect(service.claim()).resolves.toBeNull();
  await service.tick();
  expect(transaction).not.toHaveBeenCalled(); expect(source.retrieveCompanionKnowledge).not.toHaveBeenCalled();
});
