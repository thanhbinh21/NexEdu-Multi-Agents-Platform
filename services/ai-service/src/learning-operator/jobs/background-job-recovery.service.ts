import { z } from 'zod';
import { Prisma } from '../../generated/prisma/index.js';
import { serviceBodyHash } from '@lms/nestjs-common';
import { aiBackgroundJobSchema, aiBackgroundJobV3Schema, type AiBackgroundJob, type AiBackgroundJobV3 } from '@lms/types';
import { AgentRuntimeError } from '../../agent-core/agent-runtime.error.js';
import { isAgentPolicyEnabled } from '../../agent-core/policies/actor-policy.js';
import type { AdminActorClient } from '../../integrations/auth/admin-actor.client.js';
import type { AiCapabilityService } from '../../capabilities/ai-capability.service.js';
import type { PrismaService } from '../../infrastructure/prisma/prisma.service.js';
import type { CompanionLease, CompanionService } from '../../learning-companion/companion.service.js';
import type { OperatorTaskService } from '../operator-task.service.js';
import { operatorAdmissionLock, retainedInferenceSources } from '../operator-task.service.js';
import { classifyBackgroundRecovery, type BackgroundDispatchProof } from './background-recovery.js';
import { lockBackgroundJob } from './background-job-claim.js';
import {
  lockResearchTaskForUpdate,
  lockRuntimeAuthorityForUpdate,
  rebindStrandedResearchJoin,
  reconcileResearchRunOutbox,
} from '../../learning-research/research-recovery.js';

const replayInputSchema = z.object({
  expectedDeliveryRevision: z.number().int().positive().max(Number.MAX_SAFE_INTEGER),
  reason: z.string().trim().min(3).max(64).regex(/^[A-Z][A-Z0-9_]+$/u),
  idempotencyKey: z.string().trim().min(8).max(128).regex(/^[A-Za-z0-9][A-Za-z0-9._:-]+$/u),
}).strict();
const record = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value);
const safeTrace = (value: unknown): string | undefined => typeof value === 'string'
  && /^[A-Za-z0-9][A-Za-z0-9._:-]{0,127}$/u.test(value) ? value : undefined;
const elapsedInLease = (target: any, now: Date): number => target.segmentStartedAt
  ? Math.max(0, Math.min(now.getTime(), target.leaseUntil?.getTime() ?? now.getTime()) - target.segmentStartedAt.getTime()) : 0;
const RETRY_DELAY_MS = 30_000;

type RecoveryInspection = {
  action: ReturnType<typeof classifyBackgroundRecovery>['action'];
  snapshotHash: string;
  target: any;
  checkpointSafe: boolean;
  providerDispatchState: BackgroundDispatchProof;
  ownerDispatchState: BackgroundDispatchProof;
  targetExpired: boolean;
  generationMatches: boolean;
  notSentAttemptIds: string[];
};

type RecoverySession = {
  startsAt: number;
  allows: (actorId: string, now: number, lane: 'COMPANION' | 'OPERATOR') => boolean;
};

/** Recovery control stays inactive until the dispatcher role explicitly schedules it. */
export class BackgroundJobRecoveryService {
  private recoveryCursor?: string;

  constructor(private readonly prisma: PrismaService, private readonly auth: AdminActorClient,
    private readonly capabilities: AiCapabilityService, private readonly tasks: OperatorTaskService,
    private readonly companion: CompanionService) {}

  /** Called after a runner returns normally; only journal-proven safe failures can be requeued. */
  async afterRun(job: AiBackgroundJob, lease: { leaseToken: number; writerGeneration: number }): Promise<'HANDLED' | 'NOOP' | 'HOLD'> {
    const row = await this.prisma.aiAgentJobOutbox.findUnique({ where: { id: job.jobId } });
    if (!row || row.deliveryState !== 'CLAIMED' || row.deliveryRevision !== job.deliveryRevision
      || row.boundLeaseToken !== lease.leaseToken || row.boundWriterGeneration !== lease.writerGeneration) return 'HOLD';
    const inspection = await this.inspect(job, this.prisma as any, row, new Date());
    const target = inspection.target;
    if (!target) return 'HOLD';
    if (job.kind === 'RUN_COMPANION' && (target.ownerId !== target.conversation?.ownerId
      || target.conversationId !== target.conversation?.id || target.conversation?.profileVersion !== job.profileVersion)) return 'HOLD';
    const unknownTarget = target.status === 'UNKNOWN' || (job.kind === 'RUN_OPERATOR'
      ? target.outcome?.reason === 'UNKNOWN_OUTCOME' : target.reason === 'UNKNOWN_OUTCOME');
    if (target.status === 'COMPLETED') {
      const companionLease = lease as CompanionLease;
      return inspection.generationMatches && target.id === job.targetId && target.ownerId === companionLease.ownerId
        && (job.kind === 'RUN_OPERATOR' ? target.profileVersion === job.profileVersion : target.conversationId === companionLease.conversationId)
        && target.backgroundRevision === job.targetRevision
        && target.writerGeneration === job.writerGeneration && target.writerGeneration === lease.writerGeneration
        && target.leaseToken === lease.leaseToken + (job.kind === 'RUN_COMPANION' ? 1 : 0)
        && target.workerSlot == null && target.leaseUntil === null ? 'NOOP' : 'HOLD';
    }
    if (inspection.action === 'HOLD_UNRESOLVED' && !unknownTarget) return 'HOLD';
    const safeFailure = this.isSafeFailure(job, target);
    if (!unknownTarget && !safeFailure) return 'NOOP';

    const now = new Date();
    const result = await this.prisma.$transaction(async tx => {
      await operatorAdmissionLock(tx);
      const current = await lockBackgroundJob(tx, job);
      if (!current || current.deliveryState !== 'CLAIMED' || current.boundLeaseToken !== lease.leaseToken
        || current.boundWriterGeneration !== lease.writerGeneration) return 'NONE' as const;
      const currentTarget = job.kind === 'RUN_OPERATOR'
        ? await tx.learningOperatorTask.findUnique({ where: { id: job.targetId } })
        : await tx.learningCompanionTurn.findUnique({ where: { id: job.targetId }, include: { conversation: true } });
      const target = currentTarget as any;
      const companionLease = lease as CompanionLease;
      const releasedCompanionTerminal = job.kind === 'RUN_COMPANION' && target?.id === job.targetId
        && target.ownerId === companionLease.ownerId && target.conversationId === companionLease.conversationId
        && target.leaseToken === lease.leaseToken + 1 && target.workerSlot == null && target.leaseUntil === null
        && (target.status === 'UNKNOWN' && target.reason === 'UNKNOWN_OUTCOME' && ['SENT', 'UNKNOWN'].includes(target.dispatchState)
          || this.isSafeFailure(job, target));
      if (!currentTarget || currentTarget.backgroundRevision !== job.targetRevision
        || currentTarget.writerGeneration !== job.writerGeneration
        || currentTarget.leaseToken !== lease.leaseToken && !releasedCompanionTerminal
        || currentTarget.writerGeneration !== lease.writerGeneration
        || !await this.matchesInspectionSnapshot(tx, job, currentTarget, inspection.snapshotHash)) return 'NONE' as const;

      if (unknownTarget || inspection.action === 'COMPLETE_UNKNOWN') {
        if (currentTarget.status !== 'UNKNOWN' && !await this.releaseStaleTarget(tx, job, currentTarget, 'UNKNOWN', now)) return 'NONE' as const;
        await tx.aiAgentJobOutbox.update({ where: { id: current.id }, data: { deliveryState: 'COMPLETE',
          claimToken: null, lockedUntil: null, boundLeaseToken: null, boundWriterGeneration: null,
          lastErrorCode: 'UNKNOWN_OUTCOME' } });
        return 'HANDLED' as const;
      }
      if (inspection.action === 'COMPLETE_EXPIRED') {
        if (!await this.releaseStaleTarget(tx, job, currentTarget, job.kind === 'RUN_OPERATOR' ? 'EXPIRED' : 'CANCELLED', now)) return 'NONE' as const;
        await tx.aiAgentJobOutbox.update({ where: { id: current.id }, data: { deliveryState: 'COMPLETE',
          claimToken: null, lockedUntil: null, boundLeaseToken: null, boundWriterGeneration: null,
          lastErrorCode: 'TARGET_EXPIRED' } });
        return 'HANDLED' as const;
      }
      if (inspection.action === 'HOLD_GENERATION') {
        await tx.aiAgentJobOutbox.update({ where: { id: current.id }, data: { deliveryState: 'RETRY_WAIT',
          nextAttemptAt: new Date(job.expiresAt), claimToken: null, lockedUntil: null,
          boundLeaseToken: null, boundWriterGeneration: null, lastErrorCode: 'GENERATION_RECOVERY_REQUIRED' } });
        return 'HANDLED' as const;
      }
      if (inspection.action !== 'RETRY' && inspection.action !== 'DEAD_LETTER') return 'NONE' as const;

      const deadLetter = inspection.action === 'DEAD_LETTER';
      if (job.kind === 'RUN_OPERATOR' && inspection.notSentAttemptIds.length) {
        await tx.learningOperatorUsageAttempt.updateMany({ where: {
          taskId: job.targetId, requestId: { in: inspection.notSentAttemptIds }, status: { in: ['PENDING', 'UNKNOWN'] },
        }, data: { status: 'FAILED', outcome: 'CENTRAL_REQUEST_FAILED', settledAt: now } });
      }
      const targetChanged = deadLetter ? await this.markExhaustedTarget(tx, job, currentTarget, now)
        : await this.requeueStaleTarget(tx, job, currentTarget, now);
      if (!targetChanged) return 'NONE' as const;

      await tx.aiAgentJobOutbox.update({ where: { id: current.id }, data: {
        deliveryState: deadLetter ? 'DEAD_LETTER' : 'RETRY_WAIT',
        ...(!deadLetter ? { deliveryRevision: { increment: 1 } } : {}),
        nextAttemptAt: deadLetter ? now : new Date(now.getTime() + RETRY_DELAY_MS), deadLetteredAt: null,
        claimToken: null, lockedUntil: null, boundLeaseToken: null, boundWriterGeneration: null,
        lastErrorCode: deadLetter ? 'EXECUTION_ATTEMPTS_EXHAUSTED' : 'EXECUTION_NOT_SENT_RETRY',
      } });
      return 'HANDLED' as const;
    }, { timeout: 15_000 });
    return result === 'HANDLED' ? 'HANDLED' : result === 'NONE' ? 'HOLD' : 'NOOP';
  }

