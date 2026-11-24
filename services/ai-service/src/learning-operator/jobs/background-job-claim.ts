import { serviceBodyHash } from '@lms/nestjs-common';
import {
  aiBackgroundJobAnySchema,
  aiBackgroundJobSchema,
  aiBackgroundJobV3Schema,
  type AiBackgroundJobAny,
} from '@lms/types';
import type { Prisma } from '../../generated/prisma/index.js';

export function backgroundJobMatches(row: { id: string; schemaVersion: number; status: string; deliveryRevision: number; job: unknown }, job: AiBackgroundJobAny) {
  if (row.id !== job.jobId || row.deliveryRevision !== job.deliveryRevision) return false;
  return backgroundJobRefsMatch(row, job);
}

export function backgroundJobRefsMatch(row: { id: string; schemaVersion: number; status: string; job: unknown }, job: AiBackgroundJobAny) {
  if (row.id !== job.jobId) return false;
  if (job.schemaVersion === 2) {
    if (row.schemaVersion !== 2 || row.status !== 'V2') return false;
    const canonical = aiBackgroundJobSchema.safeParse(row.job);
    if (!canonical.success) return false;
    const { deliveryRevision: _canonicalRevision, ...canonicalRefs } = canonical.data;
    const { deliveryRevision: _eventRevision, ...eventRefs } = job;
    return serviceBodyHash(canonicalRefs) === serviceBodyHash(eventRefs);
  }
  if (row.schemaVersion !== 3 || row.status !== 'V3') return false;
  const canonical = aiBackgroundJobV3Schema.safeParse(row.job);
  if (!canonical.success) return false;
  const { deliveryRevision: _canonicalRevision, ...canonicalRefs } = canonical.data;
  const { deliveryRevision: _eventRevision, ...eventRefs } = job;
  return serviceBodyHash(canonicalRefs) === serviceBodyHash(eventRefs);
}

export async function lockBackgroundJob(tx: Prisma.TransactionClient, job: AiBackgroundJobAny) {
  await tx.$queryRaw`SELECT id FROM ai_agent_job_outbox WHERE id = ${job.jobId} FOR UPDATE`;
  const row = await tx.aiAgentJobOutbox.findUnique({ where: { id: job.jobId } });
  return row && backgroundJobMatches(row, job) ? row : null;
}

export async function bindBackgroundJob(tx: Prisma.TransactionClient, job: AiBackgroundJobAny, leaseToken: number): Promise<boolean> {
  const row = await lockBackgroundJob(tx, job);
  if (!row || !['PENDING', 'DELIVERED', 'RETRY_WAIT', 'CLAIMED'].includes(row.deliveryState ?? '')) return false;
  const expectedStatus = job.schemaVersion === 3 ? 'V3' : 'V2';
  const updated = await tx.aiAgentJobOutbox.updateMany({
    where: {
      id: row.id,
      schemaVersion: job.schemaVersion,
      status: expectedStatus,
      deliveryRevision: job.deliveryRevision,
      deliveryState: row.deliveryState,
    },
    data: { deliveryState: 'CLAIMED', boundLeaseToken: leaseToken, boundWriterGeneration: job.writerGeneration },
  });
  return updated.count === 1;
}
