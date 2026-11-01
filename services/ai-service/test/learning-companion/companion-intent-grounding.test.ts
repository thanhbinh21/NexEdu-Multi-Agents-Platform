import { describe, expect, it, vi } from 'vitest';
import { CompanionService, type CompanionLease } from '../../src/learning-companion/companion.service.js';

const conversationId = 'f395a798-da34-4623-801c-6eca4166183c';
const turnId = '80ca9a0c-3f03-4e08-aea8-ece79f82ab10';
const ownerId = 'learner-1';
const activeUntil = () => new Date(Date.now() + 60_000);

function createHarness(options: {
  text: string;
  actionDecision?: unknown;
  queryRoadmaps?: ReturnType<typeof vi.fn>;
  detail?: ReturnType<typeof vi.fn>;
  resolve?: ReturnType<typeof vi.fn>;
  catalog?: () => Promise<unknown>;
  retrievedBundle?: unknown;
  previous?: unknown[];
}): any {
  const row: any = {
    id: turnId, ownerId, conversationId, writerGeneration: 1, leaseToken: 2, workerSlot: 1,
    payloadExpiresAt: activeUntil(), leaseUntil: activeUntil(), status: 'RUNNING', revision: 1, sequence: 2,
    acceptedAt: new Date(), input: { text: options.text }, usageJournal: null, dispatchState: 'NOT_SENT',
    conversation: { id: conversationId, status: 'ACTIVE', payloadExpiresAt: activeUntil(), profileVersion: 'profile-v1', termsVersion: 'terms-v1' },
  };
  const generatedAnswer = { blocks: [{ text: 'Provider response', evidence: 'GENERAL', citationRefs: [] }], groundingStatus: 'GENERAL' };
  const provider = {
    generateCompanionAnswer: vi.fn(async (_input: any) => ({ answer: generatedAnswer,
      actionDecision: options.actionDecision ?? { kind: 'CHAT' }, usage: { inputTokens: 18, outputTokens: 12 },
      dispatch: { provider: 'gemini', model: 'fixture-model', state: 'SENT' } })),
  };
  const ownerQuery = options.queryRoadmaps ?? vi.fn(async () => ({ roadmaps: [] }));
  const contexts: any = {
    queryUserRoadmaps: ownerQuery,
    getUserRoadmapDetail: options.detail ?? vi.fn(async () => { throw new Error('unexpected detail request'); }),
    resolveCompanionContexts: options.resolve ?? vi.fn(async () => ({ contexts: [], rejected: [] })),
  };
  const tx: any = {
    $executeRaw: vi.fn(async () => undefined),
    $queryRaw: vi.fn(async () => []),
    learningCompanionTurn: {
      findUnique: vi.fn(async () => row),
      updateMany: vi.fn(async ({ data }: any) => {
        for (const [key, value] of Object.entries(data)) {
          if (key === 'revision' && typeof value === 'object') row.revision += (value as any).increment;
          else if (key === 'leaseToken' && typeof value === 'object') row.leaseToken += (value as any).increment;
          else if (key === 'result' && value?.constructor?.name === 'DbNull') row.result = null;
          else row[key] = value;
        }
        return { count: 1 };
      }),
    },
  };
  const prisma: any = {
    learningCompanionTurn: {
      findFirst: vi.fn(async () => row),
      findUnique: vi.fn(async () => row),
      findMany: vi.fn(async () => options.previous ?? []),
    },
    $transaction: vi.fn(async (callback: (value: unknown) => unknown) => callback(tx)),
  };
  const grounding: any = {
    retrieveCompanionKnowledge: vi.fn(async (query: string) => options.retrievedBundle ?? ({ query, passages: [], relatedResources: [], retrievalReason: 'NO_MATCH' })),
    projectCompanionAnswer: vi.fn(async (answer: any) => ({ ...answer, supportingSources: [], relatedResources: [] })),
  };
  const config: any = {
    enabled: true, mode: 'GEMINI', reason: 'READY', policyVersion: 'policy-v1', profileVersion: 'profile-v1', termsVersion: 'terms-v1',
    allowedActors: [], maxSlots: 1, maxLiveJobs: 2, turnsPerActorDay: null, turnsPerProfileDay: null,
    payloadRetentionMs: 60_000, metadataRetentionMs: 60_000, leaseMs: 60_000, turnTimeoutMs: 10_000, retrievalTimeoutMs: 2_000,
  };
  const catalog = options.catalog ?? vi.fn(async () => ({ dataset: { roadmaps: [], items: [] } }));
  const service: any = new CompanionService(prisma, config, provider, grounding, async () => {}, undefined, contexts, catalog as any);
  const lease: CompanionLease = { turnId, conversationId, ownerId, leaseToken: row.leaseToken, workerSlot: 1, writerGeneration: 1 };
  return { service, row, provider, ownerQuery, contexts, grounding, catalog, lease };
}

