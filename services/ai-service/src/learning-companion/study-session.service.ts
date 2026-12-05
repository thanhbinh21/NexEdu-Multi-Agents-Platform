import { randomUUID } from 'node:crypto';
import { serviceBodyHash } from '@lms/nestjs-common';
import {
  AI_UNIFIED_ENGINE_VERSION, AI_UNIFIED_LIMITS, aiContextPacketV1Schema, aiStudySessionCancelV1Schema, aiStudySessionHintV1Schema,
  aiStudySessionResponseV1Schema, aiStudySessionRevealV1Schema, aiStudySessionStageV1Schema, aiStudySessionStartV1Schema,
  childTaskBindingV1Schema, companionContextRefsSchema, type AiContextPacketV1, type AiRunDecisionV1, type AiStudySessionCancelV1,
  type AiStudySessionHintV1, type AiStudySessionResponseV1, type AiStudySessionRevealV1, type AiStudySessionStartV1, type AiStudySessionViewV1,
  type CompanionContextRef, type CompanionDraftAnswer, type CompanionKnowledgeBundle,
} from '@lms/types';
import { Prisma, type AiStudySession, type LearningCompanionTurn, type AiUnifiedRun } from '../generated/prisma/index.js';
import type { AiInferenceIntentV1 } from '../agent-core/policies/canonical-routes.js';
import { operatorAdmissionLock, operatorError, type TaskActor } from '../learning-operator/operator-task.service.js';
import { readBackgroundTransportLane } from '../learning-operator/jobs/background-job-lane.js';
import { getPublicRoadmapCatalog } from './course-roadmap.source.js';
import type { CompanionLease } from './companion.service.js';
import { UnifiedCompanionService, persistUnifiedInvocation } from './unified-companion.service.js';
import { applyCoachOutput, coachMessages, nextStudyStage, projectStudySession, type StudyInvocation } from './study-coach.js';

type Tx = Prisma.TransactionClient;
type StudyCommand = StudyInvocation | 'CANCEL';
type StudyRequest = AiStudySessionStartV1 | AiStudySessionResponseV1 | AiStudySessionCancelV1;
type StudyOutcome = { status: 'COMPLETED' | 'FAILED' | 'UNKNOWN'; reason?: string; dispatchState: 'SENT' | 'UNKNOWN' | 'NOT_SENT';
  answer?: CompanionDraftAnswer; bundle?: CompanionKnowledgeBundle };
const json = (value: unknown) => value as Prisma.InputJsonValue;
const code = (error: unknown) => error && typeof error === 'object' && 'code' in error ? String(error.code) : '';
const unavailable = () => operatorError('SOURCE_UNAVAILABLE');
const noPayload = { goal: null, sourceRefs: Prisma.DbNull, question: Prisma.DbNull, openQuestionId: null, feedback: null,
  hint: null, explanation: null, summary: null, pendingTurnId: null };
const sessionLink = (conversationId: string, sessionId: string) => '/ai?conversation=' + conversationId + '&session=' + sessionId;

function publicItems(input: unknown) {
  const parsed = companionContextRefsSchema.safeParse(input);
  if (!parsed.success || parsed.data.some(ref => ref.kind !== 'ITEM' || ref.roadmapId)) throw unavailable();
  const refs = parsed.data as { kind: 'ITEM'; id: string }[];
  if (refs.length > 3 || new Set(refs.map(ref => ref.id)).size !== refs.length) throw unavailable();
  return refs;
}

function packetSources(packet: AiContextPacketV1) {
  const items = new Map<string, string>();
  if (!packet.passages.length || packet.passages.some(({ rights, sourceRef, text }) =>
    rights.accessScope !== 'PUBLIC' || rights.exportScope !== 'APPROVED' || rights.releaseStage !== 'CONTENT' ||
    sourceRef.sourceOwner !== 'CATALOG' || !text || !/^(?:item\.(?:summary|scope)|coreIdea:|example:)/u.test(sourceRef.sectionLocator))) throw unavailable();
  for (const { sourceRef } of packet.passages) {
    const prior = items.get(sourceRef.entityId);
    if (prior && prior !== sourceRef.contentFingerprint) throw unavailable();
    items.set(sourceRef.entityId, sourceRef.contentFingerprint);
  }
  return { refs: publicItems([...items.keys()].map(id => ({kind: 'ITEM', id}))),
    hash: serviceBodyHash([...items.entries()].sort(([a], [b]) => a.localeCompare(b))) };
}

