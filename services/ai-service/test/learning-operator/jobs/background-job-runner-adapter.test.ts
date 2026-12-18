import { describe, expect, it, vi } from 'vitest';
import { OperatorRunnerService } from '../../../src/learning-operator/operator-runner.service.js';
import { CompanionService } from '../../../src/learning-companion/companion.service.js';

describe('background runner adapters', () => {
  it('forwards the claimed Operator lease and abort signal to the existing runner', async () => {
    const runner = new OperatorRunnerService({} as never, {} as never, {} as never, {} as never, {} as never, async () => undefined);
    const run = vi.spyOn(runner as any, 'run').mockResolvedValue(undefined);
    const lease = { taskId: '11111111-1111-4111-8111-111111111111', ownerId: '22222222-2222-4222-8222-222222222222',
      leaseToken: 1, workerSlot: 1, writerGeneration: 1 };
    const controller = new AbortController();
    await (runner as any).runClaimed(lease, controller.signal);
    expect(run).toHaveBeenCalledWith(lease, controller.signal);
  });

  it('forwards the claimed Companion lease, abort signal and persisted deadline', async () => {
    const service = new CompanionService({} as never, {} as never, {} as never, {} as never);
    const run = vi.spyOn(service as any, 'run').mockResolvedValue(undefined);
    const lease = { turnId: '11111111-1111-4111-8111-111111111111', conversationId: '22222222-2222-4222-8222-222222222222',
      ownerId: '33333333-3333-4333-8333-333333333333', leaseToken: 1, workerSlot: 1, writerGeneration: 1 };
    const controller = new AbortController();
    const deadline = new Date('2026-11-12T00:00:00.000Z');
    const backgroundJob = { schemaVersion: 2, kind: 'RUN_COMPANION', jobId: '44444444-4444-4444-8444-444444444444' };
    await (service as any).runClaimed(lease, controller.signal, deadline, backgroundJob);
    expect(run).toHaveBeenCalledWith(lease, controller.signal, deadline.toISOString(), backgroundJob);
  });
});