  async replay(jobId: string, rawInput: unknown, accessToken: string, traceId: string) {
    const input = replayInputSchema.safeParse(rawInput);
    if (!input.success || !isUuid(jobId)) throw new AgentRuntimeError('INVALID_INPUT', 400);
    const actor = await this.auth.verifyAdminActor(accessToken, traceId);
    const requestHash = serviceBodyHash({ jobId, actorId: actor.actorId, ...input.data });

    return this.prisma.$transaction(async tx => {
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext('ai-background-replay:v1'), hashtext(${input.data.idempotencyKey}))`;
      const prior = await tx.aiBackgroundJobReplay.findFirst({ where: { idempotencyKey: input.data.idempotencyKey } });
      if (prior) {
        if (prior.actorId !== actor.actorId || prior.jobId !== jobId || prior.requestHash !== requestHash
          || prior.fromRevision !== input.data.expectedDeliveryRevision) throw new AgentRuntimeError('CONFLICT', 409);
        return { jobId, targetId: await this.readReplayTargetId(tx, jobId),
          deliveryRevision: prior.toRevision, targetRevision: await this.readReplayTargetRevision(tx, jobId), status: 'RETRY_WAIT' as const };
      }

      await tx.$queryRaw`SELECT id FROM ai_agent_job_outbox WHERE id = ${jobId} FOR UPDATE`;
      const row = await tx.aiAgentJobOutbox.findUnique({ where: { id: jobId } });
      if (!row || row.schemaVersion !== 2 || row.status !== 'V2' || row.deliveryState !== 'DEAD_LETTER'
        || row.deliveryRevision !== input.data.expectedDeliveryRevision || row.executionAttempts < 3
        || row.lastErrorCode !== 'EXECUTION_ATTEMPTS_EXHAUSTED') throw new AgentRuntimeError('CONFLICT', 409);
      const fromDeliveryRevision = row.deliveryRevision;
      const parsedJob = aiBackgroundJobSchema.safeParse(row.job);
      if (!parsedJob.success || parsedJob.data.jobId !== row.id) throw new AgentRuntimeError('CONFLICT', 409);
      const job = { ...parsedJob.data, deliveryRevision: row.deliveryRevision };
      const inspection = await this.inspect(job, tx, row, new Date());
      if (inspection.action !== 'DEAD_LETTER' || !inspection.checkpointSafe || !inspection.generationMatches
        || inspection.targetExpired || inspection.providerDispatchState !== 'NOT_SENT'
        || inspection.ownerDispatchState !== 'NOT_SENT') throw new AgentRuntimeError('CONFLICT', 409);

      const authority = await tx.aiRuntimeAuthority.findUnique({ where: { id: 'ai' }, select: { state: true, generation: true } });
      if (authority?.state !== 'ACTIVE' || authority.generation !== job.writerGeneration) throw new AgentRuntimeError('CONFLICT', 409);
      if (job.kind === 'RUN_OPERATOR') await this.replayOperator(tx, job, inspection, actor.actorId, new Date());
      else await this.replayCompanion(tx, job, inspection, new Date());

      const nextDeliveryRevision = fromDeliveryRevision + 1;
      const changed = await tx.aiAgentJobOutbox.updateMany({ where: { id: row.id, schemaVersion: 2, status: 'V2',
        deliveryState: 'DEAD_LETTER', deliveryRevision: fromDeliveryRevision, executionAttempts: row.executionAttempts }, data: {
        deliveryState: 'RETRY_WAIT', deliveryRevision: { increment: 1 }, executionAttempts: 0,
        nextAttemptAt: new Date(), deadLetteredAt: null, claimToken: null, lockedUntil: null,
        boundLeaseToken: null, boundWriterGeneration: null, lastErrorCode: 'ADMIN_REPLAY_REQUESTED',
      } });
      if (!changed.count) throw new AgentRuntimeError('CONFLICT', 409);
      await tx.aiBackgroundJobReplay.create({ data: { jobId: row.id, actorId: actor.actorId,
        idempotencyKey: input.data.idempotencyKey, requestHash, fromRevision: fromDeliveryRevision,
        toRevision: nextDeliveryRevision, reasonCode: input.data.reason } });
      return { jobId: row.id, targetId: job.targetId, targetRevision: job.targetRevision,
        deliveryRevision: nextDeliveryRevision, status: 'RETRY_WAIT' as const };
    }, { timeout: 15_000 });
  }

  async sweepStaleBindings(now = new Date(), limit = 100, terminalCompanionJobIds?: readonly string[], session?: RecoverySession):
    Promise<{ requeued: number; deadLettered: number; held: number; completed: number }> {
    if (!Number.isSafeInteger(limit) || limit < 1 || limit > 100) throw new Error('INVALID_BACKGROUND_BATCH_LIMIT');
    if (terminalCompanionJobIds && (terminalCompanionJobIds.length < 1 || terminalCompanionJobIds.length > limit
      || !terminalCompanionJobIds.every(isUuid))) throw new Error('INVALID_BACKGROUND_CLOSURE_SCOPE');
    const eligible: Prisma.AiAgentJobOutboxWhereInput = { schemaVersion: 2, status: 'V2',
      ...(session ? { createdAt: { gte: new Date(session.startsAt) } } : {}), OR: [
      { deliveryState: 'CLAIMED', boundLeaseToken: { not: null } },
      { deliveryState: 'RETRY_WAIT', lastErrorCode: 'GENERATION_RECOVERY_REQUIRED', nextAttemptAt: { lte: now } },
    ] };
    const cursor = terminalCompanionJobIds ? undefined : this.recoveryCursor;
    let rows = await this.prisma.aiAgentJobOutbox.findMany({ where: {
      ...eligible, ...(terminalCompanionJobIds ? { id: { in: [...terminalCompanionJobIds] }, deliveryState: 'CLAIMED' }
        : cursor ? { id: { gt: cursor } } : {}),
    }, orderBy: [{ id: 'asc' }], take: limit });
    if (cursor && rows.length < limit) {
      rows = [...rows, ...await this.prisma.aiAgentJobOutbox.findMany({ where: {
        ...eligible, id: { lte: cursor },
      }, orderBy: [{ id: 'asc' }], take: limit - rows.length })];
    }
    if (rows.length && !terminalCompanionJobIds) this.recoveryCursor = rows[rows.length - 1]!.id;
    const counts = { requeued: 0, deadLettered: 0, held: 0, completed: 0 };
    for (const row of rows) {
      const parsed = aiBackgroundJobSchema.safeParse(row.job);
      if (!parsed.success || parsed.data.jobId !== row.id || row.deliveryRevision < 1) continue;
      const job = { ...parsed.data, deliveryRevision: row.deliveryRevision };
      if (terminalCompanionJobIds && job.kind !== 'RUN_COMPANION') continue;
      const lane = job.kind === 'RUN_OPERATOR' ? 'OPERATOR' : 'COMPANION';
      const inScope = (target: { ownerId: string; acceptedAt: Date } | null) => !session
        || Boolean(target?.acceptedAt && target.acceptedAt.getTime() >= session.startsAt
          && session.allows(target.ownerId, Date.now(), lane));
      let inspection: RecoveryInspection;
      try { inspection = await this.inspect(job, this.prisma as any, row, now); }
      catch { continue; }
      const inspectedTarget = inspection.target;
      if (!inScope(inspectedTarget)) continue;
      const alreadyUnknown = inspectedTarget?.status === 'UNKNOWN' || (job.kind === 'RUN_OPERATOR'
        ? inspectedTarget?.outcome?.reason === 'UNKNOWN_OUTCOME' : inspectedTarget?.reason === 'UNKNOWN_OUTCOME');
      const committedReadback = job.kind === 'RUN_OPERATOR' && inspectedTarget?.status === 'VERIFYING'
        && inspectedTarget.outcome?.status === 'APPLIED_UNVERIFIED' && inspectedTarget.currentOperationId;
      const companionBindingCurrent = job.kind !== 'RUN_COMPANION' || inspectedTarget?.ownerId === inspectedTarget?.conversation?.ownerId
        && inspectedTarget?.conversationId === inspectedTarget?.conversation?.id
        && inspectedTarget?.conversation?.profileVersion === job.profileVersion;
      if (job.kind === 'RUN_COMPANION' && !companionBindingCurrent) { counts.held++; continue; }
      const settledCompanion = job.kind === 'RUN_COMPANION' && inspectedTarget?.status === 'COMPLETED';
      if (terminalCompanionJobIds && !settledCompanion && inspectedTarget?.status !== 'UNKNOWN') continue;
      if (inspection.action === 'HOLD_UNRESOLVED' && !alreadyUnknown && !committedReadback && !settledCompanion) {
        counts.held++;
        continue;
      }
      const result = await this.prisma.$transaction(async tx => {
        await operatorAdmissionLock(tx);
        const current = await lockBackgroundJob(tx, job);
        if (!current || current.deliveryState !== row.deliveryState || current.boundLeaseToken !== row.boundLeaseToken
          || current.boundWriterGeneration !== row.boundWriterGeneration) return 'NONE' as const;
        const target = job.kind === 'RUN_OPERATOR'
          ? await tx.learningOperatorTask.findUnique({ where: { id: job.targetId } })
          : await tx.learningCompanionTurn.findUnique({ where: { id: job.targetId }, include: { conversation: true } });
        if (!target || !inScope(target) || target.backgroundRevision !== job.targetRevision
          || target.writerGeneration !== job.writerGeneration) return 'NONE' as const;
        const companionTarget = target as any;
        const releasedLease = current.deliveryState === 'CLAIMED'
          && current.boundLeaseToken !== null && current.boundWriterGeneration === companionTarget.writerGeneration
          && companionTarget.leaseToken === current.boundLeaseToken + 1 && companionTarget.workerSlot == null && companionTarget.leaseUntil === null;
        const releasedCompanionTerminal = releasedLease && job.kind === 'RUN_COMPANION'
          && companionTarget.ownerId === companionTarget.conversation?.ownerId
          && companionTarget.conversationId === companionTarget.conversation?.id
          && companionTarget.conversation?.profileVersion === job.profileVersion
          && (companionTarget.status === 'COMPLETED' && companionTarget.dispatchState === 'SENT'
            || companionTarget.status === 'UNKNOWN' && companionTarget.reason === 'UNKNOWN_OUTCOME'
              && ['SENT', 'UNKNOWN'].includes(companionTarget.dispatchState));
        if (releasedCompanionTerminal && (!current.lockedUntil || current.lockedUntil <= now)) {
          if (!await this.matchesInspectionSnapshot(tx, job, target, inspection.snapshotHash)) return 'NONE' as const;
          // The target released this exact lease. Close delivery while preserving its outcome and journal.
          await tx.aiAgentJobOutbox.update({ where: { id: current.id }, data: { deliveryState: 'COMPLETE', claimToken: null,
            lockedUntil: null, boundLeaseToken: null, boundWriterGeneration: null,
            lastErrorCode: companionTarget.status === 'UNKNOWN' ? 'UNKNOWN_OUTCOME' : null } });
          return 'COMPLETED' as const;
        }
        if (terminalCompanionJobIds || settledCompanion || releasedCompanionTerminal) return 'NONE' as const;
        const sharedClaimRelease = releasedLease && job.kind === 'RUN_COMPANION'
          && companionTarget.ownerId === companionTarget.conversation?.ownerId
          && companionTarget.conversationId === companionTarget.conversation?.id
          && companionTarget.conversation?.profileVersion === job.profileVersion
          && (companionTarget.status === 'QUEUED' && companionTarget.dispatchState === 'NOT_SENT'
            || companionTarget.status === 'CANCELLED' && companionTarget.reason === 'EXPIRED' && companionTarget.dispatchState === 'NOT_SENT');
        const sharedOperatorClaimRelease = releasedLease && job.kind === 'RUN_OPERATOR'
          && typeof companionTarget.ownerId === 'string' && companionTarget.profileVersion === job.profileVersion
          && (companionTarget.status === 'QUEUED' && companionTarget.currentOperationId === null
            || companionTarget.status === 'UNKNOWN' && companionTarget.outcome?.reason === 'UNKNOWN_OUTCOME'
            || companionTarget.status === 'PARTIAL' && companionTarget.outcome?.reason === 'UNKNOWN_OUTCOME'
            || companionTarget.status === 'EXPIRED'
            || companionTarget.status === 'FAILED' && companionTarget.outcome?.reason === 'QUOTA_EXCEEDED'
            || companionTarget.status === 'VERIFYING' && companionTarget.outcome?.status === 'APPLIED_UNVERIFIED');
        if (current.deliveryState === 'CLAIMED' && current.boundLeaseToken !== null
          && (companionTarget.leaseToken !== current.boundLeaseToken || current.boundWriterGeneration !== companionTarget.writerGeneration)
          && !sharedClaimRelease && !sharedOperatorClaimRelease) return 'NONE' as const;
        if (!await this.matchesInspectionSnapshot(tx, job, target, inspection.snapshotHash)) return 'NONE' as const;
        const stale = target.workerSlot === null || target.workerSlot === undefined || !target.leaseUntil || target.leaseUntil <= now;
        const generationHold = current.deliveryState === 'RETRY_WAIT' && current.lastErrorCode === 'GENERATION_RECOVERY_REQUIRED';
        if (!generationHold && !stale) return 'NONE' as const;
        if (sharedOperatorClaimRelease && companionTarget.status === 'FAILED' && companionTarget.outcome?.reason === 'QUOTA_EXCEEDED') {
          await tx.aiAgentJobOutbox.update({ where: { id: current.id }, data: { deliveryState: 'COMPLETE', claimToken: null,
            lockedUntil: null, boundLeaseToken: null, boundWriterGeneration: null, lastErrorCode: 'QUOTA_EXCEEDED' } });
          return 'COMPLETED' as const;
        }
        if (sharedOperatorClaimRelease && companionTarget.status === 'VERIFYING' && companionTarget.currentOperationId) {
          const operation = await tx.learningOperatorOperation.findUnique({ where: { id: companionTarget.currentOperationId } });
          if (inspection.generationMatches && operation?.status === 'COMMITTED' && operation.taskId === companionTarget.id
            && operation.ownerId === companionTarget.ownerId) {
            await tx.aiAgentJobOutbox.update({ where: { id: current.id }, data: { deliveryState: 'RETRY_WAIT',
              deliveryRevision: { increment: 1 }, nextAttemptAt: new Date(now.getTime() + RETRY_DELAY_MS), claimToken: null,
              lockedUntil: null, boundLeaseToken: null, boundWriterGeneration: null, lastErrorCode: 'OWNER_COMMITTED_REQUIRES_READBACK' } });
            return 'REQUEUED' as const;
          }
        }
        const activeCommittedReadback = job.kind === 'RUN_OPERATOR' && inspection.generationMatches
          && current.deliveryState === 'CLAIMED' && stale
          && current.boundLeaseToken === companionTarget.leaseToken
          && current.boundWriterGeneration === companionTarget.writerGeneration
          && companionTarget.status === 'VERIFYING' && companionTarget.outcome?.status === 'APPLIED_UNVERIFIED'
          && companionTarget.profileVersion === job.profileVersion && typeof companionTarget.currentOperationId === 'string';
        if (activeCommittedReadback) {
          const operation = await tx.learningOperatorOperation.findUnique({ where: { id: companionTarget.currentOperationId } });
          if (operation?.status === 'COMMITTED' && operation.taskId === companionTarget.id
            && operation.ownerId === companionTarget.ownerId
            && await this.releaseStaleTarget(tx, job, target, 'VERIFYING', now)) {
            await tx.aiAgentJobOutbox.update({ where: { id: current.id }, data: { deliveryState: 'RETRY_WAIT',
              deliveryRevision: { increment: 1 }, nextAttemptAt: new Date(now.getTime() + RETRY_DELAY_MS), claimToken: null,
              lockedUntil: null, boundLeaseToken: null, boundWriterGeneration: null, lastErrorCode: 'OWNER_COMMITTED_REQUIRES_READBACK' } });
            return 'REQUEUED' as const;
          }
          return 'NONE' as const;
        }
        if (inspection.action === 'HOLD_GENERATION') {
          if (stale && !sharedClaimRelease && !sharedOperatorClaimRelease
            && !await this.releaseStaleTarget(tx, job, target, 'QUEUED', now)) return 'NONE' as const;
          if (!generationHold) await tx.aiAgentJobOutbox.update({ where: { id: row.id }, data: {
            deliveryState: 'RETRY_WAIT', nextAttemptAt: new Date(job.expiresAt), claimToken: null, lockedUntil: null,
            boundLeaseToken: null, boundWriterGeneration: null, lastErrorCode: 'GENERATION_RECOVERY_REQUIRED',
          } });
          return 'HELD' as const;
        }
        if (inspection.action === 'COMPLETE_UNKNOWN' || alreadyUnknown || inspection.action === 'COMPLETE_EXPIRED') {
          const unknown = alreadyUnknown || inspection.action === 'COMPLETE_UNKNOWN';
          const releaseAlreadyApplied = (sharedClaimRelease || sharedOperatorClaimRelease)
            && !(inspection.action === 'COMPLETE_EXPIRED' && target.status === 'QUEUED');
          if (!releaseAlreadyApplied && !await this.releaseStaleTarget(tx, job, target, unknown ? 'UNKNOWN'
            : job.kind === 'RUN_OPERATOR' ? 'EXPIRED' : 'CANCELLED', now)) return 'NONE' as const;
          await tx.aiAgentJobOutbox.update({ where: { id: row.id }, data: { deliveryState: 'COMPLETE',
            claimToken: null, lockedUntil: null, boundLeaseToken: null, boundWriterGeneration: null,
            lastErrorCode: unknown ? 'UNKNOWN_OUTCOME' : 'TARGET_EXPIRED' } });
          return 'COMPLETED' as const;
        }
        if (inspection.action !== 'RETRY' && inspection.action !== 'DEAD_LETTER') return 'NONE' as const;
        if (target.status !== 'RUNNING' && !this.isSafeFailure(job, target)
          && !((sharedClaimRelease || sharedOperatorClaimRelease) && target.status === 'QUEUED')) return 'NONE' as const;
        if (job.kind === 'RUN_OPERATOR' && inspection.notSentAttemptIds.length) {
          await tx.learningOperatorUsageAttempt.updateMany({ where: { taskId: job.targetId,
            requestId: { in: inspection.notSentAttemptIds }, status: { in: ['PENDING', 'UNKNOWN'] } },
            data: { status: 'FAILED', outcome: 'CENTRAL_REQUEST_FAILED', settledAt: now } });
        }
        const deadLetter = inspection.action === 'DEAD_LETTER';
        const targetReleased = (sharedClaimRelease || sharedOperatorClaimRelease) && target.status === 'QUEUED' && !deadLetter
          || (deadLetter ? await this.markExhaustedTarget(tx, job, target, now)
            : await this.requeueStaleTarget(tx, job, target, now));
        if (!targetReleased) return 'NONE' as const;
        await tx.aiAgentJobOutbox.update({ where: { id: row.id }, data: {
          deliveryState: deadLetter ? 'DEAD_LETTER' : 'RETRY_WAIT',
          ...(!deadLetter ? { deliveryRevision: { increment: 1 } } : {}),
          nextAttemptAt: deadLetter ? now : new Date(now.getTime() + RETRY_DELAY_MS),
          deadLetteredAt: null, claimToken: null, lockedUntil: null, boundLeaseToken: null, boundWriterGeneration: null,
          lastErrorCode: deadLetter ? 'EXECUTION_ATTEMPTS_EXHAUSTED' : 'EXECUTION_NOT_SENT_RETRY' } });
        return deadLetter ? 'DEAD_LETTERED' as const : 'REQUEUED' as const;
      }, { timeout: 15_000 });
      if (result === 'REQUEUED') counts.requeued++;
      else if (result === 'DEAD_LETTERED') counts.deadLettered++;
      else if (result === 'HELD') counts.held++;
      else if (result === 'COMPLETED') counts.completed++;
    }
    return counts;
  }

  async sweepStaleResearchBindings(
    now = new Date(),
    limit = 100,
    session?: RecoverySession,
  ): Promise<{ requeued: number; deadLettered: number; held: number; completed: number }> {
    const counts = { requeued: 0, deadLettered: 0, held: 0, completed: 0 };
    const rows = await this.prisma.aiAgentJobOutbox.findMany({
      where: {
        schemaVersion: 3,
        status: 'V3',
        ...(session ? { createdAt: { gte: new Date(session.startsAt) } } : {}),
        OR: [
          { deliveryState: 'CLAIMED', boundLeaseToken: { not: null } },
          { deliveryState: 'RETRY_WAIT', lastErrorCode: 'GENERATION_RECOVERY_REQUIRED', nextAttemptAt: { lte: now } },
        ],
      },
      orderBy: [{ id: 'asc' }],
      take: limit,
    });
    for (const row of rows) {
      const parsed = aiBackgroundJobV3Schema.safeParse(row.job);
      if (!parsed.success || parsed.data.jobId !== row.id || row.deliveryRevision < 1) continue;
      const job: AiBackgroundJobV3 = { ...parsed.data, deliveryRevision: row.deliveryRevision };
      if (session) {
        const rTask = await this.prisma.researchTask.findUnique({
          where: { id: job.targetId },
          select: { ownerId: true, acceptedAt: true },
        });
        if (!rTask || rTask.acceptedAt.getTime() < session.startsAt || !session.allows(rTask.ownerId, now.getTime(), 'COMPANION')) {
          continue;
        }
      }
      const outcome = await this.prisma.$transaction(async (tx) => {
        await lockRuntimeAuthorityForUpdate(tx);
        if (job.kind === 'RUN_RESEARCH') {
          return reconcileResearchRunOutbox(tx, {
            job,
            now,
            mode: 'SWEEP',
            expectedDeliveryState: row.deliveryState,
            expectedBoundLeaseToken: row.boundLeaseToken,
          });
        }
        await lockResearchTaskForUpdate(tx, job.targetId);
        const current = await lockBackgroundJob(tx, job);
        if (!current || current.deliveryState !== row.deliveryState || current.boundLeaseToken !== row.boundLeaseToken) {
          return 'NONE' as const;
        }
        const [authority, task] = await Promise.all([
          tx.aiRuntimeAuthority.findUnique({ where: { id: 'ai' }, select: { state: true, generation: true } }),
          tx.researchTask.findUnique({ where: { id: job.targetId } }),
        ]);
        if (!task) {
          await tx.aiAgentJobOutbox.update({
            where: { id: current.id },
            data: { deliveryState: 'COMPLETE', claimToken: null, lockedUntil: null, boundLeaseToken: null, boundWriterGeneration: null, lastErrorCode: 'TARGET_MISSING' },
          });
          return 'COMPLETED' as const;
        }
        if (task.handoffStatus === 'JOINED' || task.handoffStatus === 'REJECTED' || task.workflowEpoch !== job.workflowEpoch) {
          await tx.aiAgentJobOutbox.update({
            where: { id: current.id },
            data: { deliveryState: 'COMPLETE', claimToken: null, lockedUntil: null, boundLeaseToken: null, boundWriterGeneration: null, lastErrorCode: null },
          });
          return 'COMPLETED' as const;
        }
        if (!authority || authority.generation !== job.writerGeneration) {
          const isTerminalPending =
            (task.status === 'COMPLETED' || task.status === 'PARTIAL') &&
            task.handoffStatus === 'PENDING' &&
            authority?.state === 'ACTIVE';
          if (isTerminalPending) {
            const rebound = await rebindStrandedResearchJoin(
              tx,
              task.id,
              now,
              row.traceId ?? 'rebind-join',
              { locksHeld: true },
            );
            if (rebound.rebound) {
              await tx.aiAgentJobOutbox.update({
                where: { id: current.id },
                data: {
                  deliveryState: 'COMPLETE',
                  claimToken: null,
                  lockedUntil: null,
                  boundLeaseToken: null,
                  boundWriterGeneration: null,
                  lastErrorCode: 'REBOUND_TO_CURRENT_GENERATION',
                },
              });
              return 'REQUEUED' as const;
            }
          }
          await tx.aiAgentJobOutbox.update({
            where: { id: current.id },
            data: {
              deliveryState: 'RETRY_WAIT',
              nextAttemptAt: new Date(job.expiresAt),
              claimToken: null,
              lockedUntil: null,
              boundLeaseToken: null,
              boundWriterGeneration: null,
              lastErrorCode: 'GENERATION_RECOVERY_REQUIRED',
            },
          });
          return 'HELD' as const;
        }
        if (task.writerGeneration !== job.writerGeneration && task.status !== 'COMPLETED' && task.status !== 'PARTIAL') {
          await tx.aiAgentJobOutbox.update({
            where: { id: current.id },
            data: {
              deliveryState: 'RETRY_WAIT',
              nextAttemptAt: new Date(job.expiresAt),
              claimToken: null,
              lockedUntil: null,
              boundLeaseToken: null,
              boundWriterGeneration: null,
              lastErrorCode: 'GENERATION_RECOVERY_REQUIRED',
            },
          });
          return 'HELD' as const;
        }
        if (Date.parse(job.expiresAt) <= now.getTime()) {
          await tx.researchTask.updateMany({
            where: { id: task.id, handoffStatus: 'PENDING', workflowEpoch: task.workflowEpoch },
            data: { handoffStatus: 'REJECTED', handoffRevision: { increment: 1 } },
          });
          await tx.aiAgentJobOutbox.update({
            where: { id: current.id },
            data: { deliveryState: 'COMPLETE', claimToken: null, lockedUntil: null, boundLeaseToken: null, boundWriterGeneration: null, lastErrorCode: 'TARGET_EXPIRED' },
          });
          return 'COMPLETED' as const;
        }
        return 'NONE' as const;
      });
      if (outcome === 'REQUEUED') counts.requeued++;
      else if (outcome === 'DEAD_LETTERED') counts.deadLettered++;
      else if (outcome === 'HELD') counts.held++;
      else if (outcome === 'COMPLETED') counts.completed++;
    }
    return counts;
  }

  private async inspect(job: AiBackgroundJob, db: any, row: any, now: Date): Promise<RecoveryInspection> {
    const authority = await db.aiRuntimeAuthority.findUnique({ where: { id: 'ai' }, select: { state: true, generation: true } });
    const generationMatches = authority?.state === 'ACTIVE' && authority.generation === job.writerGeneration;
    if (job.kind === 'RUN_OPERATOR') {
      const target = await db.learningOperatorTask.findUnique({ where: { id: job.targetId } });
      if (!target) return this.unresolvedInspection();
      const attempts = await db.learningOperatorUsageAttempt.findMany({ where: { taskId: job.targetId },
        select: { requestId: true, status: true, outcome: true }, orderBy: { attemptNumber: 'asc' } });
      const checkpoint = record(target.checkpoint) ? target.checkpoint : undefined;
      const pendingRequestId = typeof checkpoint?.pendingAiRequestId === 'string' ? checkpoint.pendingAiRequestId : undefined;
      const retainedSources = new Set(retainedInferenceSources(target));
      const activeAttempts = attempts.filter((attempt: any) => !retainedSources.has(attempt.requestId));
      const requestIds = [...new Set([...activeAttempts.filter((attempt: any) => ['PENDING', 'UNKNOWN'].includes(attempt.status))
        .map((attempt: any) => attempt.requestId), ...(pendingRequestId && !retainedSources.has(pendingRequestId) ? [pendingRequestId] : [])])];
      const dispatchStates: BackgroundDispatchProof[] = [];
      for (const requestId of requestIds) {
        try {
          const projection = await this.capabilities.getUsageProjection('ai-service', requestId);
          dispatchStates.push(projection.dispatchCertainty ?? projection.generateDispatchState ?? 'UNKNOWN');
          if (activeAttempts.some((attempt: any) => attempt.requestId === requestId && attempt.status === 'SETTLED')) dispatchStates.push('SENT');
        } catch { dispatchStates.push('UNAVAILABLE'); }
      }
      const providerState = mergeDispatchProofs(dispatchStates);
      const ownerState: BackgroundDispatchProof = target.currentOperationId ? 'UNKNOWN' : 'NOT_SENT';
      const untouchedInitialTask = target.checkpoint == null && !(target.decisionCount > 0)
        && !(target.toolCount > 0) && !(target.activeUsedMs > 0) && !attempts.length && !target.outcome && target.currentOperationId === null;
      const checkpointSafe = untouchedInitialTask
        || (!!checkpoint && checkpoint.pendingOwnerPrepare === undefined && target.currentOperationId === null);
      const targetExpired = Math.min(target.expiresAt?.getTime?.() ?? 0, target.workingExpiresAt?.getTime?.() ?? 0,
        Date.parse(job.expiresAt)) <= now.getTime();
      const taskSnapshot = { id: target.id, ownerId: target.ownerId, status: target.status, outcome: target.outcome, currentOperationId: target.currentOperationId,
        backgroundRevision: target.backgroundRevision, writerGeneration: target.writerGeneration, profileVersion: target.profileVersion,
        expiresAt: target.expiresAt, workingExpiresAt: target.workingExpiresAt, checkpoint: target.checkpoint, attempts,
        leaseToken: target.leaseToken, workerSlot: target.workerSlot, leaseUntil: target.leaseUntil,
        segmentStartedAt: target.segmentStartedAt, activeUsedMs: target.activeUsedMs };
      const action = classifyBackgroundRecovery({ executionAttempts: row.executionAttempts, checkpointSafe,
        providerDispatchState: providerState, ownerDispatchState: ownerState, targetExpired, generationMatches }).action;
      return { action, snapshotHash: serviceBodyHash(taskSnapshot), target, checkpointSafe,
        providerDispatchState: providerState, ownerDispatchState: ownerState, targetExpired, generationMatches,
        notSentAttemptIds: providerState === 'NOT_SENT' ? activeAttempts.filter((attempt: any) => ['PENDING', 'UNKNOWN'].includes(attempt.status))
          .map((attempt: any) => attempt.requestId) : [] };
    }

    const target = await db.learningCompanionTurn.findUnique({ where: { id: job.targetId }, include: { conversation: true } });
    if (!target) return this.unresolvedInspection();
    const dispatchSnapshot = await this.companionSnapshot(target);
    const providerState = dispatchSnapshot.dispatchState;
    const journal = record(target.usageJournal) ? target.usageJournal : undefined;
    const ownerState: BackgroundDispatchProof = journal?.recoveryLocator === undefined ? 'NOT_SENT' : 'UNKNOWN';
    const checkpointSafe = target.dispatchState === 'NOT_SENT' && ownerState === 'NOT_SENT';
    const expiry = Math.min(target.payloadExpiresAt?.getTime?.() ?? 0, target.conversation?.payloadExpiresAt?.getTime?.() ?? 0,
      Date.parse(job.expiresAt), row.activeDeadlineAt?.getTime?.() ?? Number.MAX_SAFE_INTEGER);
    const targetExpired = expiry <= now.getTime();
    const action = classifyBackgroundRecovery({ executionAttempts: row.executionAttempts, checkpointSafe,
      providerDispatchState: providerState, ownerDispatchState: ownerState, targetExpired, generationMatches }).action;
    return { action, snapshotHash: dispatchSnapshot.snapshotHash, target, checkpointSafe,
      providerDispatchState: providerState, ownerDispatchState: ownerState, targetExpired, generationMatches, notSentAttemptIds: [] };
  }

  private async replayOperator(tx: any, job: AiBackgroundJob, inspection: RecoveryInspection, actorId: string, now: Date) {
    const task = await tx.learningOperatorTask.findUnique({ where: { id: job.targetId } });
    if (!task || task.status !== 'PARTIAL' || task.outcome?.reason !== 'WORKER_ATTEMPTS_EXHAUSTED'
      || task.currentOperationId !== null || task.backgroundRevision !== job.targetRevision || task.writerGeneration !== job.writerGeneration
      || task.profileVersion !== job.profileVersion || task.expiresAt <= now || task.workingExpiresAt <= now
      || task.policyVersion !== this.tasks.policy.version || task.profileVersion !== this.tasks.policy.profileVersion
      || !this.tasks.policy.enabled || this.tasks.policy.providerEnabled === false || !isAgentPolicyEnabled(this.tasks.policy)
      || !inspection.checkpointSafe || task.workerSlot !== null && task.workerSlot !== undefined) throw new AgentRuntimeError('CONFLICT', 409);
    const [attempts, authority] = await Promise.all([
      tx.learningOperatorUsageAttempt.findMany({ where: { taskId: task.id }, select: { requestId: true, status: true, outcome: true }, orderBy: { attemptNumber: 'asc' } }),
      tx.aiRuntimeAuthority.findUnique({ where: { id: 'ai' }, select: { state: true, generation: true } }),
    ]);
    if (serviceBodyHash({ id: task.id, ownerId: task.ownerId, status: task.status, outcome: task.outcome, currentOperationId: task.currentOperationId,
      backgroundRevision: task.backgroundRevision, writerGeneration: task.writerGeneration, profileVersion: task.profileVersion,
      expiresAt: task.expiresAt, workingExpiresAt: task.workingExpiresAt, checkpoint: task.checkpoint, attempts,
      leaseToken: task.leaseToken, workerSlot: task.workerSlot, leaseUntil: task.leaseUntil,
      segmentStartedAt: task.segmentStartedAt, activeUsedMs: task.activeUsedMs }) !== inspection.snapshotHash
      || authority?.state !== 'ACTIVE' || authority.generation !== job.writerGeneration) throw new AgentRuntimeError('CONFLICT', 409);
    const updated = await tx.learningOperatorTask.updateMany({ where: { id: task.id, status: 'PARTIAL',
      backgroundRevision: job.targetRevision, writerGeneration: job.writerGeneration, leaseToken: task.leaseToken, workerSlot: null },
      data: { status: 'QUEUED', outcome: Prisma.DbNull, leaseToken: { increment: 1 }, leaseUntil: null, heartbeatAt: null } });
    if (!updated.count) throw new AgentRuntimeError('CONFLICT', 409);
    if (inspection.notSentAttemptIds.length) await tx.learningOperatorUsageAttempt.updateMany({ where: { taskId: task.id,
      requestId: { in: inspection.notSentAttemptIds }, status: { in: ['PENDING', 'UNKNOWN'] } },
      data: { status: 'FAILED', outcome: 'CENTRAL_REQUEST_FAILED', settledAt: now } });
  }

  private async replayCompanion(tx: any, job: AiBackgroundJob, inspection: RecoveryInspection, now: Date) {
    const turn = await tx.learningCompanionTurn.findUnique({ where: { id: job.targetId }, include: { conversation: true } });
    const config = this.companion.config;
    if (!turn || turn.status !== 'FAILED' || !['UNAVAILABLE', 'SOURCE_UNAVAILABLE'].includes(turn.reason) || turn.dispatchState !== 'NOT_SENT'
      || turn.backgroundRevision !== job.targetRevision || turn.writerGeneration !== job.writerGeneration
      || turn.conversation.status !== 'ACTIVE' || turn.conversation.profileVersion !== job.profileVersion
      || turn.payloadExpiresAt <= now || turn.conversation.payloadExpiresAt <= now
      || !config.enabled || config.mode === 'OFF' || config.mode === 'SCRIPTED' || config.profileVersion !== job.profileVersion
      || !inspection.checkpointSafe || turn.workerSlot !== null && turn.workerSlot !== undefined) throw new AgentRuntimeError('CONFLICT', 409);
    if (!await this.matchesInspectionSnapshot(tx, job, turn, inspection.snapshotHash)) throw new AgentRuntimeError('CONFLICT', 409);
    const proof = await this.companion.getBackgroundDispatchProof(job.targetId);
    if (proof.snapshotHash !== serviceBodyHash(turn.usageJournal ?? null) || proof.dispatchState !== 'NOT_SENT') throw new AgentRuntimeError('CONFLICT', 409);
    const changed = await tx.learningCompanionTurn.updateMany({ where: { id: turn.id, revision: turn.revision,
      status: 'FAILED', dispatchState: 'NOT_SENT',
      backgroundRevision: job.targetRevision, writerGeneration: job.writerGeneration, leaseToken: turn.leaseToken, workerSlot: null },
      data: { status: 'QUEUED', reason: null, revision: { increment: 1 }, leaseToken: { increment: 1 }, leaseUntil: null, heartbeatAt: null } });
    if (!changed.count) throw new AgentRuntimeError('CONFLICT', 409);
  }

  private isSafeFailure(job: AiBackgroundJob, target: any): boolean {
    return job.kind === 'RUN_OPERATOR'
      ? target.status === 'PARTIAL' && ['SOURCE_UNAVAILABLE', 'UNAVAILABLE'].includes(target.outcome?.reason)
      // Unified runs own their checkpoints. Requeueing only a failed turn leaves its run terminal.
      : target.conversation?.engineVersion !== 'UNIFIED_V1' && target.status === 'FAILED' && ['SOURCE_UNAVAILABLE', 'UNAVAILABLE'].includes(target.reason)
        && target.dispatchState === 'NOT_SENT';
  }

  private async companionSnapshot(target: any): Promise<{ snapshotHash: string; dispatchState: BackgroundDispatchProof }> {
    const targetSnapshot = { id: target.id, ownerId: target.ownerId, conversationId: target.conversationId,
      status: target.status, reason: target.reason, dispatchState: target.dispatchState,
      revision: target.revision, backgroundRevision: target.backgroundRevision, writerGeneration: target.writerGeneration,
      payloadExpiresAt: target.payloadExpiresAt,
      usageJournal: target.usageJournal, leaseToken: target.leaseToken, workerSlot: target.workerSlot, leaseUntil: target.leaseUntil,
      conversationRecordId: target.conversation?.id, conversationOwnerId: target.conversation?.ownerId,
      conversationStatus: target.conversation?.status, conversationProfileVersion: target.conversation?.profileVersion,
      conversationExpiresAt: target.conversation?.payloadExpiresAt };
    const localJournalHash = serviceBodyHash(target.usageJournal ?? null);
    let proofSnapshotHash = localJournalHash;
    let dispatchState: BackgroundDispatchProof = 'UNAVAILABLE';
    try {
      const proof = await this.companion.getBackgroundDispatchProof(target.id);
      proofSnapshotHash = proof.snapshotHash;
      dispatchState = proof.dispatchState;
      if (proof.snapshotHash !== localJournalHash) dispatchState = 'UNAVAILABLE';
    } catch { /* Recovery remains held until the owner proof is readable. */ }
    return { snapshotHash: serviceBodyHash({ target: targetSnapshot, proofSnapshotHash, dispatchState }), dispatchState };
  }

  private async requeueStaleTarget(tx: any, job: AiBackgroundJob, target: any, now: Date): Promise<boolean> {
    if (target.status === 'RUNNING') return this.releaseStaleTarget(tx, job, target, 'QUEUED', now);
    if (!this.isSafeFailure(job, target)) return false;
    if (job.kind === 'RUN_OPERATOR') {
      const changed = await tx.learningOperatorTask.updateMany({ where: { id: target.id, status: 'PARTIAL',
        backgroundRevision: job.targetRevision, writerGeneration: job.writerGeneration,
        leaseToken: target.leaseToken, workerSlot: target.workerSlot ?? null }, data: { status: 'QUEUED', outcome: Prisma.DbNull,
        leaseToken: { increment: 1 }, leaseUntil: null, heartbeatAt: null, segmentStartedAt: null } });
      return changed.count === 1;
    }
    const changed = await tx.learningCompanionTurn.updateMany({ where: { id: target.id, status: 'FAILED', dispatchState: 'NOT_SENT',
      revision: target.revision, backgroundRevision: job.targetRevision, writerGeneration: job.writerGeneration,
      leaseToken: target.leaseToken, workerSlot: target.workerSlot ?? null }, data: { status: 'QUEUED', reason: null,
      revision: { increment: 1 }, leaseToken: { increment: 1 }, leaseUntil: null, heartbeatAt: null } });
    return changed.count === 1;
  }

  private async markExhaustedTarget(tx: any, job: AiBackgroundJob, target: any, now: Date): Promise<boolean> {
    if (job.kind === 'RUN_OPERATOR') {
      const elapsed = elapsedInLease(target, now);
      const changed = await tx.learningOperatorTask.updateMany({ where: { id: target.id, status: target.status,
        backgroundRevision: job.targetRevision, writerGeneration: job.writerGeneration,
        leaseToken: target.leaseToken, workerSlot: target.workerSlot ?? null, leaseUntil: target.leaseUntil ?? null }, data: {
        status: 'PARTIAL', outcome: { reason: 'WORKER_ATTEMPTS_EXHAUSTED' },
        activeUsedMs: Math.min(this.tasks.policy.maxActiveMs, (target.activeUsedMs ?? 0) + elapsed),
        workerSlot: null, leaseToken: { increment: 1 }, leaseUntil: null, heartbeatAt: null, segmentStartedAt: null,
      } });
      return changed.count === 1;
    }
    const changed = await tx.learningCompanionTurn.updateMany({ where: { id: target.id, status: target.status,
      revision: target.revision, backgroundRevision: job.targetRevision, writerGeneration: job.writerGeneration,
      leaseToken: target.leaseToken, workerSlot: target.workerSlot ?? null, leaseUntil: target.leaseUntil ?? null }, data: { status: 'FAILED', reason: 'SOURCE_UNAVAILABLE',
      workerSlot: null, leaseToken: { increment: 1 }, leaseUntil: null, heartbeatAt: null, revision: { increment: 1 } } });
    if (changed.count === 1 && typeof tx.aiUnifiedRun?.updateMany === 'function') {
      await tx.aiUnifiedRun.updateMany({
        where: { turnId: target.id, status: { in: ['QUEUED', 'RUNNING'] }, writerGeneration: job.writerGeneration },
        data: { status: 'FAILED' },
      });
    }
    return changed.count === 1;
  }

  private async releaseStaleTarget(tx: any, job: AiBackgroundJob, target: any, status: string, now: Date): Promise<boolean> {
    if (job.kind === 'RUN_OPERATOR') {
      const elapsed = elapsedInLease(target, now);
      const changed = await tx.learningOperatorTask.updateMany({ where: { id: target.id, leaseToken: target.leaseToken,
        workerSlot: target.workerSlot ?? null, leaseUntil: target.leaseUntil ?? null,
        backgroundRevision: job.targetRevision, writerGeneration: job.writerGeneration }, data: {
        status: status === 'QUEUED' && target.status === 'RUNNING' ? 'QUEUED' : status,
        ...(status === 'UNKNOWN' ? { outcome: { reason: 'UNKNOWN_OUTCOME' } }
          : status === 'EXPIRED' ? { outcome: { reason: 'EXPIRED' } } : {}),
        activeUsedMs: Math.min(this.tasks.policy.maxActiveMs, target.activeUsedMs + elapsed), workerSlot: null,
        leaseToken: { increment: 1 }, leaseUntil: null, heartbeatAt: null, segmentStartedAt: null,
      } });
      return changed.count === 1;
    } else {
      const changed = await tx.learningCompanionTurn.updateMany({ where: { id: target.id, revision: target.revision,
        leaseToken: target.leaseToken, workerSlot: target.workerSlot ?? null, leaseUntil: target.leaseUntil ?? null,
        backgroundRevision: job.targetRevision, writerGeneration: job.writerGeneration }, data: {
        status: status === 'QUEUED' ? 'QUEUED' : status, ...(status === 'UNKNOWN' ? { reason: 'UNKNOWN_OUTCOME' }
          : status === 'CANCELLED' ? { reason: 'EXPIRED' } : {}), workerSlot: null, leaseToken: { increment: 1 },
        leaseUntil: null, heartbeatAt: null, revision: { increment: 1 },
      } });
      if (changed.count === 1 && status !== 'QUEUED' && typeof tx.aiUnifiedRun?.updateMany === 'function') {
        await tx.aiUnifiedRun.updateMany({
          where: { turnId: target.id, status: { in: ['QUEUED', 'RUNNING'] }, writerGeneration: job.writerGeneration },
          data: { status: status === 'UNKNOWN' ? 'UNKNOWN' : 'FAILED' },
        });
      }
      return changed.count === 1;
    }
  }

  private async matchesInspectionSnapshot(tx: any, job: AiBackgroundJob, target: any, expectedHash: string): Promise<boolean> {
    if (job.kind === 'RUN_OPERATOR') {
      const attempts = await tx.learningOperatorUsageAttempt.findMany({ where: { taskId: job.targetId },
        select: { requestId: true, status: true, outcome: true }, orderBy: { attemptNumber: 'asc' } });
      return serviceBodyHash({ id: target.id, ownerId: target.ownerId, status: target.status, outcome: target.outcome, currentOperationId: target.currentOperationId,
        backgroundRevision: target.backgroundRevision, writerGeneration: target.writerGeneration, profileVersion: target.profileVersion,
        expiresAt: target.expiresAt, workingExpiresAt: target.workingExpiresAt, checkpoint: target.checkpoint, attempts,
        leaseToken: target.leaseToken, workerSlot: target.workerSlot, leaseUntil: target.leaseUntil,
        segmentStartedAt: target.segmentStartedAt, activeUsedMs: target.activeUsedMs }) === expectedHash;
    }
    return (await this.companionSnapshot(target)).snapshotHash === expectedHash;
  }

  private unresolvedInspection(): RecoveryInspection {
    return { action: 'HOLD_UNRESOLVED', snapshotHash: '', target: undefined, checkpointSafe: false,
      providerDispatchState: 'UNAVAILABLE', ownerDispatchState: 'UNAVAILABLE', targetExpired: false,
      generationMatches: false, notSentAttemptIds: [] };
  }

  private async readReplayTargetId(tx: any, jobId: string): Promise<string> {
    const row = await tx.aiAgentJobOutbox.findUnique({ where: { id: jobId }, select: { job: true } });
    const parsed = row && aiBackgroundJobSchema.safeParse(row.job);
    return parsed?.success ? parsed.data.targetId : '';
  }

  private async readReplayTargetRevision(tx: any, jobId: string): Promise<number> {
    const row = await tx.aiAgentJobOutbox.findUnique({ where: { id: jobId }, select: { job: true } });
    const parsed = row && aiBackgroundJobSchema.safeParse(row.job);
    return parsed?.success ? parsed.data.targetRevision : 0;
  }
}

function mergeDispatchProofs(states: BackgroundDispatchProof[]): BackgroundDispatchProof {
  if (states.includes('UNAVAILABLE')) return 'UNAVAILABLE';
  if (states.includes('UNKNOWN')) return 'UNKNOWN';
  if (states.includes('SENT')) return 'SENT';
  return 'NOT_SENT';
}

function isUuid(value: string): boolean {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/iu.test(value);
}