function completed(session: AiStudySession, dispatchState: StudyOutcome['dispatchState']): StudyOutcome {
  return { status: 'COMPLETED', dispatchState, answer: { groundingStatus: 'GENERAL', blocks: [{ evidence: 'GENERAL', citationRefs: [],
    text: 'Mở phiên ôn tập để xem tiến độ: ' + sessionLink(session.conversationId, session.id) }] },
    bundle: { query: 'Phiên ôn tập', retrievalReason: 'NO_MATCH', passages: [], relatedResources: [] } };
}

export class StudySessionService {
  constructor(private readonly runtime: UnifiedCompanionService) {}
  private get db() { return this.runtime.prisma; }

  private async findSession(db: Tx, ownerId: string, conversationId: string, id: string) {
    const row = await db.aiStudySession.findFirst({ where: { id, ownerId, conversationId } });
    if (!row) throw operatorError('NOT_FOUND', 404);
    return row;
  }

  private async sources(actor: TaskActor, goal: string, input: CompanionContextRef[] | undefined, signal: AbortSignal) {
    let refs = input ? publicItems(input) : undefined;
    await getPublicRoadmapCatalog(signal, { fresh: true });
    if (!refs) {
      const bundle = await this.runtime.grounding.retrieveCompanionKnowledge(goal, signal);
      const ids = bundle.passages.flatMap(p => p.target.kind === 'ITEM' && p.providerUseEligible && p.access === 'PUBLIC' ? [p.target.itemId] : []);
      refs = publicItems([...new Set(ids)].slice(0, 3).map(id => ({ kind: 'ITEM', id })));
    }
    const resolved = await this.runtime.contexts.resolveCompanionContexts(actor, refs, signal);
    if (refs.some(ref => !resolved.contexts.some(c => c.ref.kind === 'ITEM' && !c.ref.roadmapId && c.ref.id === ref.id
      && c.readable && c.providerDisposition === 'ELIGIBLE'))) throw unavailable();
    const bundle = await this.runtime.grounding.retrieveCompanionKnowledge(goal, signal, { selectedItemIds: refs.map(ref => ref.id) });
    const fingerprints = refs.map(ref => {
      const p = bundle.passages.find(p => p.target.kind === 'ITEM' && p.target.itemId === ref.id && p.providerUseEligible && p.access === 'PUBLIC');
      if (!p) throw unavailable();
      return [ref.id, p.contentHash];
    });
    return { refs, hash: serviceBodyHash(fingerprints.sort(([a], [b]) => a.localeCompare(b))) };
  }

  async get(actor: TaskActor, conversationId: string, id: string): Promise<AiStudySessionViewV1> {
    await this.runtime.options.assertActive(actor);
    const session = await this.findSession(this.db, actor.userId, conversationId, id);
    try {
      await this.runtime.assertConversation(actor, conversationId);
      if (['CANCELLED', 'REVOKED', 'EXPIRED'].includes(session.status) || session.tombstonedAt || session.payloadExpiresAt <= new Date())
        return projectStudySession(session);
      if (!session.goal || (await this.sources(actor, session.goal, publicItems(session.sourceRefs), AbortSignal.timeout(10_000))).hash !== session.sourcePacketHash)
        throw unavailable();
    } catch (error) {
      if (code(error) === 'EXPIRED') return projectStudySession(session, 'EXPIRED');
      if (['CONSENT_STALE','SOURCE_UNAVAILABLE','NOT_FOUND','FORBIDDEN'].includes(code(error))) return projectStudySession(session, 'REVOKED');
      throw error;
    }
    const current = await this.findSession(this.db, actor.userId, conversationId, id);
    if (current.sourcePacketHash !== session.sourcePacketHash) return projectStudySession(current, 'REVOKED');
    return projectStudySession(current);
  }

  start(actor: TaskActor, c: string, body: AiStudySessionStartV1) { return this.command(actor, c, undefined, 'START', aiStudySessionStartV1Schema.parse(body)); }
  respond(actor: TaskActor, c: string, s: string, body: AiStudySessionResponseV1) { return this.command(actor, c, s, 'RESPOND', aiStudySessionResponseV1Schema.parse(body)); }
  hint(actor: TaskActor, c: string, s: string, body: AiStudySessionHintV1) { return this.command(actor, c, s, 'HINT', aiStudySessionHintV1Schema.parse(body)); }
  reveal(actor: TaskActor, c: string, s: string, body: AiStudySessionRevealV1) { return this.command(actor, c, s, 'REVEAL', aiStudySessionRevealV1Schema.parse(body)); }
  cancel(actor: TaskActor, c: string, s: string, body: AiStudySessionCancelV1) { return this.command(actor, c, s, 'CANCEL', aiStudySessionCancelV1Schema.parse(body)); }

