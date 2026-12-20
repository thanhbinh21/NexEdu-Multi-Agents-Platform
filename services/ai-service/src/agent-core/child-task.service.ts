import { randomUUID } from 'node:crypto';
import { performance } from 'node:perf_hooks';
import { logger } from '@lms/logger';
import { serviceBodyHash } from '@lms/nestjs-common';
import {
  resolveStudyCount, type AiStudyPlanV1, aiUnifiedCancelV1Schema, aiUnifiedTaskRefV1Schema, childTaskBindingV1Schema,
  type AiBackgroundJobV4, type AiContextPacketV1, type AiRequestView, type AiRunDecisionV1, type AiRunDecisionV2,
} from '@lms/types';
import type { AiAgentJobOutbox, AiChildTask, AiUnifiedArtifact, AiUnifiedRun, Prisma } from '../generated/prisma/index.js';
import { unwrapUnifiedJsonIntentResult } from './policies/canonical-routes.js';
import type { StudyHandoffContext, UnifiedCompanionService } from '../learning-companion/unified-companion.service.js';
import { operatorAdmissionLock, operatorError, type TaskActor } from '../learning-operator/operator-task.service.js';
import { lockBackgroundJob } from '../learning-operator/jobs/background-job-claim.js';
import { countOutstandingBackgroundRoots, exceedsBackgroundCapacity } from '../learning-operator/jobs/background-capacity-admission.js';
import { enqueueBackgroundJobV4 } from '../learning-operator/jobs/background-job-outbox.js';
import { RedisBackgroundWorkerPermitStore } from '../learning-operator/jobs/background-worker-permit.store.js';
import { analysisIntent, analystPassages, bindAnalysisResult, freezeCriterionAssessmentForAnalyst } from '../learning-research/knowledge-analyst.js';
import { loadAuthorityCapacityPolicy } from '../learning-research/research-scheduling.js';
import { joinChildResult } from './child-result-join.js';

const active = ['QUEUED', 'RUNNING'];
const readSignal = () => AbortSignal.timeout(10_000);
const HANDOFF_TIMEOUT_MS = 120_000;
const HANDOFF_CLAIM_MS = HANDOFF_TIMEOUT_MS + 30_000;
const asActor = (child: AiChildTask): TaskActor => ({ userId: child.ownerId, userRole: 'learner', traceId: child.id });
const jobRefs = (child: AiChildTask, kind: AiBackgroundJobV4['kind']) => ({
  kind, targetId: child.id, targetRevision: child.backgroundRevision, writerGeneration: child.writerGeneration,
  workflowEpoch: child.workflowEpoch, profileVersion: child.profileVersion, traceId: child.id,
  expiresAt: (kind === 'JOIN_CHILD' ? child.deliveryUntil : child.deadlineAt).toISOString(),
});
type ChildTx = Prisma.TransactionClient;
type ChildWithRun = Prisma.AiChildTaskGetPayload<{ include: { parentRun: true; allocation: true } }>;
type Certainty = 'SETTLED' | 'UNKNOWN' | 'NOT_SENT';
type StudyHandoffClaim = StudyHandoffContext['handoffClaim'];

export class ChildTaskService {
  constructor(private readonly runtime: UnifiedCompanionService) {}

