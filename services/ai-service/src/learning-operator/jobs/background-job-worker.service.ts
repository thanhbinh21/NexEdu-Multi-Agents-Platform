import { serviceBodyHash } from '@lms/nestjs-common';
import {
  AI_BACKGROUND_MAX_ENVELOPE_BYTES,
  aiBackgroundJobSchema,
  parseAiBackgroundJobEnvelope,
  type AiBackgroundJob,
  type AiBackgroundJobEnvelope,
  type AiBackgroundJobV3,
} from '@lms/types';
import { createAiBackgroundConsumer } from '@lms/kafka-client';
import type { OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import type { Prisma } from '../../generated/prisma/index.js';
import type { PrismaService } from '../../infrastructure/prisma/prisma.service.js';
import { CompanionService, type CompanionLease } from '../../learning-companion/companion.service.js';
import { lockCompanionTurn, lockOperatorTask, maskOperatorGoal, operatorAdmissionLock, OperatorTaskService, type OperatorLease } from '../operator-task.service.js';
import { OperatorRunnerService } from '../operator-runner.service.js';
import { RedisBackgroundWorkerPermitStore, type BackgroundWorkerPermit } from './background-worker-permit.store.js';
import { backgroundJobRefsMatch, isReadOnlyUnifiedCompanionTurn, lockBackgroundJob } from './background-job-claim.js';
import type { BackgroundJobRecoveryService } from './background-job-recovery.service.js';
import { canConsumeAiJobs, resolveAiProcessRole, type AiProcessRole } from '../../process-role.js';
import { AI_QUALIFICATION_RUNTIME, qualificationContextMatches, type AiQualificationRuntimeConfig } from '../../qualification/qualification-runtime.js';
import { AI_BACKGROUND_TOPICS } from './background-job-outbox.js';
import { deriveCompanionCapabilityRequestId, deriveCompanionReadRequestId } from '../../learning-companion/providers/ai-companion.provider.js';
import { deriveOperatorCapabilityRequestId } from '../providers/ai-decision.provider.js';
import { inferenceFallbackV1Schema, type InferenceFallbackV1 } from '../../infrastructure/llm/inference-fallback.js';
import type { QualificationCaseSummary } from '../../qualification/corpus.js';
import { developmentSession } from '../../agent-core/policies/development-session.js';
import { browserLiveSession } from '../../qualification/browser-live-session.js';
import { RESEARCH_ACTIVE_STATUSES, type ResearchLease, type ResearchTaskService } from '../../learning-research/research-task.service.js';
import type { ResearchRunDisposition, ResearchRunnerService } from '../../learning-research/research-runner.service.js';
import type { ResearchHandoffService } from '../../learning-research/research-handoff.service.js';
import { lockResearchTaskForUpdate, lockRuntimeAuthorityForUpdate, parkResearchRunForCapacity, reconcileResearchRunOutbox } from '../../learning-research/research-recovery.js';
import { DEFAULT_CAPACITY_POLICY, loadAuthorityCapacityPolicy } from '../../learning-research/research-scheduling.js';
import type { ChildTaskService } from '../../agent-core/child-task.service.js';

type WorkerSource = { topic: string; partition: number; offset: string; heartbeat?: () => Promise<void>; traceId?: string; decoupled?: boolean };
const EXECUTION_RETRY_MS = 30_000;
const safeTraceId = (value: unknown): string | undefined => typeof value === 'string'
  && /^[A-Za-z0-9][A-Za-z0-9._:-]{0,127}$/u.test(value) ? value : undefined;
const safeResearchErrorCodes = new Set([
  'BACKGROUND_PERMIT_UNAVAILABLE', 'ECONNREFUSED', 'ECONNRESET', 'EPIPE', 'ETIMEDOUT',
  'RESEARCH_CLAIM_DEFER_CAS_MISSED', 'RESEARCH_CLAIM_DEFER_FAILED', 'RESEARCH_GRAPH_CONTEXT_REQUIRED',
  'RESEARCH_GRAPH_SERVICE_UNAVAILABLE', 'RESEARCH_HANDOFF_UNAVAILABLE', 'RESEARCH_JOIN_FINALIZE_FAILED',
  'RESEARCH_LEASE_RENEWAL_FAILED', 'RESEARCH_QUALITY_JOURNAL_SIZE_LIMIT', 'RESEARCH_READ_FENCED',
  'RESEARCH_RUNNER_UNAVAILABLE',
]);
const safeErrorDetails = (error: unknown): { errorName: string; errorCode?: string } => {
  const errorName = error instanceof Error ? 'Error' : 'UnknownError';
  const rawCode = typeof error === 'object' && error !== null && 'code' in error ? (error as { code?: unknown }).code : undefined;
  const messageCode = error instanceof Error && safeResearchErrorCodes.has(error.message) ? error.message : undefined;
  const errorCode = typeof rawCode === 'string' && safeResearchErrorCodes.has(rawCode) ? rawCode : messageCode;
  return { errorName, ...(errorCode ? { errorCode } : {}) };
};
const activeOperatorStatuses = ['RUNNING', 'APPLY_QUEUED', 'VERIFYING'];
const providerPhases = ['COUNT_TOKENS', 'GENERATE'] as const;
const physicalAttemptStates = new Set(['DISPATCHING', 'SETTLED', 'UNKNOWN']);
const terminalAttemptStates = new Set(['NOT_SENT', 'SETTLED']);
const MAX_DEEPSEEK_CASE_EVIDENCE_ITEMS = 48;
const safeCount = (value: unknown): number | undefined => {
  if (typeof value === 'bigint') return value >= 0n && value <= BigInt(Number.MAX_SAFE_INTEGER) ? Number(value) : undefined;
  if (typeof value === 'string' && /^\d+$/u.test(value)) {
    const parsed = Number(value);
    return Number.isSafeInteger(parsed) ? parsed : undefined;
  }
  return Number.isSafeInteger(value) && (value as number) >= 0 ? value as number : undefined;
};

export class BackgroundJobWorkerService implements OnModuleInit, OnModuleDestroy {
  private consumer?: Awaited<ReturnType<typeof createAiBackgroundConsumer>>;
  private consumerHealthy = false;
  private stopping = false;
  private readonly activeCompanionHandles = new Map<string, { controller: AbortController; promise: Promise<unknown> }>();
  private readonly activeResearchHandles = new Map<string, { controller: AbortController; promise: Promise<void> }>();
  private readonly activeChildHandles = new Map<string, { controller: AbortController; promise: Promise<void> }>();
  private qualificationRunStarted = false;
  private qualificationRunStopped = false;
  private qualificationOperatorProgress?: { taskId: string; decisions: number; revision: number; leaseToken: number; status: string; replyIndex: number; operationId?: string };
  private qualificationPreparedOperation?: { id: string; taskId: string; commandId: string; proposalRevision: number; recipeHash: string; effectiveHash: string };
  private qualificationApplyStarted = false;
  private qualificationJobs: AiBackgroundJob[] = [];
  constructor(private readonly prisma: PrismaService, private readonly tasks: OperatorTaskService,
    private readonly companion: CompanionService, private readonly operatorRunner: OperatorRunnerService,
    private readonly permits = new RedisBackgroundWorkerPermitStore(),
    private readonly recovery?: Pick<BackgroundJobRecoveryService, 'afterRun'>,
    private readonly role: AiProcessRole = resolveAiProcessRole(),
    private readonly consumerFactory: typeof createAiBackgroundConsumer = createAiBackgroundConsumer,
    private readonly qualificationRuntime?: AiQualificationRuntimeConfig,
    private readonly researchTasks?: ResearchTaskService,
    private readonly researchRunner?: ResearchRunnerService,
    private readonly researchHandoff?: ResearchHandoffService,
    private readonly childTasks?: ChildTaskService) {}

  async onModuleInit(): Promise<void> {
    if (!canConsumeAiJobs(this.role)) return;
    if (!process.env.KAFKA_BROKER) throw new Error('AI_WORKER_KAFKA_REQUIRED');
    const browser = browserLiveSession();
    const consumer = await this.consumerFactory(browser ? `ai-browser-live-${browser.definition.id}` : 'ai-background-worker-v2');
    this.consumer = consumer;
    try {
      for (const topic of [AI_BACKGROUND_TOPICS.jobs, AI_BACKGROUND_TOPICS.retry, AI_BACKGROUND_TOPICS.retry2,
        AI_BACKGROUND_TOPICS.dlq]) await consumer.subscribe({ topic, fromBeginning: false });
      const events = (consumer as { events?: { CRASH?: string; DISCONNECT?: string; STOP?: string; GROUP_JOIN?: string } }).events;
      const onEvent = (consumer as { on?: (ev: string, cb: () => void) => void }).on;
      if (typeof onEvent === 'function' && events) {
        if (events.CRASH) onEvent.call(consumer, events.CRASH, () => { this.consumerHealthy = false; });
        if (events.DISCONNECT) onEvent.call(consumer, events.DISCONNECT, () => { this.consumerHealthy = false; });
        if (events.STOP) onEvent.call(consumer, events.STOP, () => { this.consumerHealthy = false; });
        if (events.GROUP_JOIN) onEvent.call(consumer, events.GROUP_JOIN, () => {
          if (!this.stopping && this.consumer === consumer) this.consumerHealthy = true;
        });
      }
      await consumer.run({ autoCommit: false, eachBatchAutoResolve: false, partitionsConsumedConcurrently: browser ? 1 : 2,
        eachBatch: async ({ batch, resolveOffset, heartbeat, isRunning, isStale }) => {
          for (const message of batch.messages) {
            if (this.stopping || !isRunning() || isStale()) break;
            await heartbeat();
            const traceHeader = message.headers?.['x-trace-id'];
            const traceId = Array.isArray(traceHeader) ? traceHeader[0] : traceHeader;
            const result = await this.handle(message.value?.toString('utf8') ?? '', {
              topic: batch.topic, partition: batch.partition, offset: message.offset, heartbeat, decoupled: true,
              ...(typeof traceId === 'string' || Buffer.isBuffer(traceId) ? { traceId: traceId.toString() } : {}),
            });
            if (result !== 'ACK') throw new Error('BACKGROUND_MESSAGE_NOT_ACKNOWLEDGED');
            resolveOffset(message.offset);
            await consumer.commitOffsets([{ topic: batch.topic, partition: batch.partition,
              offset: (BigInt(message.offset) + 1n).toString() }]);
            await heartbeat();
          }
        },
      });
      this.consumerHealthy = true;
    } catch {
      this.consumerHealthy = false;
      this.consumer = undefined;
      await consumer.disconnect().catch(() => undefined);
      throw new Error('AI_WORKER_CONSUMER_START_FAILED');
    }
  }

  isReady(): boolean {
    return !this.stopping && (!canConsumeAiJobs(this.role) || (Boolean(this.consumer) && this.consumerHealthy));
  }

  getActiveResearchCount(): number {
    return this.activeResearchHandles.size;
  }

  async waitForActiveResearch(): Promise<void> {
    if (this.activeResearchHandles.size === 0) return;
    await Promise.allSettled([...this.activeResearchHandles.values()].map((entry) => entry.promise));
  }

  async onModuleDestroy(): Promise<void> {
    this.stopping = true;
    this.consumerHealthy = false;
    const consumer = this.consumer;
    this.consumer = undefined;
    if (consumer) {
      await consumer.stop().catch(() => undefined);
      await consumer.disconnect().catch(() => undefined);
    }
    for (const entry of this.activeCompanionHandles.values()) entry.controller.abort(new Error('WORKER_SHUTDOWN'));
    await Promise.allSettled([...this.activeCompanionHandles.values()].map(entry => entry.promise));
    for (const entry of this.activeResearchHandles.values()) {
      entry.controller.abort(new Error('WORKER_SHUTDOWN'));
    }
    for (const entry of this.activeChildHandles.values()) entry.controller.abort();
    await Promise.allSettled([...this.activeChildHandles.values()].map(entry => entry.promise));
    await this.waitForActiveResearch();
  }

  async handle(encoded: string, source: WorkerSource): Promise<'ACK'> {
    if (!this.validSource(source)) throw new Error('INVALID_BACKGROUND_SOURCE');
    const browser = browserLiveSession();
    let envelope: AiBackgroundJobEnvelope;
    try { envelope = parseAiBackgroundJobEnvelope(encoded); }
    catch (error) {
      if (browser) return 'ACK';
      const reason = error instanceof Error && error.message === 'AI_BACKGROUND_ENVELOPE_TOO_LARGE'
        ? 'AI_BACKGROUND_ENVELOPE_TOO_LARGE' : 'INVALID_BACKGROUND_ENVELOPE';
      return this.quarantine(encoded, source, reason);
    }
    const job = envelope.data;
    const row = await this.prisma.aiAgentJobOutbox.findUnique({ where: { id: job.jobId } });
    if (browser && (!row || row.createdAt.getTime() < browser.startsAt
      || !browser.allows(browser.definition.actorId))) return 'ACK';
    if (envelope.event_type !== source.topic) return this.quarantine(encoded, source, 'BACKGROUND_TOPIC_MISMATCH', envelope.trace_id);
    if (!row) return this.quarantine(encoded, source, 'BACKGROUND_JOB_MISSING', envelope.trace_id);
    if (!backgroundJobRefsMatch(row, job)) return this.quarantine(encoded, source, 'BACKGROUND_JOB_MISMATCH', envelope.trace_id);
    if (job.deliveryRevision > row.deliveryRevision) return this.quarantine(encoded, source, 'FUTURE_DELIVERY_REVISION', envelope.trace_id);
    if (job.deliveryRevision < row.deliveryRevision || row.deliveryState === 'COMPLETE' || row.deliveryState === 'DEAD_LETTER') return 'ACK';
    if (envelope.event_type === 'ai.background.jobs.v2.dlq') {
      if (row.deliveryState === 'DEAD_LETTER') return 'ACK';
      return this.quarantine(encoded, source, 'BACKGROUND_DLQ_STATE_MISMATCH', envelope.trace_id);
    }
    if (!['PENDING', 'DELIVERED', 'RETRY_WAIT', 'CLAIMED'].includes(row.deliveryState ?? '')) {
      return this.quarantine(encoded, source, 'BACKGROUND_STATE_INVALID', envelope.trace_id);
    }
    const devSession = developmentSession();
    if (job.schemaVersion === 4) {
      if (browser) return 'ACK';
      if (devSession) {
        const target = await this.prisma.aiChildTask.findUnique({ where: { id: job.targetId }, select: { ownerId: true, createdAt: true } });
        if (!target || target.createdAt.getTime() < devSession.startsAt || !devSession.allows(target.ownerId, undefined, 'COMPANION')) return 'ACK';
      }
      if (!this.childTasks) throw new Error('CHILD_RUNNER_UNAVAILABLE');
      if (row.deliveryState === 'RETRY_WAIT' && row.nextAttemptAt > new Date()) return 'ACK';
      const startDetached = source.decoupled ? (execute: (signal: AbortSignal) => Promise<void>) => {
        const controller = new AbortController();
        const promise = execute(controller.signal).catch(() => {
          // The claimed outbox remains due for lookup-only recovery after a lost process or transport.
          console.warn(JSON.stringify({ event: 'ai.child_execution.recovery_required', jobId: job.jobId }));
        }).finally(() => { this.activeChildHandles.delete(job.jobId); });
        this.activeChildHandles.set(job.jobId, { controller, promise });
      } : undefined;
      await this.childTasks.handle(job, this.permits, source.heartbeat, startDetached);
      return 'ACK';
    }
    if (job.schemaVersion === 3) {
      if (browser || devSession) {
        const rTask = await this.prisma.researchTask.findUnique({ where: { id: job.targetId }, select: { ownerId: true, acceptedAt: true } });
        if (!rTask) return 'ACK';
        if (browser && (rTask.acceptedAt.getTime() < browser.startsAt || !browser.allows(rTask.ownerId, undefined, 'COMPANION'))) return 'ACK';
        if (devSession && (rTask.acceptedAt.getTime() < devSession.startsAt || !devSession.allows(rTask.ownerId, undefined, 'COMPANION'))) return 'ACK';
      }
      return this.executeResearchJob(job, row, source.heartbeat, Boolean(source.decoupled),
        safeTraceId(envelope.trace_id) ?? safeTraceId(source.traceId));
    }
    if (browser || devSession) {
      const lane = job.kind === 'RUN_OPERATOR' ? 'OPERATOR' : 'COMPANION';
      const target = job.kind === 'RUN_OPERATOR'
        ? await this.prisma.learningOperatorTask.findUnique({ where: { id: job.targetId }, select: { ownerId: true, acceptedAt: true } })
        : await this.prisma.learningCompanionTurn.findUnique({ where: { id: job.targetId }, select: { ownerId: true, acceptedAt: true } });
      if (!target) return 'ACK';
      if (browser && (target.acceptedAt.getTime() < browser.startsAt || !browser.allows(target.ownerId, undefined, lane))) return 'ACK';
      if (devSession && (target.acceptedAt.getTime() < devSession.startsAt
        || !devSession.allows(target.ownerId, undefined, lane))) return 'ACK';
    }
    return this.executeCurrentJob(job, row, source.heartbeat, false, undefined, Boolean(source.decoupled));
  }

  private async executeResearchJob(
    job: AiBackgroundJobV3,
    row: { deliveryRevision: number; deliveryState: string | null; nextAttemptAt: Date; executionAttempts?: number },
    heartbeat?: WorkerSource['heartbeat'],
    decoupled = false,
    traceId?: string,
  ): Promise<'ACK'> {
    if (row.deliveryState === 'RETRY_WAIT' && row.nextAttemptAt > new Date()) return 'ACK';
    if (job.kind === 'JOIN_RESEARCH') {
      if (!this.researchHandoff) {
        throw new Error('RESEARCH_HANDOFF_UNAVAILABLE');
      }
      const disposition = await this.researchHandoff.joinResearch(job);
      if (disposition === 'JOINED' || disposition === 'REJECTED') {
        if (!await this.completeResearchJoin(job, disposition)) {
          throw new Error('RESEARCH_JOIN_FINALIZE_FAILED');
        }
        return 'ACK';
      }
      if (disposition === 'HOLD_GENERATION') {
        await this.prisma.aiAgentJobOutbox.updateMany({
          where: {
            id: job.jobId,
            schemaVersion: 3,
            status: 'V3',
            deliveryRevision: job.deliveryRevision,
            deliveryState: { in: ['PENDING', 'DELIVERED', 'RETRY_WAIT', 'CLAIMED'] },
          },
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
        return 'ACK';
      }
      await this.deferResearchUnclaimed(job, 'HANDOFF_TRANSIENT_CONFLICT');
      return 'ACK';
    }

    if (!this.researchTasks || !this.researchRunner) {
      throw new Error('RESEARCH_RUNNER_UNAVAILABLE');
    }
    if (row.deliveryState === 'CLAIMED' && await this.hasLiveResearchBinding(job)) {
      return 'ACK';
    }

    const claim = await this.researchTasks.claim(job.targetId, job);
    if (claim.kind === 'BUSY_LEASE') {
      if (await this.hasLiveResearchBinding(job)) return 'ACK';
      await this.deferResearchUnclaimed(job, 'CLAIM_NOT_AVAILABLE');
      return 'ACK';
    }
    if (claim.kind === 'STALE_TERMINAL') {
      await this.prisma.aiAgentJobOutbox.updateMany({
        where: {
          id: job.jobId,
          schemaVersion: 3,
          status: 'V3',
          deliveryRevision: job.deliveryRevision,
          deliveryState: { in: ['PENDING', 'DELIVERED', 'RETRY_WAIT', 'CLAIMED'] },
        },
        data: {
          deliveryState: 'COMPLETE',
          claimToken: null,
          lockedUntil: null,
          boundLeaseToken: null,
          boundWriterGeneration: null,
          lastErrorCode: claim.reason,
        },
      });
      return 'ACK';
    }
    if (claim.kind === 'RECOVERY_REQUIRED') {
      const nextAttemptAt = claim.reason === 'AUTHORITY_PAUSED'
        ? new Date(Date.now() + EXECUTION_RETRY_MS)
        : new Date(job.expiresAt);
      await this.prisma.aiAgentJobOutbox.updateMany({
        where: {
          id: job.jobId,
          schemaVersion: 3,
          status: 'V3',
          deliveryRevision: job.deliveryRevision,
          deliveryState: { in: ['PENDING', 'DELIVERED', 'RETRY_WAIT', 'CLAIMED'] },
        },
        data: {
          deliveryState: 'RETRY_WAIT',
          nextAttemptAt,
          claimToken: null,
          lockedUntil: null,
          boundLeaseToken: null,
          boundWriterGeneration: null,
          lastErrorCode: claim.reason,
        },
      });
      return 'ACK';
    }

    const lease = claim.lease;
    const authorityRow = await this.prisma.aiRuntimeAuthority?.findUnique?.({
      where: { id: 'ai' },
      select: { capacityPolicy: true, capacityRevision: true },
    }).catch(() => null);
    const capacityPolicy = loadAuthorityCapacityPolicy(authorityRow);
    const effectivePolicy = lease.capacityRevision !== undefined
      ? { ...capacityPolicy, revision: lease.capacityRevision }
      : capacityPolicy;
    const permit: BackgroundWorkerPermit = {
      ownerId: lease.ownerId,
      targetId: job.targetId,
      leaseToken: lease.leaseToken,
      writerGeneration: lease.writerGeneration,
      ...(lease.capacityRevision !== undefined ? { capacityRevision: lease.capacityRevision } : {}),
    };
    const leaseMs = lease.capacityRevision !== undefined ? effectivePolicy.leaseMs : this.researchTasks.leaseMs;
    const usePolicyPermit = lease.capacityRevision !== undefined
      && typeof this.permits.reserveWithPolicy === 'function'
      && typeof this.permits.renewWithPolicy === 'function'
      && typeof this.permits.releaseWithPolicy === 'function';

    // Bounded local execution handle guard (never unbounded fire-and-forget)
    if (this.activeResearchHandles.size >= effectivePolicy.researchSlots || this.activeResearchHandles.has(lease.taskId)) {
      if (!await this.deferResearchClaim(lease, job, 'WORKER_CAPACITY_BUSY')) {
        throw new Error('RESEARCH_CLAIM_DEFER_FAILED');
      }
      return 'ACK';
    }

    const maxSlots = Math.min(
      browserLiveSession() ? 1 : 2,
      this.tasks?.policy?.maxSlots ?? 2,
      this.companion?.config?.maxSlots ?? 2,
    );
    let reserved = false;
    const releasePermit = async () => {
      if (usePolicyPermit) {
        await this.permits.releaseWithPolicy(permit, effectivePolicy, 'RESEARCH').catch(() => undefined);
      } else {
        await this.permits.release(permit, 'RESEARCH').catch(() => undefined);
      }
    };
    try {
      if (usePolicyPermit) {
        const res = await this.permits.reserveWithPolicy(permit, effectivePolicy, 'RESEARCH', leaseMs);
        reserved = res.acquired;
        if (res.permitValidUntil) lease.permitValidUntil = res.permitValidUntil.getTime();
      } else {
        reserved = await this.permits.reserve(permit, maxSlots, leaseMs, 'RESEARCH');
        if (reserved) lease.permitValidUntil = Date.now() + leaseMs;
      }
    } catch {
      await releasePermit();
      if (!await this.deferResearchClaim(lease, job, 'WORKER_PERMIT_UNAVAILABLE')) {
        throw new Error('RESEARCH_CLAIM_DEFER_FAILED');
      }
      return 'ACK';
    }
    if (!reserved) {
      if (!await this.deferResearchClaim(lease, job, 'WORKER_CAPACITY_BUSY')) {
        throw new Error('RESEARCH_CLAIM_DEFER_FAILED');
      }
      return 'ACK';
    }

    const controller = new AbortController();
    const runTracked = async (): Promise<void> => {
      const finishRenewal = this.renewResearchLease(
        lease,
        permit,
        leaseMs,
        decoupled ? undefined : heartbeat,
        controller,
        usePolicyPermit ? effectivePolicy : undefined,
      );
      const deadlineMs = Math.max(0, lease.deadlineAt.getTime() - Date.now());
      const deadlineTimer = setTimeout(() => {
        controller.abort(new Error('RESEARCH_DEADLINE_EXPIRED'));
      }, deadlineMs);
      deadlineTimer.unref();

      let disposition: ResearchRunDisposition | undefined;
      let threw = false;
      let parked = false;
      try {
        disposition = await this.researchRunner!.runClaimed(lease, controller.signal);
      } catch (error: unknown) {
        threw = true;
        console.warn('[BackgroundJobWorkerService] Research run failed; recovery initiated', {
          code: 'RESEARCH_TRACKED_RUN_FAILED',
          jobId: job.jobId,
          taskId: lease.taskId,
          ...(traceId ? { traceId } : {}),
          ...safeErrorDetails(error),
        });
      } finally {
        clearTimeout(deadlineTimer);
        await finishRenewal();
      }

      if (!threw && typeof disposition === 'object' && disposition.kind === 'WAIT_CAPACITY') {
        parked = await this.parkResearchClaim(job, lease, disposition).catch(() => false);
        if (!parked) {
          await this.researchTasks!.releaseLease(lease).catch(() => undefined);
        }
        await releasePermit();
        if (parked) return;
        await this.recoverResearchAfterRun(job, lease);
        return;
      }

      try {
        await this.researchTasks!.releaseLease(lease).catch(() => undefined);
      } finally {
        await releasePermit();
      }

      if (!threw && disposition === 'COMPLETED') {
        const completed = await this.completeResearchClaim(job, lease);
        if (completed) return;
      }
      await this.recoverResearchAfterRun(job, lease);
    };

    const handlePromise = runTracked()
      .catch((error: unknown) => {
        console.warn('[BackgroundJobWorkerService] Research run recovery failed', {
          code: 'RESEARCH_TRACKED_RUN_FAILED',
          jobId: job.jobId,
          taskId: lease.taskId,
          ...(traceId ? { traceId } : {}),
          ...safeErrorDetails(error),
        });
      })
      .finally(() => {
        const existing = this.activeResearchHandles.get(lease.taskId);
        if (existing?.controller === controller) {
          this.activeResearchHandles.delete(lease.taskId);
        }
      });
    this.activeResearchHandles.set(lease.taskId, { controller, promise: handlePromise });

    // Decoupled Kafka mode (§10.2 / WP4): ACK immediately after durable claim + permit + handle registration.
    if (decoupled) {
      return 'ACK';
    }
    await handlePromise;
    return 'ACK';
  }

  private renewResearchLease(
    lease: ResearchLease,
    permit: BackgroundWorkerPermit,
    leaseMs: number,
    heartbeat: WorkerSource['heartbeat'],
    controller: AbortController,
    policy?: typeof DEFAULT_CAPACITY_POLICY,
  ): () => Promise<void> {
    let renewal: Promise<void> | undefined;
    const timer = setInterval(() => {
      if (renewal || controller.signal.aborted) return;
      renewal = (async () => {
        let permitValidUntil = Date.now() + leaseMs;
        if (policy && typeof this.permits.renewWithPolicy === 'function') {
          const res = await this.permits.renewWithPolicy(permit, policy, 'RESEARCH', leaseMs);
          if (!res.renewed || !res.permitValidUntil) throw new Error('RESEARCH_LEASE_RENEWAL_FAILED');
          permitValidUntil = res.permitValidUntil.getTime();
        } else {
          if (!await this.permits.renew(permit, leaseMs, 'RESEARCH')) {
            throw new Error('RESEARCH_LEASE_RENEWAL_FAILED');
          }
        }
        lease.permitValidUntil = permitValidUntil;
        if (!await this.researchTasks?.renewLease(lease, permitValidUntil)) {
          throw new Error('RESEARCH_LEASE_RENEWAL_FAILED');
        }
        await heartbeat?.();
      })()
        .catch(() => controller.abort(new Error('RESEARCH_LEASE_RENEWAL_FAILED')))
        .finally(() => { renewal = undefined; });
    }, Math.max(1, Math.min(5_000, Math.floor(leaseMs / 3))));
    timer.unref();
    return async () => {
      clearInterval(timer);
      await renewal;
    };
  }

  private async hasLiveResearchBinding(job: AiBackgroundJobV3): Promise<boolean> {
    const row = await this.prisma.aiAgentJobOutbox.findUnique({ where: { id: job.jobId } });
    if (
      !row ||
      row.schemaVersion !== 3 ||
      row.deliveryState !== 'CLAIMED' ||
      row.boundLeaseToken === null ||
      row.boundWriterGeneration !== job.writerGeneration ||
      !backgroundJobRefsMatch(row, job)
    ) {
      return false;
    }
    const [authority, task] = await Promise.all([
      this.prisma.aiRuntimeAuthority.findUnique({ where: { id: 'ai' }, select: { generation: true, state: true } }),
      this.prisma.researchTask.findUnique({
        where: { id: job.targetId },
        select: {
          status: true,
          backgroundRevision: true,
          writerGeneration: true,
          workflowEpoch: true,
          leaseToken: true,
          leaseUntil: true,
          deadlineAt: true,
        },
      }),
    ]);
    const now = new Date();
    return Boolean(
      authority?.state === 'ACTIVE' &&
      authority.generation === job.writerGeneration &&
      task &&
      task.writerGeneration === job.writerGeneration &&
      task.backgroundRevision === job.targetRevision &&
      task.workflowEpoch === job.workflowEpoch &&
      task.leaseToken === row.boundLeaseToken &&
      task.leaseUntil &&
      task.leaseUntil > now &&
      task.deadlineAt > now &&
      Date.parse(job.expiresAt) > now.getTime() &&
      RESEARCH_ACTIVE_STATUSES.includes(task.status as (typeof RESEARCH_ACTIVE_STATUSES)[number]),
    );
  }

  private async deferResearchClaim(lease: ResearchLease, job: AiBackgroundJobV3, reason: string): Promise<boolean> {
    return this.prisma.$transaction(async (tx) => {
      await lockRuntimeAuthorityForUpdate(tx);
      await lockResearchTaskForUpdate(tx, lease.taskId);
      const row = await lockBackgroundJob(tx, job);
      if (!row) return false;
      if (row.deliveryState === 'COMPLETE' || row.deliveryState === 'DEAD_LETTER') return true;
      if (row.deliveryState !== 'CLAIMED' || row.boundLeaseToken !== lease.leaseToken
        || row.boundWriterGeneration !== lease.writerGeneration) return false;
      const released = await tx.researchTask.updateMany({
        where: {
          id: lease.taskId,
          ownerId: lease.ownerId,
          writerGeneration: lease.writerGeneration,
          backgroundRevision: job.targetRevision,
          leaseToken: lease.leaseToken,
          workflowEpoch: lease.workflowEpoch,
          status: { in: [...RESEARCH_ACTIVE_STATUSES] },
        },
        data: { leaseUntil: null, workerSlot: null },
      });
      if (released.count !== 1) return false;
      const deferred = await tx.aiAgentJobOutbox.updateMany({
        where: {
          id: row.id,
          schemaVersion: 3,
          status: 'V3',
          deliveryRevision: job.deliveryRevision,
          deliveryState: 'CLAIMED',
          boundLeaseToken: lease.leaseToken,
          boundWriterGeneration: lease.writerGeneration,
        },
        data: {
          deliveryState: 'RETRY_WAIT',
          nextAttemptAt: new Date(Date.now() + 5_000),
          claimToken: null,
          lockedUntil: null,
          boundLeaseToken: null,
          boundWriterGeneration: null,
          lastErrorCode: reason,
        },
      });
      if (deferred.count !== 1) throw new Error('RESEARCH_CLAIM_DEFER_CAS_MISSED');
      return true;
    });
  }

  private async completeResearchJoin(job: AiBackgroundJobV3, disposition: 'JOINED' | 'REJECTED'): Promise<boolean> {
    return this.prisma.$transaction(async (tx) => {
      await lockRuntimeAuthorityForUpdate(tx);
      await lockResearchTaskForUpdate(tx, job.targetId);
      const row = await lockBackgroundJob(tx, job);
      if (!row) return false;
      if (row.deliveryState === 'COMPLETE' || row.deliveryState === 'DEAD_LETTER') return true;
      if (!['PENDING', 'DELIVERED', 'RETRY_WAIT', 'CLAIMED'].includes(row.deliveryState ?? '')
        || row.boundLeaseToken !== null || row.boundWriterGeneration !== null) return false;

      const [authority, task] = await Promise.all([
        tx.aiRuntimeAuthority?.findUnique?.({
          where: { id: 'ai' },
          select: { generation: true, state: true },
        }),
        tx.researchTask.findUnique({
          where: { id: job.targetId },
          select: { revision: true, status: true, writerGeneration: true, workflowEpoch: true,
            handoffStatus: true, handoff: true, resultHash: true },
        }),
      ]);
      const isTerminalSuccess = task?.status === 'COMPLETED' || task?.status === 'PARTIAL';
      // Local-only delivery rebind (§10.3): terminal tasks preserve their immutable execution
      // writerGeneration while a current-generation JOIN_RESEARCH job delivers them.
      const generationMismatch = !task
        ? true
        : isTerminalSuccess && authority
          ? authority.generation !== job.writerGeneration
          : task.writerGeneration !== job.writerGeneration;
      const superseded = !task || generationMismatch
        || task.workflowEpoch !== job.workflowEpoch || task.revision !== job.targetRevision;
      if (!superseded) {
        if (task.handoffStatus !== disposition) return false;
        if (disposition === 'JOINED') {
          if (task.status !== 'COMPLETED' && task.status !== 'PARTIAL') return false;
          const handoff = task.handoff && typeof task.handoff === 'object' && !Array.isArray(task.handoff)
            ? task.handoff as Record<string, unknown>
            : undefined;
          if (handoff?.childTaskId !== job.targetId || handoff.sourceRevision !== job.targetRevision
            || handoff.workflowEpoch !== job.workflowEpoch || typeof handoff.resultHash !== 'string'
            || handoff.resultHash !== task.resultHash) return false;
        }
      } else if (!task && disposition !== 'REJECTED') {
        return false;
      }

      const finalized = await tx.aiAgentJobOutbox.updateMany({
        where: {
          id: row.id,
          schemaVersion: 3,
          status: 'V3',
          deliveryRevision: job.deliveryRevision,
          deliveryState: row.deliveryState,
          boundLeaseToken: row.boundLeaseToken,
          boundWriterGeneration: row.boundWriterGeneration,
        },
        data: {
          deliveryState: 'COMPLETE',
          claimToken: null,
          lockedUntil: null,
          boundLeaseToken: null,
          boundWriterGeneration: null,
          lastErrorCode: !task ? 'TARGET_MISSING' : superseded ? 'TARGET_SUPERSEDED'
            : disposition === 'REJECTED' ? 'HANDOFF_REJECTED' : null,
        },
      });
      return finalized.count === 1;
    });
  }

  private async deferResearchUnclaimed(job: AiBackgroundJobV3, reason: string): Promise<void> {
    const now = new Date();
    await this.prisma.$transaction(async (tx) => {
      await lockRuntimeAuthorityForUpdate(tx);
      await lockResearchTaskForUpdate(tx, job.targetId);
      const row = await lockBackgroundJob(tx, job);
      if (!row || row.deliveryState === 'COMPLETE' || row.deliveryState === 'DEAD_LETTER') return;
      const attempts = (row.executionAttempts ?? 0) + 1;
      const exhausted = attempts >= 3;
      if (exhausted) {
        if (job.kind === 'JOIN_RESEARCH') {
          await tx.researchTask.updateMany({
            where: {
              id: job.targetId,
              handoffStatus: 'PENDING',
              workflowEpoch: job.workflowEpoch,
            },
            data: { handoffStatus: 'REJECTED', handoffRevision: { increment: 1 } },
          });
        } else {
          await tx.researchTask.updateMany({
            where: {
              id: job.targetId,
              workflowEpoch: job.workflowEpoch,
              backgroundRevision: job.targetRevision,
              status: { in: [...RESEARCH_ACTIVE_STATUSES] },
              OR: [{ leaseUntil: null }, { leaseUntil: { lte: now } }],
            },
            data: {
              status: 'PARTIAL',
              phase: 'TERMINAL',
              reason: 'WORKER_ATTEMPTS_EXHAUSTED',
              revision: { increment: 1 },
              workflowEpoch: { increment: 1 },
              leaseUntil: null,
              workerSlot: null,
              handoffStatus: 'REJECTED',
            },
          });
        }
      }
      await tx.aiAgentJobOutbox.update({
        where: { id: row.id },
        data: {
          deliveryState: exhausted ? 'DEAD_LETTER' : 'RETRY_WAIT',
          ...(!exhausted ? { deliveryRevision: { increment: 1 } } : {}),
          executionAttempts: attempts,
          nextAttemptAt: exhausted ? now : new Date(now.getTime() + EXECUTION_RETRY_MS),
          claimToken: null,
          lockedUntil: null,
          boundLeaseToken: null,
          boundWriterGeneration: null,
          lastErrorCode: exhausted ? 'EXECUTION_ATTEMPTS_EXHAUSTED' : reason,
        },
      });
    });
  }

  private async completeResearchClaim(job: AiBackgroundJobV3, lease: ResearchLease): Promise<boolean> {
    return this.prisma.$transaction(async (tx) => {
      await lockRuntimeAuthorityForUpdate(tx);
      await lockResearchTaskForUpdate(tx, job.targetId);
      const row = await lockBackgroundJob(tx, job);
      if (
        !row ||
        row.deliveryState !== 'CLAIMED' ||
        row.boundLeaseToken !== lease.leaseToken ||
        row.boundWriterGeneration !== lease.writerGeneration
      ) {
        return false;
      }
      const [authority, task] = await Promise.all([
        tx.aiRuntimeAuthority.findUnique({ where: { id: 'ai' }, select: { generation: true, state: true } }),
        tx.researchTask.findUnique({
          where: { id: job.targetId },
          select: {
            status: true,
            writerGeneration: true,
            backgroundRevision: true,
            workflowEpoch: true,
            leaseToken: true,
            leaseUntil: true,
            ownerId: true,
            reason: true,
          },
        }),
      ]);
      if (
        authority?.state !== 'ACTIVE' ||
        authority.generation !== job.writerGeneration ||
        !task ||
        task.ownerId !== lease.ownerId ||
        task.writerGeneration !== job.writerGeneration ||
        task.backgroundRevision !== job.targetRevision ||
        task.workflowEpoch !== job.workflowEpoch ||
        task.leaseToken !== lease.leaseToken ||
        task.leaseUntil !== null ||
        !['COMPLETED', 'PARTIAL'].includes(task.status)
      ) {
        return false;
      }
      await tx.aiAgentJobOutbox.update({
        where: { id: row.id },
        data: {
          deliveryState: 'COMPLETE',
          claimToken: null,
          lockedUntil: null,
          boundLeaseToken: null,
          boundWriterGeneration: null,
          lastErrorCode: null,
        },
      });
      return true;
    });
  }

  private async parkResearchClaim(
    job: AiBackgroundJobV3,
    lease: ResearchLease,
    wait: Extract<ResearchRunDisposition, { kind: 'WAIT_CAPACITY' }>,
  ): Promise<boolean> {
    return this.prisma.$transaction(async (tx) =>
      parkResearchRunForCapacity(tx, {
        job,
        lease,
        retryAt: wait.retryAt,
        reason: `WAIT_CAPACITY:${wait.dimension}`,
        usageJournal: wait.usageJournal,
      }),
    );
  }

  private async recoverResearchAfterRun(job: AiBackgroundJobV3, lease: ResearchLease): Promise<void> {
    const now = new Date();
    await this.prisma.$transaction(async (tx) => {
      await lockRuntimeAuthorityForUpdate(tx);
      await reconcileResearchRunOutbox(tx, {
        job,
        now,
        mode: 'AFTER_RUN',
        expectedLeaseToken: lease.leaseToken,
      });
    });
  }

  /** Internal staged runner entry with the same claim and execution path as the standard consumer. */
  async executeExactQualificationJob(job: AiBackgroundJob, parentSignal?: AbortSignal, heartbeat?: WorkerSource['heartbeat']): Promise<'ACK'> {
    const runtime = this.qualificationRuntime;
    if (!runtime || runtime.mode !== 'LIVE') throw new Error('AI_QUALIFICATION_LIVE_REQUIRED');
    const manifest = runtime.manifest;
    parentSignal?.throwIfAborted();
    if (this.qualificationRunStopped) throw new Error('QUALIFICATION_RUN_STOPPED');
    if (job.kind !== 'RUN_OPERATOR' && job.kind !== 'RUN_COMPANION'
      || manifest.scope === 'OPERATOR_ONLY' && job.kind !== 'RUN_OPERATOR') {
      throw new Error('QUALIFICATION_JOB_SCOPE_DENIED');
    }
    const row = await this.prisma.aiAgentJobOutbox.findUnique({ where: { id: job.jobId } });
    if (!row || !backgroundJobRefsMatch(row, job) || row.deliveryRevision !== job.deliveryRevision
      || !['PENDING', 'DELIVERED'].includes(row.deliveryState ?? '') || row.executionAttempts !== 0 || row.retryCount !== 0) {
      throw new Error('QUALIFICATION_JOB_NOT_FRESH');
    }
    if (!this.qualificationRunStarted) await this.assertFreshQualificationRun(manifest);
    parentSignal?.throwIfAborted();
    const authority = await this.prisma.aiRuntimeAuthority.findUnique({ where: { id: 'ai' }, select: { generation: true, state: true } });
    if (job.kind === 'RUN_OPERATOR') {
      const task = await this.prisma.learningOperatorTask.findUnique({ where: { id: job.targetId }, select: {
        id: true, ownerId: true, requestId: true, kind: true, currentOperationId: true, status: true,
        backgroundRevision: true, writerGeneration: true, decisionCount: true, toolCount: true, leaseToken: true, checkpoint: true,
      } });
      const attempts = task ? await this.prisma.learningOperatorUsageAttempt.count({ where: { taskId: job.targetId } }) : -1;
      const checkpoint = task?.checkpoint && typeof task.checkpoint === 'object' && !Array.isArray(task.checkpoint)
        ? task.checkpoint as Record<string, unknown> : undefined;
      const previous = manifest.operatorDialogue ? this.qualificationOperatorProgress : undefined;
      const prepared = this.qualificationPreparedOperation;
      const invalidatedOperation = manifest.operatorDialogue?.changedGoal && previous?.status === 'WAITING_CONFIRMATION' && previous.operationId
        ? await this.prisma.learningOperatorOperation.findUnique({ where: { id: previous.operationId } }) : undefined;
      const operation = manifest.ownerApply && task?.currentOperationId
        ? await this.prisma.learningOperatorOperation.findUnique({ where: { id: task.currentOperationId } }) : undefined;
      const expectedProvider = this.qualificationRequestProvider(manifest);
      const applying = Boolean(manifest.ownerApply && !this.qualificationApplyStarted && prepared && operation && previous && task
        && previous.status === 'WAITING_CONFIRMATION' && previous.taskId === task.id
        && task.status === 'APPLY_QUEUED' && task.currentOperationId === prepared.id
        && operation.status === 'CONFIRMED' && operation.taskId === task.id
        && operation.id === prepared.id && operation.commandId === prepared.commandId
        && operation.proposalRevision === prepared.proposalRevision && operation.recipeHash === prepared.recipeHash && operation.effectiveHash === prepared.effectiveHash
        && task.decisionCount === previous.decisions && task.backgroundRevision === previous.revision + 1
        && task.leaseToken > previous.leaseToken && attempts === task.decisionCount
        && checkpoint?.pendingOwnerPrepare === undefined && typeof checkpoint?.pendingAiRequestId !== 'string'
        && await this.qualificationRequestsSettled(Array.from({ length: task.decisionCount }, (_, index) => deriveOperatorCapabilityRequestId(task.id, index + 1)),
          expectedProvider, this.prisma, manifest.pinnedRoute));
      const continued = previous && task && previous.taskId === task.id && previous.status === 'WAITING_INPUT'
        && row.causationId === manifest.operatorDialogue?.replies[previous.replyIndex]?.requestId
        && task.decisionCount === previous.decisions && task.backgroundRevision === previous.revision + 1
        && task.leaseToken > previous.leaseToken && task.decisionCount < manifest.limits.maxOperatorCalls
        && task.toolCount < manifest.limits.maxOperatorTools && attempts === task.decisionCount
        && await this.qualificationRequestsSettled(Array.from({ length: task.decisionCount }, (_, index) => deriveOperatorCapabilityRequestId(task.id, index + 1)),
          expectedProvider, this.prisma, manifest.pinnedRoute);
      const changedGoalContinued = previous && task && previous.taskId === task.id && previous.status === 'WAITING_CONFIRMATION'
        && Boolean(previous.operationId && invalidatedOperation?.id === previous.operationId && invalidatedOperation.taskId === task.id
          && invalidatedOperation.status === 'REJECTED')
        && row.causationId === manifest.operatorDialogue?.changedGoal?.requestId && task.currentOperationId === null
        && task.decisionCount === previous.decisions && task.backgroundRevision === previous.revision + 1
        && task.leaseToken > previous.leaseToken && task.decisionCount < manifest.limits.maxOperatorCalls
        && task.toolCount < manifest.limits.maxOperatorTools && attempts === task.decisionCount
        && await this.qualificationRequestsSettled(Array.from({ length: task.decisionCount }, (_, index) => deriveOperatorCapabilityRequestId(task.id, index + 1)),
          expectedProvider, this.prisma, manifest.pinnedRoute);
      if (!task || manifest.resources?.taskId && manifest.resources.taskId !== task.id
        || task.ownerId !== manifest.actorId || task.requestId !== manifest.requestIds.operator
        || task.kind !== 'GOAL_TO_SKILLS' || !applying && (task.currentOperationId !== null
        || task.status !== 'QUEUED' || (previous ? !continued && !changedGoalContinued : task.decisionCount !== 0 || task.leaseToken !== 0 || attempts !== 0))
        || typeof checkpoint?.pendingAiRequestId === 'string'
        || task.backgroundRevision !== job.targetRevision || task.writerGeneration !== job.writerGeneration
        || authority?.state !== 'ACTIVE' || authority.generation !== job.writerGeneration) {
        throw new Error('QUALIFICATION_JOB_SCOPE_DENIED');
      }
      if (applying) this.qualificationApplyStarted = true;
      else await this.assertNoPriorProviderRequest(deriveOperatorCapabilityRequestId(task.id, task.decisionCount + 1));
    } else {
      const turn = await this.prisma.learningCompanionTurn.findUnique({ where: { id: job.targetId }, include: { conversation: true } });
      const turnIndex = manifest.requestIds.companion.indexOf(turn?.requestId ?? '');
      const turnIdBound = manifest.resources?.turnIds?.[turnIndex];
      const input = turn?.input && typeof turn.input === 'object' && !Array.isArray(turn.input)
        ? turn.input as Record<string, unknown> : undefined;
      const admitted = manifest.admissions?.companion?.[turnIndex];
      const inputBound = admitted && input && typeof input.text === 'string' && input.text === maskOperatorGoal(admitted.text)
        && qualificationContextMatches(input.contextRefs, admitted.contextRefs)
        && qualificationContextMatches(input.contextSnapshot, admitted.contextSnapshot)
        && qualificationContextMatches(input.backupConsent, admitted.backupConsent)
        && input.imageRefs === undefined && input.mode !== 'PRACTICE'
        && Object.keys(input).every(key => ['text', 'traceId', 'contextRefs', 'contextSnapshot', 'backupConsent'].includes(key));
      if (!turn || !manifest.requestIds.companion.includes(turn.requestId)
        || turnIdBound && turnIdBound !== turn.id
        || turn.ownerId !== manifest.actorId || turn.status !== 'QUEUED' || turn.dispatchState !== 'NOT_SENT'
        || turn.leaseToken !== 0 || turn.usageJournal !== null
        || turn.sequence !== turnIndex + 1 || !inputBound
        || turn.backgroundRevision !== job.targetRevision || turn.writerGeneration !== job.writerGeneration
        || turn.conversation.ownerId !== manifest.actorId || turn.conversation.requestId !== manifest.requestIds.conversationCreate
        || manifest.resources?.conversationId && manifest.resources.conversationId !== turn.conversationId
        || authority?.state !== 'ACTIVE' || authority.generation !== job.writerGeneration) {
        throw new Error('QUALIFICATION_JOB_SCOPE_DENIED');
      }
      if (turnIndex === 1) {
        const firstTurn = await this.prisma.learningCompanionTurn.findFirst({ where: { ownerId: manifest.actorId,
          conversationId: turn.conversationId, sequence: 1 }, select: { requestId: true, status: true } });
        if (!firstTurn || firstTurn.requestId !== manifest.requestIds.companion[0] || firstTurn.status !== 'COMPLETED') {
          throw new Error('QUALIFICATION_STAGE_ORDER_INVALID');
        }
      }
      const requestId = deriveCompanionCapabilityRequestId(turn.ownerId, turn.id);
      await this.assertNoPriorProviderRequest(requestId);
    }
    if (!this.qualificationJobs.some(value => value.jobId === job.jobId)) this.qualificationJobs.push({ ...job });
    this.qualificationRunStarted = true;
    try {
      const result = await this.executeCurrentJob(job, row, heartbeat, true, parentSignal);
      if (job.kind === 'RUN_OPERATOR'
        && (manifest.operatorDialogue || manifest.ownerApply || manifest.draftCancel || manifest.wpR4Study)) {
        const task = await this.prisma.learningOperatorTask.findUnique({ where: { id: job.targetId } });
        if (!task) throw new Error('QUALIFICATION_RESOURCE_NOT_FOUND');
        let proposalOperationId: string | undefined;
        if (manifest.operatorDialogue?.changedGoal && task.status === 'WAITING_CONFIRMATION') {
          const operation = task.currentOperationId ? await this.prisma.learningOperatorOperation.findUnique({ where: { id: task.currentOperationId } }) : null;
          if (!operation || operation.taskId !== task.id || operation.status !== 'DRAFT') throw new Error('QUALIFICATION_PROPOSAL_NOT_BOUND');
          proposalOperationId = operation.id;
        }
        if ((manifest.ownerApply || manifest.draftCancel) && task.status === 'WAITING_CONFIRMATION') {
          const operation = task.currentOperationId ? await this.prisma.learningOperatorOperation.findUnique({ where: { id: task.currentOperationId } }) : null;
          if (!operation || operation.taskId !== task.id || operation.status !== 'DRAFT') throw new Error('QUALIFICATION_PROPOSAL_NOT_BOUND');
          this.qualificationPreparedOperation = { id: operation.id, taskId: task.id, commandId: operation.commandId,
            proposalRevision: operation.proposalRevision, recipeHash: operation.recipeHash, effectiveHash: operation.effectiveHash };
        }
        this.qualificationOperatorProgress = { taskId: task.id, decisions: task.decisionCount, revision: task.backgroundRevision,
          leaseToken: task.leaseToken, status: task.status, replyIndex: this.qualificationOperatorProgress ? this.qualificationOperatorProgress.replyIndex + 1 : 0,
          ...(proposalOperationId ? { operationId: proposalOperationId } : {}) };
      }
      return result;
    }
    catch (error) { this.qualificationRunStopped = true; throw error; }
  }

  async readQualificationCaseSummary(): Promise<QualificationCaseSummary> {
    const runtime = this.qualificationRuntime;
    if (!runtime || runtime.mode !== 'LIVE') throw new Error('AI_QUALIFICATION_LIVE_REQUIRED');
    const manifest = runtime.manifest;
    const basis = manifest.usdAccountingBasis ?? 'ALL_PHASES';
    const jobs = [...this.qualificationJobs];
    const jobIds = jobs.map(job => job.jobId);
    const requestIds: string[] = [];
    const retainedUnknownRequestIds: string[] = [];
    let activeBackupRequestId: string | undefined;
    const outcomes: { status: string; reason?: string; operationStatus?: string }[] = [];
    let pendingOwnerOutcome = false;
    let ownerEffectObserved = false;
    let unresolved = false;
    let identityValid = jobIds.length > 0 && new Set(jobIds).size === jobIds.length;
    const summarizedTargets = new Set<string>();
    const expectedOutcomeCount = new Set(jobs.map(job => `${job.kind}:${job.targetId}`)).size;
    const expectedCompanionIds = [...manifest.requestIds.companion];

    try {
      for (const job of jobs) {
        if (job.kind === 'RUN_OPERATOR') {
          const targetKey = `${job.kind}:${job.targetId}`;
          if (summarizedTargets.has(targetKey)) {
            if (!manifest.operatorDialogue) identityValid = false;
            continue;
          }
          summarizedTargets.add(targetKey);
          const task = await this.prisma.learningOperatorTask.findUnique({ where: { id: job.targetId } });
          if (manifest.scope === 'COMPANION_ONLY'
            || manifest.resources?.taskId && manifest.resources.taskId !== job.targetId
            || !task || task.id !== job.targetId || task.ownerId !== manifest.actorId
            || task.requestId !== manifest.requestIds.operator || task.kind !== 'GOAL_TO_SKILLS'
            || !Number.isSafeInteger(task.decisionCount) || task.decisionCount < 0
            || task.decisionCount > manifest.limits.maxOperatorCalls) {
            identityValid = false;
            continue;
          }
          const inference = inferenceFallbackV1Schema.safeParse(task.checkpoint && typeof task.checkpoint === 'object'
            && !Array.isArray(task.checkpoint) ? task.checkpoint.inferenceFallback : undefined);
          const faultSourceRequestId = this.qualificationFaultSourceRequestId(manifest, 'OPERATOR', task.ownerId, task.id, task.requestId);
          if (inference.success) {
            requestIds.push(...inference.data.sourceRequestIds, ...inference.data.backupRequestIds);
            if (faultSourceRequestId
              && inference.data.sourceRequestId === faultSourceRequestId
              && await this.qualificationFallbackSettled(inference.data, faultSourceRequestId)) {
              retainedUnknownRequestIds.push(inference.data.sourceRequestId);
              activeBackupRequestId = inference.data.activeRequestId;
            } else identityValid = false;
          }
          else for (let index = 1; index <= task.decisionCount; index++) requestIds.push(deriveOperatorCapabilityRequestId(task.id, index));
          const proposalOperationId = task.currentOperationId ?? this.qualificationPreparedOperation?.id;
          let operationStatus: string | undefined;
          if (proposalOperationId) {
            const operation = await this.prisma.learningOperatorOperation.findUnique({ where: { id: proposalOperationId } });
            if (!operation || operation.id !== proposalOperationId || operation.taskId !== task.id) identityValid = false;
            else {
              operationStatus = operation.status;
              if (operation.status === 'COMMITTED') ownerEffectObserved = true;
              if (['CONFIRMED', 'APPLYING', 'UNKNOWN', 'APPLIED_UNVERIFIED'].includes(operation.status)) pendingOwnerOutcome = true;
              if (manifest.draftCancel && operation.status === 'DRAFT') pendingOwnerOutcome = true;
              if (task.status === 'WAITING_CONFIRMATION' && operation.status !== 'DRAFT') identityValid = false;
              if (operation.status === 'DRAFT' && task.status !== 'WAITING_CONFIRMATION') identityValid = false;
              if (task.status === 'CANCELLED' && manifest.draftCancel
                && !['REVOKED', 'REJECTED'].includes(operation.status)) identityValid = false;
            }
          } else if (task.status === 'WAITING_CONFIRMATION') identityValid = false;
          pendingOwnerOutcome ||= ['APPLY_QUEUED', 'VERIFYING', 'UNKNOWN'].includes(task.status);
          const checkpoint = task.checkpoint && typeof task.checkpoint === 'object' && !Array.isArray(task.checkpoint)
            ? task.checkpoint as Record<string, unknown> : undefined;
          if (typeof checkpoint?.pendingAiRequestId === 'string') {
            const expectedPending = inference.success ? inference.data.activeRequestId : task.decisionCount > 0
              ? deriveOperatorCapabilityRequestId(task.id, task.decisionCount) : undefined;
            if (checkpoint.pendingAiRequestId !== expectedPending) identityValid = false;
            unresolved = true;
          }
          if (checkpoint?.pendingOwnerPrepare !== undefined) pendingOwnerOutcome = true;
          const outcome = task.outcome && typeof task.outcome === 'object' && !Array.isArray(task.outcome)
            ? task.outcome as Record<string, unknown> : undefined;
          outcomes.push({ status: task.status, reason: typeof outcome?.reason === 'string' ? outcome.reason : undefined,
            operationStatus });
        } else if (job.kind === 'RUN_COMPANION') {
          if (manifest.scope === 'OPERATOR_ONLY') { identityValid = false; continue; }
          const turn = await this.prisma.learningCompanionTurn.findUnique({ where: { id: job.targetId }, include: { conversation: true } });
          const index = expectedCompanionIds.indexOf(turn?.requestId ?? '');
          if (!turn || index < 0 || turn.ownerId !== manifest.actorId || turn.id !== job.targetId
            || turn.conversation?.ownerId !== manifest.actorId
            || turn.conversation?.requestId !== manifest.requestIds.conversationCreate
            || manifest.resources?.conversationId && manifest.resources.conversationId !== turn.conversationId
            || manifest.resources?.turnIds?.[index] && manifest.resources.turnIds[index] !== turn.id) {
            identityValid = false;
            continue;
          }
          const journal = turn.usageJournal && typeof turn.usageJournal === 'object' && !Array.isArray(turn.usageJournal)
            ? turn.usageJournal as Record<string, unknown> : undefined;
          if (journal?.version === 3 && Array.isArray(journal.requests) && Array.isArray(journal.backupRequests)) {
            const inference = inferenceFallbackV1Schema.safeParse(journal.inferenceFallback);
            const sourceRequests = journal.requests as Record<string, unknown>[];
            const backupRequests = journal.backupRequests as Record<string, unknown>[];
            const sourceIds = sourceRequests.map(request => request.requestId);
            const backupIds = backupRequests.map(request => request.requestId);
            const sourceMatches = inference.success
              && serviceBodyHash([...sourceIds].sort()) === serviceBodyHash([...inference.data.sourceRequestIds].sort());
            const backupMatches = inference.success
              && serviceBodyHash([...backupIds].sort()) === serviceBodyHash([...inference.data.backupRequestIds].sort());
            const faultSourceRequestId = this.qualificationFaultSourceRequestId(manifest, 'COMPANION', turn.ownerId, turn.id, turn.requestId);
            if (!inference.success || !sourceMatches || !backupMatches
              || inference.data.activeRequestId !== journal.requestId
              || !faultSourceRequestId
              || inference.data.sourceRequestId !== faultSourceRequestId
              || !await this.qualificationFallbackSettled(inference.data, faultSourceRequestId)) {
              identityValid = false;
            } else {
              requestIds.push(...inference.data.sourceRequestIds, ...inference.data.backupRequestIds);
              retainedUnknownRequestIds.push(inference.data.sourceRequestId);
              activeBackupRequestId = inference.data.activeRequestId;
            }
          } else if (journal?.version === 2 && Array.isArray(journal.requests)) {
            const phases = ['DECIDE', 'REFINE', 'SYNTHESIZE', 'INITIAL_ADVANCED'] as const;
            for (const entry of journal.requests as Record<string, unknown>[]) {
              if (!entry || !phases.includes(entry.phase as typeof phases[number])) { identityValid = false; continue; }
              const expected = deriveCompanionReadRequestId(turn.ownerId, turn.id, entry.phase as typeof phases[number]);
              if (entry.requestId !== expected || !['SENT', 'UNKNOWN', 'NOT_SENT'].includes(String(entry.dispatchCertainty))) identityValid = false;
              else requestIds.push(expected);
            }
          } else if (journal?.phase === 'SENT' && typeof journal.requestId === 'string') {
            const expected = deriveCompanionCapabilityRequestId(turn.ownerId, turn.id);
            if (journal.requestId !== expected) identityValid = false;
            else requestIds.push(expected);
          } else if (turn.dispatchState !== 'NOT_SENT' || !['QUEUED', 'FAILED', 'CANCELLED'].includes(turn.status)) identityValid = false;
          outcomes.push({ status: turn.status, reason: typeof turn.reason === 'string' ? turn.reason : undefined });
        } else identityValid = false;
      }

      if (manifest.scope === 'COMPANION_ONLY'
        && (jobs.length !== 2 || jobs.some(job => job.kind !== 'RUN_COMPANION')
          || new Set(jobs.map(job => job.targetId)).size !== 2)) {
        identityValid = false;
      }
      const uniqueRequestIds = [...new Set(requestIds)];
      if (uniqueRequestIds.length !== requestIds.length) identityValid = false;
      const wpR4 = Boolean(manifest.wpR4Study);
      const deepseek = manifest.qualificationProvider === 'DEEPSEEK';
      const requests = uniqueRequestIds.length ? await this.prisma.aiProviderRequest.findMany({
        where: { callerService: 'ai-service', requestId: { in: uniqueRequestIds } },
        select: { requestId: true, provider: true, status: true, ...(wpR4 || deepseek ? { model: true, projectId: true, profileVersion: true } : {}),
          attempts: { select: { attemptId: true, phase: true, dispatchState: true,
            settledAt: true, observedInputTokens: true, observedOutputTokens: true, observedUsdMicros: true,
            outcome: true, ...(wpR4 ? { reservedInputTokens: true, reservedOutputTokens: true } : {}) } } },
      }) : [];
      const rows = new Map<string, any>();
      for (const request of requests) {
        if (typeof request.requestId !== 'string' || rows.has(request.requestId) || !uniqueRequestIds.includes(request.requestId)) identityValid = false;
        else rows.set(request.requestId, request);
      }
      if (rows.size !== uniqueRequestIds.length) identityValid = false;

      const attemptIds: string[] = [];
      const attempts: any[] = [];
      for (const requestId of uniqueRequestIds) {
        const request = rows.get(requestId);
        if (!request || !Array.isArray(request.attempts)) continue;
        for (const attempt of request.attempts) {
          if (typeof attempt.attemptId !== 'string' || attemptIds.includes(attempt.attemptId)
            || !providerPhases.includes(attempt.phase)) identityValid = false;
          else attemptIds.push(attempt.attemptId);
          attempts.push(attempt);
        }
      }

      const physical = attempts.filter(attempt => physicalAttemptStates.has(String(attempt.dispatchState)));
      unresolved ||= !identityValid;
      for (const requestId of uniqueRequestIds) {
        const request = rows.get(requestId);
        if (!request) { unresolved = true; continue; }
        const requestAttempts = Array.isArray(request.attempts) ? request.attempts : [];
        if (request.status === 'SETTLED') {
          const settled = deepseek ? this.isDeepSeekQualificationRequestSettled(request, manifest.pinnedRoute)
            : Boolean(requestAttempts.length && requestAttempts.every((attempt: any) => attempt.dispatchState === 'SETTLED' && attempt.settledAt)
              && (request.provider === 'openrouter' || requestAttempts.some((attempt: any) => attempt.phase === 'COUNT_TOKENS'))
              && requestAttempts.some((attempt: any) => attempt.phase === 'GENERATE'));
          if (!settled) unresolved = true;
        } else if (request.status === 'UNKNOWN' && retainedUnknownRequestIds.includes(requestId)) {
          // The exact injected source failure is retained for billing; only the validated active backup is a functional winner.
        } else if (request.status === 'FAILED') {
          if (requestAttempts.some((attempt: any) => !terminalAttemptStates.has(String(attempt.dispatchState))
            || attempt.dispatchState === 'SETTLED' && !attempt.settledAt)) unresolved = true;
        } else unresolved = true;
      }

      let providerEvidence: QualificationCaseSummary['providerEvidence'];
      if (deepseek) {
        let complete = Boolean(manifest.pinnedRoute) && rows.size === uniqueRequestIds.length
          && uniqueRequestIds.length <= MAX_DEEPSEEK_CASE_EVIDENCE_ITEMS;
        const routeOf = (value: any) => typeof value?.model === 'string' && value.model.length > 0
          && typeof value?.projectId === 'string' && value.projectId.length > 0
          && typeof value?.profileVersion === 'string' && value.profileVersion.length > 0
          ? { model: value.model, projectId: value.projectId, profileVersion: value.profileVersion } : null;
        const pinnedRoute = routeOf(manifest.pinnedRoute);
        if (!pinnedRoute) complete = false;
        const requestEvidence = uniqueRequestIds.slice(0, MAX_DEEPSEEK_CASE_EVIDENCE_ITEMS).map(requestId => {
          const request = rows.get(requestId);
          const route = routeOf(request);
          if (!request || typeof request.provider !== 'string' || typeof request.status !== 'string' || !route) complete = false;
          return { requestId, provider: typeof request?.provider === 'string' ? request.provider : null,
            status: typeof request?.status === 'string' ? request.status : 'MISSING', route };
        });
        const attemptEvidence: NonNullable<QualificationCaseSummary['providerEvidence']>['attempts'] = [];
        for (const requestId of uniqueRequestIds) {
          const request = rows.get(requestId);
          if (!request || !Array.isArray(request.attempts)) { complete = false; continue; }
          for (const attempt of request.attempts) {
            if (attemptEvidence.length >= MAX_DEEPSEEK_CASE_EVIDENCE_ITEMS) { complete = false; break; }
            const phase = providerPhases.includes(attempt.phase) ? attempt.phase : 'GENERATE';
            const states = ['NOT_SENT', 'RESERVED', 'DISPATCHING', 'SETTLED', 'UNKNOWN'];
            const dispatchState = states.includes(attempt.dispatchState) ? attempt.dispatchState : 'UNKNOWN';
            const attemptId = typeof attempt.attemptId === 'string' && attempt.attemptId.length > 0 ? attempt.attemptId : 'MISSING';
            const settledDate = attempt.settledAt instanceof Date && Number.isFinite(attempt.settledAt.getTime())
              ? attempt.settledAt.toISOString() : null;
            if (phase !== attempt.phase || dispatchState !== attempt.dispatchState || attemptId === 'MISSING'
              || attempt.settledAt !== null && attempt.settledAt !== undefined && settledDate === null) complete = false;
            const observedCount = (value: unknown): number | null => {
              if (value === null) return null;
              const count = safeCount(value);
              if (count === undefined) complete = false;
              return count ?? null;
            };
            const outcome = typeof attempt.outcome === 'string' ? attempt.outcome : '';
            const cost = /(?:^|\|)COST=(REPORTED|ESTIMATED|MALFORMED|MISSING)(?:\||$)/u.exec(outcome)?.[1];
            const tokenDetail = (name: 'CACHED' | 'REASONING'): number | undefined => {
              const raw = new RegExp(`(?:^|\\|)${name}=(\\d+)(?:\\||$)`, 'u').exec(outcome)?.[1];
              if (raw === undefined) return undefined;
              const count = safeCount(raw);
              if (count === undefined) complete = false;
              return count;
            };
            attemptEvidence.push({ requestId, attemptId, phase, dispatchState, settledAt: settledDate,
              accountingLimitExceeded: /(?:^|\|)LIMIT_EXCEEDED(?:\||$)/u.test(outcome),
              inputTokens: observedCount(attempt.observedInputTokens), outputTokens: observedCount(attempt.observedOutputTokens),
              usdMicros: observedCount(attempt.observedUsdMicros),
              costBasis: cost as NonNullable<QualificationCaseSummary['providerEvidence']>['attempts'][number]['costBasis']
                ?? (dispatchState === 'NOT_SENT' ? 'NOT_APPLICABLE' : 'UNKNOWN'),
              ...(tokenDetail('CACHED') !== undefined ? { cachedTokens: tokenDetail('CACHED') } : {}),
              ...(tokenDetail('REASONING') !== undefined ? { reasoningTokens: tokenDetail('REASONING') } : {}) });
          }
        }
        providerEvidence = { complete, pinnedRoute, requests: requestEvidence, attempts: attemptEvidence };
        if (!complete) unresolved = true;
      }

      const tokenAttempts = physical.filter(attempt => attempt.phase === 'GENERATE');
      let inputTokens: number | null = 0;
      let outputTokens: number | null = 0;
      for (const attempt of tokenAttempts) {
        const input = safeCount(attempt.observedInputTokens);
        const output = safeCount(attempt.observedOutputTokens);
        if (input === undefined) inputTokens = null;
        else if (inputTokens !== null) inputTokens += input;
        if (output === undefined) outputTokens = null;
        else if (outputTokens !== null) outputTokens += output;
      }
      const countAttempts = physical.filter(attempt => attempt.phase === 'COUNT_TOKENS');
      const countCostUnreported = basis === 'GENERATION_LEDGER' ? countAttempts.length > 0
        : countAttempts.some(attempt => safeCount(attempt.observedUsdMicros) === undefined);
      let usdMicros: number | null = 0;
      for (const attempt of physical.filter(value => basis === 'ALL_PHASES' || value.phase === 'GENERATE')) {
        const cost = safeCount(attempt.observedUsdMicros);
        if (cost === undefined) usdMicros = null;
        else if (usdMicros !== null) usdMicros += cost;
      }
      const outcomeReasons = outcomes.map(value => value.reason ?? '');
      const providerUnavailable = outcomeReasons.some(reason => ['UNAVAILABLE', 'PROVIDER_RATE_LIMITED', 'PROVIDER_UNAVAILABLE'].includes(reason));
      const targetSuccess = outcomes.length === expectedOutcomeCount && outcomes.every(value => value.status === 'COMPLETED'
        || value.status === 'WAITING_CONFIRMATION' && value.operationStatus === 'DRAFT'
        || value.status === 'CANCELLED' && manifest.draftCancel
          && ['REVOKED', 'REJECTED'].includes(String(value.operationStatus)));
      const terminalFailure = outcomes.length === expectedOutcomeCount && outcomes.every(value => {
        const terminalStatus = value.status === 'PARTIAL' || value.status === 'FAILED'
          || value.status === 'EXPIRED' || value.status === 'CANCELLED';
        const wpR4ClarificationCancelled = wpR4 && value.status === 'CANCELLED' && value.operationStatus === undefined;
        return terminalStatus && (wpR4ClarificationCancelled || Boolean(value.reason) && value.reason !== 'UNKNOWN_OUTCOME');
      });
      const wpR4DeterministicNoMatch = wpR4 && requestIds.length === 0 && !unresolved
        && outcomes.length === expectedOutcomeCount
        && outcomes.every(value => value.status === 'PARTIAL' && value.reason === 'NO_MATCHING_SKILL');
      const executionConcluded = targetSuccess || terminalFailure;
      if (pendingOwnerOutcome || ownerEffectObserved) unresolved = true;
      const physicalCalls = physical.length;
      const retainedUnknown = retainedUnknownRequestIds.length > 0;
      const settlement = unresolved || retainedUnknown ? 'UNRESOLVED' : physicalCalls ? 'SETTLED' : 'NOT_SENT';
      const successPredicates = await Promise.all(jobs.map(job => this.qualificationResultSettled(job, manifest)));
      const retainedFaultPass = retainedUnknown && !unresolved && !pendingOwnerOutcome && !ownerEffectObserved
        && Boolean(activeBackupRequestId) && targetSuccess && successPredicates.every(Boolean);
      const caseOutcome: QualificationCaseSummary['caseOutcome'] = (unresolved || settlement === 'UNRESOLVED' && !retainedFaultPass) || !executionConcluded ? 'HARNESS_FAILURE'
        : targetSuccess && successPredicates.every(Boolean) && (settlement === 'SETTLED' || retainedFaultPass) ? 'SUCCESS'
          : wpR4DeterministicNoMatch && settlement === 'NOT_SENT' ? 'NOT_DISPATCHED'
            : terminalFailure && providerUnavailable ? 'PROVIDER_UNAVAILABLE'
              : terminalFailure ? 'FUNCTIONAL_FAIL' : 'HARNESS_FAILURE';
      let wpR4Fields: Partial<QualificationCaseSummary> = {};
      if (wpR4) {
        const countTokensCalls = countAttempts.length;
        const generateCalls = tokenAttempts.length;
        const observedRoutes = requests
          .filter((req: any) => typeof req.model === 'string' && typeof req.projectId === 'string' && typeof req.profileVersion === 'string')
          .map((req: any) => ({ model: req.model as string, projectId: req.projectId as string, profileVersion: req.profileVersion as string }));
        const expectedRoute = manifest.pinnedRoute;
        const driftedRoute = expectedRoute
          ? observedRoutes.find(route => route.model !== expectedRoute.model || route.projectId !== expectedRoute.projectId
            || route.profileVersion !== expectedRoute.profileVersion)
          : undefined;
        const pinnedRoute = driftedRoute ?? observedRoutes[0] ?? expectedRoute ?? { model: '', projectId: '', profileVersion: '' };
        const maxDecIn = manifest.maxDecisionInputTokens ?? 5_000;
        const maxDecOut = manifest.maxDecisionOutputTokens ?? 1_000;
        const guardBreach = physicalCalls > manifest.limits.maxPhysicalCalls
          || (manifest.maxCountTokensCalls !== undefined && countTokensCalls > manifest.maxCountTokensCalls)
          || (manifest.maxGenerateCalls !== undefined && generateCalls > manifest.maxGenerateCalls)
          || (manifest.allowance?.maxInputTokens !== undefined && inputTokens !== null && inputTokens > manifest.allowance.maxInputTokens)
          || (manifest.allowance?.maxOutputTokens !== undefined && outputTokens !== null && outputTokens > manifest.allowance.maxOutputTokens)
          || (manifest.allowance?.maxUsdMicros !== undefined && usdMicros !== null && usdMicros > manifest.allowance.maxUsdMicros)
          || attempts.some((attempt: any) => attempt.outcome === 'INPUT_TOKENS_EXCEEDED'
            || attempt.outcome === 'QUALIFICATION_CALL_LIMIT'
            || attempt.phase === 'GENERATE' && ((safeCount(attempt.reservedInputTokens) ?? 0) > maxDecIn
              || (safeCount(attempt.observedInputTokens) ?? 0) > maxDecIn
              || (safeCount(attempt.reservedOutputTokens) ?? 0) > maxDecOut
              || (safeCount(attempt.observedOutputTokens) ?? 0) > maxDecOut));
        const draftCancelled = outcomes.some(value => value.status === 'CANCELLED'
          && ['REVOKED', 'REJECTED'].includes(String(value.operationStatus)));
        wpR4Fields = { countTokensCalls, generateCalls, pinnedRoute, guardBreach, ...(draftCancelled ? { draftCancelled: true } : {}) };
      }
      return { runId: manifest.runId, jobIds, requestIds: uniqueRequestIds, attemptIds, settlement, physicalCalls,
        inputTokens, outputTokens, usdMicros, usdAccountingBasis: basis, countCostUnreported,
        pendingOwnerOutcome, ownerEffectObserved, caseOutcome,
        ...(providerEvidence ? { providerEvidence } : {}),
        ...(retainedUnknown ? { retainedUnknownRequestIds, ...(activeBackupRequestId ? { activeBackupRequestId } : {}) } : {}),
        ...wpR4Fields };
    } catch {
      throw new Error('QUALIFICATION_SUMMARY_UNAVAILABLE');
    }
  }

  private async assertFreshQualificationRun(manifest: AiQualificationRuntimeConfig['manifest']): Promise<void> {
    const [turns, task] = await Promise.all([
      manifest.scope === 'OPERATOR_ONLY' ? Promise.resolve([]) : this.prisma.learningCompanionTurn.findMany({ where: { ownerId: manifest.actorId, requestId: { in: [...manifest.requestIds.companion] } },
        select: { id: true, ownerId: true, requestId: true } }),
      this.prisma.learningOperatorTask.findFirst({ where: { ownerId: manifest.actorId, requestId: manifest.requestIds.operator },
        select: { id: true, ownerId: true, requestId: true, checkpoint: true } }),
    ]);
    const requestIds = [
      ...turns.map((turn) => deriveCompanionCapabilityRequestId(turn.ownerId, turn.id)),
      ...(task ? [deriveOperatorCapabilityRequestId(task.id, 1)] : []),
      ...(task?.checkpoint && typeof task.checkpoint === 'object' && !Array.isArray(task.checkpoint)
        && typeof (task.checkpoint as Record<string, unknown>).pendingAiRequestId === 'string'
        ? [(task.checkpoint as Record<string, unknown>).pendingAiRequestId as string] : []),
    ];
    if (requestIds.length) {
      const prior = await this.prisma.aiProviderRequest.findFirst({ where: { requestId: { in: requestIds } }, select: { id: true } });
      if (prior) throw new Error('QUALIFICATION_RUN_ALREADY_ATTEMPTED');
    }
  }

  private async assertNoPriorProviderRequest(requestId: string): Promise<void> {
    const prior = await this.prisma.aiProviderRequest.findFirst({ where: { requestId }, select: { id: true } });
    if (prior) throw new Error('QUALIFICATION_RUN_ALREADY_ATTEMPTED');
  }

  async stopQualificationRun(): Promise<{ stopped: number }> {
    const manifest = this.qualificationRuntime?.mode === 'LIVE' ? this.qualificationRuntime.manifest : undefined;
    if (!manifest) throw new Error('AI_QUALIFICATION_LIVE_REQUIRED');
    this.qualificationRunStopped = true;
    let stopped = 0;
    const turns = manifest.scope === 'OPERATOR_ONLY' ? [] : await this.prisma.learningCompanionTurn.findMany({ where: { ownerId: manifest.actorId,
      requestId: { in: [...manifest.requestIds.companion] } }, select: { id: true, backgroundRevision: true } });
    for (const turn of turns) {
      const job = await this.persistedQualificationJob('RUN_COMPANION', turn.id, turn.backgroundRevision);
      if (job && await this.terminalizeExactQualificationJob(job)) stopped++;
    }
    const task = await this.prisma.learningOperatorTask.findFirst({ where: { ownerId: manifest.actorId,
      requestId: manifest.requestIds.operator }, select: { id: true, backgroundRevision: true } });
    if (task) {
      const job = await this.persistedQualificationJob('RUN_OPERATOR', task.id, task.backgroundRevision);
      if (job && await this.terminalizeExactQualificationJob(job)) stopped++;
    }
    return { stopped };
  }

  private async persistedQualificationJob(kind: AiBackgroundJob['kind'], targetId: string, revision: number): Promise<AiBackgroundJob | undefined> {
    const row = await this.prisma.aiAgentJobOutbox.findUnique({ where: { dedupeKey: `v2:${kind}:${targetId}:${revision}` } });
    if (!row) return undefined;
    const parsed = aiBackgroundJobSchema.safeParse(row.job);
    return parsed.success && parsed.data.jobId === row.id && parsed.data.kind === kind
      && parsed.data.targetId === targetId && parsed.data.targetRevision === revision ? parsed.data : undefined;
  }

  private async terminalizeExactQualificationJob(job: AiBackgroundJob, lease?: OperatorLease | CompanionLease): Promise<boolean> {
    const runtime = this.qualificationRuntime;
    if (!runtime || runtime.mode !== 'LIVE') return false;
    const manifest = runtime.manifest;
    if (manifest.scope === 'OPERATOR_ONLY' && job.kind !== 'RUN_OPERATOR') return false;
    return this.prisma.$transaction(async tx => {
      await operatorAdmissionLock(tx);
      const authority = await tx.aiRuntimeAuthority.findUnique({ where: { id: 'ai' }, select: { state: true, generation: true } });
      if (authority?.state !== 'ACTIVE' || authority.generation !== job.writerGeneration) return false;
      const states = lease ? ['CLAIMED'] : ['PENDING', 'DELIVERED'];
      let providerRequestIds: string[];
      let updateTarget: () => Promise<boolean>;
      if (job.kind === 'RUN_OPERATOR') {
        const task = await lockOperatorTask(tx, job.targetId);
        if (task.ownerId !== manifest.actorId || task.requestId !== manifest.requestIds.operator || task.kind !== 'GOAL_TO_SKILLS'
          || manifest.resources?.taskId && manifest.resources.taskId !== task.id
          || task.backgroundRevision !== job.targetRevision || task.writerGeneration !== job.writerGeneration || task.profileVersion !== job.profileVersion
          || task.currentOperationId !== null) return false;
        const checkpoint = task.checkpoint && typeof task.checkpoint === 'object' && !Array.isArray(task.checkpoint)
          ? task.checkpoint as Record<string, unknown> : undefined;
        const pendingRequestId = checkpoint?.pendingAiRequestId;
        const dialogue = Boolean(manifest.operatorDialogue);
        const priorDecisions = dialogue ? task.decisionCount - (typeof pendingRequestId === 'string' ? 1 : 0) : 0;
        const expectedProvider = this.qualificationRequestProvider(manifest);
        if (dialogue && (priorDecisions < 0 || task.decisionCount > manifest.limits.maxOperatorCalls
          || checkpoint?.pendingOwnerPrepare !== undefined
          || !await this.qualificationRequestsSettled(Array.from({ length: priorDecisions }, (_, index) => deriveOperatorCapabilityRequestId(task.id, index + 1)),
            expectedProvider, tx, manifest.pinnedRoute))) return false;
        const requestId = deriveOperatorCapabilityRequestId(task.id, priorDecisions + 1);
        if (dialogue && typeof pendingRequestId === 'string' && pendingRequestId !== requestId) return false;
        const progress = this.qualificationOperatorProgress;
        const resumedQueue = dialogue && progress?.taskId === task.id && progress.status === 'WAITING_INPUT'
          && task.backgroundRevision === progress.revision + 1 && task.leaseToken > progress.leaseToken;
        const activeClaim = lease && task.status === 'RUNNING' && task.leaseToken === lease.leaseToken
          && task.workerSlot === lease.workerSlot;
        const terminalNotSent = lease && task.status === 'PARTIAL'
          && ['CAPACITY_UNAVAILABLE', 'QUOTA_EXCEEDED', 'PROVIDER_RATE_LIMITED', 'UNAVAILABLE'].includes(
            String((task.outcome as Record<string, unknown> | null)?.reason))
          && task.leaseToken !== lease.leaseToken && task.workerSlot === null
          && (pendingRequestId === undefined || pendingRequestId === requestId);
        if (lease ? !activeClaim && !terminalNotSent
          : task.status !== 'QUEUED' || (!resumedQueue && task.leaseToken !== 0) || task.workerSlot !== null) return false;
        const usageCount = await tx.learningOperatorUsageAttempt.count({ where: { taskId: task.id } });
        if (dialogue ? usageCount < priorDecisions || usageCount > priorDecisions + 1
          : activeClaim && (typeof pendingRequestId === 'string' || usageCount !== 0) || terminalNotSent && usageCount > 1) return false;
        providerRequestIds = [...new Set([requestId, ...(typeof pendingRequestId === 'string' ? [pendingRequestId] : [])])];
        updateTarget = terminalNotSent ? async () => true : async () => (await tx.learningOperatorTask.updateMany({
          where: { id: task.id, ownerId: manifest.actorId, writerGeneration: job.writerGeneration,
            backgroundRevision: job.targetRevision,
            ...(lease ? { status: 'RUNNING', leaseToken: lease.leaseToken, workerSlot: lease.workerSlot }
              : { status: 'QUEUED', leaseToken: task.leaseToken, workerSlot: null }) }, data: {
            status: 'CANCELLED', taskRevision: { increment: 1 }, leaseToken: { increment: 1 }, workerSlot: null,
            leaseUntil: null, segmentStartedAt: null, heartbeatAt: null,
          } })).count === 1;
      } else {
        const turn = await lockCompanionTurn(tx, job.targetId);
        const conversation = await tx.learningCompanionConversation.findUnique({ where: { id: turn.conversationId } });
        const index = manifest.requestIds.companion.indexOf(turn?.requestId ?? '');
        const expectedTurnId = manifest.resources?.turnIds?.[index];
        if (!turn || !manifest.requestIds.companion.includes(turn.requestId) || expectedTurnId && expectedTurnId !== turn.id
          || turn.ownerId !== manifest.actorId || !conversation || conversation.ownerId !== manifest.actorId
          || conversation.requestId !== manifest.requestIds.conversationCreate
          || manifest.resources?.conversationId && manifest.resources.conversationId !== turn.conversationId
          || turn.backgroundRevision !== job.targetRevision || turn.writerGeneration !== job.writerGeneration
          || conversation.profileVersion !== job.profileVersion) return false;
        const activeClaim = lease && turn.status === 'RUNNING' && turn.leaseToken === lease.leaseToken
          && turn.workerSlot === lease.workerSlot && turn.dispatchState === 'NOT_SENT' && turn.usageJournal === null;
        const terminalNotSent = lease && turn.status === 'FAILED' && turn.dispatchState === 'NOT_SENT'
          && turn.leaseToken !== lease.leaseToken && turn.workerSlot === null;
        if (lease ? !activeClaim && !terminalNotSent : turn.status !== 'QUEUED' || turn.leaseToken !== 0
          || turn.workerSlot !== null || turn.dispatchState !== 'NOT_SENT' || turn.usageJournal !== null) return false;
        providerRequestIds = [deriveCompanionCapabilityRequestId(turn.ownerId, turn.id)];
        updateTarget = terminalNotSent ? async () => true : async () => (await tx.learningCompanionTurn.updateMany({
          where: { id: turn.id, ownerId: manifest.actorId, writerGeneration: job.writerGeneration,
            backgroundRevision: job.targetRevision,
            ...(lease ? { status: 'RUNNING', leaseToken: lease.leaseToken, workerSlot: lease.workerSlot }
              : { status: 'QUEUED', leaseToken: 0, workerSlot: null }) }, data: {
            status: 'CANCELLED', dispatchState: 'NOT_SENT', revision: { increment: 1 }, leaseToken: { increment: 1 },
            workerSlot: null, leaseUntil: null, heartbeatAt: null,
          } })).count === 1;
      }
      const outbox = await lockBackgroundJob(tx, job);
      if (!outbox || !states.includes(outbox.deliveryState ?? '') || outbox.retryCount !== 0
        || (lease ? outbox.boundLeaseToken !== lease.leaseToken || outbox.boundWriterGeneration !== lease.writerGeneration
          || outbox.executionAttempts > 1 : outbox.executionAttempts !== 0)) return false;
      const pending = await tx.aiProviderRequest.findMany({ where: { callerService: 'ai-service', requestId: { in: providerRequestIds } },
        select: { status: true, attempts: { select: { dispatchState: true } } } });
      if (pending.some(request => !['ADMITTED', 'FAILED'].includes(request.status)
        || request.attempts.some(attempt => attempt.dispatchState !== 'NOT_SENT'))) return false;
      if (!await updateTarget()) return false;
      await tx.aiAgentJobOutbox.update({ where: { id: outbox.id }, data: { deliveryState: 'COMPLETE',
        boundLeaseToken: null, boundWriterGeneration: null, lastErrorCode: 'QUALIFICATION_STOPPED' } });
      return true;
    }, { timeout: 15_000 });
  }

  private async cancelExactQualificationClaim(job: AiBackgroundJob, lease: OperatorLease | CompanionLease): Promise<boolean> {
    return this.terminalizeExactQualificationJob(job, lease);
  }

  private async qualificationResultSettled(job: AiBackgroundJob,
    manifest: AiQualificationRuntimeConfig['manifest']): Promise<boolean> {
    let requestIds: string[];
    let retainedSourceRequestId: string | undefined;
    if (job.kind === 'RUN_OPERATOR') {
      const task = await this.prisma.learningOperatorTask.findUnique({ where: { id: job.targetId }, select: {
        id: true, backgroundRevision: true, ownerId: true, requestId: true, kind: true, status: true, decisionCount: true, toolCount: true, activeUsedMs: true,
        outcome: true, checkpoint: true, currentOperationId: true,
      } });
      const progress = this.qualificationOperatorProgress;
      const outcome = task?.outcome && typeof task.outcome === 'object' && !Array.isArray(task.outcome)
        ? task.outcome as Record<string, unknown> : undefined;
      const checkpoint = task?.checkpoint && typeof task.checkpoint === 'object' && !Array.isArray(task.checkpoint)
        ? task.checkpoint as Record<string, unknown> : undefined;
      const inference = inferenceFallbackV1Schema.safeParse(checkpoint?.inferenceFallback);
      if (checkpoint?.inferenceFallback !== undefined && !inference.success) return false;
      if (inference.success) {
        if (!task) return false;
        const faultSourceRequestId = this.qualificationFaultSourceRequestId(manifest, 'OPERATOR', task.ownerId, task.id, task.requestId);
        if (!faultSourceRequestId
          || inference.data.sourceRequestId !== faultSourceRequestId
          || !await this.qualificationFallbackSettled(inference.data, faultSourceRequestId)) return false;
        retainedSourceRequestId = inference.data.sourceRequestId;
      }
      const applied = manifest.ownerApply && this.qualificationApplyStarted && task?.status === 'COMPLETED'
        && task.currentOperationId === this.qualificationPreparedOperation?.id
        && task.decisionCount === this.qualificationOperatorProgress?.decisions;
      if (applied) {
        const operation = await this.prisma.learningOperatorOperation.findUnique({ where: { id: task.currentOperationId! } });
        if (!operation || operation.status !== 'COMMITTED' || !operation.receiptKey) return false;
      }
      const cancelledDraft = Boolean(task && manifest.draftCancel && task.status === 'CANCELLED'
        && this.qualificationPreparedOperation?.taskId === task.id
        && (task.currentOperationId === null || task.currentOperationId === this.qualificationPreparedOperation.id)
        && progress && progress.taskId === task.id
        && progress.status === 'WAITING_CONFIRMATION'
        && task.decisionCount === progress.decisions
        && task.backgroundRevision >= progress.revision);
      if (cancelledDraft) {
        const operation = await this.prisma.learningOperatorOperation.findUnique({ where: { id: this.qualificationPreparedOperation!.id } });
        if (!operation || operation.taskId !== task!.id || !['REVOKED', 'REJECTED'].includes(operation.status)) return false;
      }
      const wpR4ClarificationCancelled = Boolean(manifest.wpR4Study && manifest.draftCancel && task?.status === 'CANCELLED'
        && task.currentOperationId === null && !this.qualificationPreparedOperation
        && progress?.taskId === task.id && progress.status === 'WAITING_INPUT'
        && task.decisionCount === progress.decisions && task.backgroundRevision >= progress.revision);
      const localLimitPartial = task?.status === 'PARTIAL' && task.decisionCount === 1
        && ['QUOTA_EXCEEDED', 'PROVIDER_RATE_LIMITED'].includes(String(outcome?.reason))
        && task.toolCount < manifest.limits.maxOperatorTools && task.activeUsedMs < this.tasks.policy.maxActiveMs
        && task.currentOperationId === null && typeof checkpoint?.pendingAiRequestId !== 'string';
      const wpR4Partial = Boolean(manifest.wpR4Study && task?.status === 'PARTIAL'
        && task.currentOperationId === null && typeof checkpoint?.pendingAiRequestId !== 'string'
        && task.toolCount <= manifest.limits.maxOperatorTools
        && String(outcome?.reason ?? '') !== 'UNKNOWN_OUTCOME'
        && (task.decisionCount === 0 && String(outcome?.reason ?? '') === 'NO_MATCHING_SKILL'
          || task.decisionCount >= 1 && task.decisionCount <= manifest.limits.maxOperatorCalls));
      if (!task || task.ownerId !== manifest.actorId || task.kind !== 'GOAL_TO_SKILLS'
        || (wpR4Partial ? false : (manifest.operatorDialogue ? task.decisionCount < 1 || task.decisionCount > manifest.limits.maxOperatorCalls
          || !['WAITING_INPUT', 'WAITING_CONFIRMATION'].includes(task.status)
            && !applied && !cancelledDraft && !wpR4ClarificationCancelled && task.status !== 'COMPLETED'
          : inference.success ? task.decisionCount < 2 || task.decisionCount > manifest.limits.maxOperatorCalls : task.decisionCount !== 1))
        || task.toolCount > manifest.limits.maxOperatorTools
        || !['COMPLETED', 'WAITING_INPUT', 'WAITING_CONFIRMATION'].includes(task.status) && !localLimitPartial && !cancelledDraft
          && !wpR4ClarificationCancelled && !wpR4Partial) return false;
      requestIds = inference.success ? [...inference.data.sourceRequestIds, ...inference.data.backupRequestIds]
        : Array.from({ length: task.decisionCount }, (_, index) => deriveOperatorCapabilityRequestId(job.targetId, index + 1));
    } else {
      const turn = await this.prisma.learningCompanionTurn.findUnique({ where: { id: job.targetId }, include: { conversation: true } });
      if (!turn || turn.ownerId !== manifest.actorId || turn.conversation.ownerId !== manifest.actorId
        || turn.status !== 'COMPLETED') return false;
      const journal = turn.usageJournal && typeof turn.usageJournal === 'object' && !Array.isArray(turn.usageJournal)
        ? turn.usageJournal as Record<string, unknown> : undefined;
      if (!journal) return false;
      if (journal.version === 3 && Array.isArray(journal.requests) && Array.isArray(journal.backupRequests)) {
        const inference = inferenceFallbackV1Schema.safeParse(journal.inferenceFallback);
        const faultSourceRequestId = this.qualificationFaultSourceRequestId(manifest, 'COMPANION', turn.ownerId, turn.id, turn.requestId);
        if (!inference.success || !faultSourceRequestId
          || inference.data.sourceRequestId !== faultSourceRequestId
          || inference.data.state !== 'COMPLETED' || inference.data.activeRequestId !== journal.requestId
          || !await this.qualificationFallbackSettled(inference.data, faultSourceRequestId)) return false;
        const sourceIds = (journal.requests as Record<string, unknown>[]).map(request => request.requestId);
        const backupIds = (journal.backupRequests as Record<string, unknown>[]).map(request => request.requestId);
        if (serviceBodyHash([...sourceIds].sort()) !== serviceBodyHash([...inference.data.sourceRequestIds].sort())
          || serviceBodyHash([...backupIds].sort()) !== serviceBodyHash([...inference.data.backupRequestIds].sort())) return false;
        requestIds = [...inference.data.sourceRequestIds, ...inference.data.backupRequestIds];
        retainedSourceRequestId = inference.data.sourceRequestId;
      } else if (journal.version === 2 && Array.isArray(journal.requests)) {
        if (turn.dispatchState !== 'SENT') return false;
        const phases = ['DECIDE', 'REFINE', 'SYNTHESIZE', 'INITIAL_ADVANCED'] as const;
        const requests = journal.requests as Record<string, unknown>[];
        requestIds = [];
        for (const request of requests) {
          if (!request || typeof request !== 'object' || !phases.includes(request.phase as typeof phases[number])
            || request.dispatchCertainty !== 'SENT') return false;
          const requestId = deriveCompanionReadRequestId(turn.ownerId, turn.id, request.phase as typeof phases[number]);
          if (request.requestId !== requestId || requestIds.includes(requestId)) return false;
          requestIds.push(requestId);
        }
        if (!requestIds.length) return false;
      } else {
        if (turn.dispatchState !== 'SENT') return false;
        const legacyRequestId = deriveCompanionCapabilityRequestId(turn.ownerId, turn.id);
        if (journal.phase !== 'SENT' || journal.requestId !== legacyRequestId) return false;
        requestIds = [legacyRequestId];
      }
    }
    if (retainedSourceRequestId) return true;
    return this.qualificationRequestsSettled(requestIds, this.qualificationRequestProvider(manifest), this.prisma, manifest.pinnedRoute);
  }

  private qualificationFaultSourceRequestId(manifest: AiQualificationRuntimeConfig['manifest'],
    lane: 'OPERATOR' | 'COMPANION', ownerId: string, resourceId: string, admissionRequestId: string): string | undefined {
    const fault = manifest.qualificationFault;
    if (!fault || fault.lane !== lane) return undefined;
    if (fault.requestId !== admissionRequestId) return fault.requestId;
    return lane === 'COMPANION' ? deriveCompanionCapabilityRequestId(ownerId, resourceId)
      : deriveOperatorCapabilityRequestId(resourceId, 1);
  }

  private async qualificationFallbackSettled(claim: InferenceFallbackV1, requiredSourceRequestId: string): Promise<boolean> {
    if (claim.state !== 'COMPLETED' || claim.activeProvider !== 'openrouter' || claim.sourceRequestId !== requiredSourceRequestId
      || !claim.sourceRequestIds.includes(requiredSourceRequestId) || !claim.backupRequestIds.includes(claim.activeRequestId)) return false;
    const ids = [...claim.sourceRequestIds, ...claim.backupRequestIds];
    if (new Set(ids).size !== ids.length) return false;
    const requests = await this.prisma.aiProviderRequest.findMany({ where: { callerService: 'ai-service', requestId: { in: ids } },
      select: { requestId: true, provider: true, status: true,
        attempts: { select: { phase: true, dispatchState: true, settledAt: true, outcome: true } } } });
    const rows = new Map<string, any>();
    for (const request of requests) {
      if (typeof request.requestId !== 'string' || rows.has(request.requestId) || !ids.includes(request.requestId)) return false;
      rows.set(request.requestId, request);
    }
    if (rows.size !== ids.length) return false;
    for (const requestId of claim.sourceRequestIds) {
      const request = rows.get(requestId);
      if (requestId === requiredSourceRequestId) {
        const countAttempts = request?.attempts.filter((attempt: any) => attempt.phase === 'COUNT_TOKENS') ?? [];
        const generateAttempts = request?.attempts.filter((attempt: any) => attempt.phase === 'GENERATE') ?? [];
        const failure = generateAttempts[0]?.outcome;
        if (request?.provider !== 'gemini' || request.status !== 'UNKNOWN' || !countAttempts.length
          || countAttempts.some((attempt: any) => attempt.dispatchState !== 'SETTLED' || !attempt.settledAt)
          || generateAttempts.length !== 1 || generateAttempts[0].dispatchState !== 'UNKNOWN'
          || !generateAttempts[0].settledAt || typeof failure !== 'string'
          || !failure.startsWith('GENERATE_TRANSIENT_SERVER_ERROR_503') || !failure.includes('|ORIGIN=GEMINI|')
          || !failure.includes('|CERTAINTY=UNKNOWN')) return false;
      } else if (!this.isProviderRequestSettled(request, 'gemini')) return false;
    }
    for (const requestId of claim.backupRequestIds) {
      if (!this.isProviderRequestSettled(rows.get(requestId), 'openrouter')) return false;
    }
    return true;
  }

  private qualificationRequestProvider(manifest: AiQualificationRuntimeConfig['manifest']): 'gemini' | 'openrouter' | 'deepseek' {
    return manifest.qualificationProvider === 'OPENROUTER' ? 'openrouter'
      : manifest.qualificationProvider === 'DEEPSEEK' ? 'deepseek' : 'gemini';
  }

  private isProviderRequestSettled(request: any, provider: 'gemini' | 'openrouter'): boolean {
    if (!request || request.status !== 'SETTLED' || provider === 'openrouter' && request.provider !== 'openrouter'
      || !Array.isArray(request.attempts) || request.attempts.length === 0
      || request.attempts.some((attempt: any) => attempt.dispatchState !== 'SETTLED' || !attempt.settledAt)
      || !request.attempts.some((attempt: any) => attempt.phase === 'GENERATE')) return false;
    return provider === 'openrouter' || request.attempts.some((attempt: any) => attempt.phase === 'COUNT_TOKENS');
  }

  private isDeepSeekQualificationRequestSettled(request: any,
    pinnedRoute?: AiQualificationRuntimeConfig['manifest']['pinnedRoute']): boolean {
    if (!request || request.provider !== 'deepseek' || request.status !== 'SETTLED'
      || !pinnedRoute || request.model !== pinnedRoute.model || request.projectId !== pinnedRoute.projectId
      || request.profileVersion !== pinnedRoute.profileVersion || !Array.isArray(request.attempts)
      || request.attempts.length !== 1) return false;
    const [attempt] = request.attempts;
    return attempt.phase === 'GENERATE' && attempt.dispatchState === 'SETTLED' && Boolean(attempt.settledAt)
      && safeCount(attempt.observedUsdMicros) !== undefined && typeof attempt.outcome === 'string'
      && !/(?:^|\|)LIMIT_EXCEEDED(?:\||$)/u.test(attempt.outcome)
      && /^SETTLED\|DEEPSEEK\|COST=(?:REPORTED|ESTIMATED)(?:\||$)/u.test(attempt.outcome);
  }

  private async qualificationRequestsSettled(requestIds: string[], provider: 'gemini' | 'openrouter' | 'deepseek' = 'gemini',
    store: Pick<PrismaService, 'aiProviderRequest'> = this.prisma,
    pinnedRoute?: AiQualificationRuntimeConfig['manifest']['pinnedRoute']): Promise<boolean> {
    for (const requestId of requestIds) {
      const request = await store.aiProviderRequest.findFirst({ where: { callerService: 'ai-service', requestId },
        select: { provider: true, status: true, ...(provider === 'deepseek' ? { model: true, projectId: true, profileVersion: true } : {}),
          attempts: { select: { phase: true, dispatchState: true, settledAt: true,
            ...(provider === 'deepseek' ? { observedUsdMicros: true, outcome: true } : {}) } } } });
      if (provider === 'deepseek') {
        if (!this.isDeepSeekQualificationRequestSettled(request, pinnedRoute)) return false;
      } else if (provider === 'openrouter') {
        if (!this.isProviderRequestSettled(request, provider)) return false;
      } else if (!request || request.provider === 'openrouter' || request.status !== 'SETTLED'
        || request.attempts.length < 2 || !request.attempts.every(attempt => attempt.dispatchState === 'SETTLED' && attempt.settledAt !== null)
        || !request.attempts.some(attempt => attempt.phase === 'COUNT_TOKENS')
        || !request.attempts.some(attempt => attempt.phase === 'GENERATE')) return false;
    }
    return true;
  }

  private async executeCurrentJob(job: AiBackgroundJob,
    row: { deliveryRevision: number; deliveryState: string | null; nextAttemptAt: Date }, heartbeat?: WorkerSource['heartbeat'],
    qualification = false, parentSignal?: AbortSignal, decoupled = false): Promise<'ACK'> {
    if (row.deliveryState === 'CLAIMED' && await this.hasLiveBinding(job)) return 'ACK';
    if (row.deliveryState === 'RETRY_WAIT' && row.nextAttemptAt > new Date()) return 'ACK';
    parentSignal?.throwIfAborted();

    const lease = job.kind === 'RUN_OPERATOR' ? await this.tasks.claim(job.targetId, job, qualification)
      : await this.companion.claim(job.targetId, job, qualification);
    if (!lease) {
      if (qualification) throw new Error('QUALIFICATION_CLAIM_NOT_AVAILABLE');
      if (await this.hasLiveBinding(job)) return 'ACK';
      if (!await this.deferUnclaimed(job, 'CLAIM_NOT_AVAILABLE')) throw new Error('BACKGROUND_DEFER_NOT_DURABLE');
      return 'ACK';
    }
    if (qualification && parentSignal?.aborted) {
      if (await this.cancelExactQualificationClaim(job, lease)) throw new Error('QUALIFICATION_ABORTED');
      throw new Error('QUALIFICATION_ABORT_UNCERTAIN');
    }
    const leaseMs = job.kind === 'RUN_OPERATOR' ? this.tasks.policy.leaseMs : this.companion.config.leaseMs;
    const maxSlots = Math.min(browserLiveSession() ? 1 : 2, this.tasks.policy.maxSlots, this.companion.config.maxSlots);
    const usePolicyPermits = typeof (this.permits as unknown as Record<string, unknown>).reserveWithPolicy === 'function';
    const conversationId = usePolicyPermits && job.kind === 'RUN_COMPANION'
      ? await this.readOnlyUnifiedPermitConversation(lease as CompanionLease) : undefined;
    const permit: BackgroundWorkerPermit = { ownerId: lease.ownerId, targetId: job.targetId,
      leaseToken: lease.leaseToken, writerGeneration: lease.writerGeneration,
      ...(conversationId ? { conversationId } : {}) };
    const detachReadOnlyUnified = decoupled && conversationId !== undefined;
    const authorityCap = usePolicyPermits
      ? await this.prisma.aiRuntimeAuthority?.findUnique?.({
          where: { id: 'ai' },
          select: { capacityPolicy: true, capacityRevision: true },
        })
      : null;
    const basePolicy = loadAuthorityCapacityPolicy(authorityCap);
    const interactivePolicy = {
      ...basePolicy,
      interactiveReservedSlots: Math.max(1, Math.min(basePolicy.interactiveReservedSlots, maxSlots)),
      leaseMs,
    };
    const releaseInteractivePermit = () =>
      usePolicyPermits
        ? this.permits.releaseWithPolicy(permit, interactivePolicy, 'INTERACTIVE').catch(() => undefined)
        : this.permits.release(permit).catch(() => undefined);
    let reserved = false;
    try {
      if (usePolicyPermits) {
        const policyReserve = await this.permits.reserveWithPolicy(permit, interactivePolicy, 'INTERACTIVE');
        reserved = policyReserve.acquired;
      } else {
        reserved = await this.permits.reserve(permit, maxSlots, leaseMs);
      }
    }
    catch {
      await releaseInteractivePermit();
      if (qualification) {
        const stopped = await this.cancelExactQualificationClaim(job, lease);
        throw new Error(stopped ? 'QUALIFICATION_PERMIT_UNAVAILABLE' : 'QUALIFICATION_PERMIT_UNCERTAIN');
      }
      if (!await this.deferClaim(job, lease, 'WORKER_PERMIT_UNAVAILABLE')) throw new Error('BACKGROUND_DEFER_NOT_DURABLE');
      return 'ACK';
    }
    if (!reserved) {
      if (qualification) {
        const stopped = await this.cancelExactQualificationClaim(job, lease);
        throw new Error(stopped ? 'QUALIFICATION_CAPACITY_BUSY' : 'QUALIFICATION_CAPACITY_UNCERTAIN');
      }
      if (!await this.deferClaim(job, lease, 'WORKER_CAPACITY_BUSY')) throw new Error('BACKGROUND_DEFER_NOT_DURABLE');
      return 'ACK';
    }
    if (qualification && parentSignal?.aborted) {
      await releaseInteractivePermit();
      if (await this.cancelExactQualificationClaim(job, lease)) throw new Error('QUALIFICATION_ABORTED');
      throw new Error('QUALIFICATION_ABORT_UNCERTAIN');
    }

    let started: { started: boolean; exhausted?: boolean; activeDeadlineAt?: Date };
    try {
      started = job.kind === 'RUN_OPERATOR'
        ? await this.tasks.startBackgroundExecution(lease as OperatorLease, job)
        : await this.companion.startBackgroundExecution(lease as CompanionLease, job);
    } catch (error) {
      await releaseInteractivePermit();
      if (qualification) {
        const stopped = await this.cancelExactQualificationClaim(job, lease);
        throw new Error(stopped ? 'QUALIFICATION_START_FAILED' : 'QUALIFICATION_START_UNCERTAIN');
      }
      throw error;
    }
    if (!started.started) {
      await releaseInteractivePermit();
      if (qualification) {
        const stopped = await this.cancelExactQualificationClaim(job, lease);
        throw new Error(stopped ? 'QUALIFICATION_CLAIM_NOT_CURRENT' : 'QUALIFICATION_CLAIM_UNCERTAIN');
      }
      if (started.exhausted || await this.hasLiveBinding(job)) return 'ACK';
      if (!await this.deferUnclaimed(job, 'CLAIM_NOT_CURRENT')) throw new Error('BACKGROUND_DEFER_NOT_DURABLE');
      return 'ACK';
    }
    if (parentSignal?.aborted) {
      await releaseInteractivePermit();
      if (qualification && await this.cancelExactQualificationClaim(job, lease)) throw new Error('QUALIFICATION_ABORTED');
      if (qualification) throw new Error('QUALIFICATION_ABORT_UNCERTAIN');
      parentSignal.throwIfAborted();
    }

    const controller = new AbortController();
    const run = async (): Promise<'ACK'> => {
      const runSignal = parentSignal ? AbortSignal.any([controller.signal, parentSignal]) : controller.signal;
      const finishRenewal = this.renewLease(
        job,
        lease,
        permit,
        leaseMs,
        detachReadOnlyUnified ? undefined : heartbeat,
        controller,
        usePolicyPermits ? interactivePolicy : undefined,
      );
      try {
        if (job.kind === 'RUN_OPERATOR') await this.operatorRunner.runClaimed(lease as OperatorLease, runSignal);
        else if (await this.companion.runClaimed(lease as CompanionLease, runSignal, started.activeDeadlineAt!, job) === 'DEFERRED') return 'ACK';
        if (await this.hasLiveBinding(job)) {
          if (qualification) throw new Error('QUALIFICATION_RESULT_UNCERTAIN');
          return 'ACK';
        }
        if (qualification && !await this.qualificationResultSettled(job, this.qualificationRuntime!.manifest)) {
          throw new Error('QUALIFICATION_RESULT_UNCERTAIN');
        }
        const recovered = qualification ? undefined : await this.recovery?.afterRun(job, lease);
        if (recovered === 'HOLD') throw new Error('BACKGROUND_RECOVERY_NOT_DURABLE');
        if (recovered === 'HANDLED') return 'ACK';
        if (!await this.completeClaim(job, lease)) throw new Error('BACKGROUND_RESULT_NOT_DURABLE');
        return 'ACK';
      } catch (error) {
        if (qualification && parentSignal?.aborted) {
          if (await this.cancelExactQualificationClaim(job, lease)) throw new Error('QUALIFICATION_ABORTED');
          throw new Error('QUALIFICATION_ABORT_UNCERTAIN');
        }
        if (qualification) await this.cancelExactQualificationClaim(job, lease);
        throw error;
      } finally {
        await finishRenewal();
        await releaseInteractivePermit();
      }
    };
    if (detachReadOnlyUnified) {
      const handleId = `${job.targetId}:${lease.leaseToken}:${lease.writerGeneration}`;
      const promise = run().catch(() => {
        console.warn(JSON.stringify({ event: 'ai.companion_execution.recovery_required', jobId: job.jobId }));
      }).finally(() => {
        if (this.activeCompanionHandles.get(handleId)?.controller === controller) this.activeCompanionHandles.delete(handleId);
      });
      this.activeCompanionHandles.set(handleId, { controller, promise });
      return 'ACK';
    }
    await run();
    return 'ACK';
  }

  private async readOnlyUnifiedPermitConversation(lease: CompanionLease): Promise<string | undefined> {
    try {
      const turn = await this.prisma.learningCompanionTurn.findUnique({ where: { id: lease.turnId }, select: {
        ownerId: true, conversationId: true, leaseToken: true, writerGeneration: true, status: true, input: true,
        conversation: { select: { engineVersion: true } },
      } });
      return turn && turn.ownerId === lease.ownerId && turn.conversationId === lease.conversationId
        && turn.leaseToken === lease.leaseToken && turn.writerGeneration === lease.writerGeneration && turn.status === 'RUNNING'
        && isReadOnlyUnifiedCompanionTurn(turn) ? turn.conversationId : undefined;
    } catch {
      return undefined;
    }
  }

  private validSource(source: WorkerSource): boolean {
    return ['ai.background.jobs.v2', 'ai.background.jobs.v2.retry-30s', 'ai.background.jobs.v2.retry-30s-2', 'ai.background.jobs.v2.dlq'].includes(source.topic)
      && Number.isSafeInteger(source.partition) && source.partition >= 0
      && /^(0|[1-9][0-9]{0,19})$/u.test(source.offset);
  }

  private async quarantine(encoded: string, source: WorkerSource, reasonCode: string, traceId?: string): Promise<'ACK'> {
    await this.prisma.aiJobQuarantine.createMany({ data: { sourceTopic: source.topic, sourcePartition: source.partition,
      sourceOffset: source.offset, payloadHash: serviceBodyHash(encoded), reasonCode,
      ...(safeTraceId(traceId ?? source.traceId) ? { traceId: safeTraceId(traceId ?? source.traceId) } : {}),
    }, skipDuplicates: true });
    return 'ACK';
  }

  private renewLease(job: AiBackgroundJob, lease: OperatorLease | CompanionLease, permit: BackgroundWorkerPermit,
    leaseMs: number, heartbeat: WorkerSource['heartbeat'], controller: AbortController,
    interactivePolicy?: typeof DEFAULT_CAPACITY_POLICY): () => Promise<void> {
    let renewal: Promise<void> | undefined;
    const timer = setInterval(() => {
      if (renewal) return;
      renewal = (async () => {
        const renewed = interactivePolicy && typeof (this.permits as unknown as Record<string, unknown>).renewWithPolicy === 'function'
          ? (await this.permits.renewWithPolicy(permit, interactivePolicy, 'INTERACTIVE')).renewed
          : await this.permits.renew(permit, leaseMs);
        if (!await this.leaseIsCurrent(job, lease) || !renewed) {
          throw new Error('BACKGROUND_LEASE_RENEWAL_FAILED');
        }
        await heartbeat?.();
      })().catch(() => controller.abort(new Error('BACKGROUND_LEASE_RENEWAL_FAILED')))
        .finally(() => { renewal = undefined; });
    }, Math.max(1, Math.min(5_000, Math.floor(leaseMs / 3))));
    timer.unref();
    return async () => { clearInterval(timer); await renewal; };
  }

  private async leaseIsCurrent(job: AiBackgroundJob, lease: OperatorLease | CompanionLease): Promise<boolean> {
    const [authority, rawTarget] = await Promise.all([this.prisma.aiRuntimeAuthority.findUnique({ where: { id: 'ai' }, select: { generation: true, state: true } }),
      job.kind === 'RUN_OPERATOR'
        ? this.prisma.learningOperatorTask.findUnique({ where: { id: job.targetId }, select: {
          backgroundRevision: true, writerGeneration: true, leaseToken: true, workerSlot: true, leaseUntil: true,
          status: true, expiresAt: true, profileVersion: true } })
        : this.prisma.learningCompanionTurn.findUnique({ where: { id: job.targetId }, select: {
          backgroundRevision: true, writerGeneration: true, leaseToken: true, workerSlot: true, leaseUntil: true,
          status: true, payloadExpiresAt: true, conversation: { select: { status: true, profileVersion: true, payloadExpiresAt: true } } } })]);
    const target = rawTarget as any;
    const now = new Date();
    if (authority?.state !== 'ACTIVE' || authority.generation !== job.writerGeneration || !target
      || target.writerGeneration !== lease.writerGeneration || target.leaseToken !== lease.leaseToken
      || target.workerSlot !== lease.workerSlot || !target.leaseUntil || target.leaseUntil <= now
      || target.backgroundRevision !== job.targetRevision || Date.parse(job.expiresAt) <= now.getTime()) return false;
    return job.kind === 'RUN_OPERATOR'
      ? (target.status === 'RUNNING' || target.status === 'APPLY_QUEUED' || target.status === 'VERIFYING')
        && target.profileVersion === job.profileVersion && target.expiresAt > now
      : target.status === 'RUNNING' && target.payloadExpiresAt > now
        && target.conversation.status === 'ACTIVE' && target.conversation.profileVersion === job.profileVersion
        && target.conversation.payloadExpiresAt > now;
  }

  private async hasLiveBinding(job: AiBackgroundJob): Promise<boolean> {
    const row = await this.prisma.aiAgentJobOutbox.findUnique({ where: { id: job.jobId } });
    if (!row || row.deliveryState !== 'CLAIMED' || row.boundLeaseToken === null
      || row.boundWriterGeneration !== job.writerGeneration || !backgroundJobRefsMatch(row, job)) return false;
    const [authority, rawTarget] = await Promise.all([this.prisma.aiRuntimeAuthority.findUnique({ where: { id: 'ai' }, select: { generation: true, state: true } }),
      job.kind === 'RUN_OPERATOR'
        ? this.prisma.learningOperatorTask.findUnique({ where: { id: job.targetId }, select: {
          backgroundRevision: true, writerGeneration: true, leaseToken: true, workerSlot: true, leaseUntil: true,
          status: true, expiresAt: true, profileVersion: true } })
        : this.prisma.learningCompanionTurn.findUnique({ where: { id: job.targetId }, select: {
          backgroundRevision: true, writerGeneration: true, leaseToken: true, workerSlot: true, leaseUntil: true,
          status: true, payloadExpiresAt: true, conversation: { select: { status: true, profileVersion: true, payloadExpiresAt: true } } } })]);
    const target = rawTarget as any;
    const now = new Date();
    if (authority?.state !== 'ACTIVE' || authority.generation !== job.writerGeneration || !target
      || target.writerGeneration !== job.writerGeneration || target.leaseToken !== row.boundLeaseToken
      || target.workerSlot === null || target.workerSlot === undefined || !target.leaseUntil || target.leaseUntil <= now
      || target.backgroundRevision !== job.targetRevision || Date.parse(job.expiresAt) <= now.getTime()) return false;
    return job.kind === 'RUN_OPERATOR'
      ? (target.status === 'RUNNING' || target.status === 'APPLY_QUEUED' || target.status === 'VERIFYING')
        && target.profileVersion === job.profileVersion && target.expiresAt > now
      : target.status === 'RUNNING' && target.payloadExpiresAt > now
        && target.conversation.status === 'ACTIVE' && target.conversation.profileVersion === job.profileVersion
        && target.conversation.payloadExpiresAt > now;
  }

  private async deferClaim(job: AiBackgroundJob, lease: OperatorLease | CompanionLease, reason: string): Promise<boolean> {
    return job.kind === 'RUN_OPERATOR'
      ? this.tasks.deferBackgroundClaim(lease as OperatorLease, job, reason)
      : this.companion.deferBackgroundClaim(lease as CompanionLease, job, reason);
  }

  private async deferUnclaimed(job: AiBackgroundJob, reason: string): Promise<boolean> {
    return this.prisma.$transaction(async tx => {
      await operatorAdmissionLock(tx);
      const target = (job.kind === 'RUN_OPERATOR'
        ? await tx.learningOperatorTask.findUnique({ where: { id: job.targetId }, select: {
          backgroundRevision: true, writerGeneration: true, leaseToken: true, workerSlot: true, leaseUntil: true,
          status: true, expiresAt: true, profileVersion: true } })
        : await tx.learningCompanionTurn.findUnique({ where: { id: job.targetId }, select: {
          backgroundRevision: true, writerGeneration: true, leaseToken: true, workerSlot: true, leaseUntil: true,
          status: true, dispatchState: true, payloadExpiresAt: true,
          conversation: { select: { status: true, profileVersion: true, payloadExpiresAt: true } } } })) as any;
      const row = await lockBackgroundJob(tx, job);
      if (!row) return false;
      if (row.deliveryState === 'COMPLETE' || row.deliveryState === 'DEAD_LETTER') return true;
      const now = new Date();
      const active = await tx.aiRuntimeAuthority.findUnique({ where: { id: 'ai' }, select: { generation: true, state: true } });
      const currentTarget = target && target.writerGeneration === job.writerGeneration && target.backgroundRevision === job.targetRevision
        && Date.parse(job.expiresAt) > now.getTime()
        && (job.kind === 'RUN_OPERATOR'
          ? target.profileVersion === job.profileVersion && target.expiresAt > now
          : target.payloadExpiresAt > now && target.conversation.status === 'ACTIVE'
            && target.conversation.profileVersion === job.profileVersion && target.conversation.payloadExpiresAt > now);
      const terminal = !currentTarget || (job.kind === 'RUN_OPERATOR'
        ? !['QUEUED', 'RUNNING', 'APPLY_QUEUED', 'VERIFYING'].includes(target.status)
        : !['QUEUED', 'RUNNING'].includes(target.status) || target.dispatchState === 'UNKNOWN');
      if (terminal) {
        await tx.aiAgentJobOutbox.update({ where: { id: row.id }, data: { deliveryState: 'COMPLETE',
          boundLeaseToken: null, boundWriterGeneration: null,
          lastErrorCode: job.kind === 'RUN_COMPANION' && target?.dispatchState === 'UNKNOWN' ? 'UNKNOWN_OUTCOME' : 'TARGET_NOT_CURRENT' } });
        return true;
      }
      if (active?.state !== 'ACTIVE' || active.generation !== job.writerGeneration) {
        const generationChanged = active?.generation !== undefined && active.generation !== job.writerGeneration;
        await tx.aiAgentJobOutbox.update({ where: { id: row.id }, data: { deliveryState: 'RETRY_WAIT',
          nextAttemptAt: generationChanged ? new Date(job.expiresAt) : new Date(now.getTime() + EXECUTION_RETRY_MS),
          boundLeaseToken: null, boundWriterGeneration: null,
          lastErrorCode: generationChanged ? 'GENERATION_RECOVERY_REQUIRED' : 'RUNTIME_AUTHORITY_UNAVAILABLE' } });
        return true;
      }
      if (row.deliveryState === 'CLAIMED' && row.boundLeaseToken !== null && row.boundWriterGeneration === job.writerGeneration) {
        if (active?.state === 'ACTIVE' && active.generation === job.writerGeneration && target
          && target.writerGeneration === job.writerGeneration && target.leaseToken === row.boundLeaseToken
          && target.workerSlot !== null && target.workerSlot !== undefined && target.leaseUntil && target.leaseUntil > now
          && target.backgroundRevision === job.targetRevision
          && (job.kind === 'RUN_OPERATOR'
            ? activeOperatorStatuses.includes(target.status) && target.profileVersion === job.profileVersion && target.expiresAt > now
            : target.status === 'RUNNING' && target.payloadExpiresAt > now && target.conversation.status === 'ACTIVE'
              && target.conversation.profileVersion === job.profileVersion && target.conversation.payloadExpiresAt > now)) return true;
      }
      const retryDelayMs = reason === 'CLAIM_NOT_AVAILABLE' ? 5_000 : EXECUTION_RETRY_MS;
      await tx.aiAgentJobOutbox.update({ where: { id: row.id }, data: { deliveryState: 'RETRY_WAIT',
        nextAttemptAt: new Date(Date.now() + retryDelayMs), boundLeaseToken: null, boundWriterGeneration: null,
        lastErrorCode: reason } });
      return true;
    }, { timeout: 15_000 });
  }

  private async completeClaim(job: AiBackgroundJob, lease: OperatorLease | CompanionLease): Promise<boolean> {
    return this.prisma.$transaction(async tx => {
      await operatorAdmissionLock(tx);
      const target = job.kind === 'RUN_OPERATOR'
        ? await tx.learningOperatorTask.findUnique({ where: { id: job.targetId } })
        : await tx.learningCompanionTurn.findUnique({ where: { id: job.targetId }, include: { conversation: true } });
      const row = await lockBackgroundJob(tx, job);
      if (!row || row.deliveryState !== 'CLAIMED' || row.boundLeaseToken !== lease.leaseToken
        || row.boundWriterGeneration !== lease.writerGeneration) return false;
      if (target && (job.kind === 'RUN_COMPANION' || target.status === 'COMPLETED')) {
        const turn = target as any;
        const companionLease = lease as CompanionLease;
        const authority = await tx.aiRuntimeAuthority.findUnique({ where: { id: 'ai' }, select: { generation: true, state: true } });
        if (authority?.state !== 'ACTIVE' || authority.generation !== job.writerGeneration
          || turn.writerGeneration !== lease.writerGeneration || turn.writerGeneration !== job.writerGeneration
          || turn.backgroundRevision !== job.targetRevision
          || turn.leaseToken !== lease.leaseToken + (job.kind === 'RUN_COMPANION' ? 1 : 0)
          || turn.workerSlot != null || turn.leaseUntil !== null || turn.ownerId !== lease.ownerId) return false;
        if (job.kind === 'RUN_OPERATOR' ? turn.profileVersion !== job.profileVersion
          : turn.conversationId !== companionLease.conversationId || turn.conversation?.id !== turn.conversationId
          || turn.conversation?.ownerId !== turn.ownerId || turn.conversation?.profileVersion !== job.profileVersion
          || !['COMPLETED', 'FAILED', 'CANCELLED', 'UNKNOWN'].includes(turn.status)) return false;
      }
      if (target && target.leaseToken === lease.leaseToken && target.workerSlot !== null && target.workerSlot !== undefined
        && (job.kind === 'RUN_OPERATOR' ? activeOperatorStatuses.includes(target.status) : target.status === 'RUNNING')) return false;
      await tx.aiAgentJobOutbox.update({ where: { id: row.id }, data: {
        deliveryState: 'COMPLETE', boundLeaseToken: null, boundWriterGeneration: null, lastErrorCode: null,
      } });
      return true;
    }, { timeout: 15_000 });
  }
}