  private async command(actor: TaskActor, conversationId: string, id: string | undefined, kind: StudyCommand, request: StudyRequest) {
    const conversation = await this.runtime.assertConversation(actor, conversationId);
    const requestHash = serviceBodyHash({ ownerId: actor.userId, conversationId, sessionId: id ?? null, kind, request });
    const key = { ownerId_requestId: { ownerId: actor.userId, requestId: request.requestId } };
    const checkReplay = (prior: { kind: string; conversationId: string; sessionId: string; requestHash: string }) => {
      if (prior.kind !== kind || prior.conversationId !== conversationId || id && prior.sessionId !== id || prior.requestHash !== requestHash)
        throw operatorError('REQUEST_MISMATCH');
    };
    const previous = await this.db.aiStudySessionCommand.findUnique({ where: key });
    if (previous) {
      checkReplay(previous);
      return this.replay(actor, conversationId, previous);
    }
    const selected = 'goal' in request ? await this.sources(actor, request.goal, request.sourceRefs, AbortSignal.timeout(10_000)) : undefined;
    if (id && kind !== 'CANCEL') {
      const current = await this.get(actor, conversationId, id);
      if (current.status !== 'ACTIVE' || current.revision !== request.expectedRevision) throw operatorError('STALE_TASK');
    }
    const saved = await this.db.$transaction(async tx => {
      await operatorAdmissionLock(tx);
      await tx.$queryRaw`SELECT id FROM learning_companion_conversations WHERE id = ${conversationId} FOR UPDATE`;
      const current = await tx.learningCompanionConversation.findUnique({ where: { id: conversationId } });
      if (!current || current.ownerId !== actor.userId || current.engineVersion !== AI_UNIFIED_ENGINE_VERSION) throw operatorError('NOT_FOUND',404);
      if (current.status !== 'ACTIVE' || current.payloadExpiresAt <= new Date() || current.profileVersion !== conversation.profileVersion
        || current.termsVersion !== conversation.termsVersion) throw operatorError('CONSENT_STALE');
      const prior = await tx.aiStudySessionCommand.findUnique({ where: key });
      if (prior) { checkReplay(prior); return prior; }
      if (await tx.learningCompanionTurn.findUnique({ where: key, select: { id: true } })) throw operatorError('REQUEST_MISMATCH');
      if (id) await tx.$queryRaw`SELECT id FROM ai_study_sessions WHERE id = ${id} FOR UPDATE`;
      let session = id ? await this.findSession(tx, actor.userId, conversationId, id) : undefined;
      if ((session?.revision ?? current.revision) !== request.expectedRevision || session && (session.status !== 'ACTIVE' || session.tombstonedAt
        || session.payloadExpiresAt <= new Date() || session.profileVersion !== current.profileVersion || session.termsVersion !== current.termsVersion))
        throw operatorError('STALE_TASK');
      let turnId: string | undefined, runId: string | undefined;
      if (kind === 'CANCEL' && session) {
        session = await tx.aiStudySession.update({ where: { id: session.id }, data: { ...noPayload,
          status: 'CANCELLED', revision: { increment: 1 }, tombstonedAt: new Date() } });
      } else {
        const authority = await tx.aiRuntimeAuthority.findUnique({ where: { id: 'ai' } });
        if (!authority || authority.state !== 'ACTIVE' || !await readBackgroundTransportLane(tx)) throw operatorError('UNAVAILABLE',503);
        if (await tx.learningCompanionTurn.findFirst({ where: { ownerId: actor.userId, status: { in: ['QUEUED','RUNNING'] } }, select:{id:true} }))
          throw operatorError('BUSY',429);
        if (!session && 'goal' in request && selected) {
          session = await tx.aiStudySession.create({ data: { ownerId: actor.userId, conversationId, requestId: request.requestId, requestHash,
            goal: request.goal, goalHash: serviceBodyHash(request.goal), sourceRefs: json(selected.refs), sourcePacketHash: selected.hash,
            writerGeneration: authority.generation, profileVersion: current.profileVersion, termsVersion: current.termsVersion,
            policyVersion: 'unified-ai-v1', consentRevision: current.revision, metadataExpiresAt: current.metadataExpiresAt,
            payloadExpiresAt: new Date(Math.min(+current.payloadExpiresAt, request.timeboxMinutes ? Date.now() + request.timeboxMinutes * 60_000 : Infinity)) } });
        } else if (session && kind !== 'START' && kind !== 'CANCEL') {
          const stage = nextStudyStage(session, kind);
          session = await tx.aiStudySession.update({ where: { id: session.id }, data: { stage, explanation: null,
            revision: { increment: 1 }, consentRevision: current.revision, writerGeneration: authority.generation,
            ...(kind === 'RESPOND' ? { responseCount: { increment: 1 } } : {}) } });
        } else throw operatorError('INVALID_INPUT',400);
        const admitted = await persistUnifiedInvocation(tx, actor, current, { requestId: request.requestId, requestHash,
          text: 'response' in request ? request.response : session.goal!, contextRefs: publicItems(session.sourceRefs), purpose: 'STUDY', commandKind: kind,
          session: { id: session.id, revision: session.revision, stage: session.stage, sourcePacketHash: session.sourcePacketHash } }, authority.generation);
        ({turnId, runId} = admitted);
        session = await tx.aiStudySession.update({ where: { id: session.id }, data: { pendingTurnId: turnId } });
      }
      return tx.aiStudySessionCommand.create({ data: { ownerId: actor.userId, conversationId, sessionId: session.id,
        kind, requestId: request.requestId, requestHash, expectedRevision: request.expectedRevision, resultRevision: session.revision, turnId, runId } });
    }, { timeout: 15_000 });
    return this.replay(actor, conversationId, saved);
  }

