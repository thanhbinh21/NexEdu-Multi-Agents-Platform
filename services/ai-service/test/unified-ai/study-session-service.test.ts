import { randomUUID } from 'node:crypto';
import { describe, expect, it, vi } from 'vitest';
import { serviceBodyHash } from '@lms/nestjs-common';
import { StudySessionService } from '../../src/learning-companion/study-session.service.js';
vi.mock('../../src/learning-companion/course-roadmap.source.js', () => ({
  getPublicRoadmapCatalog: vi.fn(async () => ({ dataset: { items: [], roadmaps: [] } })),
}));
import { getPublicRoadmapCatalog } from '../../src/learning-companion/course-roadmap.source.js';
import { buildAiContextPacket } from '../../src/learning-companion/unified-context.js';

const actor = { userId: 'learner', userRole: 'learner', traceId: 'test' };
const c = randomUUID(), s = randomUUID(), requestId = randomUUID();
const request = { schemaVersion: 1 as const, expectedRevision: 3, requestId };
const conversation = { id: c, ownerId: actor.userId, engineVersion: 'UNIFIED_V1', revision: 10, status: 'ACTIVE',
  profileVersion: 'profile', termsVersion: 'terms', payloadExpiresAt: new Date(Date.now() + 600000) };
const session = { id: s, ownerId: actor.userId, conversationId: c, status: 'ACTIVE', stage: 'QUESTION', revision: 3,
  question: { id: randomUUID(), prompt: 'Private question?' }, goal: 'Goal', pendingTurnId: null,
  createdAt: new Date(), payloadExpiresAt: conversation.payloadExpiresAt, profileVersion: 'profile', termsVersion: 'terms' };

function setup() {
  let row = { ...session };
  let saved: any;
  const tx = { $queryRaw: async () => [], $executeRaw: async () => 0,
    learningCompanionConversation: { findUnique: async () => conversation, findFirst: async () => conversation },
    learningCompanionTurn: { findUnique: async () => null },
    aiStudySessionCommand: { findUnique: async () => saved, create: async ({data}: any) => { saved = data; return saved; } },
    aiStudySession: {
      findFirst: async ({where}: any) => where.ownerId === row.ownerId && where.conversationId === row.conversationId && where.id === row.id ? row : null,
      update: async ({data}: any) => { row = {...row, ...data, revision: data.revision?.increment ? row.revision + data.revision.increment : data.revision ?? row.revision }; return row; },
    },
  };
  const runtime = { prisma: { ...tx, $transaction: async (fn:any) => fn(tx) }, options: { assertActive: vi.fn() },
    assertConversation: async () => conversation };
  return { service: new StudySessionService(runtime as any), save: (value: any) => { saved = value; }, setRow: (value:any) => { row = value; } };
}