  async delegate(actor: TaskActor, run: AiUnifiedRun, decision: Extract<AiRunDecisionV1 | AiRunDecisionV2, { kind: 'DELEGATE' }>, packet: AiContextPacketV1,
    studyPlanOverride?: AiStudyPlanV1) {
    if (decision.childKind !== 'KNOWLEDGE_ANALYST' || run.purpose !== 'MAIN' || run.sessionId
      || !packet.allowedCapabilities.includes('KNOWLEDGE_ANALYST')) throw operatorError('FORBIDDEN', 403);
    await this.runtime.assertPacketCurrent(actor, packet, readSignal());
    const routeSet = await this.runtime.routeConsentFor(run, 'KNOWLEDGE_SYNTHESIS');
    let hasFollowUp = false;
    const taskId = await this.runtime.prisma.$transaction(async tx => {
      await operatorAdmissionLock(tx);
      const authority = await this.authority(tx);
      await tx.$queryRaw`SELECT id FROM ai_unified_runs WHERE id = ${run.id} FOR UPDATE`;
      const parent = await tx.aiUnifiedRun.findUnique({ where: { id: run.id } });
      if (!parent || parent.ownerId !== actor.userId || parent.status !== 'RUNNING' || parent.sessionId || parent.tombstonedAt
        || parent.writerGeneration !== authority.generation || parent.workflowEpoch !== run.workflowEpoch || parent.revision !== run.revision
        || parent.contextHash !== packet.packetHash || parent.goalHash !== packet.goalHash || packet.ownerId !== actor.userId
        || packet.conversationId !== parent.conversationId || packet.runId !== parent.id || parent.deadlineAt <= new Date()) throw operatorError('STALE_TASK');
      const requestHash = serviceBodyHash({ parentRunId: parent.id, contextHash: packet.packetHash, decision });
      const prior = await tx.aiChildTask.findFirst({ where: { parentRunId: parent.id, kind: decision.childKind } });
      if (prior) {
        if (prior.requestHash !== requestHash) throw operatorError('REQUEST_MISMATCH');
        const parsedPrior = childTaskBindingV1Schema.safeParse(prior.binding);
        hasFollowUp = parsedPrior.success && parsedPrior.data.followUpChildKind === 'STUDY_COACH';
        return prior.id;
      }
      const capacityPolicy = loadAuthorityCapacityPolicy(authority);
      const outstanding = await countOutstandingBackgroundRoots(tx, actor.userId);
      if (exceedsBackgroundCapacity(outstanding, capacityPolicy)) throw operatorError('CAPACITY_WAIT', 429);
      const id = randomUUID();
      const criterionAssessment = decision.schemaVersion === 2 && decision.criterionAssessment
        ? freezeCriterionAssessmentForAnalyst({
          request: decision.criterionAssessment,
          packet,
          asOf: parent.createdAt.toISOString(),
        })
        : undefined;
      const analysisBrief = decision.schemaVersion === 2 ? decision.analysisBrief : undefined;
      const optionLabels = decision.schemaVersion === 2 ? decision.optionLabels : undefined;
      const count = studyPlanOverride ? { status: 'RESOLVED' as const, ...studyPlanOverride } : resolveStudyCount(packet.goal);
      const requestedFollowUp = decision.schemaVersion === 2 && decision.followUpChildKind === 'STUDY_COACH'
        && parent.reservedGenerates + parent.usedGenerates + 2 <= parent.maxGenerates
        ? { followUpChildKind: 'STUDY_COACH' as const, followUpGoal: decision.followUpGoal ?? decision.goal,
            ...(count.status === 'RESOLVED' ? { studyPlan: { countSource: count.countSource,
              questionTarget: count.questionTarget, depth: count.depth, limitNotice: count.limitNotice } } : {}) }
        : undefined;
      hasFollowUp = Boolean(requestedFollowUp);
      const intent = analysisIntent(parent, packet, randomUUID(), routeSet, criterionAssessment, {
        outputSchemaRef: 'ai.analysis.result.v3',
        delegatedGoal: decision.goal,
        studyFollowUp: hasFollowUp,
        ...(optionLabels ? { optionLabels } : {}),
        ...(analysisBrief ? { analysisBrief } : {}),
      });
      const allocation = await this.runtime.ledger.reserveInferenceIn(tx, intent);
      const expiry = new Date(Math.min(parent.payloadExpiresAt.getTime(), Date.parse(packet.expiresAt)));
      const binding = childTaskBindingV1Schema.parse({
        schemaVersion: 1, taskId: id, revision: 1, parentRunId: parent.id, conversationId: parent.conversationId,
        ownerId: actor.userId, kind: decision.childKind, purpose: 'ANALYSIS', goalHash: parent.goalHash, inputHash: serviceBodyHash(intent.messages),
        contextHash: packet.packetHash, parentEpoch: parent.workflowEpoch, workflowEpoch: 1, writerGeneration: authority.generation,
        sourceRefIds: analystPassages(packet).map(p => p.sourceRef.refId), profileVersion: parent.profileVersion, allocationId: allocation.id,
        deadlineAt: parent.deadlineAt.toISOString(), expiresAt: expiry.toISOString(),
        goal: decision.goal,
        analysisOutputSchemaRef: 'ai.analysis.result.v3',
        ...(optionLabels ? { optionLabels } : {}),
        ...(analysisBrief ? { analysisBrief } : {}),
        ...(requestedFollowUp ?? {}),
        ...(criterionAssessment ? { criterionAssessment } : {}),
      });
      const child = await tx.aiChildTask.create({ data: {
        id, parentRunId: parent.id, ownerId: actor.userId, conversationId: parent.conversationId, kind: binding.kind, purpose: binding.purpose,
        revision: binding.revision, parentEpoch: binding.parentEpoch, workflowEpoch: binding.workflowEpoch,
        writerGeneration: authority.generation, goalHash: binding.goalHash, inputHash: binding.inputHash, contextHash: binding.contextHash,
        binding, allocationId: allocation.id, requestId: parent.requestId, requestHash, profileVersion: parent.profileVersion,
        backgroundRevision: 1, deadlineAt: parent.deadlineAt, deliveryUntil: expiry, payloadExpiresAt: expiry, metadataExpiresAt: parent.metadataExpiresAt,
      } });
      await enqueueBackgroundJobV4(tx, jobRefs(child, 'RUN_CHILD'));
      return id;
    });
    return {
      text: hasFollowUp
        ? 'Mình đang giao Knowledge Analyst phân tích chuyên sâu và sẽ tự động chuyển giao sang Study Coach để ôn tập sau khi hoàn tất. Bạn có thể tiếp tục trò chuyện và theo dõi tiến trình ngay bên dưới.'
        : 'Mình đang phân tích ở chế độ nền. Bạn có thể tiếp tục trò chuyện và xem kết quả trong danh sách tác vụ.',
      taskId,
    };
  }

  async get(actor: TaskActor, conversationId: string, id: string) {
    await this.runtime.assertConversation(actor, conversationId);
    const child = await this.runtime.prisma.aiChildTask.findFirst({ where: { id, conversationId, ownerId: actor.userId },
      include: { artifacts: { where: { status: 'AVAILABLE', tombstonedAt: null, payloadExpiresAt: { gt: new Date() } }, select: { id: true, payload: true }, take: 1 } } });
    if (!child) throw operatorError('NOT_FOUND', 404);
    const now = new Date();
    const explicitEnded = ['CANCELLED', 'REVOKED', 'FAILED'].includes(child.status);
    const expired = !explicitEnded && (child.status === 'EXPIRED' || child.payloadExpiresAt <= now);
    const status = expired ? 'EXPIRED' : child.status;
    const artifact = child.status === 'COMPLETED' && child.joinedAt && child.artifacts.length && !expired ? child.artifacts[0] : undefined;
    const artifactPayload = artifact?.payload as { title?: unknown; summary?: unknown } | null | undefined;
    const title = !expired && typeof artifactPayload?.title === 'string' && artifactPayload.title.trim()
      ? `Phân tích · ${artifactPayload.title.trim()}`.slice(0, 120)
      : expired
        ? 'Tác vụ đã hết hạn'
        : child.kind === 'STUDY_COACH'
          ? 'Ôn tập · Phiên học tập'
          : 'Phân tích kiến thức';
    const activityAt = (child.updatedAt ?? child.createdAt).toISOString();
    const allowedActions: Array<'OPEN' | 'CANCEL' | 'VIEW_RESULT'> = ['OPEN'];
    if ((status === 'QUEUED' || status === 'RUNNING') && !expired) allowedActions.push('CANCEL');
    if (artifact) allowedActions.push('VIEW_RESULT');
    return aiUnifiedTaskRefV1Schema.parse({
      schemaVersion: 1,
      id,
      conversationId,
      kind: child.kind,
      revision: child.revision,
      status,
      createdAt: child.createdAt.toISOString(),
      updatedAt: activityAt,
      activityAt,
      title,
      ...(typeof artifactPayload?.summary === 'string' && artifactPayload.summary.trim() && !expired
        ? { goalSummary: artifactPayload.summary.trim().slice(0, 240) } : {}),
      allowedActions,
      openTarget: { kind: 'JOB', conversationId, jobId: id },
      ...(artifact ? { artifactId: artifact.id } : {}),
    });
  }

