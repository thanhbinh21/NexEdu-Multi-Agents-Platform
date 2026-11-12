import { describe, expect, it, vi } from 'vitest';
import { BackgroundJobWorkerService } from '../../../src/learning-operator/jobs/background-job-worker.service.js';

const job = { schemaVersion: 2, jobId: '11111111-1111-4111-8111-111111111111', kind: 'RUN_OPERATOR',
  targetId: '22222222-2222-4222-8222-222222222222', targetRevision: 3, deliveryRevision: 1,
  writerGeneration: 4, profileVersion: 'profile-v1', expiresAt: '2026-11-12T00:00:00.000Z' };
const envelope = { event_id: `${job.jobId}:1`, event_type: 'ai.background.jobs.v2', schema_version: 1,
  timestamp: '2026-11-11T00:00:00.000Z', trace_id: 'worker-test', correlation_id: job.targetId, data: job };
const lease = { taskId: job.targetId, ownerId: '33333333-3333-4333-8333-333333333333', leaseToken: 9,
  workerSlot: 1, writerGeneration: job.writerGeneration };

function workerFixture(recovery?: { afterRun: (job: unknown, lease: unknown) => Promise<'HANDLED' | 'NOOP' | 'HOLD'> },
  role: 'api' | 'dispatcher' | 'worker' | 'combined' = 'api',
  consumerFactory?: (groupId: string) => Promise<any>) {
  const outbox = { id: job.jobId, schemaVersion: 2, status: 'V2', deliveryRevision: 1, deliveryState: 'DELIVERED',
    nextAttemptAt: new Date(0), executionAttempts: 0, boundLeaseToken: null, boundWriterGeneration: null, job: { ...job } };
  const tx = { aiAgentJobOutbox: { findUnique: vi.fn(async () => outbox), update: vi.fn(async ({ data }: any) => Object.assign(outbox, data)),
    updateMany: vi.fn(async () => ({ count: 1 })) }, aiJobQuarantine: { createMany: vi.fn(async () => ({ count: 1 })) },
    learningOperatorTask: { findUnique: vi.fn(async () => null) }, learningCompanionTurn: { findUnique: vi.fn(async () => null) },
    aiRuntimeAuthority: { findUnique: vi.fn(async () => ({ state: 'ACTIVE', generation: job.writerGeneration })) },
    $queryRaw: vi.fn(async () => []), $executeRaw: vi.fn(async () => 1) };
  const prisma = { ...tx, $transaction: vi.fn(async (work: (value: unknown) => unknown) => work(tx)) };
  const tasks = { policy: { leaseMs: 30_000, maxSlots: 2 }, claim: vi.fn(async () => {
    Object.assign(outbox, { deliveryState: 'CLAIMED', boundLeaseToken: lease.leaseToken, boundWriterGeneration: lease.writerGeneration });
    return lease;
  }), deferBackgroundClaim: vi.fn(async () => true),
    startBackgroundExecution: vi.fn(async () => { outbox.executionAttempts++; return { started: true }; }) };
  const companion = { claim: vi.fn(), deferBackgroundClaim: vi.fn(), startBackgroundExecution: vi.fn(),
    config: { leaseMs: 30_000, maxSlots: 2 }, runClaimed: vi.fn(async () => undefined) };
  const operatorRunner = { runClaimed: vi.fn(async () => undefined) };
  const permits = { reserve: vi.fn(async () => false), renew: vi.fn(async () => true), release: vi.fn(async () => undefined) };
  return { outbox, tx, tasks, companion, operatorRunner, permits,
    worker: new BackgroundJobWorkerService(prisma as never, tasks as never, companion as never, operatorRunner as never,
      permits as never, recovery as never, role, consumerFactory as never) };
}