describe('Study session command journal', () => {
  it.each([['FAILED', 'NOT_SENT'], ['FAILED', 'SETTLED'], ['UNKNOWN', 'UNKNOWN']] as const)(
    'returns a terminal %s/%s invocation on redelivery without another session transition or inference', async (status, allocation) => {
      const turnId = randomUUID();
      const run = { id: randomUUID(), turnId, ownerId: actor.userId, conversationId: c, sessionId: s,
        purpose: 'STUDY', phase: 'STUDY_INVOKE_V1', writerGeneration: 1, status };
      const runtime = { prisma: { aiUnifiedRun: { findUnique: async () => run },
        aiStudySession: { findFirst: async () => ({ ...session, status: 'CANCELLED' }) },
        aiRunStepReservation: { findUnique: async () => ({ status: allocation }) },
        $transaction: async () => { throw Error('terminal command must not transition again'); } },
        invoke: vi.fn(async () => { throw Error('must not dispatch'); }) };
      const result = await new StudySessionService(runtime as any).runTurn({ turnId, ownerId: actor.userId,
        conversationId: c, workerSlot: 1, leaseToken: 1, writerGeneration: 1 }, { id: turnId } as any, new AbortController().signal);
      expect(result).toMatchObject({ status, dispatchState: allocation === 'SETTLED' ? 'SENT' : allocation });
      expect(runtime.invoke).not.toHaveBeenCalled();
    });
  it('persists the learner request as the visible Coach goal, not the model-expanded delegation', async () => {
    const learnerGoal = 'Quiz me on LEFT JOIN; do not reveal the answer before I respond.';
    const expandedGoal = 'LEFT JOIN keeps unmatched left-side rows; coach the learner through that answer.';
    const conversationId = randomUUID(), runId = randomUUID(), turnId = randomUUID(), sessionId = randomUUID();
    const createdAt = new Date(Date.now() - 1000).toISOString();
    const expiresAt = new Date(Date.now() + 60_000);
    const expiresAtText = expiresAt.toISOString();
    const refId = 'study.left-join';
    const packet = buildAiContextPacket({ ownerId:actor.userId, conversationId, turnId, runId, purpose:'MAIN', goal:learnerGoal,
      policyVersion:'unified-ai-v1', termsVersion:'terms-v1', profileVersion:'profile-v1', consentRevision:10,
      createdAt, expiresAt:expiresAtText,
      passages:[{ sourceRef:{schemaVersion:1,refId,sourceOwner:'CATALOG',entityId:'sql-left-join',sectionLocator:'item.summary',contentFingerprint:'a'.repeat(64)},
        rights:{schemaVersion:1,accessScope:'PUBLIC',exportScope:'APPROVED',releaseStage:'CONTENT',fetchedAt:createdAt,expiresAt:expiresAtText},
        text:'LEFT JOIN returns matching rows and preserves unmatched rows from the left table.' }],
      allowedCapabilities:['ANSWER','STUDY_COACH'] });
    const deadlineAt = new Date(Date.now() + 30_000);
    const conversationRow = {id:conversationId,ownerId:actor.userId,status:'ACTIVE',engineVersion:'UNIFIED_V1',revision:10,
      profileVersion:'profile-v1',termsVersion:'terms-v1',payloadExpiresAt:expiresAt,metadataExpiresAt:expiresAt};
    const parent = {id:runId,turnId,ownerId:actor.userId,conversationId,purpose:'MAIN',status:'RUNNING',revision:1,workflowEpoch:1,
      writerGeneration:1,goalHash:packet.goalHash,contextHash:packet.packetHash,requestId:randomUUID(),profileVersion:'profile-v1',
      termsVersion:'terms-v1',policyVersion:'unified-ai-v1',consentRevision:10,deadlineAt,payloadExpiresAt:expiresAt,
      metadataExpiresAt:expiresAt,reservedGenerates:0};
    const turn = {id:turnId,ownerId:actor.userId,conversationId,status:'RUNNING',writerGeneration:1,workerSlot:1,leaseToken:1,leaseUntil:deadlineAt};
    let currentRun = parent as any;
    let storedSession: any;
    let coachSpecification: any;
    const tx = {
      $queryRaw:async () => [{lane:'KAFKA'}], $executeRaw:async () => 0,
      aiRuntimeAuthority:{findUnique:async () => ({state:'ACTIVE',generation:1})},
      learningCompanionConversation:{findUnique:async () => conversationRow},
      learningCompanionTurn:{findFirst:async () => turn},
      aiUnifiedRun:{findUnique:async () => currentRun,update:async ({data}:any) => {currentRun={...currentRun,...data};return currentRun;}},
      aiChildTask:{findFirst:async () => null,create:async ({data}:any) => ({...data,id:randomUUID(),revision:1,workflowEpoch:1,leaseToken:1}),
        updateMany:async () => ({count:1})},
      aiStudySession:{create:async ({data}:any) => {storedSession={...data,id:sessionId,revision:1,stage:'QUESTION',status:'ACTIVE'};return storedSession;},
        updateMany:async () => ({count:1})},
    };
    const runtime = {prisma:{$transaction:async (fn:any) => fn(tx)},options:{assertActive:vi.fn()},
      assertPacketCurrent:async () => packet,routeConsentFor:async () => ({version:1}),
      ledger:{reserveInferenceIn:async () => ({id:randomUUID()})},
      invoke:vi.fn(async (...args:any[]) => {
        coachSpecification=args[4];
        return {status:'SETTLED',result:{schemaVersion:1,stage:'QUESTION',question:{prompt:'What does LEFT JOIN preserve?'},sourceRefIds:[refId],limitations:[]}};
      })};

    await new StudySessionService(runtime as any).delegateFromMain(actor,parent as any,
      {schemaVersion:1,kind:'DELEGATE',childKind:'STUDY_COACH',goal:expandedGoal},packet,new AbortController().signal);

    expect(storedSession.goal).toBe(learnerGoal);
    expect(storedSession.goalHash).toBe(serviceBodyHash(learnerGoal));
    expect(JSON.stringify(coachSpecification.messages)).toContain(learnerGoal);
    expect(JSON.stringify(coachSpecification.messages)).not.toContain('keeps unmatched left-side rows');
  });

  it('refuses a natural Study delegation whose parent packet authorizes only general answers', async () => {
    const {service} = setup();
    const parent = {id:randomUUID(),ownerId:actor.userId,conversationId:c,purpose:'MAIN',status:'RUNNING',deadlineAt:conversation.payloadExpiresAt};
    await expect(service.delegateFromMain(actor,parent as any,{schemaVersion:1,kind:'DELEGATE',childKind:'STUDY_COACH',goal:'Practice'},
      {allowedCapabilities:['ANSWER']} as any)).rejects.toMatchObject({code:'FORBIDDEN'});
  });
  it('replays an exact cancel after reload without consuming a second revision; rejects a changed request', async () => {
    const { service } = setup();
    const original = await service.cancel(actor, c, s, request);
    expect(original).toMatchObject({ id:s, revision:4, status:'CANCELLED' });
    expect(await service.cancel(actor, c, s, request)).toEqual(original);
    await expect(service.cancel(actor, c, s, { ...request, expectedRevision:4 })).rejects.toMatchObject({ code:'REQUEST_MISMATCH' });
  });
  it('refuses stale commands before enqueue and hides existence across conversation and actor', async () => {
    const {service} = setup();
    await expect(service.cancel(actor, c, s, { ...request, expectedRevision:2 })).rejects.toMatchObject({ code:'STALE_TASK' });
    await expect(service.get(actor, randomUUID(), s)).rejects.toMatchObject({ code:'NOT_FOUND' });
    await expect(service.get({ ...actor, userId:'other' }, c, s)).rejects.toMatchObject({ code:'NOT_FOUND' });
  });
  it('returns only scoped terminal metadata after expiry', async () => {
    const fixture = setup();
    fixture.setRow({ ...session, payloadExpiresAt:new Date(0), sourcePacketHash:serviceBodyHash([]) });
    const view = await fixture.service.get(actor,c,s);
    expect(view.status).toBe('EXPIRED');
    expect(view).not.toHaveProperty('question');
  });
  it('preserves an unresolved dispatch on worker recovery without generating again', async () => {
    const turnId = randomUUID(), runId = randomUUID();
    const run = { id:runId, turnId, conversationId:c, ownerId:actor.userId, sessionId:s, sessionRevision:3, purpose:'STUDY',
      phase:'STUDY_INVOKE_V1', sessionStage:'QUESTION', status:'RUNNING', writerGeneration:1, revision:1, workflowEpoch:1,
      deadlineAt:new Date(Date.now()+60_000), sourcePacketHash:'source' };
    const row = {id:turnId, ownerId:actor.userId, conversationId:c, status:'RUNNING', writerGeneration:1, workerSlot:1, leaseToken:1,
      leaseUntil:run.deadlineAt, input:{ text:'Goal' }};
    const tx = { $queryRaw:async()=>[], learningCompanionTurn:{ findFirst:async()=>row },
      aiUnifiedRun:{ findUnique:async()=>run, updateMany:async()=>({count:1}) },
      aiStudySession:{ findFirst:async()=>({...session, pendingTurnId:turnId, sourcePacketHash:'source'}),updateMany:async()=>({count:1}) },
      aiStudySessionCommand:{findFirst:async()=>({kind:'START'})},
      aiRunStepReservation:{findUnique:async()=>({status:'UNKNOWN',providerRequestId:randomUUID()})} };
    const runtime = {prisma:{...tx,$transaction:async(fn:any)=>fn(tx)},assertConversation:async()=>conversation,
      invoke:vi.fn(async()=>{throw Error('must not dispatch');})};
    const result = await new StudySessionService(runtime as any).runTurn({turnId,ownerId:actor.userId, conversationId:c,workerSlot:1,
      leaseToken:1,writerGeneration:1},row as any,new AbortController().signal);
    expect(result).toMatchObject({status:'UNKNOWN',dispatchState:'UNKNOWN'});
    expect(runtime.invoke).not.toHaveBeenCalled();
  });

  it('cancels a Coach session after a known pre-send failure instead of publishing a completed summary', async () => {
    const turnId = randomUUID(), runId = randomUUID(), deadlineAt = new Date(Date.now() + 60_000);
    const run: any = { id:runId, turnId, conversationId:c, ownerId:actor.userId, sessionId:s, sessionRevision:3,
      sessionStage:'QUESTION', purpose:'STUDY', phase:'STUDY_INVOKE_V1', status:'RUNNING', writerGeneration:1, revision:2,
      workflowEpoch:1, deadlineAt, sourcePacketHash:'source-hash', goalHash:serviceBodyHash('Goal') };
    const turn: any = {id:turnId,ownerId:actor.userId,conversationId:c,status:'RUNNING',writerGeneration:1,workerSlot:1,
      leaseToken:7,leaseUntil:deadlineAt,input:{text:'my answer'}};
    let currentSession: any = {...session, pendingTurnId:turnId, stage:'QUESTION', goalHash:run.goalHash,
      sourcePacketHash:run.sourcePacketHash, usedGenerates:0, reservedGenerates:0, maxGenerates:24, tombstonedAt:null};
    let sessionUpdate: any;
    let runUpdate: any;
    const tx: any = {$queryRaw:async()=>[],learningCompanionTurn:{findFirst:async()=>turn},
      aiUnifiedRun:{findUnique:async()=>run,updateMany:async({data}:any)=>{runUpdate=data;return {count:1};}},
      aiStudySession:{findFirst:async()=>currentSession,updateMany:async({data}:any)=>{sessionUpdate=data;
        currentSession={...currentSession,...data,revision:currentSession.revision+1};return {count:1};}},
      aiRunStepReservation:{findUnique:async()=>({status:'NOT_SENT'})}};
    const runtime: any = {prisma:{...tx,$transaction:async(fn:any)=>fn(tx)},assertConversation:async()=>conversation};
    const result = await new StudySessionService(runtime).runTurn({turnId,ownerId:actor.userId,conversationId:c,workerSlot:1,
      leaseToken:7,writerGeneration:1},turn,new AbortController().signal);
    expect(result).toMatchObject({status:'FAILED',dispatchState:'NOT_SENT'});
    expect(runUpdate).toMatchObject({status:'FAILED'});
    expect(sessionUpdate).toMatchObject({status:'CANCELLED',tombstonedAt:expect.any(Date),goal:null,summary:null,question:expect.anything()});
    expect(sessionUpdate.summary).not.toBe('Phiên ôn tập đã dừng.');
  });

  it('WP6: runs scripted SIMPLE/STANDARD/DETAILED V2 lifecycle with NEXT selfExplanation, question-id bind, and persisted reload', async () => {
    const convId = randomUUID();
    const conv = {
      id: convId,
      ownerId: actor.userId,
      engineVersion: 'UNIFIED_V1',
      revision: 1,
      status: 'ACTIVE',
      profileVersion: 'profile-v1',
      termsVersion: 'terms-v1',
      payloadExpiresAt: new Date(Date.now() + 600_000),
      metadataExpiresAt: new Date(Date.now() + 1_200_000),
    };
    const item = {
      id: 'sql-join',
      title: 'SQL JOIN',
      summary: 'JOIN kết hợp các bảng.',
      content: { scope: 's', inScope: [], outOfScope: [], outcomes: [], coreIdeas: [], sourceIds: [] },
    };
    vi.mocked(getPublicRoadmapCatalog).mockResolvedValue({ dataset: { items: [item], roadmaps: [] } } as any);
    let storedSession: any = null;
    const cmds = new Map<string, any>();
    const storedTurns: any[] = [];
    const storedRuns: any[] = [];
    let currentRun: any = null;
    let currentTurn: any = null;
    const stepStatus = { status: 'NOT_STARTED' as string };

    const tx: any = {
      $queryRaw: vi.fn(async () => [{ lane: 'KAFKA' }]),
      $executeRaw: vi.fn(async () => 0),
      aiRuntimeAuthority: { findUnique: vi.fn(async () => ({ id: 'ai', state: 'ACTIVE', generation: 1 })) },
      aiLearnerPreference: { findFirst: vi.fn(async () => null) },
      learningCompanionConversation: {
        findUnique: vi.fn(async () => conv),
        update: vi.fn(async ({ data }: any) => { conv.revision += 1; return conv; }),
      },
      learningCompanionTurn: {
        findUnique: vi.fn(async () => null),
        findFirst: vi.fn(async ({ where }: any) => {
          if (where?.status?.in) return null;
          return currentTurn;
        }),
        findMany: vi.fn(async ({ where }: any) => storedTurns.filter(turn => turn.ownerId === where.ownerId
          && turn.conversationId === where.conversationId && where.id.in.includes(turn.id)
          && turn.status === where.status && turn.payloadExpiresAt > where.payloadExpiresAt.gt)),
        create: vi.fn(async ({ data }: any) => { currentTurn = { ...data }; storedTurns.push(currentTurn); return currentTurn; }),
      },
      aiAgentJobOutbox: (() => {
        const outbox = new Map<string, any>();
        return {
          findUnique: vi.fn(async ({ where }: any) => outbox.get(where.dedupeKey) ?? null),
          createMany: vi.fn(async ({ data }: any) => {
            if (!outbox.has(data.dedupeKey)) outbox.set(data.dedupeKey, data);
            return { count: 1 };
          }),
        };
      })(),
      aiUnifiedRun: {
        findUnique: vi.fn(async () => currentRun),
        findMany: vi.fn(async ({ where, take }: any) => storedRuns.filter(run => run.ownerId === where.ownerId
          && run.conversationId === where.conversationId && run.sessionId === where.sessionId && run.purpose === where.purpose
          && run.status === where.status && run.tombstonedAt === null && run.payloadExpiresAt > where.payloadExpiresAt.gt)
          .sort((left, right) => right.createdAt.getTime() - left.createdAt.getTime()).slice(0, take)),
        create: vi.fn(async ({ data }: any) => {
          currentRun = { ...data, revision: 1, workflowEpoch: 1, tombstonedAt: null, createdAt: new Date() };
          storedRuns.push(currentRun);
          return currentRun;
        }),
        updateMany: vi.fn(async ({ data }: any) => {
          Object.assign(currentRun, data);
          if (data.status === 'COMPLETED') {
            const completedTurn = storedTurns.find(turn => turn.id === currentRun.turnId);
            if (completedTurn) completedTurn.status = 'COMPLETED';
          }
          return { count: 1 };
        }),
      },
      aiRunStepReservation: { findUnique: vi.fn(async () => stepStatus.status === 'NOT_STARTED' ? null : stepStatus) },
      aiStudySessionCommand: {
        findUnique: vi.fn(async ({ where }: any) => cmds.get(where.ownerId_requestId.requestId) ?? null),
        findFirst: vi.fn(async ({ where }: any) => [...cmds.values()].find(cm => cm.turnId === where.turnId) ?? null),
        create: vi.fn(async ({ data }: any) => { cmds.set(data.requestId, data); return data; }),
      },
      aiStudySession: {
        findFirst: vi.fn(async () => storedSession),
        create: vi.fn(async ({ data }: any) => {
          storedSession = {
            ...data,
            id: randomUUID(),
            revision: 1,
            stage: 'QUESTION',
            status: 'ACTIVE',
            responseCount: 0,
            reservedGenerates: 0,
            usedGenerates: 0,
            createdAt: new Date(),
          };
          return storedSession;
        }),
        update: vi.fn(async ({ data }: any) => {
          Object.assign(storedSession, data, { revision: data.revision?.increment ? storedSession.revision + 1 : storedSession.revision });
          return storedSession;
        }),
        updateMany: vi.fn(async ({ data }: any) => {
          Object.assign(storedSession, data, { revision: data.revision?.increment ? storedSession.revision + 1 : storedSession.revision });
          return { count: 1 };
        }),
      },
    };
    const runtime: any = {
      prisma: { ...tx, $transaction: async (fn: any) => fn(tx) },
      options: { assertActive: vi.fn(async () => {}) },
      assertConversation: vi.fn(async () => conv),
      assertPacketCurrent: vi.fn(async () => ({})),
      grounding: {
        retrieveCompanionKnowledgeWithDiagnostics: vi.fn(async () => ({
          bundle: { query: 'SQL', passages: [], relatedResources: [], retrievalReason: 'NO_MATCH' },
        })),
      },
      contexts: {
        resolveCompanionContexts: vi.fn(async (_a: any, refs: any[]) => ({
          contexts: refs.map(ref => ({ ref, readable: true, providerDisposition: 'ELIGIBLE' })),
        })),
      },
      buildContext: vi.fn(async (_a: any, runArg: any, goalText: string) => ({
        packet: buildAiContextPacket({
          ownerId: actor.userId,
          conversationId: convId,
          turnId: runArg.turnId,
          runId: runArg.id,
          purpose: 'STUDY',
          goal: goalText,
          policyVersion: 'unified-ai-v1',
          termsVersion: 'terms-v1',
          profileVersion: 'profile-v1',
          consentRevision: 1,
          createdAt: new Date().toISOString(),
          expiresAt: new Date(Date.now() + 60_000).toISOString(),
          passages: [],
        }),
      })),
      invoke: vi.fn(),
    };

    const service = new StudySessionService(runtime);
    // Test GENERAL free topic V2 start with SIMPLE (2/4/8)
    const startView = await service.start(actor, convId, {
      schemaVersion: 2,
      requestId: randomUUID(),
      expectedRevision: 1,
      goal: 'SQL JOIN và Index',
      depth: 'SIMPLE',
    });
    expect(startView).toMatchObject({
      sessionVersion: 2,
      depth: 'SIMPLE',
      evidenceMode: 'GENERAL',
      questionTarget: 2,
    });
    expect(storedSession.maxResponses).toBe(4);
    expect(storedSession.maxGenerates).toBe(8);

    // Worker settles START QUESTION
    runtime.invoke.mockResolvedValueOnce({
      status: 'SETTLED',
      result: { schemaVersion: 2, stage: 'QUESTION', question: { prompt: 'Câu 1: LEFT JOIN là gì?' }, sourceRefIds: [], limitations: [] },
    });
    await service.runTurn(
      { ownerId: actor.userId, conversationId: convId, turnId: currentTurn.id, writerGeneration: 1, workerSlot: 0, leaseToken: 1 } as any,
      { ...currentTurn, status: 'RUNNING', leaseToken: 1, workerSlot: 0, leaseUntil: currentRun.deadlineAt },
      new AbortController().signal,
    );
    const reloadedQ1 = await service.get(actor, convId, storedSession.id);
    expect(reloadedQ1.currentQuestionIndex).toBe(1);
    const q1Id = reloadedQ1.question!.id;

    // RESPOND -> FEEDBACK
    await service.respond(actor, convId, storedSession.id, {
      schemaVersion: 1,
      requestId: randomUUID(),
      expectedRevision: reloadedQ1.revision,
      response: 'Giữ toàn bộ hàng bảng trái.',
    });
    runtime.invoke.mockResolvedValueOnce({
      status: 'SETTLED',
      result: { schemaVersion: 2, stage: 'FEEDBACK', feedback: 'Chính xác ý chính!', sourceRefIds: [], limitations: [] },
    });
    await service.runTurn(
      { ownerId: actor.userId, conversationId: convId, turnId: currentTurn.id, writerGeneration: 1, workerSlot: 0, leaseToken: 1 } as any,
      { ...currentTurn, status: 'RUNNING', leaseToken: 1, workerSlot: 0, leaseUntil: currentRun.deadlineAt },
      new AbortController().signal,
    );
    const afterFeedback = await service.get(actor, convId, storedSession.id);
    expect(afterFeedback.stage).toBe('FEEDBACK');

    // Wrong questionId rejected for NEXT
    await expect(service.next(actor, convId, storedSession.id, {
      schemaVersion: 2,
      requestId: randomUUID(),
      expectedRevision: afterFeedback.revision,
      questionId: randomUUID(),
    })).rejects.toMatchObject({ code: 'STALE_TASK' });

    // Valid NEXT with optional selfExplanation transitions to QUESTION for Câu 2
    await service.next(actor, convId, storedSession.id, {
      schemaVersion: 2,
      requestId: randomUUID(),
      expectedRevision: afterFeedback.revision,
      questionId: q1Id,
      selfExplanation: 'Bảng phải không khớp sẽ thành NULL.',
    });
    runtime.invoke.mockResolvedValueOnce({
      status: 'SETTLED',
      result: { schemaVersion: 2, stage: 'QUESTION', question: { prompt: 'Câu 2: B-Tree Index tối ưu gì?' }, sourceRefIds: [], limitations: [] },
    });
    await service.runTurn(
      { ownerId: actor.userId, conversationId: convId, turnId: currentTurn.id, writerGeneration: 1, workerSlot: 0, leaseToken: 1 } as any,
      { ...currentTurn, status: 'RUNNING', leaseToken: 1, workerSlot: 0, leaseUntil: currentRun.deadlineAt },
      new AbortController().signal,
    );
    const reloadedQ2 = await service.get(actor, convId, storedSession.id);
    expect(reloadedQ2.currentQuestionIndex).toBe(2);
    expect(reloadedQ2.question?.prompt).toContain('B-Tree Index');

    // FINISH completes cleanly into SUMMARY
    await service.finish(actor, convId, storedSession.id, {
      schemaVersion: 2,
      requestId: randomUUID(),
      expectedRevision: reloadedQ2.revision,
      questionId: reloadedQ2.question!.id,
    });
    runtime.invoke.mockResolvedValueOnce({
      status: 'SETTLED',
      result: { schemaVersion: 2, stage: 'SUMMARY', summary: 'Bạn đã ôn 2 câu về JOIN và Index.', sourceRefIds: [], limitations: [] },
    });
    await service.runTurn(
      { ownerId: actor.userId, conversationId: convId, turnId: currentTurn.id, writerGeneration: 1, workerSlot: 0, leaseToken: 1 } as any,
      { ...currentTurn, status: 'RUNNING', leaseToken: 1, workerSlot: 0, leaseUntil: currentRun.deadlineAt },
      new AbortController().signal,
    );
    const completedSummary = await service.get(actor, convId, storedSession.id);
    expect(completedSummary.status).toBe('COMPLETED');
    expect(completedSummary.stage).toBe('SUMMARY');
    expect(completedSummary.summary).toContain('JOIN và Index');
    const summaryMessages = runtime.invoke.mock.calls.at(-1)![4].messages;
    const summaryInput = JSON.parse(summaryMessages[1].content);
    expect(summaryInput.priorResponses).toEqual([{ responseNumber: 1, text: 'Giữ toàn bộ hàng bảng trái.' }]);
    expect(summaryMessages[0].content).toContain('Do not ask another question or suggest continuing this completed session');
    expect(item.id).toBe('sql-join');
    expect(getPublicRoadmapCatalog).toBeDefined();
  });

  it('keeps MIXED auto-discovered V2 session hash stable across get() revalidation', async () => {
    const item = { id: 'spring-boot-security', title: 'Spring Security' };
    const unrelatedItem = { id: 'git-recovery', title: 'Git recovery' };
    vi.mocked(getPublicRoadmapCatalog).mockResolvedValue({ dataset: { items: [item, unrelatedItem], roadmaps: [] } } as any);
    const service = new StudySessionService({
      prisma: { aiLearnerPreference: { findFirst: vi.fn(async () => null) } },
      grounding: {
        retrieveCompanionKnowledgeWithDiagnostics: vi.fn(async () => ({
          bundle: {
            query: 'auth',
            passages: [
              { target: { kind: 'ITEM', itemId: 'spring-boot-security' }, text: 'Authentication validates identity.',
                providerUseEligible: true, access: 'PUBLIC' },
              { target: { kind: 'ITEM', itemId: 'git-recovery' }, text: 'A tool can automate repetition during recovery.',
                providerUseEligible: true, access: 'PUBLIC' },
            ],
            relatedResources: [],
            retrievalReason: 'MATCH',
          },
        })),
      },
      contexts: {
        resolveCompanionContexts: vi.fn(async (_a: any, refs: any[]) => ({
          contexts: refs.map((ref) => ({ ref, readable: true, providerDisposition: 'ELIGIBLE' })),
        })),
      },
    } as any);
    const actorLocal = { userId: 'learner-1', userRole: 'learner', traceId: 't-mixed' };
    const { contextRefs, hash: startHash, evidenceMode, agenda } = await service.sourcesV2(
      actorLocal,
      'authentication và spaced repetition',
      'STANDARD',
      undefined,
      new AbortController().signal,
    );
    expect(evidenceMode).toBe('MIXED');
    expect(contextRefs).toEqual([{ kind: 'ITEM', id: 'spring-boot-security' }]);
    expect(agenda.find(a => /authentication/iu.test(a.topic))?.evidenceMode).toBe('CATALOG');
    expect(agenda.find(a => /spaced repetition/iu.test(a.topic))?.evidenceMode).toBe('GENERAL');

    const recheck = await service.sourcesV2(
      actorLocal,
      'authentication và spaced repetition',
      'STANDARD',
      contextRefs,
      new AbortController().signal,
    );
    expect(recheck.hash).toBe(startHash);
  });

  it('uses GENERAL when automatic candidates only mention unrelated topic words', async () => {
    vi.mocked(getPublicRoadmapCatalog).mockResolvedValue({ dataset: { items: [
      { id: 'golang-basics', title: 'Golang basics' },
      { id: 'git-recovery', title: 'Git recovery' },
      { id: 'golang-concurrency', title: 'Golang concurrency' },
    ], roadmaps: [] } } as any);
    const resolveCompanionContexts = vi.fn(async (_actor: unknown, refs: any[]) => ({
      contexts: refs.map(ref => ({ ref, readable: true, providerDisposition: 'ELIGIBLE' })),
    }));
    const service = new StudySessionService({
      grounding: { retrieveCompanionKnowledgeWithDiagnostics: vi.fn(async () => ({ bundle: {
        query: 'Pomodoro và spaced repetition', relatedResources: [], retrievalReason: 'MATCH',
        passages: [
          { target: { kind: 'ITEM', itemId: 'golang-basics' }, text: 'Spaced workers improve concurrency; repetition helps avoid race conditions.', providerUseEligible: true, access: 'PUBLIC' },
          { target: { kind: 'ITEM', itemId: 'git-recovery' }, text: 'Recover a project after errors.', providerUseEligible: true, access: 'PUBLIC' },
          { target: { kind: 'ITEM', itemId: 'golang-concurrency' }, text: 'Run concurrent workers safely.', providerUseEligible: true, access: 'PUBLIC' },
        ],
      } })) },
      contexts: { resolveCompanionContexts },
    } as any);

    const result = await (service as any).sourcesV2(actor, 'Pomodoro và spaced repetition', 'SIMPLE', undefined, new AbortController().signal);

    expect(result.evidenceMode).toBe('GENERAL');
    expect(result.contextRefs).toEqual([]);
    expect(result.resolvedItemIds).toEqual([]);
    expect(result.agenda.every((entry: any) => entry.evidenceMode === 'GENERAL')).toBe(true);
    expect(resolveCompanionContexts).not.toHaveBeenCalled();
  });

  it('uses non-English goal segments to admit Catalog evidence only when each concept is supported', async () => {
    vi.mocked(getPublicRoadmapCatalog).mockResolvedValue({ dataset: { items: [
      { id: 'spring-security', title: 'Spring Security' },
    ], roadmaps: [] } } as any);
    const service = new StudySessionService({
      grounding: { retrieveCompanionKnowledgeWithDiagnostics: vi.fn(async () => ({ bundle: {
        query: 'xác thực danh tính và phân quyền', relatedResources: [], retrievalReason: 'MATCH',
        passages: [{ target: { kind: 'ITEM', itemId: 'spring-security' },
          text: 'Xác thực danh tính trước; phân quyền quyết định quyền truy cập.', providerUseEligible: true, access: 'PUBLIC' }],
      } })) },
      contexts: { resolveCompanionContexts: vi.fn(async (_actor: unknown, refs: any[]) => ({
        contexts: refs.map(ref => ({ ref, readable: true, providerDisposition: 'ELIGIBLE' })),
      })) },
    } as any);

    const result = await (service as any).sourcesV2(actor, 'xác thực danh tính và phân quyền', 'SIMPLE', undefined, new AbortController().signal);

    expect(result.evidenceMode).toBe('CATALOG');
    expect(result.contextRefs).toEqual([{ kind: 'ITEM', id: 'spring-security' }]);
    expect(result.agenda.every((entry: any) => entry.evidenceMode === 'CATALOG')).toBe(true);
  });

  it('does not turn an explicitly selected empty public roadmap into GENERAL Coach evidence', async () => {
    vi.mocked(getPublicRoadmapCatalog).mockResolvedValue({ dataset: {
      items: [],
      roadmaps: [{ id: 'roadmap.empty', kind: 'SKILL_BASED', status: 'SUPPORTED', title: 'Empty', groups: [], placements: [] }],
    } } as any);
    const service = new StudySessionService({
      contexts: { resolveCompanionContexts: vi.fn(async (_actor, refs: any[]) => ({
        contexts: refs.map(ref => ({ ref, readable: true, providerDisposition: 'ELIGIBLE' })),
      })) },
    } as any);

    await expect(service.sourcesV2(actor, 'Quiz me on this roadmap', 'STANDARD', [
      { kind: 'SKILL_ROADMAP', id: 'roadmap.empty' },
    ], new AbortController().signal)).rejects.toMatchObject({ code: 'SOURCE_UNAVAILABLE' });
  });

  it('rejects selected Coach source kinds it cannot resolve instead of labeling them GENERAL', async () => {
    const roadmapId = randomUUID();
    const service = new StudySessionService({
      contexts: { resolveCompanionContexts: vi.fn(async (_actor, refs: any[]) => ({
        contexts: refs.map(ref => ({ ref, readable: true, providerDisposition: 'LOCAL_ONLY' })),
      })) },
    } as any);

    await expect(service.sourcesV2(actor, 'Quiz me on my roadmap', 'STANDARD', [
      { kind: 'MY_ROADMAP', id: roadmapId },
    ], new AbortController().signal)).rejects.toMatchObject({ code: 'SOURCE_UNAVAILABLE' });
  });

  it('binds selected Coach roadmap evidence hashes to its current Items', async () => {
    const ref = { kind: 'PUBLIC_ROADMAP' as const, id: 'roadmap.hash' };
    const roadmap = { id: ref.id, kind: 'ROLE_BASED', status: 'SUPPORTED', title: 'Roadmap', groups: [],
      placements: [{ id: 'placement.hash', itemId: 'item.hash', groupId: null, order: 0 }], relations: [] };
    const dataset = (title: string) => ({ roadmaps: [roadmap], items: [{ id: 'item.hash', title }] });
    vi.mocked(getPublicRoadmapCatalog)
      .mockResolvedValueOnce({ dataset: dataset('Original item') } as any)
      .mockResolvedValueOnce({ dataset: dataset('Changed item') } as any);
    const runtime = { contexts: { resolveCompanionContexts: vi.fn(async (_actor: unknown, refs: any[]) => ({
      contexts: refs.map(sourceRef => ({ ref: sourceRef, readable: true, providerDisposition: 'ELIGIBLE' })),
    })) } };
    const service = new StudySessionService(runtime as any);
    const signal = new AbortController().signal;

    const original = await (service as any).sourcesV2(actor, 'Quiz me on the roadmap', 'STANDARD', [ref], signal);
    const changed = await (service as any).sourcesV2(actor, 'Quiz me on the roadmap', 'STANDARD', [ref], signal);

    expect(changed.hash).not.toBe(original.hash);
  });
});
