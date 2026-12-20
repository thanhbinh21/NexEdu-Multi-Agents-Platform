import { randomUUID } from 'node:crypto';
import { describe, expect, it, vi } from 'vitest';
import { serviceBodyHash } from '@lms/nestjs-common';
import { aiBackgroundJobSchema } from '@lms/types';
import { StudySessionService, splitGoalConcepts } from '../../src/learning-companion/study-session.service.js';
import { AiCapabilityError } from '../../src/capabilities/ai-capability.service.js';
vi.mock('../../src/learning-companion/course-roadmap.source.js', () => ({
  getPublicRoadmapCatalog: vi.fn(async () => ({ dataset: { items: [], roadmaps: [] } })),
}));
import { getPublicRoadmapCatalog } from '../../src/learning-companion/course-roadmap.source.js';
import { buildAiContextPacket } from '../../src/learning-companion/unified-context.js';
import { coachBatchMessages } from '../../src/learning-companion/study-coach.js';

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
  let pendingTurn: any;
  let saved: any;
  const tx = { $queryRaw: async () => [], $executeRaw: async () => 0,
    learningCompanionConversation: { findUnique: async () => conversation, findFirst: async () => conversation },
    learningCompanionTurn: { findUnique: async ({ where }: any) => where.id === pendingTurn?.id ? pendingTurn : null,
      updateMany: async ({ data }: any) => {
      pendingTurn = { ...pendingTurn, ...data };
      return { count: 1 };
    } },
    aiStudySessionCommand: { findUnique: async () => saved, create: async ({data}: any) => { saved = data; return saved; } },
    aiStudySession: {
      findFirst: async ({where}: any) => where.ownerId === row.ownerId && where.conversationId === row.conversationId && where.id === row.id ? row : null,
      update: async ({data}: any) => { row = {...row, ...data, revision: data.revision?.increment ? row.revision + data.revision.increment : data.revision ?? row.revision }; return row; },
    },
  };
  const ledger = { cancelQueuedRunIn: vi.fn(async (..._args: any[]) => ({ status: 'CANCELLED' as const, dispatchState: 'NOT_SENT' as const })) };
  const runtime = { prisma: { ...tx, $transaction: async (fn:any) => fn(tx) }, options: { assertActive: vi.fn() },
    assertConversation: async () => conversation, ledger };
  return { service: new StudySessionService(runtime as any), tx, ledger,
    save: (value: any) => { saved = value; }, setRow: (value:any) => { row = value; }, setPendingTurn: (value: any) => { pendingTurn = value; },
    getPendingTurn: () => pendingTurn };
}

