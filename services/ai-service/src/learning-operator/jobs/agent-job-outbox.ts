import { randomUUID } from 'node:crypto';
import type { Prisma } from '../../generated/prisma/index.js';
import { aiAgentJobSchema, type AiAgentJob } from '@lms/types';

type OwnerRecoveryJobKey = Pick<AiAgentJob, 'taskId' | 'operationId' | 'recoveryRevision'>;

export function ownerReconcileDedupeKey(taskId: string, operationId: string, recoveryRevision: number): string {
  return `owner-reconcile:${taskId}:${operationId}:${recoveryRevision}`;
}

export async function enqueueOwnerReconcile(tx: Prisma.TransactionClient, input: AiAgentJob & { traceId: string }): Promise<void> {
  const { traceId, ...candidate } = input;
  const job = aiAgentJobSchema.parse(candidate);
  const dedupeKey = ownerReconcileDedupeKey(job.taskId, job.operationId, job.recoveryRevision);
  await tx.aiAgentJobOutbox.upsert({
    where: { dedupeKey, schemaVersion: 1 },
    create: {
      id: randomUUID(), dedupeKey, schemaVersion: 1, job: job as unknown as Prisma.InputJsonValue,
      traceId, causationId: job.operationId,
      nextAttemptAt: new Date(Date.now() + 30_000),
    },
    update: {},
  });
}

export async function completeOwnerReconcile(tx: Prisma.TransactionClient, job: OwnerRecoveryJobKey): Promise<void> {
  await tx.aiAgentJobOutbox.updateMany({
    where: { schemaVersion: 1, dedupeKey: ownerReconcileDedupeKey(job.taskId, job.operationId, job.recoveryRevision), status: { not: 'COMPLETED' } },
    data: { status: 'COMPLETED', claimToken: null, lockedUntil: null, lastErrorCode: null },
  });
}

export async function retryOwnerReconcile(tx: Prisma.TransactionClient, job: OwnerRecoveryJobKey, reason: string, userRequested = false): Promise<void> {
  const dedupeKey = ownerReconcileDedupeKey(job.taskId, job.operationId, job.recoveryRevision);
  if (userRequested) {
    const requeued = await tx.aiAgentJobOutbox.updateMany({
      where: { schemaVersion: 1, dedupeKey, status: 'FAILED', lastErrorCode: 'RECOVERY_RETRY_EXHAUSTED' },
      data: { status: 'PENDING', retryCount: 0, nextAttemptAt: new Date(Date.now() + 30_000),
        claimToken: null, lockedUntil: null, lastErrorCode: 'USER_REQUESTED_RECHECK' },
    });
    if (requeued.count) return;
  }
  const current = await tx.aiAgentJobOutbox.findUnique({ where: { dedupeKey, schemaVersion: 1 }, select: { retryCount: true } });
  const baseDelayMs = Math.min(60_000, 5_000 * (2 ** Math.min(current?.retryCount ?? 0, 4)));
  const delayMs = baseDelayMs + Math.floor(Math.random() * (baseDelayMs / 2));
  await tx.aiAgentJobOutbox.updateMany({
    where: { schemaVersion: 1, dedupeKey, status: { in: ['PENDING', 'PROCESSING', 'PUBLISHED'] } },
    data: { status: 'PENDING', retryCount: { increment: 1 }, nextAttemptAt: new Date(Date.now() + delayMs),
      claimToken: null, lockedUntil: null, lastErrorCode: reason },
  });
}

export async function failOwnerReconcile(tx: Prisma.TransactionClient, job: OwnerRecoveryJobKey, reason: string): Promise<void> {
  await tx.aiAgentJobOutbox.updateMany({
    where: { schemaVersion: 1, dedupeKey: ownerReconcileDedupeKey(job.taskId, job.operationId, job.recoveryRevision), status: { not: 'COMPLETED' } },
    data: { status: 'FAILED', claimToken: null, lockedUntil: null, lastErrorCode: reason },
  });
}
