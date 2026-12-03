import { createHash } from 'node:crypto';
import type { AiBackgroundJobV3, ResearchExecutionJournalV2 } from '@lms/types';
import { lockBackgroundJob } from '../learning-operator/jobs/background-job-claim.js';
import { enqueueBackgroundJobV3 } from '../learning-operator/jobs/background-job-outbox.js';
import type { Prisma } from '../generated/prisma/index.js';
import { RESEARCH_ACTIVE_STATUSES, type ResearchLease } from './research-task.service.js';
import {
  evaluateResearchExecutionSessionAndWindow,
  RESEARCH_MODEL_DISPATCH_MAX_AGE_MS,
  resolveCurrentResearchExecutionSessionId,
} from './research-execution-session.js';

const EXECUTION_RETRY_MS = 30_000;
const TERMINAL_STATUSES = ['COMPLETED', 'PARTIAL', 'CANCELLED', 'EXPIRED', 'FAILED'] as const;

export type ResearchOutboxReconcileOutcome =
  | 'NONE'
  | 'REQUEUED'
  | 'DEAD_LETTERED'
  | 'HELD'
  | 'COMPLETED';

/**
 * Locks the singleton runtime authority row inside the caller's Prisma transaction
 * before any `research_tasks` or `ai_agent_job_outbox` row lock so sweep, claim,
 * and rebind paths share one canonical lock order (`authority -> ... -> task -> outbox`).
 */
export async function lockRuntimeAuthorityForUpdate(
  tx: Prisma.TransactionClient | Record<string, any>,
): Promise<void> {
  if (typeof (tx as { $queryRaw?: unknown }).$queryRaw === 'function') {
    await (tx as Prisma.TransactionClient).$queryRaw`SELECT id FROM ai_runtime_authorities WHERE id = 'ai' FOR UPDATE`;
  }
}

/**
 * Locks a ResearchTask row inside the caller's Prisma transaction before any
 * `ai_agent_job_outbox` row lock (`lockBackgroundJob`) so v3 claim, worker,
 * and sweep paths share one canonical lock order without ABBA deadlocks.
 */
export async function lockResearchTaskForUpdate(
  tx: Prisma.TransactionClient | Record<string, any>,
  taskId: string,
): Promise<void> {
  if (typeof (tx as { $queryRaw?: unknown }).$queryRaw === 'function') {
    await (tx as Prisma.TransactionClient).$queryRaw`SELECT id FROM research_tasks WHERE id = ${taskId} FOR UPDATE`;
  }
}

export function extractResearchJournalRequestIds(usageJournal: unknown): string[] {
  if (!usageJournal || typeof usageJournal !== 'object' || Array.isArray(usageJournal)) {
    return [];
  }
  const journal = usageJournal as Record<string, unknown>;
  const ids = new Set<string>();
  for (const mapKey of ['phaseIntents', 'stepIntents', 'backupClaims'] as const) {
    const rawMap = journal[mapKey];
    if (!rawMap || typeof rawMap !== 'object' || Array.isArray(rawMap)) continue;
    for (const entry of Object.values(rawMap as Record<string, unknown>)) {
      const reqId = (entry as { requestId?: unknown })?.requestId;
      if (typeof reqId === 'string' && reqId.length > 0) {
        ids.add(reqId);
      }
    }
  }
  const v2Steps = journal.steps;
  if (v2Steps && typeof v2Steps === 'object' && !Array.isArray(v2Steps)) {
    for (const step of Object.values(v2Steps as Record<string, unknown>)) {
      const intentReqId = (step as { currentIntent?: { requestId?: unknown } })?.currentIntent?.requestId;
      if (typeof intentReqId === 'string' && intentReqId.length > 0) {
        ids.add(intentReqId);
      }
      const attemptIds = (step as { attemptIds?: unknown })?.attemptIds;
      if (Array.isArray(attemptIds)) {
        for (const id of attemptIds) {
          if (typeof id === 'string' && id.length > 0) {
            ids.add(id);
          }
        }
      }
    }
  }
  return [...ids];
}

