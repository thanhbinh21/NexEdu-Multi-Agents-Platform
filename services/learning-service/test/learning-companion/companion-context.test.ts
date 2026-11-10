import { describe, expect, it, vi } from 'vitest';
import { CompanionContextResolver } from '../../src/agent-owner/learning-companion/companion-context.js';
import type { TaskActor } from '../../src/agent-owner/learning-operator/operator-task.service.js';

const actor: TaskActor = { userId: 'b4b1a1a2-1111-4000-8000-000000000001', userRole: 'learner', traceId: 'trace-1' };
const signal = new AbortController().signal;

describe('Companion context resolver', () => {
  it('excludes private roadmap placements, notes, and URLs from the local preview projection', async () => {
    const getRoadmap = vi.fn().mockResolvedValue({
      id: 'b4b1a1a2-1111-4000-8000-000000000002', title: 'My Backend Plan', status: 'ACTIVE', revision: 4,
      document: { placements: [
        { id: 'public-place', ref: { kind: 'CANONICAL', itemId: 'new-catalog-item' } },
        { id: 'private-place', ref: { kind: 'PRIVATE', privateItemId: 'private-item' } },
      ], privateItems: [{ id: 'private-item', title: 'secret private title', url: 'https://private.example.test' }] },
      progress: { notes: { 'private-place': 'private learner note' }, statuses: { 'private-place': 'DONE' } },
    });
    const resolver = new CompanionContextResolver({
      roadmaps: { list: vi.fn(), get: getRoadmap },
      catalog: vi.fn(), publicItem: vi.fn(),
    });

    const result = await resolver.resolveCompanionContexts(actor, [{ kind: 'MY_ROADMAP', id: 'b4b1a1a2-1111-4000-8000-000000000002' }], signal);

    expect(result.contexts[0]).toMatchObject({ providerDisposition: 'ELIGIBLE', omittedFields: expect.arrayContaining(['private placements', 'notes', 'URLs', 'progress']) });
    expect(JSON.stringify(result)).not.toContain('secret private title');
    expect(JSON.stringify(result)).not.toContain('private.example.test');
    expect(JSON.stringify(result)).not.toContain('private learner note');
    expect(result.contexts[0]?.freshness.roadmapRevision).toBe(4);
  });

  it('sends only public canonical Items and public relationships in a My Roadmap provider passage', async () => {
    const roadmapId = 'b4b1a1a2-1111-4000-8000-000000000002';
    const privateItemId = 'b4b1a1a2-1111-4000-8000-000000000009';
    const privatePlacementId = `private.${privateItemId}`;
    const publicItems = [
      { id: 'item.sql', title: 'SQL', summary: 'Relational query basics', content: { sourceIds: [] } },
      { id: 'item.docker', title: 'Docker', summary: 'Container fundamentals', content: { sourceIds: [] } },
    ];
    const getRoadmap = vi.fn().mockResolvedValue({
      id: roadmapId, title: 'Backend plan', status: 'ACTIVE', revision: 4,
      document: {
        planNote: 'private plan note',
        groups: [{ id: 'local-group', title: 'Backend basics', order: 0 }],
        placements: [
          { id: 'public.sql', ref: { kind: 'CANONICAL', itemId: 'item.sql' }, groupId: 'local-group', order: 0 },
          { id: privatePlacementId, ref: { kind: 'PRIVATE', privateItemId }, groupId: 'local-group', order: 1 },
          { id: 'public.docker', ref: { kind: 'CANONICAL', itemId: 'item.docker' }, groupId: 'local-group', order: 2 },
        ],
        relations: [
          { id: 'local-edge-public', type: 'PREREQUISITE', fromPlacementId: 'public.sql', toPlacementId: 'public.docker', reason: 'private edge note' },
          { id: 'local-edge-private', type: 'PREREQUISITE', fromPlacementId: privatePlacementId, toPlacementId: 'public.docker', reason: 'private edge note' },
        ],
        branches: [], choiceSets: [],
        privateItems: [{ id: privateItemId, title: 'Private project', description: 'private description', link: { kind: 'EXTERNAL', url: 'https://private.example.test' } }],
      },
    });
    const resolver = new CompanionContextResolver({
      roadmaps: { list: vi.fn(), get: getRoadmap },
      catalog: vi.fn().mockResolvedValue({ dataset: { items: publicItems, roadmaps: [{ id: 'roadmap.public', kind: 'ROLE_BASED', status: 'SUPPORTED', placements: publicItems.map((item, order) => ({ id: `catalog.${order}`, itemId: item.id, groupId: 'public', order })) }] } }),
      publicItem: vi.fn(),
    });
    const ref = { kind: 'MY_ROADMAP' as const, id: roadmapId };
    const context = await resolver.resolveCompanionContexts(actor, [ref], signal);
    const projection = await resolver.buildCompanionContextProjection(actor, [ref], [{
      ref, contentHash: context.contexts[0]!.freshness.contentHash, roadmapRevision: context.contexts[0]!.freshness.roadmapRevision,
    }], signal);
    expect(projection.passages).toHaveLength(1);
    expect(projection.passages[0]?.text).toContain('SQL');
    expect(projection.passages[0]?.text).toContain('Docker');
    expect(projection.passages[0]?.text).toContain('SQL là môn tiên quyết cần học trước Docker');
    for (const privateValue of [roadmapId, privateItemId, privatePlacementId, 'public.sql', 'public.docker', 'local-edge-public', 'local-edge-private', 'private plan note', 'private edge note', 'Private project', 'private description', 'private.example.test']) {
      expect(JSON.stringify(projection.passages)).not.toContain(privateValue);
    }
    expect(projection.passages[0]?.sourceIds).toEqual(['item.sql', 'item.docker']);
    expect(projection.passages[0]?.target.itemId).toBe('item.sql');
  });

  it('follows current published catalog IDs and marks the public lane local-only', async () => {
    const catalog = vi.fn().mockResolvedValue({ dataset: {
      items: [{ id: 'new-course-owned-id', title: 'Current Java Basics', summary: 'Current published summary', content: { sourceIds: ['source-1'] } }],
      roadmaps: [{ id: 'roadmap-1', slug: 'java', kind: 'ROLE_BASED', title: 'Java', status: 'SUPPORTED', placements: [{ itemId: 'new-course-owned-id' }] }],
    } });
    const publicItem = vi.fn().mockResolvedValue({ item: { id: 'new-course-owned-id', title: 'Current Java Basics', summary: 'Current published summary', content: { sourceIds: ['source-1'] } }, sources: [], resources: [], resourceMappings: [] });
    const resolver = new CompanionContextResolver({ roadmaps: { list: vi.fn(), get: vi.fn() }, catalog, publicItem });

    const result = await resolver.resolveCompanionContexts(actor, [{ kind: 'ITEM', id: 'new-course-owned-id' }], signal);

    expect(result).toMatchObject({ contexts: [{ title: 'Current Java Basics', providerDisposition: 'ELIGIBLE' }], rejected: [] });
    expect(catalog).toHaveBeenCalledTimes(1);
    expect(publicItem).toHaveBeenCalledWith('new-course-owned-id', signal);
  });

  it('resolves only current public Role roadmaps as bounded local-only context', async () => {
    const catalog = vi.fn().mockResolvedValue({ dataset: { items: [], roadmaps: [
      { id: 'backend-role', slug: 'backend-engineer', kind: 'ROLE_BASED', title: 'Backend Engineer', description: 'Build backend services', status: 'SUPPORTED', placements: [] },
      { id: 'sql-skill', slug: 'sql-basics', kind: 'SKILL_BASED', title: 'SQL Basics', description: 'Relational queries', status: 'SUPPORTED', placements: [] },
      { id: 'old-role', slug: 'old-role', kind: 'ROLE_BASED', title: 'Old Role', description: 'Retired', status: 'RETIRED', placements: [] },
    ] } });
    const publicItem = vi.fn();
    const resolver = new CompanionContextResolver({ roadmaps: { list: vi.fn(), get: vi.fn() }, catalog, publicItem });

    const result = await resolver.resolveCompanionContexts(actor, [
      { kind: 'PUBLIC_ROADMAP', id: 'backend-role' },
      { kind: 'PUBLIC_ROADMAP', id: 'sql-skill' },
      { kind: 'PUBLIC_ROADMAP', id: 'old-role' },
    ], signal);

    expect(result.contexts).toEqual([expect.objectContaining({
      ref: { kind: 'PUBLIC_ROADMAP', id: 'backend-role' }, title: 'Backend Engineer',
      providerDisposition: 'ELIGIBLE', sourceSummary: [{ id: 'backend-role', kind: 'ROADMAP', locator: 'published Role roadmap metadata' }],
    })]);
    expect(result.rejected).toEqual([{ index: 1, reason: 'NOT_FOUND_OR_UNAVAILABLE' }, { index: 2, reason: 'NOT_FOUND_OR_UNAVAILABLE' }]);
    expect(publicItem).not.toHaveBeenCalled();
  });

  it('rejects changed snapshots and keeps the source policy off after a fresh resolve', async () => {
    const item = { id: 'new-course-owned-id', title: 'Current Java Basics', summary: 'Current published summary', content: { sourceIds: ['source-1'] } };
    const resolver = new CompanionContextResolver({
      roadmaps: { list: vi.fn(), get: vi.fn() },
      catalog: vi.fn().mockResolvedValue({ dataset: { items: [item], roadmaps: [{ id: 'roadmap-1', kind: 'ROLE_BASED', status: 'SUPPORTED', placements: [{ itemId: item.id }] }] } }),
      publicItem: vi.fn().mockResolvedValue({ item, sources: [], resources: [], resourceMappings: [] }),
    });
    const ref = { kind: 'ITEM', id: item.id } as const;
    const current = await resolver.resolveCompanionContexts(actor, [ref], signal);
    const expected = [{ ref, contentHash: current.contexts[0]!.freshness.contentHash }];

    await expect(resolver.buildCompanionContextProjection(actor, [ref], [{ ...expected[0]!, contentHash: '0'.repeat(64) }], signal))
      .rejects.toMatchObject({ code: 'CONTEXT_STALE', status: 409 });
    const projection = await resolver.buildCompanionContextProjection(actor, [ref], expected, signal);
    expect(projection.passages.length).toBeGreaterThan(0);
    expect(projection.lineage).toHaveLength(1);
  });

  it('uses the exact lesson resolver but excludes lesson text from the local context DTO', async () => {
    const resolveLesson = vi.fn().mockResolvedValue({
      enrollmentId: 'b4b1a1a2-1111-4000-8000-000000000003', courseId: 'b4b1a1a2-1111-4000-8000-000000000004',
      courseVersionId: 'b4b1a1a2-1111-4000-8000-000000000005', lessonVersionId: 'b4b1a1a2-1111-4000-8000-000000000006',
      stableLessonKey: 'intro', title: 'Introduction', kind: 'ARTICLE', contentHash: 'a'.repeat(64),
      fragments: [{ locator: 'article', text: 'private lesson body', sourceKind: 'ARTICLE', contentHash: 'b'.repeat(64) }],
      providerUse: { eligible: false, basisIds: [] },
    });
    const ref = { kind: 'LESSON', courseId: 'b4b1a1a2-1111-4000-8000-000000000004', lessonId: 'intro' } as const;
    const resolver = new CompanionContextResolver({ roadmaps: { list: vi.fn(), get: vi.fn() }, catalog: vi.fn(), publicItem: vi.fn(), resolveLesson });

    const result = await resolver.resolveCompanionContexts(actor, [ref], signal);

    expect(resolveLesson).toHaveBeenCalledWith(actor, ref, signal);
    expect(result.contexts[0]).toMatchObject({ title: 'Introduction', providerDisposition: 'LOCAL_ONLY' });
    expect(JSON.stringify(result)).not.toContain('private lesson body');
  });
});

