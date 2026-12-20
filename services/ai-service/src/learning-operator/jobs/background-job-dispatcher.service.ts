import type { OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import { serviceBodyHash } from '@lms/nestjs-common';
import { createProducer, type Producer } from '@lms/kafka-client';
import {
  aiBackgroundJobAnySchema,
  aiBackgroundJobSchema,
  parseAiBackgroundJobEnvelope,
  type AiBackgroundJob,
  type AiBackgroundJobAny,
  type AiBackgroundJobEnvelope,
} from '@lms/types';
import type { AiAgentJobOutbox } from '../../generated/prisma/index.js';
import type { PrismaService } from '../../infrastructure/prisma/prisma.service.js';
import { AI_BACKGROUND_TOPICS } from './background-job-outbox.js';
import { backgroundJobMatches } from './background-job-claim.js';
import type { BackgroundJobRecoveryService } from './background-job-recovery.service.js';
import { canDispatchAiJobs, resolveAiProcessRole, type AiProcessRole } from '../../process-role.js';
import { developmentSession } from '../../agent-core/policies/development-session.js';
import { browserLiveSession } from '../../qualification/browser-live-session.js';
import { reconcileResearchRunOutbox } from '../../learning-research/research-recovery.js';
import {
  loadAuthorityCapacityPolicy,
  selectResearchCandidates,
  type ResearchSchedulingRow,
} from '../../learning-research/research-scheduling.js';
import {
  evaluateResearchExecutionSessionAndWindow,
  resolveCurrentResearchExecutionSessionId,
} from '../../learning-research/research-execution-session.js';

type DispatchStore = Pick<PrismaService, '$transaction' | 'aiAgentJobOutbox' | 'aiJobQuarantine' | 'aiRuntimeAuthority' | 'learningOperatorTask' | 'learningCompanionTurn' | 'researchTask' | 'aiChildTask'>;
type Publisher = (envelope: AiBackgroundJobEnvelope, key: string) => Promise<void>;
type QuarantineEvent = { event_id: string; event_type: 'ai.background.jobs.v2.quarantine'; schema_version: 1;
  timestamp: string; trace_id?: string; data: { source_topic: string; source_partition: number; source_offset: string;
    payload_hash: string; reason_code: string } };
type QuarantinePublisher = (event: QuarantineEvent, key: string) => Promise<void>;
const PUBLISH_LEASE_MS = 30_000;
const DELIVERY_REPAIR_MS = 120_000;
const safeTraceId = (value: unknown): string | undefined => typeof value === 'string'
  && /^[A-Za-z0-9][A-Za-z0-9._:-]{0,127}$/u.test(value) ? value : undefined;

// Deliberately unregistered: role/cutover wiring owns scheduling after the G2 safety gates.
export class BackgroundJobDispatcherService implements OnModuleInit, OnModuleDestroy {
  private producer?: Producer;
  private running?: Promise<void>;
  private cycle?: Promise<void>;
  private dueAgain = false;
  private timer?: NodeJS.Timeout;
  private stopping = false;

  constructor(private readonly prisma: DispatchStore, private readonly publisher?: Publisher,
    private readonly quarantinePublisher?: QuarantinePublisher, private readonly role: AiProcessRole = resolveAiProcessRole(),
    private readonly recovery?: Pick<BackgroundJobRecoveryService, 'sweepStaleBindings'> & Partial<Pick<BackgroundJobRecoveryService, 'sweepStaleResearchBindings'>>) {}

  async onModuleInit(): Promise<void> {
    if (!canDispatchAiJobs(this.role)) return;
    if (!process.env.KAFKA_BROKER) throw new Error('AI_DISPATCHER_KAFKA_REQUIRED');
    if (!this.publisher || !this.quarantinePublisher) this.producer = await createProducer({ allowAutoTopicCreation: false });
    this.timer = setInterval(() => { void this.runCycle(); }, 5_000);
    this.timer.unref();
    void this.runCycle();
  }

  dispatchDue(now = new Date(), limit = 100): Promise<void> {
    if (!Number.isSafeInteger(limit) || limit < 1 || limit > 100) throw new Error('INVALID_BACKGROUND_BATCH_LIMIT');
    if (this.stopping) return Promise.resolve();
    if (this.running) return this.running;
    this.running = this.dispatchBatch(now, limit).finally(() => { this.running = undefined; });
    return this.running;
  }

  async publishBoundJob(job: AiBackgroundJob, signal: AbortSignal): Promise<void> {
    signal.throwIfAborted();
    if (this.stopping || !await this.kafkaLaneActive()) throw new Error('QUALIFICATION_KAFKA_LANE_UNAVAILABLE');
    const row = await this.prisma.aiAgentJobOutbox.findUnique({ where: { id: job.jobId } });
    if (!row || !backgroundJobMatches(row, job) || row.deliveryState !== 'PENDING'
      || row.executionAttempts !== 0 || row.publishAttempts !== 0 || row.retryCount !== 0
      || row.nextAttemptAt > new Date() || row.lockedUntil && row.lockedUntil > new Date()) {
      throw new Error('QUALIFICATION_KAFKA_JOB_NOT_FRESH');
    }
    signal.throwIfAborted();
    await this.publishOne(row, signal);
  }

  notifyDue(): void {
    if (this.stopping || !canDispatchAiJobs(this.role)) return;
    if (this.cycle) {
      this.dueAgain = true;
      return;
    }
    void this.runCycle();
  }

  isReady(): boolean {
    return !this.stopping && (!canDispatchAiJobs(this.role) || Boolean(this.producer || this.publisher));
  }

  async onModuleDestroy(): Promise<void> {
    this.stopping = true;
    if (this.timer) clearInterval(this.timer);
    const producer = this.producer;
    this.producer = undefined;
    try { await Promise.all([this.running, this.cycle]); } finally { await producer?.disconnect(); }
  }

  private async runCycle(): Promise<void> {
    if (this.stopping || this.cycle) return;
    let active: Promise<void>;
    active = (async () => {
      do {
        this.dueAgain = false;
        try {
          if (!await this.kafkaLaneActive()) return;
          const now = new Date();
          const browser = browserLiveSession();
          const session = developmentSession();
          if (browser || session) {
            if (!browser && session?.definition.operational && session.isActive() && session.withinWindow(now.getTime())) {
              await this.recovery?.sweepStaleBindings(now, 100, undefined, session);
              await this.recovery?.sweepStaleResearchBindings?.(now, 100, session);
            }
            await this.dispatchDue(now, 100);
          } else {
            if (await this.kafkaLaneActive()) {
              await this.recovery?.sweepStaleBindings(now, 100);
              await this.recovery?.sweepStaleResearchBindings?.(now, 100);
            }
            await this.dispatchDue(now, 100);
            await this.dispatchQuarantineDue(now, 100);
          }
        } catch {
          console.warn(JSON.stringify({ event: 'ai.background_dispatcher.retry', reason: 'DISPATCH_CYCLE_FAILED' }));
        }
      } while (this.dueAgain && !this.stopping);
    })();
    this.cycle = active;
    try {
      await active;
    } finally {
      if (this.cycle === active) this.cycle = undefined;
    }
  }

  private async kafkaLaneActive(): Promise<boolean> {
    const authority = await this.prisma.aiRuntimeAuthority.findUnique({ where: { id: 'ai' },
      select: { state: true, backgroundTransportLane: true } });
    return authority?.state === 'ACTIVE' && authority.backgroundTransportLane === 'KAFKA';
  }

  async dispatchQuarantineDue(now = new Date(), limit = 100): Promise<void> {
    if (!Number.isSafeInteger(limit) || limit < 1 || limit > 100) throw new Error('INVALID_BACKGROUND_BATCH_LIMIT');
    if (this.stopping || !await this.kafkaLaneActive()) return;
    const rows = await this.prisma.aiJobQuarantine.findMany({ where: { publishedAt: null, nextAttemptAt: { lte: now },
      OR: [{ lockedUntil: null }, { lockedUntil: { lte: now } }] }, orderBy: [{ nextAttemptAt: 'asc' }, { id: 'asc' }], take: limit });
    for (const row of rows) {
      if (this.stopping) break;
      await this.publishQuarantine(row, now);
    }
  }

  private async publishQuarantine(row: Awaited<ReturnType<DispatchStore['aiJobQuarantine']['findMany']>>[number], now: Date): Promise<void> {
    const claimToken = randomUUID();
    const claimed = await this.prisma.aiJobQuarantine.updateMany({ where: { id: row.id, publishedAt: null,
      claimToken: row.claimToken, nextAttemptAt: row.nextAttemptAt,
      OR: [{ lockedUntil: null }, { lockedUntil: { lte: new Date(Date.now()) } }] },
      data: { claimToken, lockedUntil: new Date(now.getTime() + PUBLISH_LEASE_MS) } });
    if (!claimed.count) return;
    const startedAt = Date.now();
    const sending = await this.prisma.aiJobQuarantine.updateMany({ where: { id: row.id, publishedAt: null, claimToken,
      lockedUntil: { gt: new Date(startedAt) } }, data: { publishAttempts: { increment: 1 } } });
    if (!sending.count) return;
    const event: QuarantineEvent = { event_id: `${row.sourceTopic}:${row.sourcePartition}:${row.sourceOffset}`,
      event_type: 'ai.background.jobs.v2.quarantine', schema_version: 1, timestamp: now.toISOString(),
      ...(safeTraceId(row.traceId) ? { trace_id: safeTraceId(row.traceId) } : {}),
      data: { source_topic: row.sourceTopic, source_partition: row.sourcePartition, source_offset: row.sourceOffset,
        payload_hash: row.payloadHash, reason_code: row.reasonCode } };
    const remainingLeaseMs = now.getTime() + PUBLISH_LEASE_MS - Date.now();
    if (remainingLeaseMs <= 0 || this.stopping) return;
    try {
      if (this.quarantinePublisher) await this.quarantinePublisher(event, row.sourceTopic);
      else {
        this.producer ??= await createProducer({ allowAutoTopicCreation: false });
        await this.producer.send({ topic: event.event_type, acks: -1, timeout: remainingLeaseMs,
          messages: [{ key: row.sourceOffset, value: JSON.stringify(event),
            headers: { ...(event.trace_id ? { 'x-trace-id': event.trace_id } : {}), 'x-event-id': event.event_id } }] });
      }
      await this.prisma.aiJobQuarantine.updateMany({ where: { id: row.id, publishedAt: null, claimToken,
        lockedUntil: { gt: new Date(Date.now()) } }, data: { publishedAt: new Date(Date.now()), claimToken: null, lockedUntil: null } });
    } catch {
      await this.prisma.aiJobQuarantine.updateMany({ where: { id: row.id, publishedAt: null, claimToken }, data: {
        claimToken: null, lockedUntil: null,
        nextAttemptAt: new Date(Date.now() + Math.min(30_000, 1_000 * (2 ** Math.min(row.publishAttempts, 5))
          + Math.floor(Math.random() * 1_000))) } });
    }
  }

  private async dispatchBatch(now: Date, limit: number): Promise<void> {
    if (!await this.kafkaLaneActive()) return;
    const browser = browserLiveSession();
    const devSession = developmentSession();
    if (browser && !browser.allows(browser.definition.actorId)) return;
    if (devSession && (devSession.isStopped() || !devSession.withinWindow(now.getTime()))) return;
    const scopeStartsAt = browser?.startsAt ?? devSession?.startsAt;
    const rows = await this.prisma.aiAgentJobOutbox.findMany({
      where: { schemaVersion: { in: [2, 3, 4] }, status: { in: ['V2', 'V3', 'V4'] }, nextAttemptAt: { lte: now },
        ...(scopeStartsAt !== undefined ? { createdAt: { gte: new Date(scopeStartsAt) } } : {}),
        AND: [{ OR: [{ lockedUntil: null }, { lockedUntil: { lte: now } }] },
          { OR: [{ deliveryState: { in: ['PENDING', 'RETRY_WAIT', 'DELIVERED'] } },
            { schemaVersion: 4, status: 'V4', deliveryState: 'CLAIMED' },
            { deliveryState: 'DEAD_LETTER', deadLetteredAt: null }] }] },
      orderBy: [{ nextAttemptAt: 'asc' }, { id: 'asc' }], take: limit,
    });
    const orderedRows = await this.orderFairResearchRows(rows, now);
    for (const row of orderedRows) {
      if (this.stopping) break;
      if (browser || devSession) {
        const job = aiBackgroundJobAnySchema.safeParse(row.job);
        if (!job.success) continue;
        if (job.data.schemaVersion === 4) {
          if (browser) continue;
          const target = await this.prisma.aiChildTask.findUnique({ where: { id: job.data.targetId }, select: { ownerId: true, createdAt: true } });
          if (!target || devSession && (target.createdAt.getTime() < devSession.startsAt
            || !devSession.allows(target.ownerId, now.getTime(), 'COMPANION'))) continue;
          await this.publishOne(row);
          continue;
        }
        if (job.data.schemaVersion === 3) {
          const rTask = await this.prisma.researchTask.findUnique({ where: { id: job.data.targetId }, select: { ownerId: true, acceptedAt: true } });
          if (!rTask) continue;
          if (browser && (rTask.acceptedAt.getTime() < browser.startsAt || !browser.allows(rTask.ownerId, now.getTime(), 'COMPANION'))) continue;
          if (devSession && (rTask.acceptedAt.getTime() < devSession.startsAt || !devSession.allows(rTask.ownerId, now.getTime(), 'COMPANION'))) continue;
          await this.publishOne(row);
          continue;
        }
        const lane = job.data.kind === 'RUN_OPERATOR' ? 'OPERATOR' : 'COMPANION';
        if (browser && !browser.allows(browser.definition.actorId, now.getTime(), lane)) continue;
        const target = job.data.kind === 'RUN_OPERATOR'
          ? await this.prisma.learningOperatorTask.findUnique({ where: { id: job.data.targetId }, select: { ownerId: true, acceptedAt: true } })
          : await this.prisma.learningCompanionTurn.findUnique({ where: { id: job.data.targetId }, select: { ownerId: true, acceptedAt: true } });
        if (!target) continue;
        if (browser && (target.acceptedAt.getTime() < browser.startsAt || !browser.allows(target.ownerId, now.getTime(), lane))) continue;
        if (devSession && (target.acceptedAt.getTime() < devSession.startsAt
          || !devSession.allows(target.ownerId, now.getTime(), lane))) continue;
      }
      await this.publishOne(row);
    }
  }

  private async orderFairV4ChildRows(rows: AiAgentJobOutbox[]): Promise<AiAgentJobOutbox[]> {
    if (rows.length <= 1 || typeof this.prisma.aiChildTask?.findMany !== 'function') return rows;
    const childRowById = new Map<string, AiAgentJobOutbox>();
    const otherRows: AiAgentJobOutbox[] = [];
    for (const row of rows) {
      const parsed = aiBackgroundJobAnySchema.safeParse(row.job);
      if (parsed.success && parsed.data.schemaVersion === 4 && parsed.data.kind === 'RUN_CHILD' && !childRowById.has(parsed.data.targetId)) {
        childRowById.set(parsed.data.targetId, row);
      } else {
        otherRows.push(row);
      }
    }
    if (childRowById.size <= 1) return rows;
    const children = await this.prisma.aiChildTask.findMany({
      where: { id: { in: [...childRowById.keys()] } },
      select: { id: true, ownerId: true, createdAt: true },
      orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
    });
    if (children.length <= 1) return rows;
    const queuesByOwner = new Map<string, AiAgentJobOutbox[]>();
    const seen = new Set<string>();
    for (const child of children) {
      const row = childRowById.get(child.id);
      if (!row) continue;
      seen.add(child.id);
      const bucket = queuesByOwner.get(child.ownerId) ?? [];
      bucket.push(row);
      queuesByOwner.set(child.ownerId, bucket);
    }
    const interleaved: AiAgentJobOutbox[] = [];
    const queues = [...queuesByOwner.values()];
    let added = true;
    while (added) {
      added = false;
      for (const q of queues) {
        const next = q.shift();
        if (next) {
          interleaved.push(next);
          added = true;
        }
      }
    }
    const missing = [...childRowById.entries()].filter(([id]) => !seen.has(id)).map(([, row]) => row);
    return [...otherRows, ...interleaved, ...missing];
  }

  private async orderFairResearchRows(
    rows: AiAgentJobOutbox[],
    now: Date,
  ): Promise<AiAgentJobOutbox[]> {
    const v4Ordered = await this.orderFairV4ChildRows(rows);
    if (v4Ordered.length <= 1 || typeof this.prisma.researchTask?.findMany !== 'function') {
      return v4Ordered;
    }
    const researchRowByTaskId = new Map<string, AiAgentJobOutbox>();
    const nonResearchRows: AiAgentJobOutbox[] = [];
    for (const row of v4Ordered) {
      const parsed = aiBackgroundJobAnySchema.safeParse(row.job);
      if (parsed.success && parsed.data.schemaVersion === 3 && parsed.data.kind === 'RUN_RESEARCH') {
        if (!researchRowByTaskId.has(parsed.data.targetId)) {
          researchRowByTaskId.set(parsed.data.targetId, row);
        } else {
          nonResearchRows.push(row);
        }
      } else {
        nonResearchRows.push(row);
      }
    }
    if (researchRowByTaskId.size <= 1) {
      return v4Ordered;
    }
    const taskIds = [...researchRowByTaskId.keys()];
    const [authority, tasks] = await Promise.all([
      this.prisma.aiRuntimeAuthority.findUnique({
        where: { id: 'ai' },
        select: { capacityPolicy: true, capacityRevision: true },
      }),
      this.prisma.researchTask.findMany({
        where: { id: { in: taskIds } },
        select: {
          id: true,
          ownerId: true,
          acceptedAt: true,
          lastScheduledAt: true,
          leaseUntil: true,
          status: true,
        },
      }),
    ]);
    if (tasks.length <= 1) {
      return v4Ordered;
    }
    const ownerIds = [...new Set(tasks.map((t) => t.ownerId))];
    const actorHistory = await this.prisma.researchTask.findMany({
      where: { ownerId: { in: ownerIds }, lastScheduledAt: { not: null } },
      select: { ownerId: true, lastScheduledAt: true },
      orderBy: [{ lastScheduledAt: 'desc' }],
      take: Math.max(ownerIds.length * 4, 32),
    });
    const actorMaxScheduled = new Map<string, Date>();
    for (const entry of actorHistory) {
      if (!entry.lastScheduledAt) continue;
      const existing = actorMaxScheduled.get(entry.ownerId);
      if (!existing || entry.lastScheduledAt > existing) {
        actorMaxScheduled.set(entry.ownerId, entry.lastScheduledAt);
      }
    }
    const schedulingRows: ResearchSchedulingRow[] = tasks.map((t) => ({
      taskId: t.id,
      ownerId: t.ownerId,
      acceptedAt: t.acceptedAt,
      lastScheduledAt: t.lastScheduledAt ?? null,
      actorLastScheduledAt: actorMaxScheduled.get(t.ownerId) ?? t.lastScheduledAt ?? null,
      leaseUntil: t.leaseUntil ?? null,
      dueAt: researchRowByTaskId.get(t.id)?.nextAttemptAt ?? t.acceptedAt,
      status: t.status,
    }));
    const policy = loadAuthorityCapacityPolicy(authority);
    const prioritizedIds = selectResearchCandidates(schedulingRows, policy, now);
    const prioritizedSet = new Set(prioritizedIds);
    const prioritizedResearchRows = prioritizedIds
      .map((id) => researchRowByTaskId.get(id))
      .filter((r): r is AiAgentJobOutbox => Boolean(r));
    const remainingResearchRows = taskIds
      .filter((id) => !prioritizedSet.has(id))
      .map((id) => researchRowByTaskId.get(id))
      .filter((r): r is AiAgentJobOutbox => Boolean(r));
    return [...nonResearchRows, ...prioritizedResearchRows, ...remainingResearchRows];
  }

  private async targetDisposition(job: AiBackgroundJobAny): Promise<string | null> {
    // Expired or superseded v4 work still needs the child's atomic accounting and terminal transition.
    if (job.schemaVersion === 4) return null;
    const now = new Date(Date.now());
    if (Date.parse(job.expiresAt) <= now.getTime()) return 'TARGET_EXPIRED';
    if (job.schemaVersion === 3) {
      const task = await this.prisma.researchTask.findUnique({
        where: { id: job.targetId },
        select: { status: true, acceptedAt: true, writerGeneration: true, workflowEpoch: true, deadlineAt: true, handoffStatus: true, usageJournal: true },
      });
      if (!task) return 'TARGET_MISSING';
      const isTerminalJoinRebind =
        job.kind === 'JOIN_RESEARCH' &&
        (task.status === 'COMPLETED' || task.status === 'PARTIAL');
      if ((!isTerminalJoinRebind && task.writerGeneration !== job.writerGeneration) || task.workflowEpoch !== job.workflowEpoch) {
        return 'TARGET_SUPERSEDED';
      }
      if (job.kind === 'RUN_RESEARCH') {
        if (Math.min(task.deadlineAt.getTime(), Date.parse(job.expiresAt)) <= Date.now()) return 'TARGET_EXPIRED';
        if (!['QUEUED', 'PLANNING', 'COLLECTING', 'VERIFYING', 'SYNTHESIZING'].includes(task.status)) return 'TARGET_NOT_RUNNABLE';
        const sessionCheck = evaluateResearchExecutionSessionAndWindow({
          acceptedAt: task.acceptedAt,
          nowMs: Date.now(),
          usageJournal: task.usageJournal,
          currentExecutionSessionId: resolveCurrentResearchExecutionSessionId(task.writerGeneration),
        });
        if (!sessionCheck.allowed) return sessionCheck.reason;
        return null;
      }
      return task.handoffStatus === 'PENDING' ? null : 'TARGET_NOT_RUNNABLE';
    }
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

  private async publishOne(row: AiAgentJobOutbox, signal?: AbortSignal): Promise<void> {
    const now = new Date(Date.now());
    const claimToken = randomUUID();
    const binding = { schemaVersion: row.schemaVersion, status: row.status, id: row.id, deliveryRevision: row.deliveryRevision, claimToken };
    const claimed = await this.prisma.aiAgentJobOutbox.updateMany({
      where: { schemaVersion: row.schemaVersion, status: row.status, id: row.id, deliveryRevision: row.deliveryRevision, claimToken: row.claimToken, deliveryState: row.deliveryState, nextAttemptAt: row.nextAttemptAt,
        OR: [{ lockedUntil: null }, { lockedUntil: { lte: now } }] },
      data: { claimToken, lockedUntil: new Date(now.getTime() + PUBLISH_LEASE_MS) },
    });
    if (!claimed.count) return;
    const parsed = aiBackgroundJobAnySchema.safeParse(row.job);
    if (!parsed.success || parsed.data.jobId !== row.id || parsed.data.schemaVersion !== row.schemaVersion || row.status !== `V${row.schemaVersion}`) {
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
    const finishTargetDisposition = async (reason: string) => {
      if (
        job.schemaVersion === 3 &&
        job.kind === 'RUN_RESEARCH' &&
        (reason === 'TARGET_EXPIRED' ||
          reason === 'RESEARCH_DISPATCH_WINDOW_EXPIRED' ||
          reason === 'RESEARCH_EXECUTION_SESSION_STALE')
      ) {
        await this.prisma.$transaction(async tx => {
          await tx.$queryRaw`SELECT id FROM ai_runtime_authorities WHERE id = 'ai' FOR UPDATE`;
          const outcome = await reconcileResearchRunOutbox(tx, {
            job, now: new Date(), mode: 'SWEEP', expectedDeliveryState: row.deliveryState,
            expectedBoundLeaseToken: row.boundLeaseToken, expectedPublisherClaimToken: claimToken,
          });
          if (outcome === 'NONE') await tx.aiAgentJobOutbox.updateMany({
            where: binding, data: { claimToken: null, lockedUntil: null },
          });
        });
        return;
      }
      await this.prisma.aiAgentJobOutbox.updateMany({ where: { ...binding, deliveryState: row.deliveryState }, data: {
        deliveryState: 'COMPLETE', claimToken: null, lockedUntil: null, lastErrorCode: reason } });
    };
    if (row.deliveryState !== 'DEAD_LETTER') {
      const reason = await this.targetDisposition(job);
      if (reason) {
        await finishTargetDisposition(reason);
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
      const producerAlreadyReady = Boolean(this.publisher || this.producer);
      if (!this.publisher) this.producer ??= await createProducer({ allowAutoTopicCreation: false });
      if (!producerAlreadyReady && row.deliveryState !== 'DEAD_LETTER') {
        const reason = await this.targetDisposition(job);
        if (reason) {
          await finishTargetDisposition(reason);
          return;
        }
      }
      const sending = await this.prisma.aiAgentJobOutbox.updateMany({
        where: { ...binding, deliveryState: row.deliveryState, lockedUntil: { gt: new Date(Date.now()) } },
        data: { publishAttempts: { increment: 1 } },
      });
      if (!sending.count) return;
      const remainingLeaseMs = now.getTime() + PUBLISH_LEASE_MS - Date.now();
      if (remainingLeaseMs <= 0 || this.stopping || signal?.aborted) {
        await this.prisma.aiAgentJobOutbox.updateMany({ where: { ...binding, deliveryState: row.deliveryState }, data: {
          claimToken: null, lockedUntil: null, publishAttempts: { decrement: 1 } } });
        return;
      }
      if (this.publisher) await this.publisher(envelope, job.targetId);
      else {
        await this.producer!.send({ topic, acks: -1, timeout: remainingLeaseMs, messages: [{ key: job.targetId, value: JSON.stringify(envelope),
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
    const delivered = await this.prisma.aiAgentJobOutbox.updateMany({
      where: { ...binding, deliveryState: row.deliveryState },
      data: { ...(row.deliveryState === 'DEAD_LETTER' ? { deadLetteredAt: deliveredAt } : {
        deliveryState: 'DELIVERED', nextAttemptAt: new Date(deliveredAt.getTime() + DELIVERY_REPAIR_MS) }),
        publishedAt: deliveredAt, lastDeliveredAt: deliveredAt, claimToken: null, lockedUntil: null, lastErrorCode: null },
    });
    if (!delivered.count) {
      // A consumer may bind/finish before broker ACK; record send metadata without regressing its state.
      await this.prisma.aiAgentJobOutbox.updateMany({ where: binding, data: {
        publishedAt: deliveredAt, lastDeliveredAt: deliveredAt, claimToken: null, lockedUntil: null } });
    }
  }
}