  async cancel(actor: TaskActor, conversationId: string, id: string, raw: unknown) {
    await this.runtime.assertConversation(actor, conversationId);
    const command = aiUnifiedCancelV1Schema.parse(raw);
    const hash = serviceBodyHash({ id, conversationId, command });
    await this.runtime.prisma.$transaction(async tx => {
      const child = await this.lock(tx, id);
      if (!child || child.conversationId !== conversationId || child.ownerId !== actor.userId) throw operatorError('NOT_FOUND', 404);
      if (child.cancelRequestId === command.requestId) {
        if (child.cancelRequestHash !== hash) throw operatorError('REQUEST_MISMATCH');
        return;
      }
      if (child.revision !== command.expectedRevision || child.joinedAt || ![...active, 'COMPLETED'].includes(child.status)) throw operatorError('STALE_TASK');
      if (child.allocation.status === 'RESERVED' && child.allocation.providerRequestId) {
        await this.runtime.ledger.settleInferenceIn(tx, child.allocation.providerRequestId, 'NOT_SENT');
      }
      await tx.aiChildTask.update({ where: { id }, data: { status: 'CANCELLED', revision: { increment: 1 },
        ...(child.allocation.status === 'SENT' ? {} : { leaseUntil: null }),
        cancelRequestId: command.requestId, cancelRequestHash: hash } });
      await this.endParent(tx, child, 'CANCELLED');
    });
    return this.get(actor, conversationId, id);
  }

  async assertArtifactCurrent(actor: TaskActor, artifact: AiUnifiedArtifact) {
    if (artifact.ownerId !== actor.userId || !artifact.childTaskId || artifact.status !== 'AVAILABLE' || artifact.tombstonedAt
      || artifact.payloadExpiresAt <= new Date()) throw operatorError('NOT_FOUND', 404);
    const child = await this.runtime.prisma.aiChildTask.findFirst({ where: { id: artifact.childTaskId, ownerId: actor.userId,
      conversationId: artifact.conversationId, parentRunId: artifact.parentRunId, status: 'COMPLETED', joinedAt: { not: null },
      contextHash: artifact.contextHash, goalHash: artifact.goalHash, resultHash: artifact.resultHash, resultRevision: artifact.resultRevision,
      tombstonedAt: null, payloadExpiresAt: { gt: new Date() } }, include: { parentRun: true } });
    const parsedBinding = child ? childTaskBindingV1Schema.safeParse(child.binding) : undefined;
    const hasStudyFollowUp = parsedBinding?.success === true && parsedBinding.data.followUpChildKind === 'STUDY_COACH';
    const validParentStatus = Boolean(
      child && (
        child.parentRun.status === 'COMPLETED'
        || (hasStudyFollowUp && ['RUNNING', 'FAILED', 'UNKNOWN'].includes(child.parentRun.status))
      ),
    );
    if (!child || !validParentStatus || child.parentRun.tombstonedAt
      || child.parentRun.contextHash !== artifact.contextHash || child.parentRun.goalHash !== artifact.goalHash) throw operatorError('SOURCE_UNAVAILABLE');
    await this.runtime.assertPacketCurrent(actor, child.parentRun.contextPacket, readSignal());
  }

  private async authority(tx: ChildTx) {
    await tx.$queryRaw`SELECT id FROM ai_runtime_authorities WHERE id = 'ai' FOR SHARE`;
    const authority = await tx.aiRuntimeAuthority.findUnique({ where: { id: 'ai' } });
    if (!authority || authority.state !== 'ACTIVE' || authority.backgroundTransportLane !== 'KAFKA') throw operatorError('UNAVAILABLE', 503);
    return authority;
  }

  private async lock(tx: ChildTx, id: string) {
    await tx.$queryRaw`SELECT r.id FROM ai_unified_runs r JOIN ai_child_tasks c ON c.parent_run_id = r.id WHERE c.id = ${id} FOR UPDATE OF r`;
    await tx.$queryRaw`SELECT id FROM ai_child_tasks WHERE id = ${id} FOR UPDATE`;
    return tx.aiChildTask.findUnique({ where: { id }, include: { parentRun: true, allocation: true } });
  }

  private async endParent(tx: ChildTx, child: AiChildTask, status: string) {
    await tx.aiUnifiedRun.updateMany({ where: { id: child.parentRunId, status: 'RUNNING', workflowEpoch: child.parentEpoch,
      writerGeneration: child.writerGeneration, goalHash: child.goalHash, contextHash: child.contextHash }, data: { status } });
  }

  private async completeJob(tx: ChildTx, job: AiBackgroundJobV4, clearLastError = false) {
    await tx.aiAgentJobOutbox.updateMany({ where: { id: job.jobId, schemaVersion: 4, status: 'V4', deliveryRevision: job.deliveryRevision },
      data: { deliveryState: 'COMPLETE', lockedUntil: null, claimToken: null, boundLeaseToken: null, boundWriterGeneration: null,
        ...(clearLastError ? { lastErrorCode: null } : {}) } });
  }

  private async deferHandoff(job: AiBackgroundJobV4, claim: StudyHandoffClaim, lastErrorCode: string) {
    const retryAt = new Date(Math.min(Date.parse(job.expiresAt), Date.now() + 5_000));
    await this.runtime.prisma.$transaction(async tx => {
      const row = await lockBackgroundJob(tx, job);
      const now = new Date();
      if (!row || row.deliveryState !== 'CLAIMED' || row.claimToken !== claim.claimToken
        || row.boundWriterGeneration !== claim.writerGeneration || !row.lockedUntil || row.lockedUntil <= now) return;
      await tx.aiAgentJobOutbox.updateMany({
        where: { id: row.id, schemaVersion: 4, status: 'V4', deliveryRevision: claim.deliveryRevision,
          deliveryState: 'CLAIMED', claimToken: claim.claimToken, boundWriterGeneration: claim.writerGeneration,
          lockedUntil: row.lockedUntil },
        data: { deliveryState: 'RETRY_WAIT', nextAttemptAt: retryAt, deliveryRevision: { increment: 1 },
          claimToken: null, lockedUntil: null, boundLeaseToken: null, boundWriterGeneration: null, lastErrorCode },
      });
    });
  }