export async function hasUnresolvedResearchProviderDispatch(
  tx: Prisma.TransactionClient | Record<string, any>,
  usageJournal: unknown,
): Promise<boolean> {
  const requestIds = extractResearchJournalRequestIds(usageJournal);
  if (requestIds.length === 0) return false;
  const client = tx as Prisma.TransactionClient;
  if (!client.aiProviderRequest) return false;

  const isUnresolved = (providerReq: { status: string; attempts?: Array<{ dispatchState: string }> } | null | undefined) =>
    Boolean(
      providerReq &&
      (providerReq.status === 'UNKNOWN' ||
        providerReq.status === 'RUNNING' ||
        (providerReq.attempts ?? []).some((a) => ['RESERVED', 'DISPATCHING', 'UNKNOWN'].includes(a.dispatchState))),
    );

  if (typeof client.aiProviderRequest.findMany === 'function') {
    const providerReqs = await client.aiProviderRequest.findMany({
      where: { callerService: 'ai-service', requestId: { in: requestIds } },
      include: { attempts: true },
    });
    return providerReqs.some(isUnresolved);
  }

  for (const reqId of requestIds) {
    const providerReq = await client.aiProviderRequest.findUnique({
      where: { callerService_requestId: { callerService: 'ai-service', requestId: reqId } },
      include: { attempts: true },
    });
    if (isUnresolved(providerReq)) {
      return true;
    }
  }
  return false;
}

/**
 * Shared v3 RUN_RESEARCH recovery state machine used by both post-run failure handling
 * and periodic stale-binding sweep. Enforces canonical `research_tasks -> ai_agent_job_outbox`
 * locking, authority pause vs generation mismatch distinction, UNKNOWN dispatch hold, and
 * bounded retry/dead-letter transitions.
 */
