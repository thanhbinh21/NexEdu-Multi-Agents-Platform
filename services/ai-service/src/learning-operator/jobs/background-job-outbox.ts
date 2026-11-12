import { randomUUID } from 'node:crypto';
import { serviceBodyHash } from '@lms/nestjs-common';
import { aiBackgroundJobSchema, type AiBackgroundJob } from '@lms/types';
import type { Prisma } from '../../generated/prisma/index.js';

export const AI_BACKGROUND_TOPICS = {
  jobs: 'ai.background.jobs.v2',
  retry: 'ai.background.jobs.v2.retry-30s',
  retry2: 'ai.background.jobs.v2.retry-30s-2',
  dlq: 'ai.background.jobs.v2.dlq',
  quarantine: 'ai.background.jobs.v2.quarantine',
} as const;

type BackgroundJobInput = Omit<AiBackgroundJob, 'jobId' | 'schemaVersion' | 'deliveryRevision'> & {
  traceId: string; causationId?: string;
};

// Call only within the transaction accepting a runnable target segment; no production callers before cutover.
export async function enqueueBackgroundJob(tx: Prisma.TransactionClient, input: BackgroundJobInput) {
  const { traceId, causationId, ...refs } = input;
  if (typeof traceId !== 'string' || !traceId || traceId.length > 256
    || causationId !== undefined && (typeof causationId !== 'string' || causationId.length > 256)) {
    throw new Error('INVALID_BACKGROUND_METADATA');
  }
  const job = aiBackgroundJobSchema.parse({ ...refs, schemaVersion: 2, jobId: randomUUID(), deliveryRevision: 1 });
  const dedupeKey = `v2:${job.kind}:${job.targetId}:${job.targetRevision}`;
  await tx.aiAgentJobOutbox.createMany({
    data: { id: job.jobId, dedupeKey, schemaVersion: 2, status: 'V2', deliveryState: 'PENDING',
      job: job as unknown as Prisma.InputJsonValue, traceId, causationId },
    skipDuplicates: true,
  });
  const row = await tx.aiAgentJobOutbox.findUnique({ where: { dedupeKey, schemaVersion: 2 } });
  if (!row) throw new Error('BACKGROUND_JOB_CONFLICT');
  const existing = aiBackgroundJobSchema.safeParse(row.job);
  if (!existing.success || serviceBodyHash({ ...existing.data, deliveryRevision: 1 }) !== serviceBodyHash({ ...job, jobId: row.id })) {
    throw new Error('BACKGROUND_JOB_CONFLICT');
  }
  return { jobId: row.id, targetId: job.targetId, backgroundRevision: job.targetRevision, deliveryRevision: row.deliveryRevision };
}
