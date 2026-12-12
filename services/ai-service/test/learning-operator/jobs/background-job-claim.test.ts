import { describe, expect, it, vi } from 'vitest';
import { allocateExecutionSlot, bindBackgroundJob, isReadOnlyUnifiedCompanionTurn } from '../../../src/learning-operator/jobs/background-job-claim.js';
import { DEFAULT_CAPACITY_POLICY } from '../../../src/learning-research/research-scheduling.js';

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
  it('identifies only read-only unified Main and Study turns as parallel-safe', () => {
    const safeMain = { conversation: { engineVersion: 'UNIFIED_V1' }, input: { unified: { schemaVersion: 1, runId: 'run', purpose: 'MAIN' } } };
    const safeStudy = { conversation: { engineVersion: 'UNIFIED_V1' }, input: { unified: { schemaVersion: 1, runId: 'run', purpose: 'STUDY' } } };
    expect(isReadOnlyUnifiedCompanionTurn(safeMain)).toBe(true);
    expect(isReadOnlyUnifiedCompanionTurn(safeStudy)).toBe(true);
    expect(isReadOnlyUnifiedCompanionTurn({ ...safeMain, input: { ...safeMain.input, actionBinding: {} } })).toBe(false);
    expect(isReadOnlyUnifiedCompanionTurn({ ...safeMain, conversation: { engineVersion: 'LEGACY_V1' } })).toBe(false);
    expect(isReadOnlyUnifiedCompanionTurn({ ...safeMain, input: { unified: { schemaVersion: 1, runId: 'run', purpose: 'ANALYSIS' } } })).toBe(false);
  });

  it('uses a free interactive slot for a different safe unified conversation while preserving same-conversation and Owner locks', async () => {
    const active = { id: 'active-turn', ownerId: 'owner', conversationId: 'conversation-a', workerSlot: 1,
      conversation: { engineVersion: 'UNIFIED_V1' },
      input: { unified: { schemaVersion: 1, runId: 'run-a', purpose: 'STUDY' } } };
    const tx = {
      learningCompanionTurn: { findMany: vi.fn(async () => [active]) },
      learningOperatorTask: { findMany: vi.fn(async () => []) },
    };
    const policy = { ...DEFAULT_CAPACITY_POLICY, interactiveReservedSlots: 2 };
    const target = { input: { unified: { schemaVersion: 1, runId: 'run-b', purpose: 'MAIN' } },
      conversation: { engineVersion: 'UNIFIED_V1' } };
    const params = { lane: 'INTERACTIVE' as const, ownerId: 'owner', targetId: 'turn-b', targetConversationId: 'conversation-b', target };
    await expect(allocateExecutionSlot(tx as never, { ...params, policy })).resolves.toBe(2);
    await expect(allocateExecutionSlot(tx as never, { ...params, targetConversationId: 'conversation-a', policy })).resolves.toBeNull();
    tx.learningOperatorTask.findMany.mockResolvedValue([{ id: 'owner-task', ownerId: 'owner', workerSlot: 2 }] as never);
    await expect(allocateExecutionSlot(tx as never, { ...params, policy })).resolves.toBeNull();
  });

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