  private async claimHandoff(tx: ChildTx, job: AiBackgroundJobV4, row: AiAgentJobOutbox, parentEpoch: number): Promise<StudyHandoffClaim | undefined> {
    const now = new Date();
    if (row.deliveryState === 'CLAIMED' && (row.lockedUntil ?? row.nextAttemptAt) > now) return undefined;
    if (!['PENDING', 'DELIVERED', 'RETRY_WAIT', 'CLAIMED'].includes(row.deliveryState ?? '')) return undefined;
    const claimToken = randomUUID();
    const lockedUntil = new Date(now.getTime() + HANDOFF_CLAIM_MS);
    const claimed = await tx.aiAgentJobOutbox.updateMany({
      where: { id: row.id, schemaVersion: 4, status: 'V4', deliveryRevision: job.deliveryRevision,
        deliveryState: row.deliveryState, claimToken: row.claimToken, lockedUntil: row.lockedUntil },
      data: { deliveryState: 'CLAIMED', claimToken, lockedUntil, nextAttemptAt: lockedUntil,
        boundLeaseToken: null, boundWriterGeneration: job.writerGeneration, lastErrorCode: null },
    });
    return claimed.count === 1 ? { jobId: job.jobId, deliveryRevision: job.deliveryRevision, targetRevision: job.targetRevision,
      workflowEpoch: job.workflowEpoch, parentEpoch, writerGeneration: job.writerGeneration, claimToken } : undefined;
  }

  private async finishHandoff(job: AiBackgroundJobV4, claim: StudyHandoffClaim, parent: AiUnifiedRun,
    outcome?: { status: 'COMPLETED' | 'FAILED' | 'UNKNOWN'; code?: string }) {
    await this.runtime.prisma.$transaction(async tx => {
      await tx.$queryRaw`SELECT id FROM ai_runtime_authorities WHERE id = 'ai' FOR SHARE`;
      const authority = await tx.aiRuntimeAuthority.findUnique({ where: { id: 'ai' }, select: { state: true, generation: true } });
      if (authority?.state !== 'ACTIVE' || authority.generation !== job.writerGeneration) return;
      await tx.$queryRaw`SELECT id FROM ai_unified_runs WHERE id = ${parent.id} FOR UPDATE`;
      const row = await lockBackgroundJob(tx, job);
      const now = new Date();
      if (!row || row.deliveryState !== 'CLAIMED' || row.claimToken !== claim.claimToken
        || row.boundWriterGeneration !== job.writerGeneration || !row.lockedUntil || row.lockedUntil <= now) return;
      if (outcome && outcome.status !== 'COMPLETED') {
        await tx.aiUnifiedRun.updateMany({ where: { id: parent.id, status: 'RUNNING', workflowEpoch: claim.parentEpoch,
          writerGeneration: claim.writerGeneration, goalHash: parent.goalHash, contextHash: parent.contextHash },
          data: { status: outcome.status } });
      } else if (outcome?.status === 'COMPLETED') {
        await tx.aiUnifiedRun.updateMany({ where: { id: parent.id, status: 'RUNNING', workflowEpoch: claim.parentEpoch,
          writerGeneration: claim.writerGeneration, goalHash: parent.goalHash, contextHash: parent.contextHash },
          data: { status: 'COMPLETED' } });
      }
      await tx.aiAgentJobOutbox.updateMany({
        where: { id: row.id, schemaVersion: 4, status: 'V4', deliveryRevision: job.deliveryRevision,
          deliveryState: 'CLAIMED', claimToken: claim.claimToken, boundWriterGeneration: job.writerGeneration },
        data: { deliveryState: 'COMPLETE', lockedUntil: null, claimToken: null, boundLeaseToken: null,
          boundWriterGeneration: null, lastErrorCode: outcome?.code ?? null },
      });
    });
  }

  async handle(job: AiBackgroundJobV4, permits: RedisBackgroundWorkerPermitStore, heartbeat?: () => Promise<void>,
    startDetached?: (execute: (signal: AbortSignal) => Promise<void>) => void): Promise<void> {
    if (job.kind === 'JOIN_CHILD') return this.join(job, permits, startDetached);
    const claim = await this.runtime.prisma.$transaction(async tx => {
      const authority = await this.authority(tx);
      const child = await this.lock(tx, job.targetId);
      const row = await lockBackgroundJob(tx, job);
      if (!row || ['COMPLETE','DEAD_LETTER'].includes(row.deliveryState ?? '')) return;
      if (!child || child.kind !== 'KNOWLEDGE_ANALYST' || child.backgroundRevision !== job.targetRevision || child.workflowEpoch !== job.workflowEpoch
        || child.writerGeneration !== job.writerGeneration || child.profileVersion !== job.profileVersion) {
        await this.completeJob(tx, job);
        return;
      }
      const now = new Date();
      if (child.status === 'RUNNING' && child.leaseUntil && child.leaseUntil > now && authority.generation === child.writerGeneration) return;
      if (child.status === 'CANCELLED' && child.allocation.status === 'SENT' && child.leaseUntil && child.leaseUntil > now) return;
      const neverAdmitted = child.status === 'RUNNING' && child.allocation.status === 'RESERVED' && !child.allocation.providerAttemptId
        && child.allocation.providerRequestId && !await tx.aiProviderRequest.findUnique({
          where: { callerService_requestId: { callerService: 'ai-service', requestId: child.allocation.providerRequestId } }, select: { id: true },
        });
      if (child.status !== 'QUEUED' && !neverAdmitted || child.deadlineAt <= now || child.tombstonedAt || child.writerGeneration !== authority.generation
        || child.parentRun.status !== 'RUNNING' || child.parentRun.workflowEpoch !== child.parentEpoch || child.parentRun.contextHash !== child.contextHash) {
        return { child, recover: true as const };
      }
      const policy = loadAuthorityCapacityPolicy(authority);
      const until = new Date(Math.min(child.deadlineAt.getTime(), now.getTime() + policy.leaseMs));
      const leased = await tx.aiChildTask.update({ where: { id: child.id }, data: {
        leaseUntil: until, heartbeatAt: now, leaseToken: { increment: 1 }, status: 'RUNNING',
      }, include: { parentRun: true, allocation: true } });
      await tx.aiAgentJobOutbox.update({ where: { id: row.id }, data: {
        deliveryState: 'CLAIMED', boundLeaseToken: leased.leaseToken, boundWriterGeneration: leased.writerGeneration,
        lockedUntil: null, claimToken: null, nextAttemptAt: until,
      } });
      return { child: leased, policy, recover: false as const };
    });
    if (!claim) return;
    const child = claim.child;
    if (claim.recover) return this.recover(job, child);
    const execute = (signal?: AbortSignal) => this.execute(job, child, claim.policy, permits, signal, startDetached ? undefined : heartbeat);
    if (startDetached) { startDetached(execute); return; }
    await execute();
  }

