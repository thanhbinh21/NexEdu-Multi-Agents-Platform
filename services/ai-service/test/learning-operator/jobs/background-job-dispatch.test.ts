import { describe, expect, it, vi } from 'vitest';
import * as kafka from '@lms/kafka-client';
import { BackgroundJobDispatcherService } from '../../../src/learning-operator/jobs/background-job-dispatcher.service.js';

describe('AI background dispatcher role gate', () => {
  it('has a startup hook but the default API role never schedules dispatch', () => {
    expect(BackgroundJobDispatcherService.prototype.onModuleInit).toBeTypeOf('function');
    expect(() => new BackgroundJobDispatcherService({} as never, undefined, undefined, 'api').onModuleInit()).not.toThrow();
  });

  it('sweeps due recovery before the dispatcher can terminalize an expired target', async () => {
    const order: string[] = [];
    const recovery = { sweepStaleBindings: vi.fn(async () => { order.push('recovery'); }) };
    const prisma = { aiRuntimeAuthority: { findUnique: vi.fn(async () => ({ state: 'ACTIVE', backgroundTransportLane: 'KAFKA' })) } };
    const dispatcher = new BackgroundJobDispatcherService(prisma as never, undefined, undefined, 'dispatcher', recovery as never);
    Object.assign(dispatcher, {
      dispatchDue: vi.fn(async () => { order.push('dispatch'); }),
      dispatchQuarantineDue: vi.fn(async () => { order.push('quarantine'); }),
    });

    await (dispatcher as any).runCycle();

    expect(order).toEqual(['recovery', 'dispatch', 'quarantine']);
  });
});

function dispatcherFixture(changeClaimOnFinalRead = false, advanceClockAfterPublishCas = false, lane = 'KAFKA') {
  const now = Date.now();
  let clock = now;
  let connected = false;
  let targetReads = 0;
  const events: string[] = [];
  const id = '11111111-1111-4111-8111-111111111111';
  const targetId = '22222222-2222-4222-8222-222222222222';
  const expiresAt = new Date(now + 120_000);
  const row = {
    id, schemaVersion: 2, status: 'V2', deliveryRevision: 1, claimToken: null, deliveryState: 'PENDING',
    nextAttemptAt: new Date(now - 1_000), lockedUntil: null, executionAttempts: 0, publishAttempts: 0,
    traceId: 'dispatcher-unit', causationId: null,
    job: { schemaVersion: 2, jobId: id, kind: 'RUN_OPERATOR', targetId, targetRevision: 1, deliveryRevision: 1,
      writerGeneration: 1, profileVersion: 'profile-v1', expiresAt: expiresAt.toISOString() },
  } as any;
  const updateMany = vi.fn(async (args: any) => {
    if (args.data.claimToken && args.data.lockedUntil) {
      events.push('claim');
      row.claimToken = args.data.claimToken;
      row.lockedUntil = args.data.lockedUntil;
      return { count: 1 };
    }
    if (args.data.publishAttempts?.increment) {
      events.push('publish-cas');
      if (args.where.claimToken !== row.claimToken || row.lockedUntil?.getTime() <= args.where.lockedUntil?.gt?.getTime()) return { count: 0 };
      row.publishAttempts += 1;
      if (advanceClockAfterPublishCas) {
        clock = now + 30_000 - 5;
        advanceClockOnNextRead = true;
      }
      return { count: 1 };
    }
    if (args.data.deliveryState === 'DELIVERED') events.push('delivered');
    return { count: 0 };
  });
  const store = {
    aiRuntimeAuthority: { findUnique: vi.fn(async () => ({ state: 'ACTIVE', backgroundTransportLane: lane })) },
    aiAgentJobOutbox: { findMany: vi.fn(async () => [row]), updateMany },
    learningOperatorTask: { findUnique: vi.fn(async () => {
      targetReads += 1;
      events.push('target');
      if (changeClaimOnFinalRead && targetReads === 2) row.claimToken = 'newer-dispatcher-claim';
      return { backgroundRevision: 1, writerGeneration: 1, status: 'QUEUED', expiresAt, profileVersion: 'profile-v1' };
    }) },
    learningCompanionTurn: { findUnique: vi.fn() },
  };
  const send = vi.fn(async () => { events.push('send'); });
  const producer = { send, disconnect: vi.fn(async () => undefined) };
  const createProducer = vi.spyOn(kafka, 'createProducer').mockImplementation(async () => {
    connected = true;
    return producer as never;
  });
  let advanceClockOnNextRead = false;
  const clockSpy = vi.spyOn(Date, 'now').mockImplementation(() => {
    const sampled = clock;
    if (advanceClockOnNextRead) {
      advanceClockOnNextRead = false;
      clock = now + 30_000 + 500;
    }
    return sampled;
  });
  return { now, events, row, producer, createProducer, clockSpy,
    dispatcher: new BackgroundJobDispatcherService(store as never) };
}

