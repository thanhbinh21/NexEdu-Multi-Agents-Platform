import { describe, expect, it, vi } from 'vitest';
import { CompanionService } from '../../src/learning-companion/companion.service.js';

const actor = { userId: 'learner-1', userRole: 'learner', traceId: 'test' };
const id = '00000000-0000-4000-8000-000000000001';
function fixture() {
  const runtime = { createConversation: vi.fn(async () => ({ conversationId: id, revision: 1 })),
    createTurn: vi.fn(async () => ({ conversationId: id, turnId: id, revision: 2 })),
    runTurn: vi.fn(async () => ({ status: 'COMPLETED', dispatchState: 'SENT', answer: { blocks: [] }, bundle: {} })) };
  const consent = { ownerId: actor.userId, termsVersion: 't1', profileVersion: 'p1', consentScope: 'CHAT_ONLY',
    acceptedAt: new Date(), revokedAt: null };
  const aiAccountConsent = { findUnique: vi.fn(async () => consent) };
  const transaction = { $queryRaw: vi.fn(async () => []), $executeRaw: vi.fn(async () => 0), aiAccountConsent };
  const prisma = {
    aiAccountConsent,
    $transaction: vi.fn(async (callback: (tx: unknown) => unknown) => callback(transaction)),
    learningCompanionConversation: { findFirst: vi.fn(async () => ({ id, engineVersion: 'UNIFIED_V1', termsVersion: 't1', profileVersion: 'p1' })) },
  };
  const service = new CompanionService(prisma as any, { turnTimeoutMs: 60_000 } as any, {} as any, {} as any,
    undefined, undefined, undefined, undefined, undefined, undefined, undefined, undefined, undefined, undefined, undefined, undefined,
    runtime as any);
  return { service, runtime };
}
describe('Companion unified engine integration', () => {
  it('routes explicitly unified conversation creation to canonical admission', async () => {
    const { service, runtime } = fixture();
    const input = { requestId: id, engineVersion: 'UNIFIED_V1', consent: { accepted: true, profileVersion: 'p1', termsVersion: 't1' } } as any;
    await expect(service.createConversation(actor, input)).resolves.toEqual({ conversationId: id, revision: 1 });
    expect(runtime.createConversation).toHaveBeenCalledWith(actor, expect.objectContaining({ engineVersion: 'UNIFIED_V1' }));
  });
  it('routes an owned unified conversation turn before legacy provider policy', async () => {
    const { service, runtime } = fixture();
    const input = { requestId: id, expectedRevision: 1, text: 'Explain authentication' } as any;
    await expect(service.createTurn(actor, id, input)).resolves.toMatchObject({ revision: 2 });
    expect(runtime.createTurn).toHaveBeenCalledWith(actor, id, expect.objectContaining({ text: input.text }));
  });
  it('finishes a unified invocation through the existing lease and turn projection', async () => {
    const { service, runtime } = fixture();
    const memoryCandidates = [{ kind: 'SELF_REPORTED_GOAL', topic: 'Backend', sourceQuote: 'Mình muốn học backend.' }];
    const contextSummary = [{ ref: { kind: 'PUBLIC_ROADMAP', id: 'roadmap.backend' }, title: 'Backend', providerDisposition: 'ELIGIBLE' }];
    runtime.runTurn.mockResolvedValueOnce({ status: 'COMPLETED', dispatchState: 'SENT', answer: { blocks: [] }, bundle: {}, contextSummary, memoryCandidates } as any);
    vi.spyOn(service as any, 'refreshRuntimeConfig').mockResolvedValue(undefined);
    const finish = vi.spyOn(service as any, 'finish').mockResolvedValue(undefined);
    const lease = { ownerId: actor.userId, conversationId: id, turnId: id };
    const signal = new AbortController().signal;
    const row = { status: 'RUNNING', conversation: { status: 'ACTIVE', engineVersion: 'UNIFIED_V1', payloadExpiresAt: new Date(Date.now() + 60_000) }, input: { text: 'Explain authentication' } };
    await (service as any).processTurn(lease, signal, undefined, row);
    expect(runtime.runTurn).toHaveBeenCalledWith(lease, row, signal, undefined);
    expect(finish).toHaveBeenCalledWith(lease, 'COMPLETED', undefined, 'SENT', { blocks: [] }, undefined, {}, false,
      undefined, contextSummary, undefined, undefined, undefined, undefined, undefined, undefined, memoryCandidates);
  });

  it('claims queued UNIFIED_V1 turns using unified consent profile versions without requiring legacy profile match', async () => {
    const unifiedProfile = {
      profileVersion: 'processing-v1.37091ba7e7d0030e358520d0b2cd7e84',
      termsVersion: 'unified-terms-v1.92b9e2079aa0d3c0ac669fc7fb924656',
    };
    const runtime = {
      consentProfile: vi.fn(async () => unifiedProfile),
    };
    const capturedWhere: Array<Record<string, unknown>> = [];
    const tx = {
      $executeRaw: vi.fn(async () => 0),
      $queryRaw: vi.fn(async () => [{ state: 'ACTIVE', generation: 5, lane: 'DATABASE' }]),
      aiRuntimeAuthority: { findUnique: vi.fn(async () => ({ id: 'ai', state: 'ACTIVE', generation: 5, capacityPolicy: null, capacityRevision: 1 })) },
      aiRuntimeAuthorityCap: { findUnique: vi.fn(async () => null) },
      learningCompanionConversation: { findMany: vi.fn(async () => []) },
      learningOperatorTask: { findMany: vi.fn(async () => []) },
      learningCompanionTurn: {
        findMany: vi.fn(async () => []),
        findFirst: vi.fn(async (args: any) => {
          capturedWhere.push(args.where);
          return null;
        }),
      },
    };
    const prisma = {
      $transaction: vi.fn(async (fn: (client: typeof tx) => Promise<unknown>) => fn(tx)),
    };
    const service = new CompanionService(
      prisma as any,
      { enabled: true, mode: 'CANONICAL', profileVersion: 'legacy-p1', termsVersion: 'legacy-t1', maxSlots: 2, turnTimeoutMs: 60_000 } as any,
      {} as any,
      {} as any,
      undefined, undefined, undefined, undefined, undefined, undefined, undefined, undefined, undefined, undefined, undefined, undefined,
      runtime as any,
    );
    vi.spyOn(service as any, 'refreshRuntimeConfig').mockResolvedValue(undefined);
    await expect(service.claim()).resolves.toBeNull();
    expect(capturedWhere[0]?.conversation).toEqual({
      status: 'ACTIVE',
      OR: [
        { engineVersion: { not: 'UNIFIED_V1' }, profileVersion: 'legacy-p1', termsVersion: 'legacy-t1' },
        { engineVersion: 'UNIFIED_V1', profileVersion: unifiedProfile.profileVersion, termsVersion: unifiedProfile.termsVersion },
      ],
    });
  });

  it('projects real Multi-Agent lifecycle and handoff lineage onto turn.agentActivity', async () => {
    const now = new Date();
    const future = new Date(now.getTime() + 60_000);
    const turnId = '00000000-0000-4000-8000-000000000011';
    const analystId = '00000000-0000-4000-8000-000000000012';
    const coachId = '00000000-0000-4000-8000-000000000013';
    const artifactId = '00000000-0000-4000-8000-000000000014';
    const sessionId = '00000000-0000-4000-8000-000000000015';
    const parentRunId = '00000000-0000-4000-8000-000000000016';
    const baseBinding = {
      schemaVersion: 1,
      revision: 1,
      parentEpoch: 1,
      workflowEpoch: 1,
      writerGeneration: 1,
      goalHash: 'a'.repeat(64),
      contextHash: 'b'.repeat(64),
      inputHash: 'c'.repeat(64),
      parentRunId,
      conversationId: id,
      ownerId: actor.userId,
      profileVersion: 'p1',
      allocationId: id,
      deadlineAt: future.toISOString(),
      expiresAt: future.toISOString(),
    };
    const prisma = {
      aiUnifiedRun: {
        findMany: vi.fn(async () => [
          {
            id: parentRunId,
            turnId,
            status: 'COMPLETED',
            children: [
              {
                id: analystId,
                kind: 'KNOWLEDGE_ANALYST',
                status: 'COMPLETED',
                sessionId: null,
                sessionStage: null,
                binding: {
                  ...baseBinding,
                  taskId: analystId,
                  kind: 'KNOWLEDGE_ANALYST',
                  purpose: 'ANALYSIS',
                  sourceRefIds: [],
                  goal: 'Phân tích chuyên sâu SQL JOIN',
                  followUpChildKind: 'STUDY_COACH',
                  followUpGoal: 'Ôn tập SQL JOIN',
                },
                joinedAt: now,
                createdAt: now,
                updatedAt: now,
                payloadExpiresAt: future,
                tombstonedAt: null,
                session: null,
                artifacts: [
                  {
                    id: artifactId,
                    payload: { title: 'Tổng hợp SQL JOIN', summary: 'So sánh INNER và LEFT JOIN' },
                    payloadExpiresAt: future,
                  },
                ],
              },
              {
                id: coachId,
                kind: 'STUDY_COACH',
                status: 'COMPLETED',
                sessionId,
                sessionStage: 'QUESTION',
                binding: {
                  ...baseBinding,
                  taskId: coachId,
                  kind: 'STUDY_COACH',
                  purpose: 'STUDY',
                  sourceRefIds: [],
                  session: { sessionId, revision: 1, stage: 'QUESTION', sourcePacketHash: 'd'.repeat(64) },
                  goal: 'Ôn tập SQL JOIN',
                  handoffFromTaskId: analystId,
                  sourceArtifactId: artifactId,
                },
                joinedAt: now,
                createdAt: now,
                updatedAt: now,
                payloadExpiresAt: future,
                tombstonedAt: null,
                session: {
                  id: sessionId,
                  status: 'ACTIVE',
                  stage: 'QUESTION',
                  goal: 'Ôn tập SQL JOIN',
                  updatedAt: now,
                  payloadExpiresAt: future,
                  tombstonedAt: null,
                },
                artifacts: [],
              },
            ],
          },
        ]),
      },
    };
    const service = new CompanionService(
      prisma as any,
      { turnTimeoutMs: 60_000 } as any,
      {} as any,
      {} as any,
    );

    const map = await (service as any).loadTurnAgentActivityMap([turnId], now);
    const activity = map.get(turnId);

    expect(activity).toBeDefined();
    expect(activity.overallStatus).toBe('COMPLETED');
    expect(activity.agents).toHaveLength(2);
    expect(activity.agents[0]).toMatchObject({
      taskId: analystId,
      kind: 'KNOWLEDGE_ANALYST',
      status: 'COMPLETED',
      artifactId,
      artifactTitle: 'Tổng hợp SQL JOIN',
      followUpPlanned: true,
    });
    expect(activity.agents[1]).toMatchObject({
      taskId: coachId,
      kind: 'STUDY_COACH',
      status: 'ACTIVE',
      sessionId,
      sessionStage: 'QUESTION',
      handoffFromTaskId: analystId,
    });

    for (const status of ['FAILED', 'UNKNOWN']) {
      const [run] = await prisma.aiUnifiedRun.findMany();
      run!.status = status;
      if (status === 'FAILED') run!.children.pop();
      else run!.children[1]!.session!.status = 'REVOKED';
      prisma.aiUnifiedRun.findMany.mockResolvedValueOnce([run!]);
      const partial = (await (service as any).loadTurnAgentActivityMap([turnId], now)).get(turnId);
      expect(partial.overallStatus).toBe('FAILED');
      expect(partial.agents[0]).toMatchObject({ status: 'COMPLETED', artifactId });
    }
  });
});