  private async execute(job: AiBackgroundJobV4, child: ChildWithRun, policy: ReturnType<typeof loadAuthorityCapacityPolicy>,
    permits: RedisBackgroundWorkerPermitStore, stopping?: AbortSignal, heartbeat?: () => Promise<void>) {
    const permit = { ownerId: child.ownerId, targetId: child.id, leaseToken: child.leaseToken, writerGeneration: child.writerGeneration };
    const lane = 'RESEARCH'; // Detached Analyst shares the background pool; local Study uses the interactive turn.
    const acquired = await permits.reserveWithPolicy(permit, policy, lane).catch(() => ({ acquired: false, permitValidUntil: undefined }));
    if (!acquired.acquired || !acquired.permitValidUntil) return this.defer(job, child);
    const controller = new AbortController();
    const deadline = AbortSignal.timeout(Math.max(1, child.deadlineAt.getTime() - Date.now()));
    const signal = AbortSignal.any(stopping ? [deadline, controller.signal, stopping] : [deadline, controller.signal]);
    let renewal: Promise<void> | undefined;
    const renew = async () => {
      const renewed = await permits.renewWithPolicy(permit, policy, lane);
      if (!renewed.renewed || !renewed.permitValidUntil) throw new Error('CHILD_PERMIT_EXPIRED');
      const now = new Date();
      const leaseUntil = new Date(Math.min(renewed.permitValidUntil.getTime(), child.deadlineAt.getTime()));
      const bound = await this.runtime.prisma.aiChildTask.updateMany({ where: { id: child.id, revision: child.revision,
        status: 'RUNNING', leaseToken: child.leaseToken, leaseUntil: { gt: now } }, data: { heartbeatAt: now, leaseUntil } });
      if (bound.count !== 1) throw new Error('CHILD_LEASE_EXPIRED');
      await heartbeat?.();
    };
    const timer = setInterval(() => {
      if (!renewal) renewal = renew().catch(() => controller.abort()).finally(() => { renewal = undefined; });
    }, Math.max(200, Math.floor(policy.leaseMs / 3)));
    const execStartMs = performance.now();
    const queueWaitMs = child.createdAt instanceof Date ? Math.max(0, Date.now() - child.createdAt.getTime()) : null;
    let contextCheckMs = 0;
    let cpmDurationMs = 0;
    let finishDurationMs = 0;
    try {
      const ctxStart = performance.now();
      const packet = await this.runtime.assertPacketCurrent(asActor(child), child.parentRun.contextPacket, signal);
      const routeSet = await this.runtime.routeConsentFor(child.parentRun, 'KNOWLEDGE_SYNTHESIS');
      contextCheckMs = Math.round(performance.now() - ctxStart);
      const parsedBinding = childTaskBindingV1Schema.parse(child.binding);
      const buildIntent = (studyFollowUp: boolean) => analysisIntent(
        child.parentRun,
        packet,
        child.allocation.providerRequestId!,
        routeSet,
        parsedBinding.criterionAssessment,
        parsedBinding.analysisOutputSchemaRef === 'ai.analysis.result.v3'
          ? {
              outputSchemaRef: 'ai.analysis.result.v3',
              studyFollowUp,
              ...(parsedBinding.goal ? { delegatedGoal: parsedBinding.goal } : {}),
              ...(parsedBinding.optionLabels ? { optionLabels: parsedBinding.optionLabels } : {}),
              ...(parsedBinding.analysisBrief ? { analysisBrief: parsedBinding.analysisBrief } : {}),
            }
          : undefined,
      );
      const followUp = parsedBinding.followUpChildKind === 'STUDY_COACH';
      let intent = buildIntent(followUp);
      // A queued task may have reserved the previous combined prompt before rollout.
      if (followUp && child.inputHash !== serviceBodyHash(intent.messages)) intent = buildIntent(false);
      if (child.allocation.requestHash !== serviceBodyHash(intent) || child.inputHash !== serviceBodyHash(intent.messages)) throw operatorError('STALE_TASK');
      const cpmStart = performance.now();
      const view = await this.runtime.cpm.submitUnifiedInference('ai-service', intent, ['ai:companion:use'], signal,
        { taskId: child.id, revision: child.revision, workflowEpoch: child.workflowEpoch, leaseToken: child.leaseToken });
      cpmDurationMs = Math.round(performance.now() - cpmStart);
      const finishStart = performance.now();
      if (signal.aborted) await this.recover(job, child);
      else await this.finish(job, child, view);
      finishDurationMs = Math.round(performance.now() - finishStart);
      logger.info({
        event: 'ai.child.stage_timing',
        traceId: child.id,
        childId: child.id,
        parentRunId: child.parentRunId,
        jobId: job.jobId,
        deliveryRevision: job.deliveryRevision,
        writerGeneration: child.writerGeneration,
        leaseToken: child.leaseToken,
        requestId: child.allocation.providerRequestId ?? null,
        queueWaitMs,
        contextCheckMs,
        cpmDurationMs,
        finishDurationMs,
        totalExecMs: Math.round(performance.now() - execStartMs),
        aborted: signal.aborted,
        outcome: view?.status ?? 'UNKNOWN',
      }, 'AI child execution stage timing');
    } catch (error) {
      if ((error as { code?: string })?.code === 'CAPACITY_WAIT' && Date.now() < child.deadlineAt.getTime()) await this.defer(job, child);
      else await this.recover(job, child);
    } finally {
      clearInterval(timer);
      await renewal;
      await permits.releaseWithPolicy(permit, policy, lane).catch(() => undefined);
    }
  }

