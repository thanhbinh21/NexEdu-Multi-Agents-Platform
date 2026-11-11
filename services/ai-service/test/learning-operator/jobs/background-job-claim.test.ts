import { describe, expect, it, vi } from 'vitest';
import { bindBackgroundJob } from '../../../src/learning-operator/jobs/background-job-claim.js';

const job = { schemaVersion: 2, jobId: '11111111-1111-4111-8111-111111111111', kind: 'RUN_OPERATOR' as const,
  targetId: '22222222-2222-4222-8222-222222222222', targetRevision: 3, deliveryRevision: 2,
  writerGeneration: 4, profileVersion: 'profile-v1', expiresAt: '2026-11-12T00:00:00.000Z' };

function txFor(overrides: Record<string, unknown> = {}) {
  const row = { id: job.jobId, schemaVersion: 2, status: 'V2', deliveryRevision: 2, deliveryState: 'DELIVERED',
    job: { ...job, deliveryRevision: 1 } };
  const updateMany = vi.fn(async ({ data }: { data: Record<string, unknown> }) => {
    Object.assign(row, data);
    return { count: 1 };
  });
  return { row, updateMany, tx: { $queryRaw: vi.fn(), aiAgentJobOutbox: {
    findUnique: vi.fn(async () => ({ ...row, ...overrides })), updateMany,
  } } };
}

describe('background execution claim binding', () => {
  it('binds a retry delivery only to its matching immutable canonical job', async () => {
    const fixture = txFor();
    await expect(bindBackgroundJob(fixture.tx as never, job, 9)).resolves.toBe(true);
    expect(fixture.tx.$queryRaw).toHaveBeenCalledOnce();
    expect(fixture.updateMany).toHaveBeenCalledWith(expect.objectContaining({
      where: expect.objectContaining({ id: job.jobId, deliveryRevision: 2, deliveryState: 'DELIVERED' }),
      data: { deliveryState: 'CLAIMED', boundLeaseToken: 9, boundWriterGeneration: 4 },
    }));
  });

  it('refuses a stale revision or mutated target without binding a lease', async () => {
    const stale = txFor({ deliveryRevision: 3 });
    await expect(bindBackgroundJob(stale.tx as never, job, 9)).resolves.toBe(false);
    expect(stale.updateMany).not.toHaveBeenCalled();
    const changed = txFor({ job: { ...job, targetId: '33333333-3333-4333-8333-333333333333' } });
    await expect(bindBackgroundJob(changed.tx as never, job, 9)).resolves.toBe(false);
    expect(changed.updateMany).not.toHaveBeenCalled();
  });
});