describe('Companion My Roadmap Chat Integration', () => {
  const conversationId = 'c6d087ea-8bd2-4c44-aeb3-4e5d8d9a4210';
  const turnId = 'a70f660c-4730-4cad-a89b-a1839a684af0';
  const roadmapId = 'b4b1a1a2-1111-4000-8000-000000000002';
  const companionConfig = {
    enabled: true, mode: 'SCRIPTED' as const, reason: 'READY' as const, policyVersion: 'test-v1', profileVersion: 'profile-v1',
    termsVersion: 'terms-v1', allowedActors: [actor.userId], maxSlots: 2, maxLiveJobs: 20, turnsPerActorDay: 20,
    turnsPerProfileDay: 200, payloadRetentionMs: 7 * 86_400_000, metadataRetentionMs: 30 * 86_400_000,
    leaseMs: 30_000, turnTimeoutMs: 90_000, retrievalTimeoutMs: 3_000,
  };

  const mockRoadmap = {
    id: roadmapId,
    title: 'Lộ trình Backend Golang',
    status: 'ACTIVE' as const,
    revision: 3,
    sourceRoadmapId: null,
    document: {
      planNote: 'Ghi chú mật của học viên',
      groups: [{ id: 'group-1', title: 'Nền tảng', kind: 'CORE' }],
      placements: [
        { id: 'place-1', groupId: 'group-1', order: 1, ref: { kind: 'CANONICAL' as const, itemId: 'item-go-basics' } },
        { id: 'place-2', groupId: 'group-1', order: 2, ref: { kind: 'CANONICAL' as const, itemId: 'item-go-concurrency' } },
      ],
      relations: [],
      branches: [],
      choiceSets: [],
      privateItems: [{ id: 'secret-priv', title: 'Khoá học ngoài bí mật', url: 'https://secret.example.test' }],
      skillSources: [{ id: 'skill-1', label: 'Golang', support: 'FULL_ROADMAP' as const, itemIds: ['item-go-basics'] }],
    },
    progress: {
      cursorPlacementId: 'place-2',
      statuses: { 'place-1': 'COMPLETED' as const, 'place-2': 'LEARNING' as const },
      selectedChoices: {},
      skippedPlacementIds: [],
      notes: { 'place-1': 'Ghi chú cá nhân về Go' },
    },
    summary: {
      totalPlacements: 2,
      requiredPlacements: 2,
      completedRequired: 1,
      skippedRequired: 0,
      unavailableRequired: 0,
      unresolvedRequiredChoices: 0,
      percent: 50,
    },
    warnings: [],
    resolutions: [],
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
    archivedAt: null,
  };

  it('allows creating a turn with MY_ROADMAP context reference and stores it in turn input', async () => {
    const { CompanionService } = await import('../../src/agent-owner/learning-companion/companion.service.js');
    let createdTurnData: any = null;
    const conversation = {
      id: conversationId,
      ownerId: actor.userId,
      status: 'ACTIVE',
      revision: 1,
      nextSequence: 1,
      payloadExpiresAt: new Date(Date.now() + 86_400_000),
      metadataExpiresAt: new Date(Date.now() + 86_400_000),
      termsVersion: 'terms-v1',
      profileVersion: 'profile-v1',
    };

    const tx = {
      $executeRaw: vi.fn(),
      $queryRaw: vi.fn().mockResolvedValue([]),
      learningCompanionTurn: {
        findUnique: vi.fn().mockResolvedValue(null),
        findFirst: vi.fn().mockResolvedValue(null),
        count: vi.fn().mockResolvedValue(0),
        create: vi.fn().mockImplementation(async ({ data }: any) => {
          createdTurnData = data;
          return { id: turnId, conversationId, conversationRevision: 2, ...data };
        }),
      },
      learningOperatorTask: {
        findFirst: vi.fn().mockResolvedValue(null),
        count: vi.fn().mockResolvedValue(0),
      },
      learningCompanionConversation: {
        findUnique: vi.fn().mockResolvedValue(conversation),
        update: vi.fn().mockResolvedValue({ ...conversation, revision: 2 }),
      },
    };

    const prisma = {
      learningCompanionTurn: tx.learningCompanionTurn,
      $transaction: vi.fn(async (cb: (t: typeof tx) => Promise<any>) => cb(tx)),
    };

    const service = new CompanionService(
      prisma as never,
      companionConfig,
      { generateCompanionAnswer: vi.fn() },
      { retrieveCompanionKnowledge: vi.fn(), projectCompanionAnswer: vi.fn() },
    );

    const ref = { kind: 'MY_ROADMAP' as const, id: roadmapId };
    const accepted = await service.createTurn(actor, conversationId, {
      requestId: 'f4b1a1a2-1111-4000-8000-000000000001',
      expectedRevision: 1,
      text: 'Tôi nên học gì tiếp theo trong lộ trình này?',
      contextRefs: [ref],
      contextSnapshot: [{ ref, contentHash: 'a'.repeat(64), roadmapRevision: 3 }],
    });

    expect(accepted).toMatchObject({ conversationId, revision: 2 });
    expect(createdTurnData).not.toBeNull();
    expect(createdTurnData.input).toMatchObject({
      contextRefs: [{ kind: 'MY_ROADMAP', id: roadmapId }],
    });
  });

  it('processes turn asking "học gì tiếp" locally and returns next steps without dispatching to provider', async () => {
    const { CompanionService } = await import('../../src/agent-owner/learning-companion/companion.service.js');
    const now = new Date();
    const row = {
      id: turnId,
      ownerId: actor.userId,
      conversationId,
      sequence: 1,
      status: 'RUNNING',
      payloadExpiresAt: new Date(now.getTime() + 60_000),
      input: {
        text: 'Tôi nên học gì tiếp theo trong lộ trình?',
        contextRefs: [{ kind: 'MY_ROADMAP', id: roadmapId }],
      },
      conversation: { status: 'ACTIVE', profileVersion: 'profile-v1', termsVersion: 'terms-v1', payloadExpiresAt: new Date(now.getTime() + 60_000) },
    };

    const prisma = {
      learningCompanionTurn: {
        findFirst: vi.fn().mockResolvedValue(row),
        findMany: vi.fn().mockResolvedValue([]),
      },
    };

    const getRoadmap = vi.fn().mockResolvedValue(mockRoadmap);
    const contextResolver = new CompanionContextResolver({
      roadmaps: { list: vi.fn(), get: getRoadmap },
      catalog: vi.fn().mockResolvedValue({
        dataset: {
          items: [
            { id: 'item-go-basics', title: 'Golang Basics', summary: 'Cơ bản về Go', content: { sourceIds: ['s1'] } },
            { id: 'item-go-concurrency', title: 'Go Concurrency Goroutines', summary: 'Lập trình đồng thời với goroutines và channels', content: { sourceIds: ['s2'] } },
          ],
          roadmaps: [],
        },
      }),
      publicItem: vi.fn(),
    });
    vi.spyOn(contextResolver, 'resolveCompanionContexts').mockResolvedValue({
      contexts: [{
        ref: { kind: 'MY_ROADMAP', id: roadmapId },
        title: 'Lộ trình Backend Golang',
        scope: 'Personal roadmap',
        freshness: { contentHash: 'hash-1', roadmapRevision: 3 },
        readable: true,
        providerDisposition: 'LOCAL_ONLY',
        omittedFields: ['private placements', 'notes', 'URLs', 'progress'],
        sourceSummary: [{ id: roadmapId, kind: 'ROADMAP', locator: 'owner roadmap structure' }],
      }],
      rejected: [],
    });

    const roadmapsMock = {
      get: getRoadmap,
    };

    const provider = { generateCompanionAnswer: vi.fn() };
    const grounding = {
      retrieveCompanionKnowledge: vi.fn(),
      projectCompanionAnswer: vi.fn(),
    };

    const service = new CompanionService(
      prisma as never,
      companionConfig,
      provider as never,
      grounding as never,
      undefined,
      async () => {},
      undefined,
      contextResolver,
      roadmapsMock as never,
      async () => ({
        dataset: {
          items: [
            { id: 'item-go-basics', title: 'Golang Basics', summary: 'Cơ bản về Go', content: { sourceIds: ['s1'] } },
            { id: 'item-go-concurrency', title: 'Go Concurrency Goroutines', summary: 'Lập trình đồng thời với goroutines và channels', content: { sourceIds: ['s2'] } },
          ],
          roadmaps: [],
        },
      } as any),
    );

    const finishSpy = vi.spyOn(service as any, 'finish').mockResolvedValue(undefined);
    const lease = { turnId, conversationId, ownerId: actor.userId, leaseToken: 1, workerSlot: 1 };

    await (service as any).processTurn(lease, new AbortController().signal);

    // Provider should NEVER be called for roadmap questions
    expect(provider.generateCompanionAnswer).not.toHaveBeenCalled();

    // Finish must be called with COMPLETED, NOT_SENT, and internal answer
    expect(finishSpy).toHaveBeenCalledWith(
      lease,
      'COMPLETED',
      undefined,
      'NOT_SENT',
      expect.objectContaining({
        groundingStatus: 'GENERAL',
        blocks: expect.arrayContaining([
          expect.objectContaining({
            text: expect.stringContaining('Lộ trình: Lộ trình Backend Golang'),
          }),
        ]),
      }),
      undefined,
      expect.objectContaining({ retrievalReason: 'NO_MATCH', passages: [] }),
      false,
      undefined,
      expect.arrayContaining([
        expect.objectContaining({
          ref: { kind: 'MY_ROADMAP', id: roadmapId },
          providerDisposition: 'LOCAL_ONLY',
        }),
      ]),
    );

    const finishCall = finishSpy.mock.calls[0];
    const answer = finishCall?.[4] as any;
    const answerText = answer.blocks[0].text;
    expect(answerText).toContain('LOCAL_ONLY');
    expect(answerText).toContain('Go Concurrency Goroutines');
    expect(answerText).toContain('Golang');
    expect(answerText).not.toContain('Ghi chú mật');
    expect(answerText).not.toContain('https://secret.example.test');
  });

  it('processes general technical question with MY_ROADMAP locally without dispatching to provider (R01 privacy isolation)', async () => {
    const { CompanionService } = await import('../../src/agent-owner/learning-companion/companion.service.js');
    const now = new Date();
    const row = {
      id: turnId,
      ownerId: actor.userId,
      conversationId,
      sequence: 1,
      status: 'RUNNING',
      payloadExpiresAt: new Date(now.getTime() + 60_000),
      input: {
        text: 'Giải thích nguyên lý hoạt động của Garbage Collection?',
        contextRefs: [{ kind: 'MY_ROADMAP', id: roadmapId }],
      },
      conversation: { status: 'ACTIVE', profileVersion: 'profile-v1', termsVersion: 'terms-v1', payloadExpiresAt: new Date(now.getTime() + 60_000) },
    };

    const prisma = {
      learningCompanionTurn: {
        findFirst: vi.fn().mockResolvedValue(row),
        findMany: vi.fn().mockResolvedValue([]),
      },
    };

    const getRoadmap = vi.fn().mockResolvedValue(mockRoadmap);
    const contextResolver = new CompanionContextResolver({
      roadmaps: { list: vi.fn(), get: getRoadmap },
      catalog: vi.fn().mockResolvedValue({ dataset: { items: [], roadmaps: [] } }),
      publicItem: vi.fn(),
    });
    vi.spyOn(contextResolver, 'resolveCompanionContexts').mockResolvedValue({
      contexts: [{
        ref: { kind: 'MY_ROADMAP', id: roadmapId },
        title: 'Lộ trình Backend Golang',
        scope: 'Personal roadmap',
        freshness: { contentHash: 'hash-1', roadmapRevision: 3 },
        readable: true,
        providerDisposition: 'LOCAL_ONLY',
        omittedFields: ['private placements', 'notes', 'URLs', 'progress'],
        sourceSummary: [{ id: roadmapId, kind: 'ROADMAP', locator: 'owner roadmap structure' }],
      }],
      rejected: [],
    });

    const generated = {
      answer: {
        blocks: [{ text: 'Garbage Collection tự động thu hồi bộ nhớ không còn sử dụng.', evidence: 'GENERAL' as const, citationRefs: [] }],
        groundingStatus: 'GENERAL' as const,
      },
      usage: { inputTokens: 50, outputTokens: 80 },
      dispatch: { provider: 'scripted', model: 'development-script', state: 'NOT_SENT' as const },
    };

    const provider = { generateCompanionAnswer: vi.fn().mockResolvedValue(generated) };
    const grounding = {
      retrieveCompanionKnowledge: vi.fn().mockResolvedValue({
        query: 'GC',
        passages: [],
        relatedResources: [],
        retrievalReason: 'NO_MATCH',
      }),
      projectCompanionAnswer: vi.fn().mockResolvedValue({
        blocks: generated.answer.blocks, supportingSources: [], relatedResources: [], groundingStatus: 'GENERAL',
      }),
    };

    const service = new CompanionService(
      prisma as never,
      companionConfig,
      provider as never,
      grounding as never,
      undefined,
      async () => {},
      undefined,
      contextResolver,
      { get: getRoadmap } as never,
    );

    const journal = { attemptId: 'att-1', phase: 'DISPATCHING', budgetProfileVersion: 'profile-v1', pricingVersion: 'p-1', dispatchDay: '2026-10-25', reservedUsdMicros: '0' };
    vi.spyOn(service as any, 'prepareDispatch').mockResolvedValue(journal);
    const finishSpy = vi.spyOn(service as any, 'finish').mockResolvedValue(undefined);

    const lease = { turnId, conversationId, ownerId: actor.userId, leaseToken: 1, workerSlot: 1 };
    await (service as any).processTurn(lease, new AbortController().signal);

    // R01 invariant: Provider is NEVER called when LOCAL_ONLY context is attached
    expect(provider.generateCompanionAnswer).not.toHaveBeenCalled();

    expect(finishSpy).toHaveBeenCalledWith(
      lease,
      'COMPLETED',
      undefined,
      'NOT_SENT',
      expect.any(Object),
      undefined,
      expect.objectContaining({ passages: [] }),
      false,
      undefined,
      expect.arrayContaining([
        expect.objectContaining({
          ref: { kind: 'MY_ROADMAP', id: roadmapId },
          providerDisposition: 'LOCAL_ONLY',
        }),
      ]),
    );
  });

  it('R01 regression: processes ITEM context locally and never calls Gemini provider', async () => {
    const { CompanionService } = await import('../../src/agent-owner/learning-companion/companion.service.js');
    const now = new Date();
    const itemId = 'item-java-core';
    const row = {
      id: turnId,
      ownerId: actor.userId,
      conversationId,
      sequence: 1,
      status: 'RUNNING',
      payloadExpiresAt: new Date(now.getTime() + 60_000),
      input: {
        text: 'Nội dung bài học này có gì quan trọng?',
        contextRefs: [{ kind: 'ITEM', id: itemId }],
      },
      conversation: { status: 'ACTIVE', profileVersion: 'profile-v1', termsVersion: 'terms-v1', payloadExpiresAt: new Date(now.getTime() + 60_000) },
    };

    const prisma = {
      learningCompanionTurn: {
        findFirst: vi.fn().mockResolvedValue(row),
        findMany: vi.fn().mockResolvedValue([]),
      },
    };

    const catalog = vi.fn().mockResolvedValue({
      dataset: {
        items: [{ id: itemId, title: 'Java Core Basics', summary: 'Cơ bản về cú pháp Java', content: { sourceIds: ['s1'] } }],
        roadmaps: [{ id: 'rm-1', slug: 'java', kind: 'ROLE_BASED', title: 'Java', status: 'SUPPORTED', placements: [{ itemId }] }],
      },
    });
    const publicItem = vi.fn().mockResolvedValue({
      item: { id: itemId, title: 'Java Core Basics', summary: 'Cơ bản về cú pháp Java', content: { sourceIds: ['s1'] } },
      sources: [], resources: [], resourceMappings: [],
    });
    const contextResolver = new CompanionContextResolver({
      roadmaps: { list: vi.fn(), get: vi.fn() },
      catalog,
      publicItem,
    });
    vi.spyOn(contextResolver, 'resolveCompanionContexts').mockResolvedValue({
      contexts: [{
        ref: { kind: 'ITEM', id: itemId },
        title: 'Java Core Basics',
        scope: 'Cơ bản về cú pháp Java',
        freshness: { contentHash: 'hash-item' },
        readable: true,
        providerDisposition: 'LOCAL_ONLY',
        omittedFields: ['private placements', 'external URLs'],
        sourceSummary: [{ id: itemId, kind: 'ITEM', locator: 'published Item metadata' }],
      }],
      rejected: [],
    });

    const provider = { generateCompanionAnswer: vi.fn() };
    const service = new CompanionService(
      prisma as never,
      companionConfig,
      provider as never,
      { retrieveCompanionKnowledge: vi.fn(), projectCompanionAnswer: vi.fn() } as never,
      undefined,
      async () => {},
      undefined,
      contextResolver,
    );

    const finishSpy = vi.spyOn(service as any, 'finish').mockResolvedValue(undefined);
    const lease = { turnId, conversationId, ownerId: actor.userId, leaseToken: 1, workerSlot: 1 };
    await (service as any).processTurn(lease, new AbortController().signal);

    expect(provider.generateCompanionAnswer).not.toHaveBeenCalled();
    expect(finishSpy).toHaveBeenCalledWith(
      lease,
      'COMPLETED',
      undefined,
      'NOT_SENT',
      expect.objectContaining({
        blocks: expect.arrayContaining([
          expect.objectContaining({ text: expect.stringContaining('Java Core Basics') }),
        ]),
      }),
      undefined,
      expect.any(Object),
      false,
      undefined,
      expect.arrayContaining([
        expect.objectContaining({ ref: { kind: 'ITEM', id: itemId }, providerDisposition: 'LOCAL_ONLY' }),
      ]),
    );
  });

  it('R05 regression: turnView projects actionRecovery view when phase is PREPARED', async () => {
    const { CompanionService } = await import('../../src/agent-owner/learning-companion/companion.service.js');
    const now = new Date();
    const opReqId = 'b4b1a1a2-2222-4000-8000-000000000099';
    const row = {
      id: turnId,
      ownerId: actor.userId,
      conversationId,
      sequence: 2,
      status: 'COMPLETED',
      revision: 1,
      acceptedAt: now,
      payloadExpiresAt: new Date(now.getTime() + 60_000),
      input: {
        kind: 'ACTION_HANDOFF',
        goal: 'Lộ trình Golang Backend',
        actionBinding: {
          phase: 'PREPARED',
          goal: 'Lộ trình Golang Backend',
          operatorRequestId: opReqId,
          expectedRevision: 7,
          operatorConsent: { termsVersion: 'operator-terms-v2', profileVersion: 'operator-profile-v3', accepted: true },
        },
      },
    };

    const service = new CompanionService(
      {} as never,
      companionConfig,
      { generateCompanionAnswer: vi.fn() } as never,
      { retrieveCompanionKnowledge: vi.fn(), projectCompanionAnswer: vi.fn() } as never,
    );

    const view = await (service as any).turnView(row, 'ACTIVE', new AbortController().signal, now);
    expect(view.actionRecovery).toEqual({
      turnId,
      requestId: opReqId,
      phase: 'PREPARED',
      reviewedGoal: 'Lộ trình Golang Backend',
      recoveryAvailable: true,
      expectedRevision: 7,
      operatorConsent: { termsVersion: 'operator-terms-v2', profileVersion: 'operator-profile-v3', accepted: true },
    });
    expect(view.actionRef).toBeUndefined();
  });

  it('does not expose an expired PREPARED goal as recoverable', async () => {
    const { CompanionService } = await import('../../src/agent-owner/learning-companion/companion.service.js');
    const now = new Date();
    const row = {
      id: turnId,
      ownerId: actor.userId,
      conversationId,
      sequence: 2,
      status: 'COMPLETED',
      revision: 1,
      acceptedAt: new Date(now.getTime() - 86_400_000),
      payloadExpiresAt: new Date(now.getTime() - 1),
      input: {
        kind: 'ACTION_HANDOFF',
        goal: 'Lộ trình Golang Backend',
        actionBinding: {
          phase: 'PREPARED',
          goal: 'Lộ trình Golang Backend',
          operatorRequestId: 'b4b1a1a2-2222-4000-8000-000000000099',
          expectedRevision: 7,
          operatorConsent: { termsVersion: 'operator-terms-v2', profileVersion: 'operator-profile-v3', accepted: true },
        },
      },
    };
    const service = new CompanionService(
      {} as never,
      companionConfig,
      { generateCompanionAnswer: vi.fn() } as never,
      { retrieveCompanionKnowledge: vi.fn(), projectCompanionAnswer: vi.fn() } as never,
    );

    const view = await (service as any).turnView(row, 'ACTIVE', new AbortController().signal, now);

    expect(view.inputText).toBeUndefined();
    expect(view.actionRecovery).toBeUndefined();
  });

  it.each(['GEMINI', 'SCRIPTED'] as const)('C4-01 / C4-02: %s fails closed when image policy is SAFE-OFF', async (mode) => {
    const { CompanionService } = await import('../../src/agent-owner/learning-companion/companion.service.js');
    const now = new Date();
    const attachId = 'a4b1a1a2-5555-4000-8000-000000000001';
    const row = {
      id: turnId,
      ownerId: actor.userId,
      conversationId,
      sequence: 3,
      status: 'RUNNING',
      revision: 1,
      acceptedAt: now,
      payloadExpiresAt: new Date(now.getTime() + 60_000),
      input: {
        text: 'Đoạn code trong ảnh có lỗi gì không?',
        imageRefs: [{ attachmentId: attachId, filename: 'code.png', mimeType: 'image/png', size: 1024 }],
      },
      conversation: { status: 'ACTIVE', profileVersion: 'profile-v1', termsVersion: 'terms-v1', payloadExpiresAt: new Date(now.getTime() + 60_000) },
    };

    const prisma = {
      learningCompanionTurn: {
        findFirst: vi.fn().mockResolvedValue(row),
        findMany: vi.fn().mockResolvedValue([]),
      },
    };

    const service = new CompanionService(
      prisma as never,
      { ...companionConfig, mode },
      { generateCompanionAnswer: vi.fn() } as never,
      { retrieveCompanionKnowledge: vi.fn(), projectCompanionAnswer: vi.fn() } as never,
      undefined, undefined, undefined, undefined, undefined, undefined,
      { get: vi.fn().mockResolvedValue({ attachmentId: attachId, status: 'READY', mimeType: 'image/png', size: 1024,
        expiresAt: new Date(now.getTime() + 60_000).toISOString() }) } as never,
    );

    const finishSpy = vi.spyOn(service as any, 'finish').mockResolvedValue(undefined);
    const lease = { turnId, conversationId, ownerId: actor.userId, leaseToken: 1, workerSlot: 1 };
    await (service as any).processTurn(lease, new AbortController().signal);

    // SAFE-OFF applies to every provider mode, including SCRIPTED.
    expect(finishSpy).toHaveBeenCalledWith(lease, 'FAILED', 'PROVIDER_POLICY_REQUIRED', 'NOT_SENT');

    // turnView projects imageRefs
    const view = await (service as any).turnView(row, 'ACTIVE', new AbortController().signal, now);
    expect(view.imageRefs).toEqual([
      { attachmentId: attachId, mimeType: 'image/png', size: 1024 },
    ]);
  });

  it('does not dispatch when current Media metadata no longer matches the accepted image binding', async () => {
    const { CompanionService } = await import('../../src/agent-owner/learning-companion/companion.service.js');
    const now = new Date();
    const attachmentId = 'a4b1a1a2-5555-4000-8000-000000000001';
    const acceptedHash = 'a'.repeat(64);
    const row = {
      id: turnId, ownerId: actor.userId, conversationId, sequence: 1, status: 'RUNNING',
      payloadExpiresAt: new Date(now.getTime() + 60_000),
      input: { text: 'Explain this screenshot', imageRefs: [{ attachmentId }],
        imageConsent: { accepted: true, termsVersion: 'image-terms-v1', profileVersion: 'image-profile-v1' },
        imageBinding: { attachmentId, sha256: acceptedHash, mimeType: 'image/png', size: 32,
          expiresAt: new Date(now.getTime() + 60_000).toISOString(), termsVersion: 'image-terms-v1', profileVersion: 'image-profile-v1' } },
      conversation: { status: 'ACTIVE', profileVersion: 'profile-v1', termsVersion: 'terms-v1', payloadExpiresAt: new Date(now.getTime() + 60_000) },
    };
    const prisma = { learningCompanionTurn: { findFirst: vi.fn().mockResolvedValue(row), findMany: vi.fn().mockResolvedValue([]) } };
    const provider = { generateCompanionAnswer: vi.fn() };
    const attachments = { get: vi.fn().mockResolvedValue({ attachmentId, status: 'READY', sha256: 'b'.repeat(64), mimeType: 'image/png',
      size: 32, expiresAt: row.input.imageBinding.expiresAt }), content: vi.fn() };
    const service = new CompanionService(prisma as never,
      { ...companionConfig, enabled: true, mode: 'GEMINI', imagePolicy: { enabled: true, termsVersion: 'image-terms-v1', profileVersion: 'image-profile-v1' } },
      provider as never, { retrieveCompanionKnowledge: vi.fn().mockResolvedValue({ query: row.input.text, passages: [], relatedResources: [], retrievalReason: 'NO_MATCH' }),
        projectCompanionAnswer: vi.fn() } as never, undefined, undefined, undefined, undefined, undefined, undefined, attachments as never);
    const lease = { turnId, conversationId, ownerId: actor.userId, leaseToken: 1, workerSlot: 1 };
    const finish = vi.spyOn(service as any, 'finish').mockResolvedValue(undefined);
    const prepareDispatch = vi.spyOn(service as any, 'prepareDispatch').mockResolvedValue({ attemptId: 'unused' });

    await (service as any).processTurn(lease, new AbortController().signal);

    expect(attachments.content).not.toHaveBeenCalled();
    expect(prepareDispatch).not.toHaveBeenCalled();
    expect(provider.generateCompanionAnswer).not.toHaveBeenCalled();
    expect(finish).toHaveBeenCalledWith(lease, 'FAILED', 'SOURCE_UNAVAILABLE', 'NOT_SENT');
  });

  it.each(['image-purpose policy changes after image load', 'Media revokes the attachment after image load'])(
    'does not send image data when %s', async (change) => {
      const { CompanionService } = await import('../../src/agent-owner/learning-companion/companion.service.js');
      const now = new Date();
      const attachmentId = 'a4b1a1a2-5555-4000-8000-000000000001';
      const sha256 = 'a'.repeat(64);
      const row = {
        id: turnId, ownerId: actor.userId, conversationId, sequence: 1, status: 'RUNNING',
        payloadExpiresAt: new Date(now.getTime() + 60_000),
        input: { text: 'Explain this screenshot', imageRefs: [{ attachmentId }],
          imageConsent: { accepted: true, termsVersion: 'image-terms-v1', profileVersion: 'image-profile-v1' },
          imageBinding: { attachmentId, sha256, mimeType: 'image/png', size: 3,
            expiresAt: new Date(now.getTime() + 60_000).toISOString(), termsVersion: 'image-terms-v1', profileVersion: 'image-profile-v1' } },
        conversation: { status: 'ACTIVE', profileVersion: 'profile-v1', termsVersion: 'terms-v1', payloadExpiresAt: new Date(now.getTime() + 60_000) },
      };
      const prisma = { learningCompanionTurn: { findFirst: vi.fn().mockResolvedValue(row), findMany: vi.fn().mockResolvedValue([]) } };
      const runtime = { ...companionConfig, mode: 'GEMINI' as const,
        imagePolicy: { enabled: true, termsVersion: 'image-terms-v1', profileVersion: 'image-profile-v1' } };
      const imageBytes = Buffer.from('png');
      const provider = { generateCompanionAnswer: vi.fn() };
      let contentCalls = 0;
      const attachments = {
        get: vi.fn().mockResolvedValue({ attachmentId, status: 'READY', sha256, mimeType: 'image/png', size: imageBytes.length,
          expiresAt: row.input.imageBinding.expiresAt }),
        content: vi.fn().mockImplementation(async () => {
          contentCalls += 1;
          if (contentCalls > 1 && change === 'Media revokes the attachment after image load') {
            throw Object.assign(new Error('revoked'), { code: 'NOT_FOUND' });
          }
          if (contentCalls === 1 && change === 'image-purpose policy changes after image load') runtime.imagePolicy.enabled = false;
          return { bytes: imageBytes, mimeType: 'image/png', sha256 };
        }),
      };
      const service = new CompanionService(prisma as never, runtime, provider as never,
        { retrieveCompanionKnowledge: vi.fn().mockResolvedValue({ query: row.input.text, passages: [], relatedResources: [], retrievalReason: 'NO_MATCH' }),
          projectCompanionAnswer: vi.fn() } as never,
        undefined, undefined, undefined, undefined, undefined, undefined, attachments as never);
      const lease = { turnId, conversationId, ownerId: actor.userId, leaseToken: 1, workerSlot: 1 };
      const finish = vi.spyOn(service as any, 'finish').mockResolvedValue(undefined);
      vi.spyOn(service as any, 'prepareDispatch').mockResolvedValue({ attemptId: 'unused' });

      await (service as any).processTurn(lease, new AbortController().signal);

      expect(provider.generateCompanionAnswer).not.toHaveBeenCalled();
      expect(finish).toHaveBeenCalledWith(lease, 'FAILED', change === 'image-purpose policy changes after image load'
        ? 'PROVIDER_POLICY_REQUIRED' : 'SOURCE_UNAVAILABLE', 'NOT_SENT');
    });
});