  private async defer(job: AiBackgroundJobV4, child: ChildWithRun) {
    await this.runtime.prisma.$transaction(async tx => {
      const current = await this.lock(tx, child.id);
      if (!current || current.status !== 'RUNNING' || current.leaseToken !== child.leaseToken || current.allocation.status !== 'RESERVED') return;
      await tx.aiChildTask.update({ where: { id: child.id }, data: { status: 'QUEUED', leaseUntil: null } });
      await tx.aiAgentJobOutbox.updateMany({ where: { id: job.jobId, deliveryRevision: job.deliveryRevision, boundLeaseToken: child.leaseToken },
        data: { deliveryState: 'RETRY_WAIT', boundLeaseToken: null, boundWriterGeneration: null, deliveryRevision: { increment: 1 },
          nextAttemptAt: new Date(Math.min(child.deadlineAt.getTime(), Date.now() + 5000)), lastErrorCode: 'WAIT_CAPACITY' } });
    });
  }

  private async recover(job: AiBackgroundJobV4, child: ChildWithRun) {
    const requestId = child.allocation.providerRequestId;
    const existing = requestId && await this.runtime.prisma.aiProviderRequest.findUnique({
      where: { callerService_requestId: { callerService: 'ai-service', requestId } }, select: { id: true },
    });
    const view = existing ? await this.runtime.cpm.getCapabilityRequest('ai-service', 'companion-text', requestId!, ['ai:companion:use']) : undefined;
    await this.finish(job, child, view);
  }

  private async finish(job: AiBackgroundJobV4, leased: ChildWithRun, view?: AiRequestView) {
    if (view?.status === 'SETTLED') view = { ...view, result: unwrapUnifiedJsonIntentResult(view.result) as AiRequestView['result'] };
    await this.runtime.prisma.$transaction(async tx => {
      const authority = await this.authority(tx);
      const child = await this.lock(tx, leased.id);
      const row = await lockBackgroundJob(tx, job);
      if (!child || !row || row.deliveryState === 'COMPLETE' || child.leaseToken !== leased.leaseToken) return;
      const allocation = child.allocation;
      if (view && view.requestId !== allocation.providerRequestId) throw operatorError('REQUEST_MISMATCH');
      let settledFailure = false;
      if (view?.status === 'FAILED' && allocation.providerRequestId && typeof tx.aiProviderRequest?.findUnique === 'function') {
        const failedRequest = await tx.aiProviderRequest.findUnique({
          where: { callerService_requestId: { callerService: 'ai-service', requestId: allocation.providerRequestId } },
          select: { status: true, attempts: { select: { phase: true, dispatchState: true, observedInputTokens: true, observedOutputTokens: true } } },
        });
        settledFailure = Boolean(failedRequest?.status === 'FAILED'
          && failedRequest.attempts.some(attempt => attempt.phase === 'GENERATE')
          && failedRequest.attempts.every(attempt => attempt.dispatchState === 'SETTLED'
            && Number.isSafeInteger(attempt.observedInputTokens) && attempt.observedInputTokens! >= 0
            && Number.isSafeInteger(attempt.observedOutputTokens) && attempt.observedOutputTokens! >= 0));
      }
      const certainty: Certainty = view?.status === 'SETTLED' || settledFailure ? 'SETTLED'
        : (allocation.status === 'RESERVED' || allocation.status === 'NOT_SENT') && !allocation.providerAttemptId ? 'NOT_SENT' : 'UNKNOWN';
      if (allocation.providerRequestId) await this.runtime.ledger.settleInferenceIn(tx, allocation.providerRequestId, certainty);
      if (!active.includes(child.status)) { await this.completeJob(tx, job); return; }
      const fresh = child.writerGeneration === authority.generation && child.writerGeneration === child.parentRun.writerGeneration
        && child.parentRun.status === 'RUNNING' && child.parentEpoch === child.parentRun.workflowEpoch && child.goalHash === child.parentRun.goalHash
        && child.contextHash === child.parentRun.contextHash && !child.tombstonedAt && !child.parentRun.tombstonedAt;
      let result;
      if (fresh && view?.status === 'SETTLED' && certainty === 'SETTLED' && child.deliveryUntil > new Date()) {
        try {
          result = bindAnalysisResult(childTaskBindingV1Schema.parse(child.binding), view!.result);
        } catch (err) {
          console.warn('[ChildTaskService] bindAnalysisResult rejected settled output', {
            taskId: child.id,
            error: err instanceof Error ? err.message : String(err),
          });
        }
      }
      if (result) {
        const terminal = await tx.aiChildTask.update({ where: { id: child.id }, data: { status: 'COMPLETED', leaseUntil: null,
          result, resultHash: serviceBodyHash(result), resultRevision: child.revision, backgroundRevision: { increment: 1 } } });
        await enqueueBackgroundJobV4(tx, jobRefs(terminal, 'JOIN_CHILD'));
      } else {
        const status = certainty === 'UNKNOWN' ? 'UNKNOWN' : !fresh ? 'STALE' : child.deadlineAt <= new Date() ? 'EXPIRED' : 'FAILED';
        await tx.aiChildTask.update({ where: { id: child.id }, data: { status, leaseUntil: null } });
        await this.endParent(tx, child, status);
      }
      await this.completeJob(tx, job, Boolean(result));
    });
  }

