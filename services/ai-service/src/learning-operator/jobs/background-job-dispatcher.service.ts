import type { OnModuleDestroy } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import { serviceBodyHash } from '@lms/nestjs-common';
import { createProducer, type Producer } from '@lms/kafka-client';
import { aiBackgroundJobSchema, parseAiBackgroundJobEnvelope, type AiBackgroundJob, type AiBackgroundJobEnvelope } from '@lms/types';
import type { AiAgentJobOutbox } from '../../generated/prisma/index.js';
import type { PrismaService } from '../../infrastructure/prisma/prisma.service.js';
import { AI_BACKGROUND_TOPICS } from './background-job-outbox.js';

type DispatchStore = Pick<PrismaService, '$transaction' | 'aiAgentJobOutbox' | 'aiJobQuarantine' | 'learningOperatorTask' | 'learningCompanionTurn'>;
type Publisher = (envelope: AiBackgroundJobEnvelope, key: string) => Promise<void>;
const PUBLISH_LEASE_MS = 30_000;
const DELIVERY_REPAIR_MS = 120_000;

// Deliberately unregistered: role/cutover wiring owns scheduling after the G2 safety gates.
export class BackgroundJobDispatcherService implements OnModuleDestroy {
  private producer?: Producer;
  private running?: Promise<void>;
  private stopping = false;

  constructor(private readonly prisma: DispatchStore, private readonly publisher?: Publisher) {}

  dispatchDue(now = new Date(), limit = 100): Promise<void> {
    if (!Number.isSafeInteger(limit) || limit < 1 || limit > 100) throw new Error('INVALID_BACKGROUND_BATCH_LIMIT');
    if (this.stopping) return Promise.resolve();
    if (this.running) return this.running;
    this.running = this.dispatchBatch(now, limit).finally(() => { this.running = undefined; });
    return this.running;
  }

  async onModuleDestroy(): Promise<void> {
    this.stopping = true;
    try { await this.running; } finally { await this.producer?.disconnect(); }
  }

  private async dispatchBatch(now: Date, limit: number): Promise<void> {
    const rows = await this.prisma.aiAgentJobOutbox.findMany({
      where: { schemaVersion: 2, status: 'V2', nextAttemptAt: { lte: now },
        AND: [{ OR: [{ lockedUntil: null }, { lockedUntil: { lte: now } }] },
          { OR: [{ deliveryState: { in: ['PENDING', 'RETRY_WAIT', 'DELIVERED'] } },
            { deliveryState: 'DEAD_LETTER', deadLetteredAt: null }] }] },
      orderBy: [{ nextAttemptAt: 'asc' }, { id: 'asc' }], take: limit,
    });
    for (const row of rows) {
      if (this.stopping) break;
      await this.publishOne(row);
    }
  }

  private async targetDisposition(job: AiBackgroundJob): Promise<string | null> {
    const now = new Date(Date.now());
    if (Date.parse(job.expiresAt) <= now.getTime()) return 'TARGET_EXPIRED';
    if (job.kind === 'RUN_OPERATOR') {
      const task = await this.prisma.learningOperatorTask.findUnique({ where: { id: job.targetId }, select: {
        backgroundRevision: true, writerGeneration: true, status: true, expiresAt: true, profileVersion: true } });
      if (!task) return 'TARGET_MISSING';
      if (task.backgroundRevision !== job.targetRevision || task.writerGeneration !== job.writerGeneration
        || task.profileVersion !== job.profileVersion) return 'TARGET_SUPERSEDED';
      if (Math.min(task.expiresAt.getTime(), Date.parse(job.expiresAt)) <= Date.now()) return 'TARGET_EXPIRED';
      return ['QUEUED', 'RUNNING', 'APPLY_QUEUED', 'VERIFYING'].includes(task.status) ? null : 'TARGET_NOT_RUNNABLE';
    }
    const turn = await this.prisma.learningCompanionTurn.findUnique({ where: { id: job.targetId }, select: {
      backgroundRevision: true, writerGeneration: true, status: true, payloadExpiresAt: true,
      conversation: { select: { status: true, payloadExpiresAt: true, profileVersion: true } } } });
    if (!turn) return 'TARGET_MISSING';
    if (turn.backgroundRevision !== job.targetRevision || turn.writerGeneration !== job.writerGeneration
      || turn.conversation.profileVersion !== job.profileVersion) return 'TARGET_SUPERSEDED';
    if (Math.min(turn.payloadExpiresAt.getTime(), turn.conversation.payloadExpiresAt.getTime(), Date.parse(job.expiresAt)) <= Date.now()) return 'TARGET_EXPIRED';
    return turn.conversation.status === 'ACTIVE' && ['QUEUED', 'RUNNING'].includes(turn.status) ? null : 'TARGET_NOT_RUNNABLE';
  }