describe('AI background dispatcher publish fencing', () => {
  it('expires a deferred Research task and its outbox together without republishing', async () => {
    const now = Date.now();
    const id = '11111111-1111-4111-8111-111111111111';
    const taskId = '22222222-2222-4222-8222-222222222222';
    const deadlineAt = new Date(now - 1000);
    const row = { id, schemaVersion: 3, status: 'V3', deliveryRevision: 1, claimToken: null,
      deliveryState: 'RETRY_WAIT', boundLeaseToken: null, nextAttemptAt: deadlineAt, lockedUntil: null,
      job: { schemaVersion: 3, jobId: id, kind: 'RUN_RESEARCH', targetId: taskId, targetRevision: 1,
        deliveryRevision: 1, writerGeneration: 1, workflowEpoch: 1, profileVersion: 'research-v1',
        expiresAt: deadlineAt.toISOString() } };
    const tx = {
      $queryRaw: vi.fn(),
      aiRuntimeAuthority: { findUnique: vi.fn(async () => ({ generation: 1, state: 'ACTIVE', backgroundTransportLane: 'KAFKA' })) },
      aiAgentJobOutbox: { findMany: vi.fn(async () => [row]), findUnique: vi.fn(async () => row),
        updateMany: vi.fn(async ({ data }) => { Object.assign(row, data); return { count: 1 }; }),
        update: vi.fn(async ({ data }) => { Object.assign(row, data); }) },
      researchTask: { findUnique: vi.fn(async () => ({ id: taskId, status: 'PLANNING', backgroundRevision: 1, revision: 2,
        writerGeneration: 1, workflowEpoch: 1, leaseToken: 1, leaseUntil: null, deadlineAt, handoffStatus: 'PENDING' })),
        updateMany: vi.fn(async () => ({ count: 1 })) },
    };
    const publisher = vi.fn();
    const dispatcher = new BackgroundJobDispatcherService({ ...tx, $transaction: (cb: Function) => cb(tx) } as never, publisher);
    await dispatcher.dispatchDue(new Date(now), 1);
    expect(tx.researchTask.updateMany).toHaveBeenCalledWith(expect.objectContaining({
      data: expect.objectContaining({ status: 'EXPIRED', handoffStatus: 'REJECTED', workflowEpoch: { increment: 1 } }),
    }));
    expect(row).toMatchObject({ deliveryState: 'COMPLETE', claimToken: null, lastErrorCode: 'TARGET_EXPIRED' });
    expect(publisher).not.toHaveBeenCalled();
  });

  it('does not dispatch or publish while the durable transport lane remains DATABASE', async () => {
    const fixture = dispatcherFixture(false, false, 'DATABASE');
    try {
      await fixture.dispatcher.dispatchDue(new Date(fixture.now), 1);
      expect(fixture.producer.send).not.toHaveBeenCalled();
      expect(fixture.row.publishAttempts).toBe(0);
    } finally {
      fixture.createProducer.mockRestore();
      fixture.clockSpy.mockRestore();
    }
  });

  it('does not publish after the claim changes during the final target check', async () => {
    const fixture = dispatcherFixture(true);
    try {
      await fixture.dispatcher.dispatchDue(new Date(fixture.now), 1);
      const lastTargetRead = fixture.events.lastIndexOf('target');
      const publishCas = fixture.events.indexOf('publish-cas');
      expect(publishCas).toBeGreaterThan(lastTargetRead);
      expect(fixture.producer.send).not.toHaveBeenCalled();
      expect(fixture.row.publishAttempts).toBe(0);
    } finally {
      fixture.createProducer.mockRestore();
      fixture.clockSpy.mockRestore();
    }
  });

  it('bounds each Kafka send to the existing 30 second dispatcher lease', async () => {
    const fixture = dispatcherFixture();
    try {
      await fixture.dispatcher.dispatchDue(new Date(fixture.now), 1);
      expect(fixture.producer.send).toHaveBeenCalledWith(expect.objectContaining({ timeout: 30_000 }));
      expect(fixture.events.indexOf('send')).toBeGreaterThan(fixture.events.indexOf('publish-cas'));
    } finally {
      fixture.createProducer.mockRestore();
      fixture.clockSpy.mockRestore();
    }
  });

  it('uses one lease-time sample for the send timeout', async () => {
    const fixture = dispatcherFixture(false, true);
    try {
      await fixture.dispatcher.dispatchDue(new Date(fixture.now), 1);
      expect(fixture.producer.send).toHaveBeenCalledWith(expect.objectContaining({ timeout: 5 }));
    } finally {
      fixture.createProducer.mockRestore();
      fixture.clockSpy.mockRestore();
    }
  });
});