  private async replay(actor: TaskActor, conversationId: string, saved: {sessionId: string; resultRevision: number; turnId: string | null}) {
    const view = await this.get(actor, conversationId, saved.sessionId);
    if (view.status === 'ACTIVE' && saved.turnId && view.revision !== saved.resultRevision) {
      const run = await this.db.aiUnifiedRun.findUnique({where:{turnId:saved.turnId}});
      if (run?.sessionId === view.id) return {schemaVersion: 1 as const, id:view.id, conversationId, createdAt:view.createdAt, expiresAt:view.expiresAt,
        revision:saved.resultRevision, status:'ACTIVE' as const, stage:aiStudySessionStageV1Schema.parse(run.sessionStage), pendingTurnId:saved.turnId};
    }
    return view;
  }

  private async checkLease(tx: Tx, lease: CompanionLease) {
    await tx.$queryRaw`SELECT id FROM learning_companion_turns WHERE id = ${lease.turnId} FOR UPDATE`;
    const turn = await tx.learningCompanionTurn.findFirst({ where: { id:lease.turnId, ownerId:lease.ownerId, conversationId:lease.conversationId,
      status:'RUNNING', leaseToken:lease.leaseToken, workerSlot:lease.workerSlot, writerGeneration:lease.writerGeneration, leaseUntil:{gt:new Date()} } });
    if (!turn) throw operatorError('STALE_TASK');
  }

