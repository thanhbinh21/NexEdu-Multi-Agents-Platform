import { randomUUID } from 'node:crypto';
import { describe, expect, it, vi } from 'vitest';
import { serviceBodyHash } from '@lms/nestjs-common';
import { StudySessionService } from '../../src/learning-companion/study-session.service.js';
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
});