describe('AI poison quarantine publisher', () => {
  it('publishes only the durable hash and source locator, then records acknowledgement', async () => {
    const now = new Date();
    const quarantine = { id: 'quarantine-1', sourceTopic: 'ai.background.jobs.v2', sourcePartition: 2,
      sourceOffset: '19', payloadHash: 'a'.repeat(64), reasonCode: 'INVALID_BACKGROUND_ENVELOPE', traceId: 'trace-safe',
      publishedAt: null, publishAttempts: 0, nextAttemptAt: new Date(now.getTime() - 1000), claimToken: null, lockedUntil: null };
    const rows = { aiRuntimeAuthority: { findUnique: vi.fn(async () => ({ state: 'ACTIVE', backgroundTransportLane: 'KAFKA' })) },
      aiAgentJobOutbox: {}, learningOperatorTask: {}, learningCompanionTurn: {},
      aiJobQuarantine: { findMany: vi.fn(async () => [quarantine]), updateMany: vi.fn(async ({ data }: any) => {
        Object.assign(quarantine, data, data.publishedAt ? {} : {});
        if (data.publishAttempts?.increment) quarantine.publishAttempts += data.publishAttempts.increment;
        return { count: 1 };
      }) } };
    const publish = vi.fn(async () => undefined);
    const dispatcher = new BackgroundJobDispatcherService(rows as never, undefined, publish as never);

    await dispatcher.dispatchQuarantineDue(now, 1);

    expect(publish).toHaveBeenCalledOnce();
    expect(publish.mock.calls[0]?.[0]).toMatchObject({ event_type: 'ai.background.jobs.v2.quarantine', data: {
      source_topic: quarantine.sourceTopic, source_partition: 2, source_offset: '19', payload_hash: 'a'.repeat(64),
      reason_code: 'INVALID_BACKGROUND_ENVELOPE',
    } });
    expect(JSON.stringify(publish.mock.calls[0]?.[0])).not.toContain('raw');
    expect(rows.aiJobQuarantine.updateMany).toHaveBeenCalledWith(expect.objectContaining({ data: expect.objectContaining({ publishedAt: expect.any(Date) }) }));
  });
});