  async delegateFromMain(actor: TaskActor, parent: AiUnifiedRun, decision: Extract<AiRunDecisionV1,{kind:'DELEGATE'}>,
    packet: AiContextPacketV1, parentSignal?: AbortSignal): Promise<{text:string; sessionId:string}> {
    if (parent.purpose !== 'MAIN' || parent.ownerId !== actor.userId || decision.childKind !== 'STUDY_COACH'
      || !packet.allowedCapabilities.includes('STUDY_COACH') || packet.packetHash !== parent.contextHash
      || packet.runId !== parent.id || packet.ownerId !== actor.userId || packet.conversationId !== parent.conversationId
      || packet.turnId !== parent.turnId || packet.purpose !== 'MAIN') throw operatorError('FORBIDDEN',403);
    if (+parent.deadlineAt <= Date.now()) throw operatorError('EXPIRED');
    const timeout = AbortSignal.timeout(Math.max(1,+parent.deadlineAt - Date.now()));
    const signal = parentSignal ? AbortSignal.any([parentSignal,timeout]) : timeout;
    await this.runtime.assertPacketCurrent(actor,packet,signal);
    const selected = packetSources(packet);
    const routeSet = await this.runtime.routeConsentFor(parent,'STUDY_TURN');
    const goalHash = packet.goalHash;
    const inputHash = serviceBodyHash({parent:parent.id,epoch:parent.workflowEpoch,goalHash,packetHash:packet.packetHash});
    const admitted = await this.db.$transaction(async tx => {
      await operatorAdmissionLock(tx);
      await tx.$queryRaw`SELECT id FROM learning_companion_conversations WHERE id = ${parent.conversationId} FOR UPDATE`;
      const conversation = await tx.learningCompanionConversation.findUnique({where:{id:parent.conversationId}});
      if (!conversation || conversation.ownerId !== actor.userId || conversation.status !== 'ACTIVE' || conversation.payloadExpiresAt <= new Date()
        || conversation.profileVersion !== parent.profileVersion || conversation.termsVersion !== parent.termsVersion) throw operatorError('CONSENT_STALE');
      await tx.$queryRaw`SELECT id FROM learning_companion_turns WHERE id = ${parent.turnId} FOR UPDATE`;
      const turn = await tx.learningCompanionTurn.findFirst({where:{id:parent.turnId,ownerId:actor.userId,conversationId:parent.conversationId,
        status:'RUNNING',writerGeneration:parent.writerGeneration,leaseUntil:{gt:new Date()}}});
      if (!turn || turn.workerSlot === null) throw operatorError('STALE_TASK');
      const lease: CompanionLease = {ownerId:actor.userId,conversationId:parent.conversationId,turnId:parent.turnId,
        leaseToken:turn.leaseToken,workerSlot:turn.workerSlot,writerGeneration:parent.writerGeneration};
      await tx.$queryRaw`SELECT id FROM ai_unified_runs WHERE id = ${parent.id} FOR UPDATE`;
      const current = await tx.aiUnifiedRun.findUnique({where:{id:parent.id}});
      if (!current || current.status !== 'RUNNING' || current.revision !== parent.revision || current.workflowEpoch !== parent.workflowEpoch
        || current.writerGeneration !== parent.writerGeneration || current.tombstonedAt || current.deadlineAt <= new Date()
        || current.contextHash !== packet.packetHash || current.goalHash !== packet.goalHash) throw operatorError('STALE_TASK');
      const prior = await tx.aiChildTask.findFirst({where:{parentRunId:parent.id}});
      if (prior) {
        if (prior.kind !== 'STUDY_COACH' || prior.inputHash !== inputHash || prior.sessionId !== current.sessionId || !prior.sessionId)
          throw operatorError('REQUEST_MISMATCH');
        if (prior.status === 'COMPLETED' && prior.joinedAt) return {alreadyJoined:prior.sessionId} as const;
        throw operatorError(prior.status === 'UNKNOWN' ? 'UNKNOWN_OUTCOME' : 'STALE_TASK');
      }
      if (current.sessionId || current.reservedGenerates !== 0) throw operatorError('STALE_TASK');
      const session = await tx.aiStudySession.create({data:{ownerId:actor.userId, conversationId:parent.conversationId,
        requestId:parent.requestId, requestHash:inputHash, goal:packet.goal, goalHash, sourceRefs:json(selected.refs), sourcePacketHash:selected.hash,
        pendingTurnId:parent.turnId, writerGeneration:parent.writerGeneration, profileVersion:parent.profileVersion, termsVersion:parent.termsVersion,
        policyVersion:parent.policyVersion, consentRevision:parent.consentRevision, payloadExpiresAt:parent.payloadExpiresAt, metadataExpiresAt:parent.metadataExpiresAt}});
      await tx.aiUnifiedRun.update({where:{id:parent.id},data:{sessionId:session.id,sessionRevision:session.revision,sessionStage:session.stage,sourcePacketHash:selected.hash}});
      const specification = {purpose:'STUDY' as const,taskClass:'STUDY_TURN' as const,outputSchemaRef:'ai.study.turn.v1' as const,
        messages:coachMessages('START','QUESTION',packet,session),maxOutputTokens:AI_UNIFIED_LIMITS.childOutputTokens};
      const logicalStepId = 'study-child';
      const intent: AiInferenceIntentV1 = {schemaVersion:1,requestId:randomUUID(),runId:parent.id,logicalStepId,ownerId:actor.userId,
        conversationId:parent.conversationId,runRevision:parent.revision,workflowEpoch:parent.workflowEpoch,contextHash:packet.packetHash,
        dataClass:packet.dataClass ?? 'GENERAL', consent:{accepted:true,termsVersion:parent.termsVersion,profileVersion:parent.profileVersion,routeSet},
        deadlineAt:parent.deadlineAt.toISOString(),...specification};
      const allocation = await this.runtime.ledger.reserveInferenceIn(tx,intent);
      const taskId = randomUUID();
      const binding = childTaskBindingV1Schema.parse({schemaVersion:1,taskId,revision:1,parentEpoch:parent.workflowEpoch,workflowEpoch:1,
        writerGeneration:parent.writerGeneration,goalHash,contextHash:packet.packetHash,parentRunId:parent.id,conversationId:parent.conversationId,
        ownerId:actor.userId,kind:'STUDY_COACH',inputHash,sourceRefIds:packet.passages.map(p=>p.sourceRef.refId),purpose:'STUDY',
        profileVersion:parent.profileVersion,allocationId:allocation.id,deadlineAt:parent.deadlineAt.toISOString(),expiresAt:session.payloadExpiresAt.toISOString(),
        session:{sessionId:session.id,revision:session.revision,stage:session.stage,sourcePacketHash:selected.hash}});
      const child = await tx.aiChildTask.create({data:{id:taskId,parentRunId:parent.id,sessionId:session.id,sessionRevision:session.revision,
        sessionStage:session.stage,ownerId:actor.userId,conversationId:parent.conversationId,kind:'STUDY_COACH',purpose:'STUDY',
        status:'RUNNING',parentEpoch:parent.workflowEpoch,writerGeneration:parent.writerGeneration,goalHash,inputHash,contextHash:packet.packetHash,
        binding:json(binding),allocationId:allocation.id,requestId:intent.requestId,requestHash:serviceBodyHash(intent),profileVersion:parent.profileVersion,
        leaseToken:turn.leaseToken,leaseUntil:parent.deadlineAt,heartbeatAt:new Date(),deadlineAt:parent.deadlineAt,
        deliveryUntil:session.payloadExpiresAt,payloadExpiresAt:session.payloadExpiresAt,metadataExpiresAt:session.metadataExpiresAt}});
      return {session,child,binding,lease,specification,logicalStepId};
    }, {timeout:15_000});
    const text = 'Phiên ôn tập đã sẵn sàng.';
    if (admitted.alreadyJoined !== undefined) return {sessionId:admitted.alreadyJoined,text};
    const {session,child,binding,lease,specification,logicalStepId} = admitted;
    const fence = {taskId:child.id,revision:child.revision,workflowEpoch:child.workflowEpoch,leaseToken:child.leaseToken};
    try {
      const view = await this.runtime.invoke(actor,parent,packet,logicalStepId,specification,signal,fence);
      if (view.status !== 'SETTLED') throw operatorError(view.harness?.dispatchCertainty === 'NOT_SENT' ? 'UNAVAILABLE':'UNKNOWN_OUTCOME');
      const {question} = applyCoachOutput('START','QUESTION',view.result,binding.sourceRefIds);
      if (!question) throw operatorError('PROVIDER_RESPONSE_INVALID');
      await this.runtime.assertPacketCurrent(actor,packet,signal);
      signal.throwIfAborted();
      await this.db.$transaction(async tx => {
        await this.checkLease(tx,lease);
        await tx.$queryRaw`SELECT id FROM ai_unified_runs WHERE id = ${parent.id} FOR UPDATE`;
        const bound = await tx.aiUnifiedRun.findUnique({where:{id:parent.id}});
        if (!bound || bound.status !== 'RUNNING' || bound.revision !== parent.revision || bound.workflowEpoch !== parent.workflowEpoch
          || bound.sessionId !== session.id || bound.deadlineAt <= new Date() || bound.tombstonedAt) throw operatorError('STALE_TASK');
        const accepted = await tx.aiStudySession.updateMany({where:{id:session.id,status:'ACTIVE',revision:session.revision,pendingTurnId:parent.turnId,
          payloadExpiresAt:{gt:new Date()},tombstonedAt:null},data:{question:json(question),openQuestionId:question.id,pendingTurnId:null,revision:{increment:1}}});
        if (accepted.count !== 1) throw operatorError('STALE_TASK');
        const result = {schemaVersion:1,taskId:child.id,revision:child.revision,parentEpoch:parent.workflowEpoch,workflowEpoch:child.workflowEpoch,
          writerGeneration:parent.writerGeneration,goalHash,contextHash:packet.packetHash,disposition:'COMPLETE',answer:text,
          sourceRefIds:binding.sourceRefIds,limitations:[],session:binding.session};
        const joined = await tx.aiChildTask.updateMany({where:{id:child.id,status:'RUNNING',revision:child.revision,leaseToken:child.leaseToken,
          workflowEpoch:child.workflowEpoch,writerGeneration:child.writerGeneration,tombstonedAt:null},data:{status:'COMPLETED',result:json(result),
          resultRevision:child.revision,resultHash:serviceBodyHash(result),joinedAt:new Date(),leaseUntil:null}});
        if (joined.count !== 1) throw operatorError('STALE_TASK');
      });
      return {text,sessionId:session.id};
    } catch (error) {
      const step = await this.db.aiRunStepReservation.findUnique({where:{id:child.allocationId}});
      const uncertain = !step || ['UNKNOWN','SENT','RESERVED'].includes(step.status);
      await this.db.$transaction(async tx => {
        if (uncertain) await this.runtime.ledger.settleInferenceIn(tx,child.requestId,'UNKNOWN');
        await tx.aiStudySession.updateMany({where:{id:session.id,status:'ACTIVE',revision:session.revision,pendingTurnId:parent.turnId},
          data:{...noPayload,status:'REVOKED',tombstonedAt:new Date(),revision:{increment:1}}});
        await tx.aiChildTask.updateMany({where:{id:child.id,status:'RUNNING',revision:child.revision,leaseToken:child.leaseToken},
          data:{status:uncertain ? 'UNKNOWN' : 'FAILED',leaseUntil:null}});
      });
      throw operatorError(uncertain ? 'UNKNOWN_OUTCOME' : 'UNAVAILABLE');
    }
  }