  private async join(job: AiBackgroundJobV4, permits: RedisBackgroundWorkerPermitStore,
    startDetached?: (execute: (signal: AbortSignal) => Promise<void>) => void) {
    const snapshot = await this.runtime.prisma.aiChildTask.findUnique({ where: { id: job.targetId }, include: { parentRun: true } });
    const binding = childTaskBindingV1Schema.safeParse(snapshot?.binding);
    const hasFollowUp = binding.success && binding.data.followUpChildKind === 'STUDY_COACH';
    let packet: AiContextPacketV1 | null = null;
    if (snapshot?.status === 'COMPLETED' && !snapshot.tombstonedAt && !snapshot.parentRun.tombstonedAt
      && snapshot.parentRun.contextPacket && snapshot.deliveryUntil > new Date()
      && (!snapshot.joinedAt || hasFollowUp && snapshot.parentRun.status === 'RUNNING')) {
      try { packet = await this.runtime.assertPacketCurrent(asActor(snapshot), snapshot.parentRun.contextPacket, readSignal()); }
      catch (error) {
        const code = (error as { code?: string })?.code;
        if (!code || !['EXPIRED', 'NOT_FOUND', 'FORBIDDEN', 'CONSENT_STALE', 'SOURCE_UNAVAILABLE'].includes(code)) throw error;
      }
    }
    let handoffPending: {
      actor: TaskActor;
      parentRun: AiUnifiedRun;
      packet: AiContextPacketV1;
      artifact: { id: string; title: string; summary: string; body: string };
      followUpGoal: string;
      studyPlan?: AiStudyPlanV1;
      fromTaskId: string;
      claim: StudyHandoffClaim;
      capacityPolicy: ReturnType<typeof loadAuthorityCapacityPolicy>;
    } | undefined;
    await this.runtime.prisma.$transaction(async tx => {
      const authority = await this.authority(tx);
      const snapshotConvId = binding.success ? binding.data.conversationId : undefined;
      if (snapshotConvId && typeof tx.$queryRaw === 'function') {
        await tx.$queryRaw`SELECT id FROM learning_companion_conversations WHERE id = ${snapshotConvId} FOR SHARE`;
      } else {
        const preChild = await tx.aiChildTask.findUnique({ where: { id: job.targetId }, select: { conversationId: true } });
        if (preChild?.conversationId && typeof tx.$queryRaw === 'function') {
          await tx.$queryRaw`SELECT id FROM learning_companion_conversations WHERE id = ${preChild.conversationId} FOR SHARE`;
        }
      }
      const child = await this.lock(tx, job.targetId);
      const row = await lockBackgroundJob(tx, job);
      if (!row || row.deliveryState === 'COMPLETE' || row.deliveryState === 'DEAD_LETTER') return;
      const now = new Date();
      if (row.deliveryState === 'CLAIMED' && (row.lockedUntil ?? row.nextAttemptAt) > now) return;
      const currentBinding = childTaskBindingV1Schema.safeParse(child?.binding);
      const wantsHandoff = currentBinding.success && currentBinding.data.followUpChildKind === 'STUDY_COACH';
      const matchesJob = child?.kind === 'KNOWLEDGE_ANALYST' && child.status === 'COMPLETED' && !child.tombstonedAt
        && !child.parentRun.tombstonedAt && child.backgroundRevision === job.targetRevision
        && child.workflowEpoch === job.workflowEpoch && child.writerGeneration === job.writerGeneration
        && child.profileVersion === job.profileVersion
        && child.parentRun.workflowEpoch === child.parentEpoch && child.parentRun.writerGeneration === job.writerGeneration
        && child.parentRun.contextHash === child.contextHash;
      if (!matchesJob || !child || !currentBinding.success) {
        if (child?.status === 'COMPLETED' && child.backgroundRevision === job.targetRevision
          && child.workflowEpoch === job.workflowEpoch && child.writerGeneration === job.writerGeneration
          && child.parentRun.status === 'RUNNING') await this.endParent(tx, child, 'STALE');
        await this.completeJob(tx, job);
        return;
      }
      const followUpGoal = currentBinding.data.followUpGoal ?? currentBinding.data.goal;
      const conversation = wantsHandoff
        ? await tx.learningCompanionConversation.findUnique({ where: { id: child.conversationId } }) : null;
      const currentConsent = conversation?.status === 'ACTIVE' && conversation.ownerId === child.ownerId
        && conversation.engineVersion === 'UNIFIED_V1' && conversation.payloadExpiresAt > now
        && conversation.profileVersion === child.parentRun.profileVersion && conversation.termsVersion === child.parentRun.termsVersion;
      const existingCoach = wantsHandoff
        ? await tx.aiChildTask.findFirst({ where: { parentRunId: child.parentRunId, kind: 'STUDY_COACH' },
          select: { id: true, status: true, joinedAt: true, leaseUntil: true, allocation: { select: { status: true } } } })
        : null;

      if (child.joinedAt) {
        if (!wantsHandoff) { await this.completeJob(tx, job); return; }
        if (existingCoach) {
          if (existingCoach.status === 'RUNNING' && existingCoach.leaseUntil && existingCoach.leaseUntil > now) return;
          const terminal = existingCoach.status === 'COMPLETED' && existingCoach.joinedAt ? 'COMPLETED'
            : ['FAILED', 'CANCELLED', 'STALE', 'EXPIRED', 'REVOKED'].includes(existingCoach.status) ? 'FAILED' : 'UNKNOWN';
          await this.endParent(tx, child, terminal);
          await this.completeJob(tx, job);
          return;
        }
        if (!child.resultRevision || !child.resultHash || !followUpGoal) {
          await this.endParent(tx, child, 'STALE');
          await this.completeJob(tx, job);
          return;
        }
        const savedArtifact = await tx.aiUnifiedArtifact.findFirst({ where: { childTaskId: child.id,
          parentRunId: child.parentRunId, conversationId: child.conversationId, ownerId: child.ownerId,
          resultRevision: child.resultRevision, resultHash: child.resultHash, status: 'AVAILABLE', tombstonedAt: null,
          payloadExpiresAt: { gt: now } }, select: { id: true, payload: true } });
        const payload = savedArtifact?.payload as { title?: unknown; summary?: unknown; body?: unknown } | null | undefined;
        const artifact = savedArtifact && typeof payload?.title === 'string' && typeof payload.summary === 'string'
          && typeof payload.body === 'string' ? { id: savedArtifact.id, title: payload.title, summary: payload.summary, body: payload.body } : undefined;
        const handoffStillCurrent = child.parentRun.status === 'RUNNING' && child.parentRun.sessionId === null
          && child.parentRun.payloadExpiresAt > now && child.deliveryUntil > now && child.payloadExpiresAt > now
          && child.parentRun.workflowEpoch === child.parentEpoch && child.parentRun.writerGeneration === job.writerGeneration
          && authority.generation === job.writerGeneration && child.contextHash === packet?.packetHash
          && child.parentRun.goalHash === packet?.goalHash;
        if (!packet || !currentConsent || !artifact || !handoffStillCurrent) {
          await this.endParent(tx, child, 'STALE');
          await this.completeJob(tx, job);
          return;
        }
        const claim = await this.claimHandoff(tx, job, row, child.parentEpoch);
        if (!claim) return;
        handoffPending = { actor: asActor(child), parentRun: child.parentRun, packet, artifact,
          followUpGoal, studyPlan: currentBinding.data.studyPlan, fromTaskId: child.id, claim, capacityPolicy: loadAuthorityCapacityPolicy(authority) };
        return;
      }

      if (child.parentRun.status === 'RUNNING' && child.parentRun.payloadExpiresAt > now && child.deliveryUntil > now
        && child.workflowEpoch === job.workflowEpoch && child.writerGeneration === authority.generation) {
        const shouldHandoff = wantsHandoff && !existingCoach && Boolean(currentConsent && packet && followUpGoal);
        let createdArtifact: { id: string; title: string; summary: string; body: string } | undefined;
        const disposition = await joinChildResult(tx, child, child.parentRun, !wantsHandoff || currentConsent ? packet : null, authority.generation, now, {
          keepParentRunning: shouldHandoff,
          onArtifactCreated: artifact => { createdArtifact = artifact; },
        });
        if (disposition === 'STALE') {
          await tx.aiChildTask.update({ where: { id: child.id }, data: { status: 'STALE' } });
          await this.endParent(tx, child, 'STALE');
        } else if (disposition === 'JOINED' && shouldHandoff && createdArtifact && packet && followUpGoal) {
          const claim = await this.claimHandoff(tx, job, row, child.parentEpoch);
          if (claim) handoffPending = { actor: asActor(child), parentRun: child.parentRun, packet, artifact: createdArtifact,
            followUpGoal, studyPlan: currentBinding.data.studyPlan, fromTaskId: child.id, claim, capacityPolicy: loadAuthorityCapacityPolicy(authority) };
        }
      } else if (wantsHandoff) {
        await this.endParent(tx, child, 'STALE');
      }
      if (!handoffPending) await this.completeJob(tx, job);
    });
    if (!handoffPending) return;
    const pending = handoffPending;
    const runHandoff = async (stopping?: AbortSignal) => {
      const handoffFn = this.runtime.delegationHandler?.handoffToStudyCoach;
      if (!handoffFn) {
        await this.finishHandoff(job, pending.claim, pending.parentRun, { status: 'COMPLETED' });
        return;
      }
      const policy = pending.capacityPolicy;
      const permit = {
        ownerId: pending.actor.userId,
        targetId: randomUUID(),
        leaseToken: pending.claim.deliveryRevision,
        writerGeneration: pending.claim.writerGeneration,
        capacityRevision: policy.revision,
      };
      if (stopping?.aborted) {
        await this.deferHandoff(job, pending.claim, 'WORKER_STOPPING');
        return;
      }
      let acquired: { acquired: boolean; permitValidUntil?: Date };
      try {
        acquired = await permits.reserveWithPolicy(permit, policy, 'RESEARCH', policy.leaseMs);
      } catch {
        await permits.releaseWithPolicy(permit, policy, 'RESEARCH').catch(() => undefined);
        await this.deferHandoff(job, pending.claim, 'WORKER_PERMIT_UNAVAILABLE');
        return;
      }
      if (!acquired.acquired || !acquired.permitValidUntil) {
        if (acquired.acquired) await permits.releaseWithPolicy(permit, policy, 'RESEARCH').catch(() => undefined);
        await this.deferHandoff(job, pending.claim, 'WAIT_CAPACITY');
        return;
      }
      const controller = new AbortController();
      const timeout = AbortSignal.timeout(HANDOFF_TIMEOUT_MS);
      const signal = stopping
        ? AbortSignal.any([stopping, timeout, controller.signal])
        : AbortSignal.any([timeout, controller.signal]);
      let renewal: Promise<void> | undefined;
      const renew = async () => {
        const result = await permits.renewWithPolicy(permit, policy, 'RESEARCH');
        if (!result.renewed || !result.permitValidUntil) throw new Error('HANDOFF_PERMIT_EXPIRED');
      };
      const timer = setInterval(() => {
        if (!renewal) renewal = renew().catch(() => controller.abort()).finally(() => { renewal = undefined; });
      }, Math.max(200, Math.floor(policy.leaseMs / 3)));
      try {
        signal.throwIfAborted();
        await handoffFn(pending.actor, pending.parentRun, {
          schemaVersion: 2, kind: 'DELEGATE', childKind: 'STUDY_COACH', goal: pending.followUpGoal,
        }, pending.packet, {
          isBackgroundHandoff: true, fromTaskId: pending.fromTaskId, artifactId: pending.artifact.id,
          title: pending.artifact.title, summary: pending.artifact.summary, body: pending.artifact.body,
          handoffClaim: pending.claim, studyPlan: pending.studyPlan,
        }, signal);
        await this.finishHandoff(job, pending.claim, pending.parentRun);
      } catch (error) {
        const errCode = (error as { code?: string })?.code;
        console.warn('[ChildTaskService] Study Coach handoff failed', {
          taskId: pending.fromTaskId, parentRunId: pending.parentRun.id, code: errCode ?? 'UNKNOWN',
        });
        await this.finishHandoff(job, pending.claim, pending.parentRun, {
          status: errCode === 'UNKNOWN_OUTCOME' ? 'UNKNOWN' : 'FAILED',
          code: errCode === 'UNKNOWN_OUTCOME' ? 'UNKNOWN_OUTCOME' : 'HANDOFF_FAILED',
        });
      } finally {
        clearInterval(timer);
        await renewal;
        await permits.releaseWithPolicy(permit, policy, 'RESEARCH').catch(() => undefined);
      }
    };
    if (startDetached) { startDetached(runHandoff); return; }
    await runHandoff();
  }
}
