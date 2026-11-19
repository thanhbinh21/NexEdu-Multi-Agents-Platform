import { Injectable, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { AI_AGENT_JOBS_RETRY, consumeTopicRoutes, createConsumer, createProducer, publishEvent, TOPICS } from '@lms/kafka-client';
import type { Consumer, Producer } from '@lms/kafka-client';
import { aiAgentJobSchema, type AiAgentJob } from '@lms/types';
import { randomUUID } from 'node:crypto';
import { serviceBodyHash } from '@lms/nestjs-common';
import { PrismaService } from '../../infrastructure/prisma/prisma.service.js';
import { OperatorTaskService } from '../operator-task.service.js';
import { RemoteOperatorWriteBoundary } from '../remote-operator-write.boundary.js';
import { completeOwnerReconcile, failOwnerReconcile, ownerReconcileDedupeKey, retryOwnerReconcile } from './agent-job-outbox.js';
import { canConsumeAiJobs, canDispatchAiJobs, isAiQualificationRuntime, resolveAiProcessRole } from '../../process-role.js';

const POLL_INTERVAL_MS = 5_000;
const PUBLISH_LEASE_MS = 30_000;
const DELIVERY_TIMEOUT_MS = 120_000;
const BATCH_SIZE = 20;
const MAX_RECOVERY_ATTEMPTS = AI_AGENT_JOBS_RETRY.retryChain.length + 1;

@Injectable()
export class AgentJobOutboxService implements OnModuleInit, OnModuleDestroy {
  private timer: NodeJS.Timeout | null = null;
  private producer: Producer | null = null;
  private consumer: Consumer | null = null;
  private producerConnecting: Promise<void> | null = null;
  private consumerConnecting: Promise<void> | null = null;
  private publishing = false;

  constructor(
    private readonly prisma: PrismaService,
    private readonly tasks: OperatorTaskService,
    private readonly boundary: RemoteOperatorWriteBoundary,
  ) {}

  async onModuleInit(): Promise<void> {
    if (isAiQualificationRuntime() || process.env.NEXEDU_AGENT_BROWSER_LIVE_JSON !== undefined) return;
    const role = resolveAiProcessRole();
    if (!canDispatchAiJobs(role) && !canConsumeAiJobs(role)) return;
    if (!process.env.KAFKA_BROKER) throw new Error('AI_AGENT_OUTBOX_KAFKA_REQUIRED');
    if (canDispatchAiJobs(role)) await this.ensureProducer();
    if (canConsumeAiJobs(role)) await this.ensureRecoveryConsumer();
    this.timer = setInterval(() => {
      if (canDispatchAiJobs(role)) void this.tick();
      if (canConsumeAiJobs(role)) void this.ensureRecoveryConsumer().catch(() => undefined);
    }, POLL_INTERVAL_MS);
    this.timer.unref();
    if (canDispatchAiJobs(role)) void this.tick();
  }

  async onModuleDestroy(): Promise<void> {
    if (this.timer) clearInterval(this.timer);
    await this.resetConnections();
  }

  private async resetConnections(): Promise<void> {
    const consumer = this.consumer;
    const producer = this.producer;
    this.consumer = null;
    this.producer = null;
    await Promise.all([consumer?.disconnect().catch(() => undefined), producer?.disconnect().catch(() => undefined)]);
  }

  private async ensureProducer(): Promise<void> {
    if (this.producer) return;
    if (this.producerConnecting) return this.producerConnecting;
    this.producerConnecting = (async () => { this.producer ??= await createProducer(); })()
      .finally(() => { this.producerConnecting = null; });
    return this.producerConnecting;
  }

  private async ensureRecoveryConsumer(): Promise<void> {
    if (this.consumer || !process.env.KAFKA_BROKER) return;
    if (this.consumerConnecting) return this.consumerConnecting;
    this.consumerConnecting = (async () => {
      await this.ensureProducer();
      const producer = this.producer;
      if (!producer) throw new Error('AI_AGENT_OUTBOX_PRODUCER_UNAVAILABLE');
      if (this.consumer) return;
      const consumer = await createConsumer('ai-agent-recovery-v1');
      this.consumer = consumer;
      void consumeTopicRoutes(consumer, producer, {
        routes: [TOPICS.AI_AGENT_JOBS, ...AI_AGENT_JOBS_RETRY.retryChain.map(step => step.topic)].map(topic => ({
          topic,
          consumerId: 'ai-agent-recovery-v1',
          schema: aiAgentJobSchema,
          retry: AI_AGENT_JOBS_RETRY,
          handler: async (event) => this.handleJob(event.data, event.trace_id),
          onError: () => console.warn(JSON.stringify({ event: 'ai.agent_recovery.retry', reason: 'OWNER_RECONCILIATION_FAILED' })),
        })),
      }).catch(() => {
        console.warn(JSON.stringify({ event: 'ai.agent_recovery.consumer_stopped', reason: 'KAFKA_CONSUMER_FAILED' }));
        const stopped = this.consumer;
        this.consumer = null;
        void stopped?.disconnect().catch(() => undefined);
      });
    })().finally(() => { this.consumerConnecting = null; });
    return this.consumerConnecting;
  }

  private async handleJob(input: unknown, traceId: string): Promise<void> {
    const parsed = aiAgentJobSchema.safeParse(input);
    if (!parsed.success) throw new Error('INVALID_AGENT_JOB');
    const eventJob = parsed.data;
    let job: AiAgentJob | undefined;
    try {
      const outbox = await this.prisma.aiAgentJobOutbox.findUnique({
        where: { schemaVersion: 1, dedupeKey: ownerReconcileDedupeKey(eventJob.taskId, eventJob.operationId, eventJob.recoveryRevision) },
        select: { id: true, status: true, job: true },
      });
      if (!outbox || outbox.status === 'COMPLETED' || outbox.status === 'FAILED') return;
      const storedJob = aiAgentJobSchema.safeParse(outbox.job);
      if (!storedJob.success) {
        await this.prisma.aiAgentJobOutbox.updateMany({ where: { schemaVersion: 1, id: outbox.id, status: outbox.status },
          data: { status: 'FAILED', claimToken: null, lockedUntil: null, lastErrorCode: 'INVALID_AGENT_JOB' } });
        return;
      }
      if (serviceBodyHash(eventJob) !== serviceBodyHash(storedJob.data)) {
        await this.prisma.aiAgentJobOutbox.updateMany({ where: { schemaVersion: 1, id: outbox.id, status: outbox.status },
          data: { lastErrorCode: 'KAFKA_JOB_MISMATCH' } });
        return;
      }
      const canonicalJob = storedJob.data;
      job = canonicalJob;
      const task = await this.prisma.learningOperatorTask.findUnique({ where: { id: canonicalJob.taskId }, select: {
        ownerId: true, currentOperationId: true, recoveryRevision: true,
      } });
      if (!task) {
        await this.prisma.$transaction(tx => failOwnerReconcile(tx, canonicalJob, 'RECOVERY_TARGET_MISSING'));
        return;
      }
      if (task.recoveryRevision > canonicalJob.recoveryRevision || task.currentOperationId !== canonicalJob.operationId) {
        await this.prisma.$transaction(tx => completeOwnerReconcile(tx, canonicalJob));
        return;
      }
      if (task.recoveryRevision !== canonicalJob.recoveryRevision) {
        await this.prisma.$transaction(tx => failOwnerReconcile(tx, canonicalJob, 'RECOVERY_REVISION_MISMATCH'));
        return;
      }
      const operation = await this.prisma.learningOperatorOperation.findFirst({ where: {
        id: canonicalJob.operationId, taskId: canonicalJob.taskId, ownerId: task.ownerId,
      }, select: { id: true, commandId: true, proposalRevision: true, recipeHash: true, effectiveHash: true, grantFence: true } });
      const request = canonicalJob.ownerRequest;
      if (!operation) {
        await this.prisma.$transaction(tx => failOwnerReconcile(tx, canonicalJob, 'RECOVERY_TARGET_MISSING'));
        return;
      }
      if (operation.commandId !== request.commandId || operation.proposalRevision !== request.proposalRevision
        || operation.recipeHash !== request.recipeHash || operation.effectiveHash !== request.effectiveHash
        || operation.grantFence !== request.controlEpoch) {
        await this.prisma.$transaction(tx => failOwnerReconcile(tx, canonicalJob, 'RECOVERY_COMMAND_BINDING_MISMATCH'));
        return;
      }
      const actor = { userId: task.ownerId, userRole: 'learner', traceId };
      const resolution = await this.boundary.resolveDispatch(actor, request);
      if (resolution.kind === 'NO_EFFECT_FENCED') {
        await this.tasks.recordOwnerNoEffectFence(canonicalJob, resolution);
      } else if (resolution.kind === 'COMMITTED') {
        await this.tasks.reconcileOwnerOperationJob(canonicalJob, resolution.evidence);
      } else {
        const evidence = await this.boundary.reconcile(actor, canonicalJob.taskId, canonicalJob.operationId);
        await this.tasks.reconcileOwnerOperationJob(canonicalJob, evidence);
      }
    } catch {
      try {
        if (!job) throw new Error('RECOVERY_JOB_NOT_BOUND');
        await this.prisma.$transaction(tx => retryOwnerReconcile(tx, job!, 'OWNER_RECONCILIATION_FAILED'));
      } catch {
        throw new Error('OWNER_RECONCILIATION_RETRY_STATE_UNAVAILABLE');
      }
    }
  }

  private async tick(): Promise<void> {
    if (!canDispatchAiJobs(resolveAiProcessRole())) return;
    if (this.publishing) return;
    this.publishing = true;
    try {
      await this.ensureProducer();
      const now = new Date();
      await this.prisma.aiAgentJobOutbox.updateMany({
        where: { schemaVersion: 1, status: 'PROCESSING', lockedUntil: { lte: now } },
        data: { status: 'PENDING', claimToken: null, lockedUntil: null, lastErrorCode: 'PUBLISH_LEASE_EXPIRED' },
      });
      const rows = await this.prisma.aiAgentJobOutbox.findMany({
        where: { schemaVersion: 1, status: { in: ['PENDING', 'PUBLISHED'] }, nextAttemptAt: { lte: now } },
        orderBy: [{ nextAttemptAt: 'asc' }, { createdAt: 'asc' }], take: BATCH_SIZE,
      });
      for (const row of rows) await this.publishOne(row);
    } catch {
      console.warn(JSON.stringify({ event: 'ai.agent_recovery.publisher_retry', reason: 'KAFKA_OR_DATABASE_UNAVAILABLE' }));
    } finally {
      this.publishing = false;
    }
  }

  private async publishOne(row: { id: string; schemaVersion: number; dedupeKey: string; job: unknown; status: string; retryCount: number; nextAttemptAt: Date;
    traceId: string | null; causationId: string | null }) {
    if (row.schemaVersion !== 1) return;
    if (row.retryCount >= MAX_RECOVERY_ATTEMPTS) {
      await this.prisma.aiAgentJobOutbox.updateMany({
        where: { schemaVersion: 1, id: row.id, status: row.status, retryCount: row.retryCount },
        data: { status: 'FAILED', claimToken: null, lockedUntil: null, lastErrorCode: 'RECOVERY_RETRY_EXHAUSTED' },
      });
      return;
    }
    const claimToken = randomUUID();
    const claimed = await this.prisma.aiAgentJobOutbox.updateMany({
      where: { schemaVersion: 1, id: row.id, status: row.status, retryCount: row.retryCount, nextAttemptAt: row.nextAttemptAt },
      data: { status: 'PROCESSING', claimToken, lockedUntil: new Date(Date.now() + PUBLISH_LEASE_MS) },
    });
    if (!claimed.count) return;
    const parsed = aiAgentJobSchema.safeParse(row.job);
    if (!parsed.success) {
      await this.prisma.aiAgentJobOutbox.updateMany({ where: { schemaVersion: 1, id: row.id, status: 'PROCESSING', claimToken },
        data: { status: 'FAILED', claimToken: null, lockedUntil: null, lastErrorCode: 'INVALID_AGENT_JOB' } });
      return;
    }
    try {
      await publishEvent(this.producer!, TOPICS.AI_AGENT_JOBS, parsed.data as AiAgentJob, {
        traceId: row.traceId ?? undefined, eventId: row.id, key: parsed.data.taskId,
        correlationId: parsed.data.taskId, causationId: row.causationId ?? undefined,
      });
      await this.prisma.aiAgentJobOutbox.updateMany({ where: { schemaVersion: 1, id: row.id, status: 'PROCESSING', claimToken },
        data: { status: 'PUBLISHED', retryCount: { increment: 1 }, publishedAt: new Date(),
          nextAttemptAt: new Date(Date.now() + DELIVERY_TIMEOUT_MS), claimToken: null, lockedUntil: null, lastErrorCode: null } });
    } catch {
      await this.resetConnections();
      const retryCount = row.retryCount + 1;
      const delay = Math.min(60_000, 5_000 * (2 ** Math.min(retryCount, 4)));
      await this.prisma.aiAgentJobOutbox.updateMany({ where: { schemaVersion: 1, id: row.id, status: 'PROCESSING', claimToken },
        data: { status: 'PENDING', retryCount: { increment: 1 }, nextAttemptAt: new Date(Date.now() + delay),
          claimToken: null, lockedUntil: null, lastErrorCode: 'KAFKA_PUBLISH_FAILED' } });
    }
  }
}