  private async publishOne(row: AiAgentJobOutbox): Promise<void> {
    const now = new Date(Date.now());
    const claimToken = randomUUID();
    const binding = { schemaVersion: 2, status: 'V2', id: row.id, deliveryRevision: row.deliveryRevision, claimToken };
    const claimed = await this.prisma.aiAgentJobOutbox.updateMany({
      where: { ...binding, claimToken: row.claimToken, deliveryState: row.deliveryState, nextAttemptAt: row.nextAttemptAt,
        OR: [{ lockedUntil: null }, { lockedUntil: { lte: now } }] },
      data: { claimToken, lockedUntil: new Date(now.getTime() + PUBLISH_LEASE_MS) },
    });
    if (!claimed.count) return;
    const parsed = aiBackgroundJobSchema.safeParse(row.job);
    if (!parsed.success || parsed.data.jobId !== row.id) {
      await this.prisma.$transaction(async tx => {
        const terminal = await tx.aiAgentJobOutbox.updateMany({ where: { ...binding, deliveryState: row.deliveryState }, data: {
          deliveryState: 'COMPLETE', claimToken: null, lockedUntil: null, lastErrorCode: 'INVALID_BACKGROUND_JOB' } });
        if (!terminal.count) return;
        await tx.aiJobQuarantine.createMany({ data: { sourceTopic: 'ai.outbox.background.v2', sourcePartition: 0,
          sourceOffset: row.id, payloadHash: serviceBodyHash(row.job), reasonCode: 'INVALID_BACKGROUND_JOB' }, skipDuplicates: true });
      });
      return;
    }
    const job = { ...parsed.data, deliveryRevision: row.deliveryRevision };
    if (row.deliveryState !== 'DEAD_LETTER') {
      const reason = await this.targetDisposition(job);
      if (reason) {
        await this.prisma.aiAgentJobOutbox.updateMany({ where: binding, data: {
          deliveryState: 'COMPLETE', claimToken: null, lockedUntil: null, lastErrorCode: reason } });
        return;
      }
    }
    const topic = row.deliveryState === 'DEAD_LETTER' ? AI_BACKGROUND_TOPICS.dlq
      : row.executionAttempts >= 2 ? AI_BACKGROUND_TOPICS.retry2
        : row.executionAttempts === 1 ? AI_BACKGROUND_TOPICS.retry : AI_BACKGROUND_TOPICS.jobs;
    const envelope = parseAiBackgroundJobEnvelope(JSON.stringify({ event_id: `${row.id}:${row.deliveryRevision}`,
      event_type: topic, schema_version: 1, timestamp: now.toISOString(), trace_id: row.traceId || row.id,
      correlation_id: job.targetId, ...(row.causationId ? { causation_id: row.causationId } : {}), data: job }));
    try {
      if (!this.publisher) this.producer ??= await createProducer();
      if (row.deliveryState !== 'DEAD_LETTER') {
        const reason = await this.targetDisposition(job);
        if (reason) {
          await this.prisma.aiAgentJobOutbox.updateMany({ where: { ...binding, deliveryState: row.deliveryState }, data: {
            deliveryState: 'COMPLETE', claimToken: null, lockedUntil: null, lastErrorCode: reason } });
          return;
        }
      }
      const sending = await this.prisma.aiAgentJobOutbox.updateMany({
        where: { ...binding, deliveryState: row.deliveryState, lockedUntil: { gt: new Date(Date.now()) } },
        data: { publishAttempts: { increment: 1 } },
      });
      if (!sending.count) return;
      if (row.deliveryState !== 'DEAD_LETTER') {
        const reason = await this.targetDisposition(job);
        if (reason) {
          await this.prisma.aiAgentJobOutbox.updateMany({ where: { ...binding, deliveryState: row.deliveryState }, data: {
            deliveryState: 'COMPLETE', claimToken: null, lockedUntil: null, lastErrorCode: reason,
            publishAttempts: { decrement: 1 } } });
          return;
        }
      }
      if (Date.now() >= now.getTime() + PUBLISH_LEASE_MS || this.stopping) {
        await this.prisma.aiAgentJobOutbox.updateMany({ where: { ...binding, deliveryState: row.deliveryState }, data: {
          claimToken: null, lockedUntil: null, publishAttempts: { decrement: 1 } } });
        return;
      }
      if (this.publisher) await this.publisher(envelope, job.targetId);
      else {
        await this.producer!.send({ topic, acks: -1, messages: [{ key: job.targetId, value: JSON.stringify(envelope),
          headers: { 'x-trace-id': envelope.trace_id, 'x-event-id': envelope.event_id } }] });
      }
    } catch {
      await this.prisma.aiAgentJobOutbox.updateMany({ where: { ...binding, deliveryState: row.deliveryState }, data: {
        claimToken: null, lockedUntil: null, lastErrorCode: 'KAFKA_PUBLISH_FAILED',
        nextAttemptAt: new Date(Date.now() + Math.min(30_000, 1_000 * (2 ** Math.min(row.publishAttempts, 5)) + Math.floor(Math.random() * 1_000))) } });
      await this.prisma.aiAgentJobOutbox.updateMany({ where: binding, data: { claimToken: null, lockedUntil: null } });
      return;
    }
    const deliveredAt = new Date(Date.now());
    await this.prisma.aiAgentJobOutbox.updateMany({
      where: { ...binding, deliveryState: row.deliveryState },
      data: { ...(row.deliveryState === 'DEAD_LETTER' ? { deadLetteredAt: deliveredAt } : {
        deliveryState: 'DELIVERED', nextAttemptAt: new Date(deliveredAt.getTime() + DELIVERY_REPAIR_MS) }),
        publishedAt: deliveredAt, lastDeliveredAt: deliveredAt, claimToken: null, lockedUntil: null, lastErrorCode: null },
    });
    // A consumer may bind/finish before broker ACK; record send metadata without regressing its state.
    await this.prisma.aiAgentJobOutbox.updateMany({ where: binding, data: {
      publishedAt: deliveredAt, lastDeliveredAt: deliveredAt, claimToken: null, lockedUntil: null } });
  }
}