describe('Study session command journal', () => {
  it.each([
    ['Tạo cho tôi một phiên ôn tập.', 'STUDY_TOPIC_REQUIRED'],
    ['Can you make a quiz?', 'STUDY_TOPIC_REQUIRED'],
    ['Make me a quiz called "Study 101"', 'STUDY_TOPIC_REQUIRED'],
    ['Hãy tạo cho mình một phiên ôn tập gồm 2 câu trắc nghiệm.', 'STUDY_TOPIC_REQUIRED'],
    ['Cho tôi 3 câu trắc nghiệm bằng tiếng Việt.', 'STUDY_TOPIC_REQUIRED'],
    ['Cách làm bánh bông lan bằng nồi cơm điện', 'STUDY_TOPIC_NEEDS_MAIN'],
    ['Lịch sử thời Phục Hưng', 'STUDY_TOPIC_NEEDS_MAIN'],
    ['Công nghệ chưa có trong danh mục ZyxNewDB', 'STUDY_TOPIC_NEEDS_MAIN'],
  ])('rejects a direct START before allocating work for %s', async (goal, code) => {
    const { service, tx } = setup();
    const command = vi.spyOn(tx.aiStudySessionCommand, 'create');
    await expect(service.start(actor, c, {
      schemaVersion: 2, requestId: randomUUID(), expectedRevision: 1, goal, depth: 'SIMPLE',
    })).rejects.toMatchObject({ code, statusCode: 400 });
    expect(command).not.toHaveBeenCalled();
  });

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
  it.each(['standalone', 'analysis', 'deleted'])('uses the learner request or the validated prior analysis for Coach (%s)', async scenario => {
    const priorAnalysis = scenario === 'standalone' ? undefined : {
      artifactId: randomUUID(), revision: 1, resultHash: 'b'.repeat(64), title: 'Redis Sorted Set',
      summary: 'Top K', body: 'ZADD updates scores',
    };
    const learnerGoal = priorAnalysis ? 'Ôn tập riêng ZADD từ phân tích này' : 'Quiz me on LEFT JOIN; do not reveal the answer before I respond.';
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
      aiUnifiedArtifact:{findFirst:async () => scenario === 'deleted' ? null : { id: priorAnalysis?.artifactId }},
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
        const batchInput = JSON.parse(args[4].messages[1].content);
        const questions = Array.from({ length: batchInput.questionCount }, (_, idx) => ({
          agendaIndex: idx + 1,
          prompt: `Câu ${idx + 1}: ${batchInput.agenda[idx]?.topic ?? 'LEFT JOIN'}`,
          choices: ['A. Giữ bản ghi bảng trái', 'B. Chỉ giữ bản ghi khớp', 'C. Xóa bảng phải', 'D. Tạo khóa chính'],
          correctIndex: 0,
          explanation: 'LEFT JOIN giữ toàn bộ hàng bảng trái.',
          focusConcept: batchInput.agenda[idx]?.topic ?? `LEFT JOIN ${idx + 1}`,
          difficulty: idx % 2 ? 'APPLICATION' : 'BASIC',
          questionType: idx % 2 ? 'SCENARIO' : 'RECALL',
          sourceRefIds: batchInput.agenda[idx]?.sourceRefIds ?? [],
        }));
        return {
          status:'SETTLED',
          result:{
            schemaVersion:1,
            questions,
            sourceRefIds:[...new Set(questions.flatMap(question => question.sourceRefIds))],
            limitations:[],
          },
        };
      })};

    const result = new StudySessionService(runtime as any).delegateFromMain(actor,parent as any,
      {schemaVersion:1,kind:'DELEGATE',childKind:'STUDY_COACH',goal:expandedGoal},packet,new AbortController().signal,
      undefined, priorAnalysis);
    if (scenario === 'deleted') {
      await expect(result).rejects.toMatchObject({ code: 'SOURCE_UNAVAILABLE' });
      expect(runtime.invoke).not.toHaveBeenCalled();
      return;
    }
    await result;
    expect(storedSession.sessionVersion).toBe(2);
    if (priorAnalysis) {
      expect(storedSession.goal).toContain(priorAnalysis.title);
      expect(storedSession.goal).toContain(learnerGoal);
      expect(JSON.parse(coachSpecification.messages[1].content)).toMatchObject({
        goal: expect.stringContaining('ZADD'), questionCount: 10, analysisContext: { keyFindings: priorAnalysis.body },
      });
      return;
    }
    expect(storedSession.goal).toBe(learnerGoal);
    expect(storedSession.goalHash).toBe(serviceBodyHash(learnerGoal));
    expect(JSON.parse(coachSpecification.messages[1].content).goal).toBe('LEFT JOIN');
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
  it.each([['CANCELLED', 'CANCELLED'], ['UNKNOWN', 'UNKNOWN']] as const)(
    'cancels a pending Coach turn with its queued run and preserves %s accounting certainty', async (certainty, turnStatus) => {
      const fixture = setup();
      const turnId = randomUUID(), runId = randomUUID();
      fixture.setRow({ ...session, pendingTurnId: turnId });
      fixture.setPendingTurn({ id: turnId, ownerId: actor.userId, conversationId: c, status: 'QUEUED',
        input: { unified: { runId, purpose: 'STUDY' } } });
      fixture.ledger.cancelQueuedRunIn.mockResolvedValue({ status: certainty,
        dispatchState: certainty === 'UNKNOWN' ? 'UNKNOWN' : 'NOT_SENT' });

      await fixture.service.cancel(actor, c, s, request);

      expect(fixture.ledger.cancelQueuedRunIn).toHaveBeenCalledWith(fixture.tx, {
        ownerId: actor.userId, conversationId: c, turnId, runId, sessionId: s,
      });
      expect(fixture.getPendingTurn()).toMatchObject({ status: turnStatus });
    },
  );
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
  it.each(['UNKNOWN', 'RESERVED'] as const)('preserves an unresolved %s dispatch on worker recovery without generating again', async stepStatus => {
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
      aiRunStepReservation:{findUnique:async()=>({status:stepStatus,providerRequestId:randomUUID()})} };
    const runtime = {prisma:{...tx,$transaction:async(fn:any)=>fn(tx)},assertConversation:async()=>conversation,
      ledger:{settleInference:vi.fn(async()=>undefined)}, invoke:vi.fn(async()=>{throw Error('must not dispatch');})};
    const result = await new StudySessionService(runtime as any).runTurn({turnId,ownerId:actor.userId, conversationId:c,workerSlot:1,
      leaseToken:1,writerGeneration:1},row as any,new AbortController().signal);
    expect(result).toMatchObject({status:'UNKNOWN',dispatchState:'UNKNOWN'});
    expect(runtime.invoke).not.toHaveBeenCalled();
  });

  it.each(['CAPACITY_WAIT', 'SOURCE_UNAVAILABLE'] as const)('resumes a Study reservation with accurate terminal certainty for %s', async failureCode => {
    const turnId = randomUUID(), runId = randomUUID(), deadlineAt = new Date(Date.now() + 60_000);
    const expiresAt = new Date(Date.now() + 120_000);
    const createdAt = new Date(Date.now() - 1000).toISOString();
    const sourceFingerprint = 'a'.repeat(64);
    const packet = buildAiContextPacket({ ownerId: actor.userId, conversationId: c, turnId, runId, purpose: 'STUDY', goal: 'Goal',
      policyVersion: 'policy', termsVersion: conversation.termsVersion, profileVersion: conversation.profileVersion, consentRevision: 1,
      createdAt, expiresAt: expiresAt.toISOString(), passages: [{ sourceRef: { schemaVersion: 1, refId: 'study.source', sourceOwner: 'CATALOG',
        entityId: 'sql-join', sectionLocator: 'item.summary', contentFingerprint: sourceFingerprint },
        rights: { schemaVersion: 1, accessScope: 'PUBLIC', exportScope: 'APPROVED', releaseStage: 'CONTENT',
          fetchedAt: createdAt, expiresAt: expiresAt.toISOString() }, text: 'SQL JOIN combines rows from related tables.' }],
      allowedCapabilities: ['ANSWER', 'STUDY_COACH'] });
    const sourcePacketHash = serviceBodyHash([['sql-join', sourceFingerprint]]);
    const run: any = { id: runId, turnId, ownerId: actor.userId, conversationId: c, sessionId: s, sessionRevision: 3,
      sessionStage: 'QUESTION', purpose: 'STUDY', phase: 'STUDY_INVOKE_V1', status: 'QUEUED', writerGeneration: 1,
      revision: 1, workflowEpoch: 1, deadlineAt, sourcePacketHash, goalHash: packet.goalHash, contextHash: packet.packetHash,
      contextPacket: packet, profileVersion: conversation.profileVersion, termsVersion: conversation.termsVersion,
      policyVersion: 'policy', consentRevision: 1, tombstonedAt: null };
    const turn: any = { id: turnId, ownerId: actor.userId, conversationId: c, status: 'RUNNING', backgroundRevision: 1,
      writerGeneration: 1, workerSlot: 1, leaseToken: 7, leaseUntil: deadlineAt, input: { text: 'my answer' } };
    const studySession: any = { ...session, id: s, conversationId: c, stage: 'QUESTION', revision: 3,
      sourceRefs: [{ kind: 'ITEM', id: 'sql-join' }], sourcePacketHash, goalHash: packet.goalHash, pendingTurnId: turnId, status: 'ACTIVE', tombstonedAt: null,
      payloadExpiresAt: expiresAt, usedGenerates: 0, reservedGenerates: 1, maxGenerates: 24 };
    const job = aiBackgroundJobSchema.parse({ schemaVersion: 2, jobId: randomUUID(), kind: 'RUN_COMPANION', targetId: turnId,
      targetRevision: 1, deliveryRevision: 1, writerGeneration: 1, profileVersion: conversation.profileVersion,
      expiresAt: expiresAt.toISOString() });
    const outbox = { id: job.jobId, schemaVersion: 2, status: 'V2', deliveryRevision: 1, deliveryState: 'CLAIMED',
      boundLeaseToken: 7, boundWriterGeneration: 1, lastErrorCode: 'CAPACITY_WAIT', job };
    const runUpdate = vi.fn(async ({ data }: any) => { Object.assign(run, data); return { count: 1 }; });
    const sessionUpdate = vi.fn(async () => ({ count: 1 }));
    const tx: any = { $queryRaw: vi.fn(async () => []), learningCompanionTurn: { findFirst: vi.fn(async () => turn) },
      aiUnifiedRun: { findUnique: vi.fn(async () => run), updateMany: runUpdate },
      aiStudySession: { findFirst: vi.fn(async () => studySession), updateMany: sessionUpdate },
      aiStudySessionCommand: { findFirst: vi.fn(async () => ({ kind: 'RESPOND' })) },
      aiRunStepReservation: { findUnique: vi.fn(async () => ({ status: 'RESERVED', providerRequestId: randomUUID() })) },
      aiAgentJobOutbox: { findUnique: vi.fn(async () => outbox) },
      aiProviderRequest: { findUnique: vi.fn(async () => null) } };
    const invoke = vi.fn(async () => { throw failureCode === 'CAPACITY_WAIT' ? new AiCapabilityError('CAPACITY_WAIT') : Object.assign(new Error(failureCode), { code: failureCode }); });
    const runtime: any = { prisma: { ...tx, $transaction: async (fn: any) => fn(tx) }, assertConversation: async () => conversation,
      assertPacketCurrent: async () => packet, routeConsentFor: async () => ({ routeSet: {} }), invoke,
      ledger: { cancelQueuedRunIn: vi.fn(async () => ({ status: 'FAILED', dispatchState: 'NOT_SENT' })) } };
    const lease = { turnId, ownerId: actor.userId, conversationId: c, leaseToken: 7, workerSlot: 1, writerGeneration: 1 };
    const studyService = new StudySessionService(runtime);

    expect(await (studyService as any).isDurableCapacityWaitRetry(lease, turn, job, randomUUID())).toBe(true);
    if (failureCode === 'CAPACITY_WAIT') {
      await expect(studyService.runTurn(lease, turn, new AbortController().signal, undefined, job)).rejects.toMatchObject({ code: 'CAPACITY_WAIT' });
    } else {
      await expect(studyService.runTurn(lease, turn, new AbortController().signal, undefined, job)).resolves.toMatchObject({ status: 'FAILED', reason: 'SOURCE_UNAVAILABLE', dispatchState: 'NOT_SENT' });
      expect(runtime.ledger.cancelQueuedRunIn).toHaveBeenCalledWith(tx, expect.objectContaining({ expectedRunStatus: 'RUNNING', runFence: { revision: 1, workflowEpoch: 1, writerGeneration: 1 } }));
    }
    expect(invoke).toHaveBeenCalledOnce();
    expect(runUpdate).toHaveBeenCalledWith(expect.objectContaining({ data: expect.objectContaining({ status: 'RUNNING' }) }));
    if (failureCode === 'CAPACITY_WAIT') expect(sessionUpdate).not.toHaveBeenCalled();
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
      aiLearnerMemory: {
        findMany: vi.fn(async () => []),
        create: vi.fn(async ({ data }: any) => data),
        updateMany: vi.fn(async () => ({ count: 0 })),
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
    // Test GENERAL free topic V2 BATCH_MCQ_V1 start with SIMPLE (5/10/8): 1 GENERATE for START, 0 for RESPOND/NEXT/FINISH, 1 opt-in for REVEAL
    const reread = vi.spyOn(service, 'get');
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
      questionTarget: 5,
    });
    expect(startView.pendingTurnId).toBeTruthy();
    expect(reread).not.toHaveBeenCalled();
    expect(storedSession.maxResponses).toBe(5);
    expect(storedSession.maxGenerates).toBe(8);

    // Worker settles START batch generation (1st and only mandatory provider call)
    runtime.invoke.mockResolvedValueOnce({
      status: 'SETTLED',
      result: {
        schemaVersion: 1,
        questions: [
          {
            prompt: 'Câu 1: LEFT JOIN là gì?',
            agendaIndex: 1,
            choices: ['A. Giữ toàn bộ hàng bảng trái', 'B. Chỉ lấy phần giao', 'C. Sắp xếp dữ liệu', 'D. Xóa dữ liệu trùng'],
            correctIndex: 0,
            explanation: 'LEFT JOIN giữ mọi hàng của bảng bên trái và điền NULL nếu bảng phải không khớp.',
            focusConcept: 'SQL LEFT JOIN',
            difficulty: 'BASIC',
            questionType: 'RECALL',
            sourceRefIds: [],
          },
          {
            prompt: 'Câu 2: B-Tree Index tối ưu gì?',
            agendaIndex: 2,
            choices: ['A. Truy vấn phạm vi & sắp xếp', 'B. Lưu file nhị phân', 'C. Mã hóa mật khẩu', 'D. Thay thế primary key'],
            correctIndex: 0,
            explanation: 'B-Tree duy trì thứ tự khóa nên tối ưu truy vấn phạm vi.',
            focusConcept: 'B-Tree Index',
            difficulty: 'APPLICATION',
            questionType: 'SCENARIO',
            sourceRefIds: [],
          },
          {
            prompt: 'Câu 3: INNER JOIN trả về gì?',
            agendaIndex: 3,
            choices: ['A. Chỉ các hàng khớp ở cả hai bảng', 'B. Toàn bộ bảng phải', 'C. Tích Descartes luôn đúng', 'D. Chỉ hàng NULL'],
            correctIndex: 0,
            explanation: 'INNER JOIN chỉ giữ các cặp hàng thỏa điều kiện nối.',
            focusConcept: 'INNER JOIN',
            difficulty: 'BASIC',
            questionType: 'RECALL',
            sourceRefIds: [],
          },
          {
            prompt: 'Câu 4: Khi nào tránh thêm quá nhiều index?',
            agendaIndex: 4,
            choices: ['A. Khi bảng ghi nhiều vì chậm INSERT/UPDATE', 'B. Khi bảng chỉ đọc', 'C. Khi muốn tăng tốc SELECT', 'D. Không bao giờ'],
            correctIndex: 0,
            explanation: 'Mỗi index phải được cập nhật khi ghi dữ liệu.',
            focusConcept: 'Chi phí ghi của Index',
            difficulty: 'BASIC',
            questionType: 'DISTINCTION',
            sourceRefIds: [],
          },
          {
            prompt: 'Câu 5: Composite Index ưu tiên cột nào trước?',
            agendaIndex: 5,
            choices: ['A. Cột dẫn đầu (leftmost prefix)', 'B. Cột cuối cùng', 'C. Cột nullable nhất', 'D. Không theo thứ tự'],
            correctIndex: 0,
            explanation: 'B-Tree composite index tận dụng tốt nhất quy tắc leftmost prefix.',
            focusConcept: 'Composite Index',
            difficulty: 'BASIC',
            questionType: 'RECALL',
            sourceRefIds: [],
          },
        ],
        sourceRefIds: [],
        limitations: ['Kiến thức nền tảng chung'],
      },
    });
    await service.runTurn(
      { ownerId: actor.userId, conversationId: convId, turnId: currentTurn.id, writerGeneration: 1, workerSlot: 0, leaseToken: 1 } as any,
      { ...currentTurn, status: 'RUNNING', leaseToken: 1, workerSlot: 0, leaseUntil: currentRun.deadlineAt },
      new AbortController().signal,
    );
    expect(runtime.invoke).toHaveBeenCalledTimes(1);
    expect(storedTurns).toHaveLength(1);
    const reloadedQ1 = await service.get(actor, convId, storedSession.id);
    expect(reloadedQ1.quizMode).toBe('BATCH_MCQ_V1');
    expect(reloadedQ1.currentQuestionIndex).toBe(1);
    expect(reloadedQ1).not.toHaveProperty('currentAnswer');
    expect(reloadedQ1).not.toHaveProperty('explanation');
    const q1Id = reloadedQ1.question!.id;

    // Deterministic RESPOND -> instant REVEALED without provider call or new turn/run
    runtime.assertConversation.mockClear();
    const afterRespond = await service.respond(actor, convId, storedSession.id, {
      schemaVersion: 1,
      requestId: randomUUID(),
      expectedRevision: reloadedQ1.revision,
      response: 'A',
    });
    expect(runtime.assertConversation).toHaveBeenCalledTimes(1);
    expect(afterRespond.stage).toBe('REVEALED');
    expect(afterRespond.pendingTurnId).toBeUndefined();
    expect(afterRespond.currentAnswer).toMatchObject({ selectedIndex: 0, correctIndex: 0, isCorrect: true, focusConcept: 'SQL LEFT JOIN' });
    expect(afterRespond.explanation).toContain('LEFT JOIN giữ mọi hàng');
    expect(runtime.invoke).toHaveBeenCalledTimes(1);
    expect(storedTurns).toHaveLength(1);

    // Wrong questionId rejected for NEXT
    await expect(service.next(actor, convId, storedSession.id, {
      schemaVersion: 2,
      requestId: randomUUID(),
      expectedRevision: afterRespond.revision,
      questionId: randomUUID(),
    })).rejects.toMatchObject({ code: 'STALE_TASK' });

    // Deterministic NEXT -> Câu 2 instantly with 0 provider calls
    const reloadedQ2 = await service.next(actor, convId, storedSession.id, {
      schemaVersion: 2,
      requestId: randomUUID(),
      expectedRevision: afterRespond.revision,
      questionId: q1Id,
    });
    expect(reloadedQ2.stage).toBe('QUESTION');
    expect(reloadedQ2.currentQuestionIndex).toBe(2);
    expect(reloadedQ2.question?.prompt).toContain('B-Tree Index');
    expect(reloadedQ2.pendingTurnId).toBeUndefined();
    expect(runtime.invoke).toHaveBeenCalledTimes(1);
    expect(storedTurns).toHaveLength(1);

    // Deterministic RESPOND on Q2 (wrong choice B) + opt-in AI deep analysis ("Phân tích thêm bằng AI")
    const afterQ2Respond = await service.respond(actor, convId, storedSession.id, {
      schemaVersion: 1,
      requestId: randomUUID(),
      expectedRevision: reloadedQ2.revision,
      response: 'B',
    });
    expect(afterQ2Respond.currentAnswer).toMatchObject({ selectedIndex: 1, correctIndex: 0, isCorrect: false, focusConcept: 'B-Tree Index' });

    const revealAccepted = await service.reveal(actor, convId, storedSession.id, {
      schemaVersion: 1,
      requestId: randomUUID(),
      expectedRevision: afterQ2Respond.revision,
    });
    expect(revealAccepted.pendingTurnId).toBeTruthy();
    runtime.invoke.mockResolvedValueOnce({
      status: 'SETTLED',
      result: {
        schemaVersion: 2,
        stage: 'REVEALED',
        explanation: 'Phân tích sâu: B-Tree lưu khóa có thứ tự nên hỗ trợ BETWEEN/ORDER BY, còn file nhị phân nên lưu ngoài DB hoặc object storage.',
        sourceRefIds: [],
        limitations: ['Kiến thức nền tảng chung'],
      },
    });
    await service.runTurn(
      { ownerId: actor.userId, conversationId: convId, turnId: currentTurn.id, writerGeneration: 1, workerSlot: 0, leaseToken: 1 } as any,
      { ...currentTurn, status: 'RUNNING', leaseToken: 1, workerSlot: 0, leaseUntil: currentRun.deadlineAt },
      new AbortController().signal,
    );
    expect(runtime.invoke).toHaveBeenCalledTimes(2);
    const afterAiDeep = await service.get(actor, convId, storedSession.id);
    expect(afterAiDeep.hasAiAnalysis).toBe(true);
    expect(afterAiDeep.explanation).toContain('B-Tree duy trì thứ tự khóa');
    expect(afterAiDeep.currentAnswer?.aiAnalysis).toContain('Phân tích sâu');

    const reloadedQ3 = await service.next(actor, convId, storedSession.id, {
      schemaVersion: 2,
      requestId: randomUUID(),
      expectedRevision: afterAiDeep.revision,
      questionId: afterAiDeep.question!.id,
      selfExplanation: 'Mình nhầm với file nhị phân, còn B-Tree giữ thứ tự để truy vấn phạm vi.',
    });
    expect(reloadedQ3.stage).toBe('QUESTION');
    expect(reloadedQ3).not.toHaveProperty('selfExplanations');
    expect(storedSession.studyState.selfExplanations).toContainEqual(expect.objectContaining({
      questionId: afterAiDeep.question!.id,
      note: 'Mình nhầm với file nhị phân, còn B-Tree giữ thứ tự để truy vấn phạm vi.',
    }));

    // Deterministic FINISH completes cleanly into SUMMARY with 0 extra provider calls
    const completedSummary = await service.finish(actor, convId, storedSession.id, {
      schemaVersion: 2,
      requestId: randomUUID(),
      expectedRevision: reloadedQ3.revision,
      questionId: reloadedQ3.question!.id,
    });
    expect(completedSummary.status).toBe('COMPLETED');
    expect(completedSummary.stage).toBe('SUMMARY');
    expect(completedSummary.summary).toContain('2/5');
    expect(completedSummary.summary).toContain('SQL LEFT JOIN');
    expect(completedSummary.summary).toContain('B-Tree Index');
    expect(completedSummary.summary).toContain('Mình nhầm với file nhị phân, còn B-Tree giữ thứ tự để truy vấn phạm vi.');
    expect(completedSummary.summary).toContain('chưa tự động chấm lại hay xác nhận đã hiểu');
    expect(completedSummary.summary).toContain('1/2');
    expect(completedSummary.quizSummary).toMatchObject({
      targetCount: 5, answeredCount: 2, correctCount: 1, wrongCount: 1, unansweredCount: 3,
      reviewItems: [{
        questionNumber: 2,
        focusConcept: 'B-Tree Index',
        prompt: 'Câu 2: B-Tree Index tối ưu gì?',
        selectedChoice: 'B. Lưu file nhị phân',
        correctChoice: 'A. Truy vấn phạm vi & sắp xếp',
        explanation: 'B-Tree duy trì thứ tự khóa nên tối ưu truy vấn phạm vi.',
        sourceRefIds: [],
      }],
      nextStep: expect.stringContaining('B-Tree Index'),
    });
    expect(completedSummary.summary).toContain('một tín hiệu');
    expect(completedSummary.summary).toContain('tình huống mới');
    expect(runtime.invoke).toHaveBeenCalledTimes(2);
    expect(item.id).toBe('sql-join');
    expect(getPublicRoadmapCatalog).toBeDefined();
  });

  it('keeps targeted review focused when several catalog hits cover only the same product name', async () => {
    const items = ['cache', 'persistence', 'pubsub'].map(id => ({ id, title: 'Redis ' + id }));
    vi.mocked(getPublicRoadmapCatalog).mockResolvedValue({ dataset: { items, roadmaps: [] } } as any);
    const service = new StudySessionService({
      prisma: {},
      grounding: { retrieveCompanionKnowledgeWithDiagnostics: async () => ({ bundle: {
        passages: items.map(item => ({ target: { kind: 'ITEM', itemId: item.id }, text: item.title,
          providerUseEligible: true, access: 'PUBLIC' })),
      } }) },
      contexts: { resolveCompanionContexts: async (_actor: unknown, refs: any[]) => ({
        contexts: refs.map(ref => ({ ref, readable: true, providerDisposition: 'ELIGIBLE' })),
      }) },
    } as any);
    const result = await service.sourcesV2(actor, 'Ôn tiếp phần mình từng sai về TTL hết hạn key, Mẫu cache-aside với Redis',
      'SIMPLE', undefined, new AbortController().signal);
    expect(result.resolvedItemIds).toEqual(['cache']);
    expect(result.agenda[0]?.topic).toBe('TTL hết hạn key');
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

  it('auto-activates V2 Study Coach cleanly in GENERAL mode when no catalog passages match', async () => {
    const conversationId = randomUUID(), runId = randomUUID(), turnId = randomUUID(), sessionId = randomUUID();
    const createdAt = new Date(Date.now() - 1000).toISOString();
    const expiresAt = new Date(Date.now() + 60_000);
    const expiresAtText = expiresAt.toISOString();
    const learnerGoal = 'Ôn tập kỹ thuật Pomodoro và spaced repetition';
    const packet = buildAiContextPacket({
      ownerId: actor.userId, conversationId, turnId, runId, purpose: 'MAIN', goal: learnerGoal,
      policyVersion: 'unified-ai-v1', termsVersion: 'terms-v1', profileVersion: 'profile-v1', consentRevision: 10,
      createdAt, expiresAt: expiresAtText, passages: [], allowedCapabilities: ['ANSWER', 'STUDY_COACH'],
    });
    const deadlineAt = new Date(Date.now() + 30_000);
    const conversationRow = {
      id: conversationId, ownerId: actor.userId, status: 'ACTIVE', engineVersion: 'UNIFIED_V1', revision: 10,
      profileVersion: 'profile-v1', termsVersion: 'terms-v1', payloadExpiresAt: expiresAt, metadataExpiresAt: expiresAt,
    };
    const parent = {
      id: runId, turnId, ownerId: actor.userId, conversationId, purpose: 'MAIN', status: 'RUNNING', revision: 1, workflowEpoch: 1,
      writerGeneration: 1, goalHash: packet.goalHash, contextHash: packet.packetHash, requestId: randomUUID(), profileVersion: 'profile-v1',
      termsVersion: 'terms-v1', policyVersion: 'unified-ai-v1', consentRevision: 10, deadlineAt, payloadExpiresAt: expiresAt,
      metadataExpiresAt: expiresAt, reservedGenerates: 0,
    };
    const turn = { id: turnId, ownerId: actor.userId, conversationId, status: 'RUNNING', writerGeneration: 1, workerSlot: 1, leaseToken: 1, leaseUntil: deadlineAt };
    let currentRun = parent as any;
    let storedSession: any;
    const tx = {
      $queryRaw: async () => [{ lane: 'KAFKA' }], $executeRaw: async () => 0,
      aiRuntimeAuthority: { findUnique: async () => ({ state: 'ACTIVE', generation: 1 }) },
      learningCompanionConversation: { findUnique: async () => conversationRow },
      learningCompanionTurn: { findFirst: async () => turn },
      aiUnifiedRun: { findUnique: async () => currentRun, update: async ({ data }: any) => { currentRun = { ...currentRun, ...data }; return currentRun; } },
      aiChildTask: { findFirst: async () => null, create: async ({ data }: any) => ({ ...data, id: randomUUID(), revision: 1, workflowEpoch: 1, leaseToken: 1 }),
        updateMany: async () => ({ count: 1 }) },
      aiStudySession: { create: async ({ data }: any) => { storedSession = { ...data, id: sessionId, revision: 1, stage: 'QUESTION', status: 'ACTIVE' }; return storedSession; },
        updateMany: async ({ data }: any) => { storedSession = { ...storedSession, ...data }; return { count: 1 }; } },
    };
    const runtime = {
      prisma: { $transaction: async (fn: any) => fn(tx) },
      options: { assertActive: vi.fn() },
      assertPacketCurrent: async () => packet,
      routeConsentFor: async () => ({ version: 1 }),
      ledger: { reserveInferenceIn: async () => ({ id: randomUUID() }) },
      grounding: { retrieveCompanionKnowledgeWithDiagnostics: vi.fn(async () => ({ bundle: { query: learnerGoal, passages: [], relatedResources: [], retrievalReason: 'NO_MATCH' } })) },
      contexts: { resolveCompanionContexts: vi.fn(async () => ({ contexts: [], rejected: [] })) },
      invoke: vi.fn(async (_actor: unknown, _run: unknown, _packet: unknown, _step: unknown, specification: any) => {
        const batchInput = JSON.parse(specification.messages[1].content);
        return {
          status: 'SETTLED',
          result: {
            schemaVersion: 1,
            questions: batchInput.agenda.map((agenda: any, idx: number) => ({
              agendaIndex: agenda.index,
              prompt: `Câu ${idx + 1}: ${agenda.topic} khác gì với lựa chọn gần nhất?`,
              choices: ['A. Phân bổ lặp lại cách quãng', 'B. Học liên tục 10 tiếng', 'C. Bỏ qua kiểm tra lại', 'D. Ghi nhớ một lần'],
              correctIndex: 0,
              explanation: 'Lặp lại ngắt quãng củng cố trí nhớ dài hạn.',
              focusConcept: agenda.topic,
              difficulty: idx % 2 ? 'APPLICATION' : 'BASIC',
              questionType: idx % 2 ? 'SCENARIO' : 'RECALL',
              sourceRefIds: agenda.sourceRefIds ?? [],
            })),
            sourceRefIds: [],
            limitations: ['Kiến thức nền tảng chung'],
          },
        };
      }),
    };

    const result = await new StudySessionService(runtime as any).delegateFromMain(
      actor,
      parent as any,
      { schemaVersion: 2, kind: 'DELEGATE', childKind: 'STUDY_COACH', goal: learnerGoal },
      packet,
      new AbortController().signal,
    );

    expect(result.sessionId).toBe(sessionId);
    expect(storedSession.sessionVersion).toBe(2);
    expect(storedSession.studyState).toMatchObject({
      schemaVersion: 2,
      evidenceMode: 'GENERAL',
      quizMode: 'BATCH_MCQ_V1',
      currentQuestionIndex: 1,
      questionTarget: 10,
    });
  });

  it('keeps packet passage refs allowed during SUMMARY for V2 GENERAL sessions', async () => {
    const turnId = randomUUID(), runId = randomUUID(), deadlineAt = new Date(Date.now() + 60_000), refId = randomUUID();
    const createdAt = new Date(Date.now() - 1000).toISOString(), expiresAtText = deadlineAt.toISOString();
    const packet = buildAiContextPacket({
      ownerId: actor.userId,
      conversationId: c,
      turnId,
      runId,
      purpose: 'STUDY',
      goal: 'B-tree vs GIN',
      policyVersion: 'unified-ai-v1',
      termsVersion: 'terms-v1',
      profileVersion: 'profile-v1',
      consentRevision: 1,
      createdAt,
      expiresAt: expiresAtText,
      passages: [{
        sourceRef: {
          schemaVersion: 1,
          sourceOwner: 'CATALOG',
          entityId: 'postgresql-advanced-types',
          sectionLocator: 'item.scope',
          contentFingerprint: 'b'.repeat(64),
          refId,
        },
        rights: {
          schemaVersion: 1,
          accessScope: 'PUBLIC',
          exportScope: 'APPROVED',
          releaseStage: 'CONTENT',
          fetchedAt: createdAt,
          expiresAt: expiresAtText,
        },
        text: 'PostgreSQL hỗ trợ B-tree và GIN cho các kiểu dữ liệu khác nhau.',
      }],
    });
    const run: any = {
      id: runId, turnId, conversationId: c, ownerId: actor.userId, sessionId: s, sessionRevision: 3,
      sessionStage: 'SUMMARY', purpose: 'STUDY', phase: 'STUDY_INVOKE_V1', status: 'QUEUED', writerGeneration: 1, revision: 1,
      workflowEpoch: 1, deadlineAt, sourcePacketHash: 'source-hash', goalHash: serviceBodyHash('B-tree vs GIN'),
      contextPacket: packet,
    };
    const turn: any = { id: turnId, ownerId: actor.userId, conversationId: c, status: 'RUNNING', writerGeneration: 1, workerSlot: 0, leaseToken: 1, leaseUntil: deadlineAt, input: { kind: 'FINISH' } };
    let sessionUpdate: any;
    const generalSession: any = {
      ...session,
      sessionVersion: 2,
      goal: 'B-tree vs GIN',
      goalHash: run.goalHash,
      sourcePacketHash: run.sourcePacketHash,
      stage: 'SUMMARY',
      pendingTurnId: turnId,
      revision: 3,
      usedGenerates: 0,
      reservedGenerates: 0,
      maxGenerates: 10,
      studyState: {
        schemaVersion: 2,
        depth: 'STANDARD',
        evidenceMode: 'GENERAL',
        questionTarget: 4,
        currentQuestionIndex: 2,
        currentQuestionAttemptCount: 0,
        completedQuestionIds: [randomUUID()],
        agenda: [
          { index: 1, topic: 'B-tree', evidenceMode: 'GENERAL' },
          { index: 2, topic: 'GIN', evidenceMode: 'GENERAL' },
        ],
      },
    };
    const tx: any = {
      $queryRaw: vi.fn(async () => []),
      learningCompanionTurn: { findFirst: vi.fn(async () => turn), findMany: vi.fn(async () => []) },
      aiUnifiedRun: { findUnique: vi.fn(async () => run), findMany: vi.fn(async () => []), updateMany: vi.fn(async () => ({ count: 1 })) },
      aiStudySession: {
        findFirst: vi.fn(async () => generalSession),
        updateMany: vi.fn(async ({ data }: any) => { sessionUpdate = data; return { count: 1 }; }),
      },
      aiStudySessionCommand: { findFirst: vi.fn(async () => ({ kind: 'FINISH' })) },
      aiRunStepReservation: { findUnique: vi.fn(async () => null) },
    };
    const runtime: any = {
      prisma: { ...tx, $transaction: async (fn: any) => fn(tx) },
      assertConversation: vi.fn(async () => conversation),
      assertPacketCurrent: vi.fn(async () => ({})),
      invoke: vi.fn(async () => ({
        status: 'SETTLED',
        result: {
          schemaVersion: 2,
          stage: 'SUMMARY',
          summary: 'Bạn đã hoàn thành tổng kết về B-tree và GIN.',
          sourceRefIds: [refId],
          limitations: ['Tóm tắt ngắn gọn.'],
        },
      })),
    };
    const outcome = await new StudySessionService(runtime).runTurn(
      { turnId, ownerId: actor.userId, conversationId: c, workerSlot: 0, leaseToken: 1, writerGeneration: 1 },
      turn,
      new AbortController().signal,
    );
    expect(outcome).toMatchObject({ status: 'COMPLETED', dispatchState: 'SENT' });
    expect(sessionUpdate).toMatchObject({ status: 'COMPLETED', summary: 'Bạn đã hoàn thành tổng kết về B-tree và GIN.' });
  });

  it('decouples background STUDY_COACH handoff deadline from an already-elapsed parentRun.deadlineAt', async () => {
    const convId = randomUUID();
    const runId = randomUUID();
    const turnId = randomUUID();
    const sessionId = randomUUID();
    const fromTaskId = randomUUID();
    const handoffJobId = randomUUID();
    const pastParentDeadline = new Date(Date.now() - 5_000);
    const futureExpiry = new Date(Date.now() + 86_400_000);
    const parentRun: any = {
      id: runId,
      ownerId: actor.userId,
      conversationId: convId,
      turnId,
      requestId: randomUUID(),
      purpose: 'MAIN',
      status: 'RUNNING',
      revision: 1,
      workflowEpoch: 7,
      writerGeneration: 1,
      profileVersion: 'v2',
      termsVersion: 't2',
      policyVersion: 'p2',
      consentRevision: 1,
      contextHash: 'c'.repeat(64),
      goalHash: 'a'.repeat(64),
      deadlineAt: pastParentDeadline,
      payloadExpiresAt: futureExpiry,
      metadataExpiresAt: futureExpiry,
      reservedGenerates: 1,
      sessionId: null,
      tombstonedAt: null,
    };
    const packet: any = {
      schemaVersion: 1,
      runId,
      turnId,
      ownerId: actor.userId,
      conversationId: convId,
      purpose: 'MAIN',
      goal: 'Phân tích rồi ôn tập PostgreSQL Index',
      goalHash: parentRun.goalHash,
      packetHash: parentRun.contextHash,
      allowedCapabilities: ['STUDY_COACH'],
      constraints: [],
      candidateOrder: [],
      passages: [],
      selectedRefIds: [],
      omissions: [],
      dataClass: 'GENERAL',
    };
    const handoffJob = {
      schemaVersion: 4 as const, jobId: handoffJobId, kind: 'JOIN_CHILD' as const, targetId: fromTaskId,
      targetRevision: 2, deliveryRevision: 1, writerGeneration: 1, workflowEpoch: 1,
      profileVersion: 'v2', expiresAt: futureExpiry.toISOString(),
    };
    const handoffOutbox = {
      id: handoffJobId, schemaVersion: 4, status: 'V4', deliveryRevision: 1, deliveryState: 'CLAIMED',
      claimToken: 'current-claim', lockedUntil: new Date(Date.now() + 180_000), boundWriterGeneration: 1, job: handoffJob,
    };
    let invokedDeadlineMs = 0;
    let storedStudySession: any;
    const tx: any = {
      $queryRaw: vi.fn(async () => []),
      $executeRaw: vi.fn(async () => 0),
      learningCompanionConversation: {
        findUnique: vi.fn(async () => ({
          id: convId, ownerId: actor.userId, status: 'ACTIVE', payloadExpiresAt: futureExpiry, profileVersion: 'v2', termsVersion: 't2',
        })),
      },
      aiUnifiedRun: {
        findUnique: vi.fn(async () => parentRun),
        update: vi.fn(async ({ data }: any) => Object.assign(parentRun, data)),
      },
      aiRuntimeAuthority: { findUnique: vi.fn(async () => ({ state: 'ACTIVE', generation: 1 })) },
      aiAgentJobOutbox: { findUnique: vi.fn(async () => handoffOutbox) },
      aiChildTask: {
        findFirst: vi.fn(async () => null),
        create: vi.fn(async ({ data }: any) => data),
        updateMany: vi.fn(async () => ({ count: 1 })),
      },
      aiStudySession: {
        create: vi.fn(async ({ data }: any) => (storedStudySession = { id: sessionId, revision: 1, stage: 'QUESTION', usedGenerates: 0, reservedGenerates: 0, ...data })),
        updateMany: vi.fn(async () => ({ count: 1 })),
      },
      aiRunStepReservation: { findUnique: vi.fn(async () => null) },
    };
    const runtime: any = {
      options: { assertActive: vi.fn(async () => {}) },
      assertPacketCurrent: vi.fn(async () => packet),
      routeConsentFor: vi.fn(async () => ({})),
      ledger: { reserveInferenceIn: vi.fn(async () => ({ id: randomUUID() })) },
      invoke: vi.fn(async (_actor: unknown, runArg: any, _packet: unknown, _step: unknown, specification: any) => {
        invokedDeadlineMs = runArg.deadlineAt.getTime();
        const batchInput = JSON.parse(specification.messages[1].content);
        return { status: 'SETTLED', result: { schemaVersion: 1,
          questions: batchInput.agenda.map((agenda: any, idx: number) => ({
            agendaIndex: agenda.index, prompt: `Question ${idx + 1}: ${agenda.topic}`,
            choices: ['A. Đúng', 'B. Sai 1', 'C. Sai 2', 'D. Sai 3'], correctIndex: 0,
            explanation: 'Giải thích ngắn.', focusConcept: agenda.topic, difficulty: 'BASIC',
            questionType: 'RECALL', sourceRefIds: agenda.sourceRefIds ?? [],
          })), sourceRefIds: [], limitations: [] } };
      }),
    };
    const service = new StudySessionService({
      ...runtime,
      prisma: { ...tx, $transaction: async (fn: any) => fn(tx) },
    });
    const handoffContext = {
      isBackgroundHandoff: true as const, fromTaskId, artifactId: randomUUID(), title: 'B-Tree', summary: 'Summary', body: 'Body',
      studyPlan: { questionTarget: 3, countSource: 'TEXT' as const },
      handoffClaim: { jobId: handoffJobId, deliveryRevision: 1, targetRevision: 2, workflowEpoch: 1, parentEpoch: 7,
        writerGeneration: 1, claimToken: 'stale-claim' },
    };
    await expect(service.delegateFromMain(
      actor,
      parentRun,
      { schemaVersion: 2, kind: 'DELEGATE', childKind: 'STUDY_COACH', goal: 'Ôn tập B-Tree' },
      packet,
      undefined,
      handoffContext,
    )).rejects.toMatchObject({ code: 'STALE_TASK' });
    expect(tx.aiStudySession.create).not.toHaveBeenCalled();
    expect(runtime.ledger.reserveInferenceIn).not.toHaveBeenCalled();
    expect(runtime.invoke).not.toHaveBeenCalled();
    handoffContext.handoffClaim.claimToken = 'current-claim';
    const lookupFailure = Object.assign(new Error('Unavailable'), { code: 'UNAVAILABLE' });
    vi.mocked(getPublicRoadmapCatalog).mockRejectedValueOnce(lookupFailure);
    await expect(service.delegateFromMain(
      actor, parentRun, { schemaVersion: 2, kind: 'DELEGATE', childKind: 'STUDY_COACH', goal: 'Ôn tập B-Tree' },
      { ...packet, selectedSources: [{ ref: { kind: 'ITEM', id: 'btree' } }] }, undefined, handoffContext,
    )).rejects.toBe(lookupFailure);
    expect(runtime.invoke).not.toHaveBeenCalled();
    const catalogReads = vi.mocked(getPublicRoadmapCatalog).mock.calls.length;
    const out = await service.delegateFromMain(
      actor,
      parentRun,
      { schemaVersion: 2, kind: 'DELEGATE', childKind: 'STUDY_COACH', goal: 'Tạo buổi ôn tập dựa trên báo cáo vừa tạo, chờ người học trả lời, có giải thích đáp án sau mỗi câu.' },
      packet,
      undefined,
      handoffContext,
    );
    expect(out.sessionId).toBe(sessionId);
    expect(getPublicRoadmapCatalog).toHaveBeenCalledTimes(catalogReads);
    const request = JSON.parse(runtime.invoke.mock.calls[0][4].messages[1].content);
    expect(request).toMatchObject({ goal: 'B-Tree', questionCount: 3, analysisContext: { title: 'B-Tree', keyFindings: 'Body' } });
    expect(request.sources).toEqual([]);
    expect(storedStudySession.maxResponses).toBe(3);
    expect(storedStudySession.studyState.questionTarget).toBe(3);
    expect(invokedDeadlineMs).toBeGreaterThan(Date.now());
  });

  it('coachBatchMessages embeds stripped analysisContext up to 6,000 chars and instructs quiz grounding', () => {
    const packet = buildAiContextPacket({
      runId: randomUUID(),
      conversationId: c,
      ownerId: actor.userId,
      turnId: randomUUID(),
      purpose: 'MAIN',
      goal: 'Authentication vs Authorization',
      policyVersion: 'unified-ai-v1',
      termsVersion: conversation.termsVersion,
      profileVersion: conversation.profileVersion,
      consentRevision: conversation.revision,
      createdAt: new Date().toISOString(),
      expiresAt: conversation.payloadExpiresAt.toISOString(),
      passages: [],
      allowedCapabilities: ['STUDY_COACH'],
    });
    const refId = randomUUID();
    const longAnalysis = `${'AuthenticationFilter thiết lập SecurityContext trước AuthorizationFilter. '.repeat(60)}[${refId}]`;
    const messages = coachBatchMessages(
      packet,
      {
        ...session,
        sessionVersion: 2,
        goal: 'Ôn tập Spring Security',
        studyState: {
          schemaVersion: 2,
          depth: 'STANDARD',
          evidenceMode: 'GENERAL',
          questionTarget: 7,
          currentQuestionIndex: 0,
          completedQuestionIds: [],
          currentQuestionAttemptCount: 0,
          agenda: [{ index: 1, topic: 'Authentication vs Authorization', evidenceMode: 'GENERAL' }],
        },
      } as any,
      {
        title: 'Spring Security Authentication vs Authorization',
        summary: `Phân tích hai lớp bảo vệ [${refId}].`,
        body: longAnalysis,
      },
    );
    expect(messages[0]?.content).toContain('When analysisContext is provided, base the quiz questions');
    const userPayload = JSON.parse(messages[1]!.content);
    expect(userPayload.analysisContext.summary).toBe('Phân tích hai lớp bảo vệ.');
    expect(userPayload.analysisContext.keyFindings.length).toBeGreaterThan(2_500);
    expect(userPayload.analysisContext.keyFindings.length).toBeLessThanOrEqual(6_000);
    expect(userPayload.analysisContext.keyFindings).not.toContain(refId);
  });

  it('AI-04: preserves key findings and limitations placed past char 6,000 inside the same 6,000-char handoff budget', () => {
    const packet = buildAiContextPacket({
      runId: randomUUID(), conversationId: c, ownerId: actor.userId, turnId: randomUUID(), purpose: 'MAIN',
      goal: 'So sánh Redis và Memcached', policyVersion: 'unified-ai-v1', termsVersion: conversation.termsVersion,
      profileVersion: conversation.profileVersion, consentRevision: conversation.revision,
      createdAt: new Date().toISOString(), expiresAt: conversation.payloadExpiresAt.toISOString(),
      passages: [], allowedCapabilities: ['STUDY_COACH'],
    });
    const headMarker = 'HEAD_FINDING_REDIS_PERSISTENCE';
    const tailMarker = 'TAIL_LIMITATION_MEMCACHED_NO_PERSISTENCE';
    const body = `${headMarker}: ${'chi tiết kỹ thuật trung gian. '.repeat(350)}\nKết luận cuối: ${tailMarker}`;
    expect(body.length).toBeGreaterThan(8_000);
    const messages = coachBatchMessages(
      packet,
      {
        ...session,
        sessionVersion: 2,
        goal: 'Ôn tập Redis vs Memcached',
        studyState: {
          schemaVersion: 2, depth: 'STANDARD', evidenceMode: 'GENERAL', questionTarget: 3,
          currentQuestionIndex: 0, completedQuestionIds: [], currentQuestionAttemptCount: 0,
          agenda: [{ index: 1, topic: 'Redis vs Memcached', evidenceMode: 'GENERAL' }],
        },
      } as any,
      { title: 'Redis vs Memcached', summary: 'So sánh hai cache.', body },
    );
    const keyFindings = JSON.parse(messages[1]!.content).analysisContext.keyFindings as string;
    expect(keyFindings.length).toBeLessThanOrEqual(6_000);
    expect(keyFindings).toContain(headMarker);
    expect(keyFindings).toContain(tailMarker);
  });

  it('AI-05: reflects learner selfExplanation neutrally in batch summary without altering score or claiming mastery', async () => {
    const { buildDeterministicBatchSummary } = await import('../../src/learning-companion/study-coach.js');
    const summary = buildDeterministicBatchSummary('Redis TTL', {
      schemaVersion: 2,
      depth: 'STANDARD',
      evidenceMode: 'GENERAL',
      questionTarget: 1,
      currentQuestionIndex: 1,
      completedQuestionIds: ['q1'],
      currentQuestionAttemptCount: 1,
      agenda: [{ index: 1, topic: 'Redis TTL', evidenceMode: 'GENERAL' }],
      quizMode: 'BATCH_MCQ_V1',
      quizItems: [{
        id: 'q1', index: 1, agendaIndex: 1, prompt: 'EXPIRE dùng để làm gì?',
        choices: ['A. Xóa ngay', 'B. Đặt TTL', 'C. Nhân bản', 'D. Sao lưu'],
        correctIndex: 1, explanation: 'EXPIRE đặt thời gian sống cho khóa.',
        focusConcept: 'Redis EXPIRE', difficulty: 'BASIC', questionType: 'RECALL', sourceRefIds: [],
      }],
      quizAnswers: [{
        questionId: 'q1', index: 1, selectedIndex: 0, isCorrect: false, focusConcept: 'Redis EXPIRE',
        answeredAt: new Date().toISOString(),
      }],
      selfExplanations: [{ questionId: 'q1', note: 'Mình nhớ nhầm sang DEL, thực ra EXPIRE đặt TTL' }],
    } as any);
    expect(summary).toContain('0/1');
    expect(summary).toContain('Mình nhớ nhầm sang DEL, thực ra EXPIRE đặt TTL');
    expect(summary).toContain('chưa tự động chấm lại hay xác nhận đã hiểu');
  });

  it('coachBatchMessages preserves every requested target through 20 without clamping', () => {
    const packet = buildAiContextPacket({
      runId: randomUUID(), conversationId: c, ownerId: actor.userId, turnId: randomUUID(), purpose: 'STUDY',
      goal: 'Redis TTL', policyVersion: 'unified-ai-v1', termsVersion: conversation.termsVersion,
      profileVersion: conversation.profileVersion, consentRevision: conversation.revision,
      createdAt: new Date().toISOString(), expiresAt: conversation.payloadExpiresAt.toISOString(),
      passages: [], allowedCapabilities: ['STUDY_COACH'],
    });
    for (const questionTarget of [1, 3, 5, 8, 10, 15, 20]) {
      const messages = coachBatchMessages(packet, {
        ...session,
        sessionVersion: 2,
        goal: 'Ôn Redis TTL',
        studyState: {
          schemaVersion: 2,
          depth: 'STANDARD',
          evidenceMode: 'GENERAL',
          questionTarget,
          currentQuestionIndex: 0,
          completedQuestionIds: [],
          currentQuestionAttemptCount: 0,
          agenda: Array.from({ length: questionTarget }, (_, index) => ({
            index: index + 1, topic: `Redis concept ${index + 1}`, evidenceMode: 'GENERAL',
          })),
        },
      } as any);
      const userPayload = JSON.parse(messages[1]!.content);
      expect(userPayload.questionCount).toBe(questionTarget);
      expect(messages[0]?.content).toContain(`exactly ${questionTarget} distinct`);
    }
  });

  it('targets prior misses with a fresh scenario and treats one miss as one signal', () => {
    const packet = buildAiContextPacket({
      runId: randomUUID(), conversationId: c, ownerId: actor.userId, turnId: randomUUID(), purpose: 'STUDY',
      goal: 'Ôn tiếp phần mình từng sai về B-Tree Index', policyVersion: 'unified-ai-v1', termsVersion: conversation.termsVersion,
      profileVersion: conversation.profileVersion, consentRevision: conversation.revision,
      createdAt: new Date().toISOString(), expiresAt: conversation.payloadExpiresAt.toISOString(),
      passages: [], allowedCapabilities: ['STUDY_COACH'], dataClass: 'OWNER_SCOPED_READ',
      constraints: ['Tín hiệu ôn tập formative đã lưu: một câu sai về B-Tree Index.'],
    });
    const messages = coachBatchMessages(packet, {
      ...session,
      sessionVersion: 2,
      goal: 'Ôn tiếp phần mình từng sai về B-Tree Index',
      studyState: {
        schemaVersion: 2, depth: 'STANDARD', evidenceMode: 'GENERAL', questionTarget: 1,
        currentQuestionIndex: 0, completedQuestionIds: [], currentQuestionAttemptCount: 0,
        agenda: [{ index: 1, topic: 'B-Tree Index', evidenceMode: 'GENERAL' }],
      },
    } as any, undefined, packet.constraints);
    const userPayload = JSON.parse(messages[1]!.content);
    expect(messages[0]!.content).toContain('fresh scenario');
    expect(messages[0]!.content).toContain('single miss');
    expect(userPayload.learnerProfile).toEqual(packet.constraints);
  });

  it('keeps tutoring instructions out of the quiz agenda and provider goal', () => {
    const cases = [
      ['Ôn tập Redis với Study Coach, 20 câu trắc nghiệm, mỗi lần một câu.', 'Redis'],
      ['Quiz me on Redis using Study Coach, 20 questions, one question at a time.', 'Redis'],
      ['Give me 15 multiple choice questions about Redis cache eviction, ask one question per turn.', 'Redis cache eviction'],
      ['Redis 7, ôn 10 phút.', 'Redis 7'],
    ] as const;
    for (const [goal, expectedTopic] of cases) {
      const agenda = splitGoalConcepts(goal, 20, []);
      expect(new Set(agenda)).toEqual(new Set([expectedTopic]));

      const packet = buildAiContextPacket({
        runId: randomUUID(), conversationId: c, ownerId: actor.userId, turnId: randomUUID(), purpose: 'STUDY',
        goal, policyVersion: 'unified-ai-v1', termsVersion: conversation.termsVersion,
        profileVersion: conversation.profileVersion, consentRevision: conversation.revision,
        createdAt: new Date().toISOString(), expiresAt: conversation.payloadExpiresAt.toISOString(),
        passages: [], allowedCapabilities: ['STUDY_COACH'],
      });
      const messages = coachBatchMessages(packet, {
        ...session,
        sessionVersion: 2,
        goal,
        studyState: {
          schemaVersion: 2, depth: 'STANDARD', evidenceMode: 'GENERAL', questionTarget: 20,
          currentQuestionIndex: 0, completedQuestionIds: [], currentQuestionAttemptCount: 0,
          agenda: agenda.map((topic, index) => ({ index: index + 1, topic, evidenceMode: 'GENERAL' })),
        },
      } as any);
      const { goal: providerGoal, responseLanguage, answerPositions } = JSON.parse(messages[1]!.content);
      expect(answerPositions).toHaveLength(20);
      for (const pos of [0, 1, 2, 3]) expect(answerPositions.filter((p: number) => p === pos)).toHaveLength(5);
      expect(messages[0]!.content).toContain('answerPositions');
      expect(responseLanguage).toBe(/^(Quiz|Give)/u.test(goal) ? 'English' : 'Vietnamese');
      expect(providerGoal).not.toMatch(/Study Coach|20 câu|20 questions|mỗi lần|one question|pace/iu);
      expect(messages[0]!.content).toContain('The agenda topics define the ONLY subject of the quiz');
    }
  });
});