describe('AI background dispatcher wakeup and query coalescing', () => {
  it('notifyDue triggers an immediate dispatch cycle on dispatcher role and coalesces concurrent signals', async () => {
    const recovery = { sweepStaleBindings: vi.fn(async () => {}) };
    const prisma = { aiRuntimeAuthority: { findUnique: vi.fn(async () => ({ state: 'ACTIVE', backgroundTransportLane: 'KAFKA' })) } };
    const apiDispatcher = new BackgroundJobDispatcherService(prisma as never, undefined, undefined, 'api', recovery as never);
    (apiDispatcher as any).notifyDue();
    expect(recovery.sweepStaleBindings).not.toHaveBeenCalled();

    let releaseFirst!: () => void;
    let calls = 0;
    recovery.sweepStaleBindings.mockImplementation(async () => {
      calls += 1;
      if (calls === 1) await new Promise<void>(resolve => { releaseFirst = resolve; });
    });
    const publisher = vi.fn(async () => undefined);
    const dispatcher = new BackgroundJobDispatcherService(prisma as never, publisher as never, vi.fn(async () => undefined) as never, 'dispatcher', recovery as never);
    Object.assign(dispatcher, { dispatchDue: vi.fn(async () => {}), dispatchQuarantineDue: vi.fn(async () => {}) });

    (dispatcher as any).notifyDue();
    await new Promise(resolve => setTimeout(resolve, 10));
    expect(calls).toBe(1);
    (dispatcher as any).notifyDue();
    (dispatcher as any).notifyDue();
    releaseFirst();
    await new Promise(resolve => setTimeout(resolve, 20));
    expect(calls).toBe(2);
  });

  it('skips duplicate targetDisposition and fallback metadata updateMany when publisher is ready and DELIVERED matches', async () => {
    const now = Date.now();
    const id = '11111111-1111-4111-8111-111111111111';
    const targetId = '22222222-2222-4222-8222-222222222222';
    const expiresAt = new Date(now + 120_000);
    const row = {
      id, schemaVersion: 2, status: 'V2', deliveryRevision: 1, claimToken: null, deliveryState: 'PENDING',
      nextAttemptAt: new Date(now - 1_000), lockedUntil: null, executionAttempts: 0, publishAttempts: 0,
      traceId: 'dispatcher-unit', causationId: null,
      job: { schemaVersion: 2, jobId: id, kind: 'RUN_OPERATOR', targetId, targetRevision: 1, deliveryRevision: 1,
        writerGeneration: 1, profileVersion: 'profile-v1', expiresAt: expiresAt.toISOString() },
    } as any;
    const deliveredUpdates: any[] = [];
    const store = {
      aiRuntimeAuthority: { findUnique: vi.fn(async () => ({ state: 'ACTIVE', backgroundTransportLane: 'KAFKA' })) },
      aiAgentJobOutbox: {
        findMany: vi.fn(async () => [row]),
        updateMany: vi.fn(async (args: any) => {
          if (args.data.claimToken && args.data.lockedUntil) {
            row.claimToken = args.data.claimToken;
            row.lockedUntil = args.data.lockedUntil;
            return { count: 1 };
          }
          if (args.data.publishAttempts?.increment) {
            row.publishAttempts += 1;
            return { count: 1 };
          }
          if (args.data.publishedAt) {
            deliveredUpdates.push(args);
            return { count: 1 };
          }
          return { count: 0 };
        }),
      },
      learningOperatorTask: {
        findUnique: vi.fn(async () => ({ backgroundRevision: 1, writerGeneration: 1, status: 'QUEUED', expiresAt, profileVersion: 'profile-v1' })),
      },
      learningCompanionTurn: { findUnique: vi.fn() },
    };
    const publisher = vi.fn(async () => undefined);
    const dispatcher = new BackgroundJobDispatcherService(store as never, publisher as never, vi.fn(async () => undefined) as never);

    await dispatcher.dispatchDue(new Date(now), 1);

    expect(publisher).toHaveBeenCalledOnce();
    expect(store.learningOperatorTask.findUnique).toHaveBeenCalledTimes(1);
    expect(deliveredUpdates).toHaveLength(1);
  });

  it('A-S: round-robins V4 RUN_CHILD jobs across actors so a heavy actor does not starve small actors', async () => {
    const baseTime = new Date('2026-12-20T00:00:00.000Z');
    const idA1 = '10000000-0000-4000-8000-000000000001';
    const idA2 = '10000000-0000-4000-8000-000000000002';
    const idA3 = '10000000-0000-4000-8000-000000000003';
    const idB1 = '10000000-0000-4000-8000-000000000004';
    const idC1 = '10000000-0000-4000-8000-000000000005';
    const makeRow = (n: number, targetId: string) => ({
      id: `00000000-0000-4000-8000-00000000000${n}`,
      schemaVersion: 4,
      status: 'V4',
      deliveryRevision: 1,
      deliveryState: 'PENDING',
      nextAttemptAt: new Date(baseTime.getTime() + n * 1000),
      job: {
        schemaVersion: 4,
        jobId: `00000000-0000-4000-8000-00000000000${n}`,
        kind: 'RUN_CHILD',
        targetId,
        targetRevision: 1,
        deliveryRevision: 1,
        writerGeneration: 1,
        workflowEpoch: 1,
        profileVersion: 'v1',
        expiresAt: new Date(baseTime.getTime() + 600_000).toISOString(),
      },
    });
    const rows = [
      makeRow(1, idA1),
      makeRow(2, idA2),
      makeRow(3, idA3),
      makeRow(4, idB1),
      makeRow(5, idC1),
    ];
    const prisma = {
      aiChildTask: {
        findMany: vi.fn().mockResolvedValue([
          { id: idA1, ownerId: 'actor-heavy', createdAt: new Date(baseTime.getTime() + 1000) },
          { id: idA2, ownerId: 'actor-heavy', createdAt: new Date(baseTime.getTime() + 2000) },
          { id: idA3, ownerId: 'actor-heavy', createdAt: new Date(baseTime.getTime() + 3000) },
          { id: idB1, ownerId: 'actor-small-b', createdAt: new Date(baseTime.getTime() + 4000) },
          { id: idC1, ownerId: 'actor-small-c', createdAt: new Date(baseTime.getTime() + 5000) },
        ]),
      },
    };
    const dispatcher = new BackgroundJobDispatcherService(prisma as never);
    const ordered = await (dispatcher as any).orderFairV4ChildRows(rows);
    expect(ordered.map((r: any) => r.job.targetId)).toEqual([
      idA1, idB1, idC1, idA2, idA3,
    ]);
  });

  it('A-S: reaches other actors on a later bounded sweep when one actor fills the first page', async () => {
    const now = new Date();
    const childOwners = new Map([
      ['10000000-0000-4000-8000-000000000001', 'actor-heavy'],
      ['10000000-0000-4000-8000-000000000002', 'actor-heavy'],
      ['10000000-0000-4000-8000-000000000003', 'actor-heavy'],
      ['10000000-0000-4000-8000-000000000004', 'actor-small-b'],
      ['10000000-0000-4000-8000-000000000005', 'actor-small-c'],
    ]);
    const rows = [...childOwners.keys()].map((targetId, index) => {
      const id = `00000000-0000-4000-8000-00000000000${index + 1}`;
      return {
        id, schemaVersion: 4, status: 'V4', deliveryRevision: 1, claimToken: null, deliveryState: 'PENDING',
        nextAttemptAt: new Date(now.getTime() - 5_000 + index * 1_000), lockedUntil: null,
        executionAttempts: 0, publishAttempts: 0, traceId: id, causationId: null,
        job: { schemaVersion: 4, jobId: id, kind: 'RUN_CHILD', targetId, targetRevision: 1, deliveryRevision: 1,
          workflowEpoch: 1, writerGeneration: 1, profileVersion: 'profile-v1',
          expiresAt: new Date(now.getTime() + 60_000).toISOString() },
      };
    });
    const publishedTargets: string[] = [];
    const store = {
      aiRuntimeAuthority: { findUnique: vi.fn(async () => ({ state: 'ACTIVE', backgroundTransportLane: 'KAFKA' })) },
      aiAgentJobOutbox: {
        findMany: vi.fn(async ({ where, take }: any) => rows
          .filter(row => row.deliveryState !== 'COMPLETE' && row.nextAttemptAt <= where.nextAttemptAt.lte
            && (!row.lockedUntil || row.lockedUntil <= where.AND[0].OR[1].lockedUntil.lte))
          .sort((a, b) => a.nextAttemptAt.getTime() - b.nextAttemptAt.getTime() || a.id.localeCompare(b.id))
          .slice(0, take)),
        updateMany: vi.fn(async ({ where, data }: any) => {
          const row = rows.find(item => item.id === where.id);
          if (!row || row.deliveryRevision !== where.deliveryRevision || row.deliveryState !== where.deliveryState
            || where.claimToken !== undefined && row.claimToken !== where.claimToken) return { count: 0 };
          if (data.claimToken && data.lockedUntil) Object.assign(row, data);
          else if (data.publishAttempts?.increment) row.publishAttempts += data.publishAttempts.increment;
          else if (data.deliveryState === 'DELIVERED') Object.assign(row, data);
          return { count: 1 };
        }),
      },
      aiChildTask: { findMany: vi.fn(async ({ where }: any) => [...where.id.in].map((id: string, index: number) => ({
        id, ownerId: childOwners.get(id), createdAt: new Date(now.getTime() + index),
      }))) },
      researchTask: {},
    };
    const publish = vi.fn(async envelope => { publishedTargets.push((envelope as any).data.targetId); });
    const dispatcher = new BackgroundJobDispatcherService(store as never, publish as never, vi.fn(async () => undefined) as never);

    await dispatcher.dispatchDue(now, 3);
    expect(publishedTargets).toEqual([...childOwners.keys()].slice(0, 3));
    await dispatcher.dispatchDue(now, 3);

    expect(publishedTargets).toEqual([...childOwners.keys()]);
    expect(store.aiAgentJobOutbox.findMany).toHaveBeenCalledTimes(2);
    expect(store.aiAgentJobOutbox.findMany.mock.calls.map(([args]) => args.take)).toEqual([3, 3]);
  });
});