const roadmapSummary = { id: '5748d044-4b56-41c4-b057-63e92dde44ac', title: 'Backend Developer', status: 'ACTIVE', revision: 4, itemCount: 2, updatedAt: '2026-10-31T00:00:00.000Z' };

describe('Companion intent routing and current-context grounding', () => {
  it('routes a Docker append through a server-validated typed proposal without performing a write', async () => {
    const queryRoadmaps = vi.fn(async () => ({ roadmaps: [roadmapSummary] }));
    const catalog = vi.fn(async () => ({ dataset: { roadmaps: [
      { id: 'skill.docker', kind: 'SKILL_BASED', status: 'SUPPORTED', title: 'Docker', description: 'Containerized applications', groups: [], placements: [], relations: [] },
    ], items: [] } }));
    const actionDecision = { kind: 'PREPARE_ROADMAP', destination: { kind: 'APPEND', roadmapId: roadmapSummary.id, skillRoadmapId: 'skill.docker' } };
    const harness = createHarness({ text: 'Thêm Docker vào roadmap Backend Developer của tôi', actionDecision, queryRoadmaps, catalog });

    await harness.service.processTurn(harness.lease, new AbortController().signal);

    expect(queryRoadmaps).toHaveBeenCalledOnce();
    expect(catalog).toHaveBeenCalledOnce();
    expect(harness.provider.generateCompanionAnswer.mock.calls[0]?.[0].actionOptions).toEqual({
      ownedRoadmaps: [{ roadmapId: roadmapSummary.id, title: 'Backend Developer', status: 'ACTIVE', revision: 4 }],
      publicSkills: [{ skillRoadmapId: 'skill.docker', title: 'Docker', status: 'SUPPORTED' }],
    });
    const view = await harness.service.turnView(harness.row, 'ACTIVE', new AbortController().signal);
    expect(view.status).toBe('COMPLETED');
    expect(view.actionDecision).toEqual(actionDecision);
    expect(view.result.actionDecision).toEqual(actionDecision);
    expect(harness.row.dispatchState).toBe('SENT');
  });

  it('fails closed when multiple owned roadmaps make an append target ambiguous', async () => {
    const queryRoadmaps = vi.fn(async () => ({ roadmaps: [roadmapSummary,
      { ...roadmapSummary, id: '140cae56-67e5-4d50-a550-d3f4b3754549', title: 'Data Engineer' }] }));
    const catalog = vi.fn(async () => ({ dataset: { roadmaps: [
      { id: 'skill.docker', kind: 'SKILL_BASED', status: 'SUPPORTED', title: 'Docker', description: '', groups: [], placements: [], relations: [] },
    ], items: [] } }));
    const harness = createHarness({ text: 'Add Docker to my roadmap', queryRoadmaps, catalog,
      actionDecision: { kind: 'PREPARE_ROADMAP', destination: { kind: 'APPEND', roadmapId: roadmapSummary.id, skillRoadmapId: 'skill.docker' } } });

    await harness.service.processTurn(harness.lease, new AbortController().signal);

    expect(harness.provider.generateCompanionAnswer.mock.calls[0]?.[0].actionOptions.ownedRoadmaps).toEqual([]);
    expect(harness.row.status).toBe('FAILED');
    expect(harness.row.reason).toBe('PROVIDER_RESPONSE_INVALID');
    expect(harness.row.result).toBeNull();
  });

  it('keeps a personal read failed when the owner is unavailable instead of returning an empty list', async () => {
    const queryRoadmaps = vi.fn(async () => { throw new Error('owner unavailable'); });
    const harness = createHarness({ text: 'Show my personal roadmaps', actionDecision: { kind: 'READ_MY_ROADMAPS' }, queryRoadmaps });

    await harness.service.processTurn(harness.lease, new AbortController().signal);

    expect(harness.provider.generateCompanionAnswer).toHaveBeenCalledOnce();
    expect(queryRoadmaps).toHaveBeenCalledOnce();
    expect(harness.row.status).toBe('FAILED');
    expect(harness.row.reason).toBe('SOURCE_UNAVAILABLE');
    expect(harness.row.dispatchState).toBe('SENT');
    expect(harness.row.result).toBeNull();
  });

  it('returns only the actual owner roadmap list after the model selects the personal-read tool', async () => {
    const queryRoadmaps = vi.fn(async () => ({ roadmaps: [roadmapSummary] }));
    const harness = createHarness({ text: 'Show my personal roadmaps', actionDecision: { kind: 'READ_MY_ROADMAPS' }, queryRoadmaps });

    await harness.service.processTurn(harness.lease, new AbortController().signal);
    const view = await harness.service.turnView(harness.row, 'ACTIVE', new AbortController().signal);

    expect(queryRoadmaps.mock.invocationCallOrder[0]).toBeGreaterThan(harness.provider.generateCompanionAnswer.mock.invocationCallOrder[0]);
    expect(harness.provider.generateCompanionAnswer.mock.calls[0]?.[0]).not.toHaveProperty('actionOptions');
    expect(view.status).toBe('COMPLETED');
    expect(view.actionDecision).toEqual({ kind: 'READ_MY_ROADMAPS' });
    expect(view.result.blocks[0]?.text).toContain('Backend Developer');
    expect(view.result.blocks[0]?.text).not.toContain('chưa có lộ trình');
  });

  it('does not fetch or send private roadmap choices for a general chat turn', async () => {
    const harness = createHarness({ text: 'What is Docker?' });

    await harness.service.processTurn(harness.lease, new AbortController().signal);

    expect(harness.ownerQuery).not.toHaveBeenCalled();
    expect(harness.catalog).not.toHaveBeenCalled();
    expect(harness.provider.generateCompanionAnswer.mock.calls[0]?.[0]).not.toHaveProperty('actionOptions');
  });

  it.each(['How do I add Docker to my roadmap?', "Don't add Docker to my roadmap; explain Docker."])(
    'does not load private action options for non-action request: %s', async (text) => {
      const harness = createHarness({ text });

      await harness.service.processTurn(harness.lease, new AbortController().signal);

      expect(harness.ownerQuery).not.toHaveBeenCalled();
      expect(harness.provider.generateCompanionAnswer.mock.calls[0]?.[0]).not.toHaveProperty('actionOptions');
    });

  it('keeps the previous context snapshot intact while only the newly selected roadmap reaches the provider', async () => {
    const previousContextRef = { kind: 'MY_ROADMAP', id: '140cae56-67e5-4d50-a550-d3f4b3754549' } as const;
    const currentContextRef = { kind: 'MY_ROADMAP', id: roadmapSummary.id } as const;
    const previous = [{ input: { text: 'What is old content?', contextRefs: [previousContextRef] }, result: {
      answer: { blocks: [{ text: 'old answer', evidence: 'GENERAL', citationRefs: [] }], groundingStatus: 'GENERAL' },
      knowledgeBundle: { query: 'old', passages: [], relatedResources: [], retrievalReason: 'NO_MATCH' },
      contextSummary: [{ ref: previousContextRef, title: 'Old roadmap', providerDisposition: 'ELIGIBLE' }],
    }, status: 'COMPLETED', payloadExpiresAt: activeUntil() }];
    const contentHash = 'a'.repeat(64);
    const resolution = { contexts: [{ ref: currentContextRef, title: 'Current Backend Roadmap', scope: 'Backend foundations',
      freshness: { contentHash, roadmapRevision: 4 }, readable: true, providerDisposition: 'ELIGIBLE', omittedFields: [], sourceSummary: [] }], rejected: [] };
    const resolve = vi.fn(async () => resolution);
    const detail = vi.fn(async () => ({ id: roadmapSummary.id, title: 'Current Backend Roadmap', status: 'ACTIVE', revision: 4,
      groups: [{ title: 'Foundations', order: 1 }],
      items: [{ itemId: 'skill.http', title: 'HTTP', summary: 'Request and response basics', groupTitle: 'Foundations', order: 1, prerequisites: [] }],
    }));
    const harness = createHarness({ text: 'What is HTTP?', previous, resolve, detail });
    harness.row.input = { text: 'What is HTTP?', contextRefs: [currentContextRef],
      contextSnapshot: [{ ref: currentContextRef, contentHash, roadmapRevision: 4 }] };

    await harness.service.processTurn(harness.lease, new AbortController().signal);

    const sentInput = harness.provider.generateCompanionAnswer.mock.calls[0]?.[0];
    expect(resolve).toHaveBeenCalledTimes(3);
    expect(detail).toHaveBeenCalledTimes(3);
    expect(sentInput.passages.map((passage: any) => passage.text).join('\n')).toContain('Current Backend Roadmap');
    expect(sentInput.passages.map((passage: any) => passage.text).join('\n')).not.toContain('Old roadmap');
    expect(sentInput.passages.every((passage: any) => passage.target.kind === 'CONTEXT'
      && passage.target.ref.kind === 'MY_ROADMAP' && !('sourceIds' in passage))).toBe(true);
    expect(sentInput.messages).toEqual([]);
    expect(previous[0]).toMatchObject({ input: { contextRefs: [previousContextRef] }, result: { contextSummary: [{ title: 'Old roadmap' }] } });
  });

  it('fails a grounded context turn if the owner source changes while the provider is running', async () => {
    const currentContextRef = { kind: 'MY_ROADMAP', id: roadmapSummary.id } as const;
    const contentHash = 'e'.repeat(64);
    const resolution = { contexts: [{ ref: currentContextRef, title: 'Current Backend Roadmap', scope: 'Backend foundations',
      freshness: { contentHash, roadmapRevision: 4 }, readable: true, providerDisposition: 'ELIGIBLE', omittedFields: [], sourceSummary: [] }], rejected: [] };
    const changed = { ...resolution, contexts: [{ ...resolution.contexts[0], freshness: { contentHash: 'f'.repeat(64), roadmapRevision: 5 } }] };
    const resolve = vi.fn().mockResolvedValueOnce(resolution).mockResolvedValueOnce(resolution).mockResolvedValueOnce(changed);
    const harness = createHarness({ text: 'What is HTTP?', resolve,
      detail: vi.fn(async () => ({ id: roadmapSummary.id, title: 'Current Backend Roadmap', status: 'ACTIVE', revision: 4,
        groups: [{ title: 'Foundations', order: 1 }],
        items: [{ itemId: 'skill.http', title: 'HTTP', summary: 'Request and response basics', groupTitle: 'Foundations', order: 1, prerequisites: [] }],
      })) });
    harness.row.input = { text: 'What is HTTP?', contextRefs: [currentContextRef],
      contextSnapshot: [{ ref: currentContextRef, contentHash, roadmapRevision: 4 }] };

    await harness.service.processTurn(harness.lease, new AbortController().signal);

    expect(harness.provider.generateCompanionAnswer).toHaveBeenCalledOnce();
    expect(harness.row.status).toBe('FAILED');
    expect(harness.row.reason).toBe('SOURCE_UNAVAILABLE');
    expect(harness.row.dispatchState).toBe('SENT');
    expect(harness.row.result).toBeNull();
  });

  it.each(['SOURCE_UNAVAILABLE', 'MATCH'] as const)('uses only the validated selected context when general retrieval is %s', async (retrievalReason) => {
    const currentContextRef = { kind: 'MY_ROADMAP', id: roadmapSummary.id } as const;
    const contentHash = 'd'.repeat(64);
    const resolution = { contexts: [{ ref: currentContextRef, title: 'Current Backend Roadmap', scope: 'Backend foundations',
      freshness: { contentHash, roadmapRevision: 4 }, readable: true, providerDisposition: 'ELIGIBLE', omittedFields: [], sourceSummary: [] }], rejected: [] };
    const unrelatedPassage = { refId: '33333333-3333-4333-8333-333333333333', target: { kind: 'ITEM', itemId: 'skill.unrelated' },
      locator: 'item.summary', text: 'Unrelated public roadmap material', contentHash, retrievedAt: new Date().toISOString(),
      sourceIds: ['source.unrelated'], access: 'PUBLIC', providerUseEligible: true };
    const harness = createHarness({ text: 'What is HTTP?', resolve: vi.fn(async () => resolution),
      detail: vi.fn(async () => ({ id: roadmapSummary.id, title: 'Current Backend Roadmap', status: 'ACTIVE', revision: 4,
        groups: [{ title: 'Foundations', order: 1 }],
        items: [{ itemId: 'skill.http', title: 'HTTP', summary: 'Request and response basics', groupTitle: 'Foundations', order: 1, prerequisites: [] }],
      })), retrievedBundle: { query: 'What is HTTP?', passages: retrievalReason === 'MATCH' ? [unrelatedPassage] : [],
        relatedResources: [], retrievalReason } });
    harness.row.input = { text: 'What is HTTP?', contextRefs: [currentContextRef],
      contextSnapshot: [{ ref: currentContextRef, contentHash, roadmapRevision: 4 }] };

    await harness.service.processTurn(harness.lease, new AbortController().signal);

    const sentInput = harness.provider.generateCompanionAnswer.mock.calls[0]?.[0];
    expect(sentInput.retrievalReason).toBe('MATCH');
    expect(sentInput.passages.length).toBeGreaterThan(0);
    expect(sentInput.passages.map((passage: any) => passage.text).join('\n')).toContain('Current Backend Roadmap');
    expect(sentInput.passages.map((passage: any) => passage.text).join('\n')).not.toContain('Unrelated public roadmap material');
  });

  it('retains same-context follow-up history only while the selected owner snapshot still matches', async () => {
    const currentContextRef = { kind: 'MY_ROADMAP', id: roadmapSummary.id } as const;
    const contentHash = 'b'.repeat(64);
    const contextSnapshot = [{ ref: currentContextRef, contentHash, roadmapRevision: 4 }];
    const previous = [{ input: { text: 'What did I ask about?', contextRefs: [currentContextRef], contextSnapshot }, result: {
      answer: { blocks: [{ text: 'Earlier answer', evidence: 'GENERAL', citationRefs: [] }], groundingStatus: 'GENERAL' },
      knowledgeBundle: { query: 'earlier', passages: [], relatedResources: [], retrievalReason: 'NO_MATCH' },
      contextSummary: [{ ref: currentContextRef, title: 'Current Backend Roadmap', providerDisposition: 'ELIGIBLE' }],
    }, status: 'COMPLETED', payloadExpiresAt: activeUntil() }];
    const resolution = { contexts: [{ ref: currentContextRef, title: 'Current Backend Roadmap', scope: 'Backend foundations',
      freshness: { contentHash, roadmapRevision: 4 }, readable: true, providerDisposition: 'ELIGIBLE', omittedFields: [], sourceSummary: [] }], rejected: [] };
    const harness = createHarness({ text: 'Can you explain that part?', previous, resolve: vi.fn(async () => resolution),
      detail: vi.fn(async () => ({ id: roadmapSummary.id, title: 'Current Backend Roadmap', status: 'ACTIVE', revision: 4,
        groups: [], items: [] })) });
    harness.row.input = { text: 'Can you explain that part?', contextRefs: [currentContextRef], contextSnapshot };

    await harness.service.processTurn(harness.lease, new AbortController().signal);

    expect(harness.provider.generateCompanionAnswer.mock.calls[0]?.[0].messages).toContainEqual({ role: 'user', text: 'What did I ask about?' });
    expect(previous[0]).toMatchObject({ input: { contextSnapshot }, result: { contextSummary: [{ title: 'Current Backend Roadmap' }] } });
  });

  it('removes selected-context history and passages after the learner clears context', async () => {
    const previousContextRef = { kind: 'MY_ROADMAP', id: roadmapSummary.id } as const;
    const previousContextSnapshot = [{ ref: previousContextRef, contentHash: 'c'.repeat(64), roadmapRevision: 4 }];
    const previous = [{ input: { text: 'What is HTTP in this roadmap?', contextRefs: [previousContextRef], contextSnapshot: previousContextSnapshot }, result: {
      answer: { blocks: [{ text: 'Old context answer', evidence: 'GENERAL', citationRefs: [] }], groundingStatus: 'GENERAL' },
      knowledgeBundle: { query: 'earlier', passages: [], relatedResources: [], retrievalReason: 'NO_MATCH' },
      contextSummary: [{ ref: previousContextRef, title: 'Current Backend Roadmap', providerDisposition: 'ELIGIBLE' }],
    }, status: 'COMPLETED', payloadExpiresAt: activeUntil() }];
    const harness = createHarness({ text: 'What about it?', previous });

    await harness.service.processTurn(harness.lease, new AbortController().signal);

    const sentInput = harness.provider.generateCompanionAnswer.mock.calls[0]?.[0];
    expect(sentInput.messages).toEqual([]);
    expect(sentInput.passages).toEqual([]);
    expect(previous[0]).toMatchObject({ input: { contextRefs: [previousContextRef], contextSnapshot: previousContextSnapshot } });
  });
});