describe('AI background job worker', () => {
  it('consumes v2 batches with manual contiguous offsets only after each job is ACKed', async () => {
    const consumer = { subscribe: vi.fn(async () => undefined), run: vi.fn(async () => undefined),
      commitOffsets: vi.fn(async () => undefined), stop: vi.fn(async () => undefined), disconnect: vi.fn(async () => undefined) };
    const consumerFactory = vi.fn(async () => consumer);
    const previousBroker = process.env.KAFKA_BROKER;
    process.env.KAFKA_BROKER = 'unit-test-broker:9092';
    const fixture = workerFixture(undefined, 'worker', consumerFactory);
    try {
      const handle = vi.spyOn(fixture.worker, 'handle').mockResolvedValue('ACK');
      let options: any;
      consumer.run.mockImplementation(async (received: any) => { options = received; });
      await fixture.worker.onModuleInit();
      expect(options).toMatchObject({ autoCommit: false, eachBatchAutoResolve: false, partitionsConsumedConcurrently: 2 });
      expect(consumer.subscribe).toHaveBeenCalledTimes(4);
      expect(consumer.subscribe.mock.calls.map(([entry]) => entry.topic)).not.toContain('ai.background.jobs.v2.quarantine');
      const heartbeat = vi.fn(async () => undefined);
      const resolveOffset = vi.fn();
      await options.eachBatch({ batch: { topic: envelope.event_type, partition: 1, messages: [
        { offset: '12', value: Buffer.from('{}'), headers: {} }, { offset: '13', value: Buffer.from('{}'), headers: {} },
      ] }, resolveOffset, heartbeat, isRunning: () => true, isStale: () => false });
      expect(handle).toHaveBeenCalledTimes(2);
      expect(resolveOffset.mock.calls).toEqual([['12'], ['13']]);
      expect(consumer.commitOffsets.mock.calls).toEqual([
        [[{ topic: envelope.event_type, partition: 1, offset: '13' }]],
        [[{ topic: envelope.event_type, partition: 1, offset: '14' }]],
      ]);
      await fixture.worker.onModuleDestroy();
      expect(consumer.stop).toHaveBeenCalledOnce();
      expect(consumer.disconnect).toHaveBeenCalledOnce();
    } finally {
      if (previousBroker === undefined) delete process.env.KAFKA_BROKER;
      else process.env.KAFKA_BROKER = previousBroker;
    }
  });

  it('does not commit a later offset after a failed handler in the same batch', async () => {
    const consumer = { subscribe: vi.fn(async () => undefined), run: vi.fn(async () => undefined),
      commitOffsets: vi.fn(async () => undefined), stop: vi.fn(async () => undefined), disconnect: vi.fn(async () => undefined) };
    const previousBroker = process.env.KAFKA_BROKER;
    process.env.KAFKA_BROKER = 'unit-test-broker:9092';
    const fixture = workerFixture(undefined, 'worker', async () => consumer);
    try {
      vi.spyOn(fixture.worker, 'handle').mockResolvedValueOnce('ACK').mockRejectedValueOnce(new Error('safe test failure'));
      let options: any;
      consumer.run.mockImplementation(async (received: any) => { options = received; });
      await fixture.worker.onModuleInit();
      await expect(options.eachBatch({ batch: { topic: envelope.event_type, partition: 0, messages: [
        { offset: '30', value: Buffer.from('{}'), headers: {} }, { offset: '31', value: Buffer.from('{}'), headers: {} },
      ] }, resolveOffset: vi.fn(), heartbeat: vi.fn(async () => undefined), isRunning: () => true, isStale: () => false }))
        .rejects.toThrow('safe test failure');
      expect(consumer.commitOffsets).toHaveBeenCalledOnce();
      expect(consumer.commitOffsets).toHaveBeenCalledWith([{ topic: envelope.event_type, partition: 0, offset: '31' }]);
    } finally {
      await fixture.worker.onModuleDestroy();
      if (previousBroker === undefined) delete process.env.KAFKA_BROKER;
      else process.env.KAFKA_BROKER = previousBroker;
    }
  });

  it('durably defers a claimed job when Redis capacity is full without starting an execution attempt', async () => {
    const fixture = workerFixture();
    await expect(fixture.worker.handle(JSON.stringify(envelope), { topic: envelope.event_type, partition: 0, offset: '12' }))
      .resolves.toBe('ACK');
    expect(fixture.tasks.claim).toHaveBeenCalledWith(job.targetId, expect.objectContaining(job));
    expect(fixture.permits.reserve).toHaveBeenCalledOnce();
    expect(fixture.tasks.deferBackgroundClaim).toHaveBeenCalledWith(lease, expect.objectContaining(job), 'WORKER_CAPACITY_BUSY');
    expect(fixture.tasks.startBackgroundExecution).not.toHaveBeenCalled();
    expect(fixture.operatorRunner.runClaimed).not.toHaveBeenCalled();
  });

  it('runs the existing Operator adapter only after permit reserve and completes the bound outbox row durably', async () => {
    const fixture = workerFixture();
    fixture.permits.reserve.mockResolvedValue(true);
    await expect(fixture.worker.handle(JSON.stringify(envelope), { topic: envelope.event_type, partition: 0, offset: '14' }))
      .resolves.toBe('ACK');
    expect(fixture.tasks.startBackgroundExecution).toHaveBeenCalledWith(lease, expect.objectContaining(job));
    expect(fixture.operatorRunner.runClaimed).toHaveBeenCalledOnce();
    expect(fixture.outbox).toMatchObject({ deliveryState: 'COMPLETE', executionAttempts: 1,
      boundLeaseToken: null, boundWriterGeneration: null });
    expect(fixture.permits.release).toHaveBeenCalledWith({ ownerId: lease.ownerId, targetId: job.targetId,
      leaseToken: lease.leaseToken, writerGeneration: lease.writerGeneration });
  });

  it('hands normal runner returns to recovery before completing the outbox claim', async () => {
    const recovery = { afterRun: vi.fn(async () => 'HANDLED' as const) };
    const fixture = workerFixture(recovery);
    fixture.permits.reserve.mockResolvedValue(true);
    await expect(fixture.worker.handle(JSON.stringify(envelope), { topic: envelope.event_type, partition: 0, offset: '18' }))
      .resolves.toBe('ACK');
    expect(recovery.afterRun).toHaveBeenCalledWith(expect.objectContaining(job), lease);
    expect(fixture.outbox.deliveryState).toBe('CLAIMED');
  });

  it('executes an initial DELIVERED event even while its publisher repair timestamp is in the future', async () => {
    const fixture = workerFixture();
    fixture.outbox.nextAttemptAt = new Date(Date.now() + 120_000);
    fixture.permits.reserve.mockResolvedValue(true);
    await expect(fixture.worker.handle(JSON.stringify(envelope), { topic: envelope.event_type, partition: 0, offset: '16' }))
      .resolves.toBe('ACK');
    expect(fixture.tasks.claim).toHaveBeenCalledOnce();
    expect(fixture.tasks.startBackgroundExecution).toHaveBeenCalledOnce();
    expect(fixture.operatorRunner.runClaimed).toHaveBeenCalledOnce();
    expect(fixture.outbox).toMatchObject({ deliveryState: 'COMPLETE', executionAttempts: 1 });
  });

  it('holds an old-generation target for explicit recovery at its original wall expiry', async () => {
    const fixture = workerFixture();
    const expiresAt = new Date(Date.now() + 60_000);
    const oldGenerationJob = { ...job, expiresAt: expiresAt.toISOString() };
    const oldGenerationEnvelope = { ...envelope, event_id: `${oldGenerationJob.jobId}:1`, data: oldGenerationJob };
    Object.assign(fixture.outbox, { job: oldGenerationJob, deliveryState: 'DELIVERED' });
    fixture.tasks.claim.mockResolvedValueOnce(null as never);
    fixture.tx.learningOperatorTask.findUnique.mockResolvedValueOnce({
      backgroundRevision: oldGenerationJob.targetRevision, writerGeneration: oldGenerationJob.writerGeneration,
      leaseToken: 0, workerSlot: null, leaseUntil: null, status: 'QUEUED', expiresAt,
      profileVersion: oldGenerationJob.profileVersion,
    } as never);
    fixture.tx.aiRuntimeAuthority.findUnique.mockResolvedValueOnce({ state: 'ACTIVE', generation: job.writerGeneration + 1 } as never);

    await expect(fixture.worker.handle(JSON.stringify(oldGenerationEnvelope),
      { topic: oldGenerationEnvelope.event_type, partition: 0, offset: '17' })).resolves.toBe('ACK');
    expect(fixture.outbox).toMatchObject({ deliveryState: 'RETRY_WAIT', lastErrorCode: 'GENERATION_RECOVERY_REQUIRED',
      nextAttemptAt: expiresAt, executionAttempts: 0, boundLeaseToken: null });
    expect(fixture.tasks.startBackgroundExecution).not.toHaveBeenCalled();
    expect(fixture.permits.reserve).not.toHaveBeenCalled();
    expect(fixture.operatorRunner.runClaimed).not.toHaveBeenCalled();
  });

  it('does not ACK when canonical outbox state cannot be read', async () => {
    const fixture = workerFixture();
    const databaseFailure = new Error('DATABASE_UNAVAILABLE');
    fixture.tx.aiAgentJobOutbox.findUnique.mockRejectedValueOnce(databaseFailure);
    await expect(fixture.worker.handle(JSON.stringify(envelope), { topic: envelope.event_type, partition: 0, offset: '15' }))
      .rejects.toBe(databaseFailure);
    expect(fixture.tasks.claim).not.toHaveBeenCalled();
    expect(fixture.tx.aiJobQuarantine.createMany).not.toHaveBeenCalled();
  });

  it('quarantines oversized envelopes by hash without parsing or claiming their target', async () => {
    const fixture = workerFixture();
    const body = 'x'.repeat(16_385);
    await expect(fixture.worker.handle(body, { topic: envelope.event_type, partition: 1, offset: '13' })).resolves.toBe('ACK');
    expect(fixture.tx.aiJobQuarantine.createMany).toHaveBeenCalledWith(expect.objectContaining({
      data: expect.objectContaining({ sourceOffset: '13', reasonCode: 'AI_BACKGROUND_ENVELOPE_TOO_LARGE',
        payloadHash: expect.stringMatching(/^[a-f0-9]{64}$/u) }), skipDuplicates: true,
    }));
    expect(JSON.stringify(fixture.tx.aiJobQuarantine.createMany.mock.calls[0]?.[0])).not.toContain(body);
    expect(fixture.tasks.claim).not.toHaveBeenCalled();
  });
});
