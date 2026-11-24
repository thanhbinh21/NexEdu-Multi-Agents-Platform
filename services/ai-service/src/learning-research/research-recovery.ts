import type { AiBackgroundJobV3 } from '@lms/types';
import { lockBackgroundJob } from '../learning-operator/jobs/background-job-claim.js';
import type { Prisma } from '../generated/prisma/index.js';
import { RESEARCH_ACTIVE_STATUSES } from './research-task.service.js';

const EXECUTION_RETRY_MS = 30_000;
const TERMINAL_STATUSES = ['COMPLETED', 'PARTIAL', 'CANCELLED', 'EXPIRED', 'FAILED'] as const;

export type ResearchOutboxReconcileOutcome =
  | 'NONE'
  | 'REQUEUED'
  | 'DEAD_LETTERED'
  | 'HELD'
  | 'COMPLETED';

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

  for (const reqId of requestIds) {
    const providerReq = await client.aiProviderRequest.findUnique({
      where: { callerService_requestId: { callerService: 'ai-service', requestId: reqId } },
      include: { attempts: true },
    });
    if (
      providerReq &&
      (providerReq.status === 'UNKNOWN' ||
        providerReq.status === 'RUNNING' ||
        providerReq.attempts.some((a) => ['DISPATCHING', 'SENT', 'UNKNOWN'].includes(a.dispatchState)))
    ) {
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

  if (task.deadlineAt.getTime() <= now.getTime() || Date.parse(job.expiresAt) <= now.getTime()) {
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
        lastErrorCode: 'TARGET_EXPIRED',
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