  async runTurn(lease: CompanionLease, row: LearningCompanionTurn, signal: AbortSignal, deadlineAt?: number): Promise<StudyOutcome> {
    let run = await this.db.aiUnifiedRun.findUnique({where:{turnId:lease.turnId}});
    if (!run || run.ownerId !== lease.ownerId || run.conversationId !== lease.conversationId || row.id !== lease.turnId
      || run.purpose !== 'STUDY' || run.phase !== 'STUDY_INVOKE_V1' || !run.sessionId || run.writerGeneration !== lease.writerGeneration)
      throw operatorError('STALE_TASK');
    const session = await this.findSession(this.db, lease.ownerId, lease.conversationId, run.sessionId);
    if (run.status === 'COMPLETED') return completed(session,'SENT');
    if (run.status === 'FAILED' || run.status === 'UNKNOWN') {
      const allocation = await this.db.aiRunStepReservation.findUnique({ where: {
        runId_logicalStepId: { runId: run.id, logicalStepId: 'study-turn' } } });
      const uncertain = run.status === 'UNKNOWN' || allocation && ['UNKNOWN', 'RESERVED', 'SENT'].includes(allocation.status);
      return { status: uncertain ? 'UNKNOWN' : 'FAILED', reason: uncertain ? 'UNKNOWN_OUTCOME' : row.reason ?? 'UNAVAILABLE',
        dispatchState: uncertain ? 'UNKNOWN' : allocation?.status === 'SETTLED' ? 'SENT' : 'NOT_SENT' };
    }
    const actor: TaskActor = { userId:lease.ownerId, userRole:'learner', traceId:lease.turnId };
    const logicalStepId = 'study-turn';
    const stepKey = { runId_logicalStepId:{runId:run.id,logicalStepId} };
    let outcome: StudyOutcome = { status:'FAILED', reason:'UNAVAILABLE', dispatchState:'NOT_SENT' };
    let update: ReturnType<typeof applyCoachOutput> | undefined;
    try {
      const existing = await this.db.aiRunStepReservation.findUnique({where:stepKey});
      if (existing && ['UNKNOWN','SENT','RESERVED'].includes(existing.status)) {
        outcome = {status:'UNKNOWN', reason:'UNKNOWN_OUTCOME', dispatchState:'UNKNOWN'};
        if (existing.providerRequestId && existing.status !== 'UNKNOWN') await this.runtime.ledger.settleInference(existing.providerRequestId,'UNKNOWN');
        throw operatorError('UNKNOWN_OUTCOME');
      }
      if (existing?.status === 'NOT_SENT') throw operatorError('UNAVAILABLE');
      if (existing?.status === 'SETTLED') outcome.dispatchState = 'SENT';
      if (!['QUEUED','RUNNING'].includes(run.status) || session.revision !== run.sessionRevision || session.pendingTurnId !== row.id
        || session.status !== 'ACTIVE' || session.tombstonedAt || session.stage !== run.sessionStage || session.sourcePacketHash !== run.sourcePacketHash ||
        !session.goal || session.payloadExpiresAt <= new Date() || signal.aborted) throw operatorError('STALE_TASK');
      const deadline = Math.min(+run.deadlineAt, deadlineAt ?? Infinity, +session.payloadExpiresAt);
      if (deadline <= Date.now()) throw operatorError('EXPIRED');
      const boundedSignal = AbortSignal.any([signal, AbortSignal.timeout(Math.max(1, deadline - Date.now()))]);
      await this.runtime.assertConversation(actor, run.conversationId);
      const command = await this.db.aiStudySessionCommand.findFirst({where:{sessionId:session.id, ownerId:actor.userId, runId:run.id, turnId:row.id}});
      const kind = command?.kind;
      if (kind !== 'START' && kind !== 'RESPOND' && kind !== 'HINT' && kind !== 'REVEAL') throw operatorError('STALE_TASK');
      const stage = aiStudySessionStageV1Schema.parse(session.stage);
      const packet = run.contextPacket ? aiContextPacketV1Schema.parse(run.contextPacket) :
        (await this.runtime.buildContext(actor, run, session.goal, publicItems(session.sourceRefs), boundedSignal)).packet;
      if (packetSources(packet).hash !== session.sourcePacketHash || packet.goalHash !== session.goalHash) throw unavailable();
      const claimed = run;
      await this.db.$transaction(async tx => {
        await this.checkLease(tx,lease);
        const changed = await tx.aiUnifiedRun.updateMany({ where:{id:claimed.id, status:claimed.status, revision:claimed.revision,
          workflowEpoch:claimed.workflowEpoch, writerGeneration:lease.writerGeneration, tombstonedAt:null, deadlineAt:{gt:new Date()}},
          data:{status:'RUNNING', goalHash:packet.goalHash, contextHash:packet.packetHash, contextPacket:json(packet)} });
        if (changed.count !== 1) throw operatorError('STALE_TASK');
      });
      run = {...run,status:'RUNNING',goalHash:packet.goalHash,contextHash:packet.packetHash};
      const input = row.input && typeof row.input === 'object' && !Array.isArray(row.input) ? row.input : {};
      if (kind === 'RESPOND' && typeof input.text !== 'string') throw operatorError('INVALID_INPUT');
      const specification = { purpose:'STUDY' as const, taskClass:'STUDY_TURN' as const, outputSchemaRef:'ai.study.turn.v1' as const,
        maxOutputTokens:AI_UNIFIED_LIMITS.childOutputTokens, messages:coachMessages(kind,stage,packet,session,kind === 'RESPOND' ? String(input.text) : undefined) };
      const result = existing?.status === 'SETTLED' && existing.providerRequestId
        ? await this.runtime.cpm.getCapabilityRequest('ai-service','companion-text',existing.providerRequestId,['ai:companion:use'])
        : await this.runtime.invoke(actor,run,packet,logicalStepId,specification,boundedSignal);
      outcome.dispatchState = result.status === 'SETTLED' ? 'SENT' : result.harness?.dispatchCertainty ?? 'UNKNOWN';
      if (result.status !== 'SETTLED') throw operatorError(outcome.dispatchState === 'UNKNOWN' ? 'UNKNOWN_OUTCOME' : 'UNAVAILABLE');
      update = applyCoachOutput(kind,stage,result.result,packet.passages.map(p => p.sourceRef.refId));
      await this.runtime.assertPacketCurrent(actor,packet,boundedSignal);
      boundedSignal.throwIfAborted();
      outcome = completed(session,'SENT');
    } catch (error) {
      update = undefined;
      const step = await this.db.aiRunStepReservation.findUnique({where:stepKey});
      const dispatchState = step?.status === 'SETTLED' ? 'SENT' : step && ['UNKNOWN','RESERVED','SENT'].includes(step.status) ? 'UNKNOWN' : outcome.dispatchState;
      const failure = code(error);
      const reason = dispatchState === 'UNKNOWN' ? 'UNKNOWN_OUTCOME' : ['SOURCE_UNAVAILABLE','CONSENT_STALE','PROVIDER_RESPONSE_INVALID',
        'EXPIRED','STALE_TASK','QUOTA_EXCEEDED','INVALID_INPUT'].includes(failure) ? failure : 'UNAVAILABLE';
      outcome = { status:dispatchState === 'UNKNOWN' ? 'UNKNOWN' : 'FAILED', dispatchState, reason };
    }
    const boundRun = run;
    return this.db.$transaction(async tx => {
      await this.checkLease(tx,lease);
      await tx.$queryRaw`SELECT id FROM ai_unified_runs WHERE id = ${boundRun.id} FOR UPDATE`;
      await tx.$queryRaw`SELECT id FROM ai_study_sessions WHERE id = ${session.id} FOR UPDATE`;
      const now = new Date();
      const current = await this.findSession(tx,lease.ownerId,lease.conversationId,session.id);
      if (current.status !== 'ACTIVE' || current.tombstonedAt || current.revision !== boundRun.sessionRevision || current.pendingTurnId !== row.id
        || current.payloadExpiresAt <= now || boundRun.deadlineAt <= now) {
        update = undefined;
        if (outcome.status === 'COMPLETED') outcome = {status:'FAILED',reason:'STALE_TASK',dispatchState:outcome.dispatchState};
      }
      const changed = await tx.aiUnifiedRun.updateMany({where:{id:boundRun.id, status:{in:['QUEUED','RUNNING']},
        revision:boundRun.revision, workflowEpoch:boundRun.workflowEpoch, writerGeneration:lease.writerGeneration},
        data:{ status:outcome.status, revision:{increment:1} }});
      if (changed.count !== 1) throw operatorError('STALE_TASK');
      const closed = current.stage === 'SUMMARY' || current.usedGenerates + current.reservedGenerates >= current.maxGenerates;
      const stale = outcome.reason === 'SOURCE_UNAVAILABLE' || outcome.reason === 'CONSENT_STALE';
      const data: Prisma.AiStudySessionUpdateManyMutationInput = update ? { ...update, ...(update.question ? {openQuestionId:update.question.id} : {}),
        pendingTurnId:null, status:closed ? 'COMPLETED' : 'ACTIVE' } : stale ? {...noPayload,status:'REVOKED',tombstonedAt:now} :
        {...noPayload,status:'CANCELLED',tombstonedAt:now};
      await tx.aiStudySession.updateMany({where:{id:session.id,status:'ACTIVE',revision:boundRun.sessionRevision!,pendingTurnId:row.id},
        data:{...data, revision:{increment:1}}});
      return outcome;
    });
  }
}