export async function reconcileResearchRunOutbox(
  tx: Prisma.TransactionClient | Record<string, any>,
  args: {
    job: AiBackgroundJobV3;
    now: Date;
    mode: 'AFTER_RUN' | 'SWEEP';
    expectedLeaseToken?: number;
    expectedDeliveryState?: string | null;
    expectedBoundLeaseToken?: number | null;
    expectedPublisherClaimToken?: string;
  },
): Promise<ResearchOutboxReconcileOutcome> {
  const { job, now, mode } = args;
  const client = tx as Prisma.TransactionClient;

  await lockResearchTaskForUpdate(client, job.targetId);
  const row = await lockBackgroundJob(client, job);
  if (!row || row.deliveryState === 'COMPLETE' || row.deliveryState === 'DEAD_LETTER') {
    return 'NONE';
  }
  if (args.expectedPublisherClaimToken !== undefined && row.claimToken !== args.expectedPublisherClaimToken) {
    return 'NONE';
  }
  if (mode === 'AFTER_RUN') {
    if (row.deliveryState === 'CLAIMED' && args.expectedLeaseToken !== undefined && row.boundLeaseToken !== args.expectedLeaseToken) {
      return 'NONE';
    }
  } else {
    if (row.deliveryState !== args.expectedDeliveryState || row.boundLeaseToken !== args.expectedBoundLeaseToken) {
      return 'NONE';
    }
  }

  const [authority, task] = await Promise.all([
    client.aiRuntimeAuthority.findUnique({ where: { id: 'ai' }, select: { generation: true, state: true } }),
    client.researchTask.findUnique({
      where: { id: job.targetId },
      select: {
        id: true,
        status: true,
        acceptedAt: true,
        writerGeneration: true,
        backgroundRevision: true,
        workflowEpoch: true,
        revision: true,
        leaseToken: true,
        leaseUntil: true,
        deadlineAt: true,
        handoffStatus: true,
        usageJournal: true,
      },
    }),
  ]);

  if (!task) {
    await client.aiAgentJobOutbox.update({
      where: { id: row.id },
      data: {
        deliveryState: 'COMPLETE',
        claimToken: null,
        lockedUntil: null,
        boundLeaseToken: null,
        boundWriterGeneration: null,
        lastErrorCode: 'TARGET_MISSING',
      },
    });
    return 'COMPLETED';
  }

  if (TERMINAL_STATUSES.includes(task.status as (typeof TERMINAL_STATUSES)[number])) {
    await client.aiAgentJobOutbox.update({
      where: { id: row.id },
      data: {
        deliveryState: 'COMPLETE',
        claimToken: null,
        lockedUntil: null,
        boundLeaseToken: null,
        boundWriterGeneration: null,
        lastErrorCode: ['COMPLETED', 'PARTIAL'].includes(task.status) ? null : `TASK_${task.status}`,
      },
    });
    return 'COMPLETED';
  }

  if (task.workflowEpoch !== job.workflowEpoch || task.backgroundRevision !== job.targetRevision) {
    await client.aiAgentJobOutbox.update({
      where: { id: row.id },
      data: {
        deliveryState: 'COMPLETE',
        claimToken: null,
        lockedUntil: null,
        boundLeaseToken: null,
        boundWriterGeneration: null,
        lastErrorCode: 'TARGET_SUPERSEDED',
      },
    });
    return 'COMPLETED';
  }

  if (mode === 'SWEEP' && row.deliveryState === 'CLAIMED') {
    const liveLease = Boolean(task.leaseUntil && task.leaseUntil.getTime() > now.getTime());
    if (liveLease) return 'NONE';
    if (row.boundLeaseToken !== null && task.leaseToken !== row.boundLeaseToken) {
      await client.aiAgentJobOutbox.update({
        where: { id: row.id },
        data: {
          deliveryState: 'COMPLETE',
          claimToken: null,
          lockedUntil: null,
          boundLeaseToken: null,
          boundWriterGeneration: null,
          lastErrorCode: 'LEASE_SUPERSEDED',
        },
      });
      return 'COMPLETED';
    }
  }

  const releaseExpiredLease = async () => {
    if (!RESEARCH_ACTIVE_STATUSES.includes(task.status as (typeof RESEARCH_ACTIVE_STATUSES)[number])) return;
    if (task.leaseUntil && task.leaseUntil.getTime() > now.getTime()) return;
    if (task.leaseUntil !== null) {
      await client.researchTask.updateMany({
        where: {
          id: task.id,
          workflowEpoch: task.workflowEpoch,
          revision: task.revision,
          leaseToken: task.leaseToken,
        },
        data: { leaseUntil: null, workerSlot: null },
      });
    }
  };

  if (!authority || authority.generation !== job.writerGeneration || task.writerGeneration !== job.writerGeneration) {
    await releaseExpiredLease();
    await client.aiAgentJobOutbox.update({
      where: { id: row.id },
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
    return 'HELD';
  }

  if (authority.state !== 'ACTIVE') {
    await releaseExpiredLease();
    await client.aiAgentJobOutbox.update({
      where: { id: row.id },
      data: {
        deliveryState: 'RETRY_WAIT',
        nextAttemptAt: new Date(now.getTime() + EXECUTION_RETRY_MS),
        claimToken: null,
        lockedUntil: null,
        boundLeaseToken: null,
        boundWriterGeneration: null,
        lastErrorCode: 'AUTHORITY_PAUSED',
      },
    });
    return 'HELD';
  }

  const admissionWindowExpired = Boolean(
    task.acceptedAt && now.getTime() - task.acceptedAt.getTime() > RESEARCH_MODEL_DISPATCH_MAX_AGE_MS,
  );
  if (task.deadlineAt.getTime() <= now.getTime() || Date.parse(job.expiresAt) <= now.getTime() || admissionWindowExpired) {
    const expiredCode =
      admissionWindowExpired && task.deadlineAt.getTime() > now.getTime() && Date.parse(job.expiresAt) > now.getTime()
        ? 'RESEARCH_DISPATCH_WINDOW_EXPIRED'
        : 'TARGET_EXPIRED';
    await client.researchTask.updateMany({
      where: { id: task.id, workflowEpoch: task.workflowEpoch, revision: task.revision },
      data: {
        status: 'EXPIRED',
        phase: 'TERMINAL',
        reason: 'EXPIRED',
        revision: { increment: 1 },
        workflowEpoch: { increment: 1 },
        leaseUntil: null,
        workerSlot: null,
        handoffStatus: task.handoffStatus === 'PENDING' ? 'REJECTED' : task.handoffStatus,
      },
    });
    await client.aiAgentJobOutbox.update({
      where: { id: row.id },
      data: {
        deliveryState: 'COMPLETE',
        claimToken: null,
        lockedUntil: null,
        boundLeaseToken: null,
        boundWriterGeneration: null,
        lastErrorCode: expiredCode,
      },
    });
    return 'COMPLETED';
  }

  if (await hasUnresolvedResearchProviderDispatch(client, task.usageJournal)) {
    await releaseExpiredLease();
    await client.aiAgentJobOutbox.update({
      where: { id: row.id },
      data: {
        deliveryState: 'RETRY_WAIT',
        nextAttemptAt: new Date(job.expiresAt),
        claimToken: null,
        lockedUntil: null,
        boundLeaseToken: null,
        boundWriterGeneration: null,
        lastErrorCode: 'HOLD_UNRESOLVED',
      },
    });
    return 'HELD';
  }

  const sessionCheck = evaluateResearchExecutionSessionAndWindow({
    acceptedAt: task.acceptedAt ?? now,
    nowMs: now.getTime(),
    usageJournal: task.usageJournal,
    currentExecutionSessionId: resolveCurrentResearchExecutionSessionId(authority.generation),
  });
  if (!sessionCheck.allowed) {
    await client.researchTask.updateMany({
      where: { id: task.id, workflowEpoch: task.workflowEpoch, revision: task.revision },
      data: {
        status: 'EXPIRED',
        phase: 'TERMINAL',
        reason: sessionCheck.reason === 'RESEARCH_EXECUTION_SESSION_STALE' ? 'EXECUTION_SESSION_EXPIRED' : 'EXPIRED',
        revision: { increment: 1 },
        workflowEpoch: { increment: 1 },
        leaseUntil: null,
        workerSlot: null,
        handoffStatus: task.handoffStatus === 'PENDING' ? 'REJECTED' : task.handoffStatus,
      },
    });
    await client.aiAgentJobOutbox.update({
      where: { id: row.id },
      data: {
        deliveryState: 'COMPLETE',
        claimToken: null,
        lockedUntil: null,
        boundLeaseToken: null,
        boundWriterGeneration: null,
        lastErrorCode: sessionCheck.reason,
      },
    });
    return 'COMPLETED';
  }

  const nextAttempts = (row.executionAttempts ?? 0) + 1;
  const exhausted = nextAttempts >= 3;
  await client.researchTask.updateMany({
    where: {
      id: task.id,
      workflowEpoch: task.workflowEpoch,
      revision: task.revision,
      leaseToken: task.leaseToken,
    },
    data: exhausted
      ? {
          status: 'PARTIAL',
          phase: 'TERMINAL',
          reason: 'WORKER_ATTEMPTS_EXHAUSTED',
          revision: { increment: 1 },
          workflowEpoch: { increment: 1 },
          leaseUntil: null,
          workerSlot: null,
          handoffStatus: task.handoffStatus === 'PENDING' ? 'REJECTED' : task.handoffStatus,
        }
      : { leaseUntil: null, workerSlot: null },
  });
  await client.aiAgentJobOutbox.update({
    where: { id: row.id },
    data: {
      deliveryState: exhausted ? 'DEAD_LETTER' : 'RETRY_WAIT',
      ...(!exhausted ? { deliveryRevision: { increment: 1 } } : {}),
      executionAttempts: nextAttempts,
      nextAttemptAt: exhausted ? now : new Date(now.getTime() + EXECUTION_RETRY_MS),
      claimToken: null,
      lockedUntil: null,
      boundLeaseToken: null,
      boundWriterGeneration: null,
      lastErrorCode: exhausted ? 'EXECUTION_ATTEMPTS_EXHAUSTED' : 'EXECUTION_NOT_SENT_RETRY',
    },
  });
  return exhausted ? 'DEAD_LETTERED' : 'REQUEUED';
}

/**
 * Parks an active V2 Research run cleanly for a planned quota/capacity wait window
 * without incrementing crash `executionAttempts`. Preserves canonical lock order:
 * `ai_runtime_authorities` -> `research_tasks` -> `ai_agent_job_outbox` FOR UPDATE.
 */
export async function parkResearchRunForCapacity(
  tx: Prisma.TransactionClient | Record<string, any>,
  args: {
    job: AiBackgroundJobV3;
    lease: ResearchLease;
    retryAt: Date;
    reason: string;
    usageJournal: ResearchExecutionJournalV2;
  },
): Promise<boolean> {
  const client = tx as Prisma.TransactionClient;
  await lockRuntimeAuthorityForUpdate(client);
  await lockResearchTaskForUpdate(client, args.lease.taskId);
  const row = await lockBackgroundJob(client, args.job);
  if (
    !row ||
    row.deliveryState !== 'CLAIMED' ||
    row.boundLeaseToken !== args.lease.leaseToken ||
    row.boundWriterGeneration !== args.lease.writerGeneration ||
    row.deliveryRevision !== args.job.deliveryRevision
  ) {
    return false;
  }

  const parkedTask = await client.researchTask.updateMany({
    where: {
      id: args.lease.taskId,
      ownerId: args.lease.ownerId,
      writerGeneration: args.lease.writerGeneration,
      backgroundRevision: args.job.targetRevision,
      leaseToken: args.lease.leaseToken,
      workflowEpoch: args.lease.workflowEpoch,
      status: { in: [...RESEARCH_ACTIVE_STATUSES] },
    },
    data: {
      leaseUntil: null,
      workerSlot: null,
      usageJournal: args.usageJournal as unknown as Prisma.InputJsonValue,
    },
  });
  if (parkedTask.count !== 1) {
    return false;
  }

  const outboxUpdated = await client.aiAgentJobOutbox.updateMany({
    where: {
      id: row.id,
      schemaVersion: 3,
      status: 'V3',
      deliveryRevision: args.job.deliveryRevision,
      deliveryState: 'CLAIMED',
      boundLeaseToken: args.lease.leaseToken,
      boundWriterGeneration: args.lease.writerGeneration,
    },
    data: {
      deliveryState: 'RETRY_WAIT',
      nextAttemptAt: args.retryAt,
      deliveryRevision: { increment: 1 },
      claimToken: null,
      lockedUntil: null,
      boundLeaseToken: null,
      boundWriterGeneration: null,
      lastErrorCode: args.reason,
    },
  });
  return outboxUpdated.count === 1;
}

/**
 * Local-only current-generation JOIN rebind (§10.3 / MA-D12).
 * Keeps original terminal task.writerGeneration, executionSession, workflowEpoch, and CPM accounting untouched.
 * Never applies to non-terminal tasks or reactivates inference.
 */
export async function rebindStrandedResearchJoin(
  tx: Prisma.TransactionClient | Record<string, any>,
  taskId: string,
  now = new Date(),
  traceId = 'rebind-join',
  options?: { locksHeld?: boolean },
): Promise<{ rebound: boolean; jobId?: string; reason?: string }> {
  const client = tx as Prisma.TransactionClient;
  if (!options?.locksHeld) {
    await lockRuntimeAuthorityForUpdate(client);
    await lockResearchTaskForUpdate(client, taskId);
  }

  const [authority, task] = await Promise.all([
    client.aiRuntimeAuthority.findUnique({ where: { id: 'ai' }, select: { generation: true, state: true } }),
    client.researchTask.findUnique({ where: { id: taskId } }),
  ]);

  if (!authority || authority.state !== 'ACTIVE') {
    return { rebound: false, reason: 'AUTHORITY_NOT_ACTIVE' };
  }
  if (!task || (task.status !== 'COMPLETED' && task.status !== 'PARTIAL')) {
    return { rebound: false, reason: 'TASK_NOT_TERMINAL_ARTIFACT' };
  }
  if (task.handoffStatus !== 'PENDING' || !task.resultHash || !task.conversationId || !task.parentRequestId) {
    return { rebound: false, reason: 'HANDOFF_NOT_PENDING' };
  }
  const deliveryUntil = task.deliveryUntil ?? task.workingExpiresAt;
  if (deliveryUntil.getTime() <= now.getTime()) {
    return { rebound: false, reason: 'RETENTION_ELAPSED' };
  }

  const conversation = await client.learningCompanionConversation.findUnique({
    where: { id: task.conversationId },
    select: { id: true, ownerId: true, status: true, payloadExpiresAt: true },
  });
  if (!conversation || conversation.ownerId !== task.ownerId || conversation.status !== 'ACTIVE' || conversation.payloadExpiresAt <= now) {
    return { rebound: false, reason: 'RECIPIENT_UNAVAILABLE' };
  }

  const rebindDedupeKey = `rebind:${createHash('sha256')
    .update(`${task.id}:${task.workflowEpoch}:${task.resultHash}:${authority.generation}:JOIN_RESEARCH`)
    .digest('hex')
    .slice(0, 32)}`;

  const existing = await client.aiAgentJobOutbox.findUnique({ where: { dedupeKey: rebindDedupeKey } });
  if (existing) {
    return { rebound: true, jobId: existing.id };
  }

  const created = await enqueueBackgroundJobV3(client, {
    kind: 'JOIN_RESEARCH',
    targetId: task.id,
    targetRevision: task.revision,
    writerGeneration: authority.generation,
    workflowEpoch: task.workflowEpoch,
    profileVersion: task.profileVersion,
    expiresAt: deliveryUntil.toISOString(),
    traceId,
    causationId: task.requestId,
    dedupeKey: rebindDedupeKey,
  });

  return { rebound: true, jobId: created.jobId };
}
