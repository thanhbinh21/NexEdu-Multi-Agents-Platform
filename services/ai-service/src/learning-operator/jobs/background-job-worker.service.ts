import { serviceBodyHash } from '@lms/nestjs-common';
import { AI_BACKGROUND_MAX_ENVELOPE_BYTES, parseAiBackgroundJobEnvelope, type AiBackgroundJob, type AiBackgroundJobEnvelope } from '@lms/types';
import { createAiBackgroundConsumer } from '@lms/kafka-client';
import type { OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import type { Prisma } from '../../generated/prisma/index.js';
import type { PrismaService } from '../../infrastructure/prisma/prisma.service.js';
import { CompanionService, type CompanionLease } from '../../learning-companion/companion.service.js';
import { operatorAdmissionLock, OperatorTaskService, type OperatorLease } from '../operator-task.service.js';
import { OperatorRunnerService } from '../operator-runner.service.js';
import { RedisBackgroundWorkerPermitStore, type BackgroundWorkerPermit } from './background-worker-permit.store.js';
import { backgroundJobRefsMatch, lockBackgroundJob } from './background-job-claim.js';
import type { BackgroundJobRecoveryService } from './background-job-recovery.service.js';
import { canConsumeAiJobs, resolveAiProcessRole, type AiProcessRole } from '../../process-role.js';
import { AI_BACKGROUND_TOPICS } from './background-job-outbox.js';

type WorkerSource = { topic: string; partition: number; offset: string; heartbeat?: () => Promise<void>; traceId?: string };
const EXECUTION_RETRY_MS = 30_000;
const safeTraceId = (value: unknown): string | undefined => typeof value === 'string'
  && /^[A-Za-z0-9][A-Za-z0-9._:-]{0,127}$/u.test(value) ? value : undefined;
const activeOperatorStatuses = ['RUNNING', 'APPLY_QUEUED', 'VERIFYING'];

export class BackgroundJobWorkerService implements OnModuleInit, OnModuleDestroy {
  private consumer?: Awaited<ReturnType<typeof createAiBackgroundConsumer>>;
  private stopping = false;
  constructor(private readonly prisma: PrismaService, private readonly tasks: OperatorTaskService,
    private readonly companion: CompanionService, private readonly operatorRunner: OperatorRunnerService,
    private readonly permits = new RedisBackgroundWorkerPermitStore(),
    private readonly recovery?: Pick<BackgroundJobRecoveryService, 'afterRun'>,
    private readonly role: AiProcessRole = resolveAiProcessRole(),
    private readonly consumerFactory: typeof createAiBackgroundConsumer = createAiBackgroundConsumer) {}

  async onModuleInit(): Promise<void> {
    if (!canConsumeAiJobs(this.role)) return;
    if (!process.env.KAFKA_BROKER) throw new Error('AI_WORKER_KAFKA_REQUIRED');
    const consumer = await this.consumerFactory('ai-background-worker-v2');
    this.consumer = consumer;
    try {
      for (const topic of [AI_BACKGROUND_TOPICS.jobs, AI_BACKGROUND_TOPICS.retry, AI_BACKGROUND_TOPICS.retry2,
        AI_BACKGROUND_TOPICS.dlq]) await consumer.subscribe({ topic, fromBeginning: false });
      await consumer.run({ autoCommit: false, eachBatchAutoResolve: false, partitionsConsumedConcurrently: 2,
        eachBatch: async ({ batch, resolveOffset, heartbeat, isRunning, isStale }) => {
          for (const message of batch.messages) {
            if (this.stopping || !isRunning() || isStale()) break;
            await heartbeat();
            const traceHeader = message.headers?.['x-trace-id'];
            const traceId = Array.isArray(traceHeader) ? traceHeader[0] : traceHeader;
            const result = await this.handle(message.value?.toString('utf8') ?? '', {
              topic: batch.topic, partition: batch.partition, offset: message.offset, heartbeat,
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
    } catch {
      this.consumer = undefined;
      await consumer.disconnect().catch(() => undefined);
      throw new Error('AI_WORKER_CONSUMER_START_FAILED');
    }
  }

  async onModuleDestroy(): Promise<void> {
    this.stopping = true;
    const consumer = this.consumer;
    this.consumer = undefined;
    if (consumer) {
      await consumer.stop().catch(() => undefined);
      await consumer.disconnect().catch(() => undefined);
    }
  }

  async handle(encoded: string, source: WorkerSource): Promise<'ACK'> {
    if (!this.validSource(source)) throw new Error('INVALID_BACKGROUND_SOURCE');
    let envelope: AiBackgroundJobEnvelope;
    try { envelope = parseAiBackgroundJobEnvelope(encoded); }
    catch (error) {
      const reason = error instanceof Error && error.message === 'AI_BACKGROUND_ENVELOPE_TOO_LARGE'
        ? 'AI_BACKGROUND_ENVELOPE_TOO_LARGE' : 'INVALID_BACKGROUND_ENVELOPE';
      return this.quarantine(encoded, source, reason);
    }
    if (envelope.event_type !== source.topic) return this.quarantine(encoded, source, 'BACKGROUND_TOPIC_MISMATCH', envelope.trace_id);
    const job = envelope.data;
    const row = await this.prisma.aiAgentJobOutbox.findUnique({ where: { id: job.jobId } });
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
    if (row.deliveryState === 'CLAIMED' && await this.hasLiveBinding(job)) return 'ACK';
    if (row.deliveryState === 'RETRY_WAIT' && row.nextAttemptAt > new Date()) return 'ACK';

    const lease = job.kind === 'RUN_OPERATOR' ? await this.tasks.claim(job.targetId, job)
      : await this.companion.claim(job.targetId, job);
    if (!lease) {
      if (await this.hasLiveBinding(job)) return 'ACK';
      if (!await this.deferUnclaimed(job, 'CLAIM_NOT_AVAILABLE')) throw new Error('BACKGROUND_DEFER_NOT_DURABLE');
      return 'ACK';
    }
    const permit: BackgroundWorkerPermit = { ownerId: lease.ownerId, targetId: job.targetId,
      leaseToken: lease.leaseToken, writerGeneration: lease.writerGeneration };
    const leaseMs = job.kind === 'RUN_OPERATOR' ? this.tasks.policy.leaseMs : this.companion.config.leaseMs;
    const maxSlots = Math.min(2, this.tasks.policy.maxSlots, this.companion.config.maxSlots);
    let reserved = false;
    try { reserved = await this.permits.reserve(permit, maxSlots, leaseMs); }
    catch {
      await this.permits.release(permit).catch(() => undefined);
      if (!await this.deferClaim(job, lease, 'WORKER_PERMIT_UNAVAILABLE')) throw new Error('BACKGROUND_DEFER_NOT_DURABLE');
      return 'ACK';
    }
    if (!reserved) {
      if (!await this.deferClaim(job, lease, 'WORKER_CAPACITY_BUSY')) throw new Error('BACKGROUND_DEFER_NOT_DURABLE');
      return 'ACK';
    }

    let started: { started: boolean; exhausted?: boolean; activeDeadlineAt?: Date };
    try {
      started = job.kind === 'RUN_OPERATOR'
        ? await this.tasks.startBackgroundExecution(lease as OperatorLease, job)
        : await this.companion.startBackgroundExecution(lease as CompanionLease, job);
    } catch (error) {
      await this.permits.release(permit).catch(() => undefined);
      throw error;
    }
    if (!started.started) {
      await this.permits.release(permit).catch(() => undefined);
      if (started.exhausted || await this.hasLiveBinding(job)) return 'ACK';
      if (!await this.deferUnclaimed(job, 'CLAIM_NOT_CURRENT')) throw new Error('BACKGROUND_DEFER_NOT_DURABLE');
      return 'ACK';
    }

    const controller = new AbortController();
    const finishRenewal = this.renewLease(job, lease, permit, leaseMs, source.heartbeat, controller);
    try {
      if (job.kind === 'RUN_OPERATOR') await this.operatorRunner.runClaimed(lease as OperatorLease, controller.signal);
      else await this.companion.runClaimed(lease as CompanionLease, controller.signal, started.activeDeadlineAt!);
      if (await this.hasLiveBinding(job)) return 'ACK';
      const recovered = await this.recovery?.afterRun(job, lease);
      if (recovered === 'HOLD') throw new Error('BACKGROUND_RECOVERY_NOT_DURABLE');
      if (recovered === 'HANDLED') return 'ACK';
      if (!await this.completeClaim(job, lease)) throw new Error('BACKGROUND_RESULT_NOT_DURABLE');
      return 'ACK';
    } finally {
      await finishRenewal();
      await this.permits.release(permit).catch(() => undefined);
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
    leaseMs: number, heartbeat: WorkerSource['heartbeat'], controller: AbortController): () => Promise<void> {
    let renewal: Promise<void> | undefined;
    const timer = setInterval(() => {
      if (renewal) return;
      renewal = (async () => {
        if (!await this.leaseIsCurrent(job, lease) || !await this.permits.renew(permit, leaseMs)) {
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
      await tx.aiAgentJobOutbox.update({ where: { id: row.id }, data: { deliveryState: 'RETRY_WAIT',
        nextAttemptAt: new Date(Date.now() + EXECUTION_RETRY_MS), boundLeaseToken: null, boundWriterGeneration: null,
        lastErrorCode: reason } });
      return true;
    }, { timeout: 15_000 });
  }

  private async completeClaim(job: AiBackgroundJob, lease: OperatorLease | CompanionLease): Promise<boolean> {
    return this.prisma.$transaction(async tx => {
      await operatorAdmissionLock(tx);
      const target = job.kind === 'RUN_OPERATOR'
        ? await tx.learningOperatorTask.findUnique({ where: { id: job.targetId }, select: { leaseToken: true, workerSlot: true, status: true } })
        : await tx.learningCompanionTurn.findUnique({ where: { id: job.targetId }, select: { leaseToken: true, workerSlot: true, status: true } });
      const row = await lockBackgroundJob(tx, job);
      if (!row || row.deliveryState !== 'CLAIMED' || row.boundLeaseToken !== lease.leaseToken
        || row.boundWriterGeneration !== lease.writerGeneration) return false;
      if (target && target.leaseToken === lease.leaseToken && target.workerSlot !== null && target.workerSlot !== undefined
        && (job.kind === 'RUN_OPERATOR' ? activeOperatorStatuses.includes(target.status) : target.status === 'RUNNING')) return false;
      await tx.aiAgentJobOutbox.update({ where: { id: row.id }, data: {
        deliveryState: 'COMPLETE', boundLeaseToken: null, boundWriterGeneration: null, lastErrorCode: null,
      } });
      return true;
    }, { timeout: 15_000 });
  }
}
