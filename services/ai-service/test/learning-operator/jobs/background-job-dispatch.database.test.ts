import { randomUUID } from 'node:crypto';
import { describe, expect, it, vi } from 'vitest';
import * as kafka from '@lms/kafka-client';
import { PrismaService } from '../../../src/infrastructure/prisma/prisma.service.js';
import { completeOwnerReconcile, failOwnerReconcile, ownerReconcileDedupeKey, retryOwnerReconcile } from '../../../src/learning-operator/jobs/agent-job-outbox.js';
import { AgentJobOutboxService } from '../../../src/learning-operator/jobs/agent-job-outbox.service.js';
import { enqueueBackgroundJob } from '../../../src/learning-operator/jobs/background-job-outbox.js';
import { BackgroundJobDispatcherService } from '../../../src/learning-operator/jobs/background-job-dispatcher.service.js';
import type { Prisma } from '../../../src/generated/prisma/index.js';

function fixtureStore(tx: Prisma.TransactionClient, id: string) {
  return { $transaction: (work: (client: Prisma.TransactionClient) => Promise<unknown>) => work(tx),
    aiRuntimeAuthority: { findUnique: vi.fn(async () => ({ state: 'ACTIVE', backgroundTransportLane: 'KAFKA' })) },
    aiJobQuarantine: tx.aiJobQuarantine, learningOperatorTask: tx.learningOperatorTask, learningCompanionTurn: tx.learningCompanionTurn,
    aiAgentJobOutbox: { ...tx.aiAgentJobOutbox,
      findMany: (args: Prisma.AiAgentJobOutboxFindManyArgs) => tx.aiAgentJobOutbox.findMany({
        ...args, where: { AND: [args.where ?? {}, { id }] } }),
    } } as Pick<PrismaService, '$transaction' | 'aiJobQuarantine' | 'aiAgentJobOutbox' | 'learningOperatorTask' | 'learningCompanionTurn'>;
}

describe.skipIf(process.env.RUN_DATABASE_TESTS !== 'true')('AI background mixed-version dispatch', () => {
  it('uses current claim time and suppresses a target that expires during producer connection', async () => {
    const prisma = new PrismaService();
    const id = randomUUID();
    const rollback = new Error('ROLLBACK_CONNECT_EXPIRY');
    const current = Date.now();
    const expiresAt = new Date(current + 10_000);
    const send = vi.fn(async () => undefined);
    const clock = vi.spyOn(Date, 'now').mockReturnValue(current);
    const connect = vi.spyOn(kafka, 'createProducer').mockImplementation(async () => {
      clock.mockReturnValue(current + 40_000);
      return { send, disconnect: async () => undefined } as never;
    });
    try {
      await expect(prisma.$transaction(async tx => {
        await tx.learningOperatorTask.create({ data: { id, ownerId: randomUUID(), requestId: randomUUID(), requestHash: 'fixture',
          kind: 'CREATE', consentVersion: 'fixture', profileVersion: 'fixture', manifestVersion: 'fixture', policyVersion: 'fixture',
          backgroundRevision: 1, expiresAt, workingExpiresAt: expiresAt, metadataExpiresAt: expiresAt } });
        const locator = await enqueueBackgroundJob(tx, { kind: 'RUN_OPERATOR', targetId: id, targetRevision: 1, writerGeneration: 1,
          profileVersion: 'fixture', expiresAt: expiresAt.toISOString(), traceId: 'expiry-fixture' });
        await tx.aiAgentJobOutbox.update({ where: { id: locator.jobId }, data: { nextAttemptAt: new Date(current) } });
        const store = fixtureStore(tx, locator.jobId);
        const updateMany = vi.fn((args: Prisma.AiAgentJobOutboxUpdateManyArgs) => tx.aiAgentJobOutbox.updateMany(args));
        store.aiAgentJobOutbox.updateMany = updateMany as typeof store.aiAgentJobOutbox.updateMany;
        const dispatcher = new BackgroundJobDispatcherService(store);
        await dispatcher.dispatchDue(new Date(current + 1_000));
        expect(updateMany.mock.calls[0][0].data.lockedUntil).toEqual(new Date(current + 30_000));
        expect(connect).toHaveBeenCalledOnce();
        expect(send).not.toHaveBeenCalled();
        expect(await tx.aiAgentJobOutbox.findUniqueOrThrow({ where: { id: locator.jobId } })).toMatchObject({
          deliveryState: 'COMPLETE', lastErrorCode: 'TARGET_EXPIRED', publishAttempts: 0, claimToken: null });
        throw rollback;
      }, { timeout: 15_000 })).rejects.toBe(rollback);
    } finally { connect.mockRestore(); clock.mockRestore(); await prisma.$disconnect(); }
  });

  it('does not publish or count an attempt when the publish lease expires during producer connection', async () => {
    const prisma = new PrismaService();
    const id = randomUUID();
    const rollback = new Error('ROLLBACK_LEASE_EXPIRY');
    const current = Date.now();
    const expiresAt = new Date(current + 10 * 60_000);
    const send = vi.fn(async () => undefined);
    const clock = vi.spyOn(Date, 'now').mockReturnValue(current);
    const connect = vi.spyOn(kafka, 'createProducer').mockImplementation(async () => {
      clock.mockReturnValue(current + 40_000);
      return { send, disconnect: async () => undefined } as never;
    });
    try {
      await expect(prisma.$transaction(async tx => {
        await tx.learningOperatorTask.create({ data: { id, ownerId: randomUUID(), requestId: randomUUID(), requestHash: 'fixture',
          kind: 'CREATE', consentVersion: 'fixture', profileVersion: 'fixture', manifestVersion: 'fixture', policyVersion: 'fixture',
          backgroundRevision: 1, expiresAt, workingExpiresAt: expiresAt, metadataExpiresAt: expiresAt } });
        const locator = await enqueueBackgroundJob(tx, { kind: 'RUN_OPERATOR', targetId: id, targetRevision: 1, writerGeneration: 1,
          profileVersion: 'fixture', expiresAt: expiresAt.toISOString(), traceId: 'lease-expiry-fixture' });
        await tx.aiAgentJobOutbox.update({ where: { id: locator.jobId }, data: { nextAttemptAt: new Date(current) } });
        const dispatcher = new BackgroundJobDispatcherService(fixtureStore(tx, locator.jobId));
        await dispatcher.dispatchDue(new Date(current + 1_000));
        expect(connect).toHaveBeenCalledOnce();
        expect(send).not.toHaveBeenCalled();
        expect(await tx.aiAgentJobOutbox.findUniqueOrThrow({ where: { id: locator.jobId } })).toMatchObject({
          deliveryState: 'PENDING', publishAttempts: 0 });
        throw rollback;
      }, { timeout: 15_000 })).rejects.toBe(rollback);
    } finally { connect.mockRestore(); clock.mockRestore(); await prisma.$disconnect(); }
  });

  it('terminalizes malformed canonical JSON once with metadata-only quarantine', async () => {
    const prisma = new PrismaService();
    const id = randomUUID();
    const rollback = new Error('ROLLBACK_CANONICAL_QUARANTINE');
    try {
      await expect(prisma.$transaction(async tx => {
        await tx.aiAgentJobOutbox.create({ data: { id, dedupeKey: `fixture:${id}`, schemaVersion: 2,
          status: 'V2', deliveryState: 'PENDING', job: { secret: 'must-not-copy' } } });
        let sends = 0;
        const dispatcher = new BackgroundJobDispatcherService(fixtureStore(tx, id), async () => { sends++; });
        await dispatcher.dispatchDue(new Date(Date.now() + 1_000));
        await dispatcher.dispatchDue(new Date(Date.now() + 60_000));
        const row = await tx.aiAgentJobOutbox.findUniqueOrThrow({ where: { id } });
        expect(row).toMatchObject({ deliveryState: 'COMPLETE', lastErrorCode: 'INVALID_BACKGROUND_JOB', publishAttempts: 0 });
        const quarantine = await tx.aiJobQuarantine.findMany({ where: { sourceOffset: id, sourceTopic: 'ai.outbox.background.v2' } });
        expect(quarantine).toHaveLength(1);
        expect(quarantine[0]).toMatchObject({ payloadHash: expect.stringMatching(/^[a-f0-9]{64}$/), reasonCode: 'INVALID_BACKGROUND_JOB' });
        expect(JSON.stringify(quarantine)).not.toContain('must-not-copy');
        expect(sends).toBe(0);
        throw rollback;
      }, { timeout: 15_000 })).rejects.toBe(rollback);
    } finally { await prisma.$disconnect(); }
  }, 30_000);

  it('enqueues atomically, deduplicates refs and rejects changed payload without v1 cross-consumption', async () => {
    const prisma = new PrismaService();
    const id = randomUUID();
    const rollback = new Error('ROLLBACK_ENQUEUE_FIXTURE');
    const input = { kind: 'RUN_OPERATOR' as const, targetId: id, targetRevision: 1, writerGeneration: 1,
      profileVersion: 'fixture-v1', expiresAt: new Date(Date.now() + 600_000).toISOString(), traceId: 'fixture' };
    try {
      await expect(prisma.$transaction(async tx => {
        const first = await enqueueBackgroundJob(tx, input);
        expect(await enqueueBackgroundJob(tx, input)).toEqual(first);
        await expect(enqueueBackgroundJob(tx, { ...input, writerGeneration: 2 })).rejects.toThrow('BACKGROUND_JOB_CONFLICT');
        await expect(enqueueBackgroundJob(tx, { ...input, traceId: 'x'.repeat(257) })).rejects.toThrow('INVALID_BACKGROUND_METADATA');
        expect(await tx.aiAgentJobOutbox.count({ where: { schemaVersion: 2, job: { path: ['targetId'], equals: id } } })).toBe(1);
        expect(first).toMatchObject({ targetId: id, backgroundRevision: 1, deliveryRevision: 1 });
        throw rollback;
      })).rejects.toBe(rollback);
      expect(await prisma.aiAgentJobOutbox.count({ where: { dedupeKey: `v2:RUN_OPERATOR:${id}:1` } })).toBe(0);
    } finally { await prisma.$disconnect(); }
  });

  it('retains durable intent on broker failure and never regresses a consumer-advanced binding after ACK', async () => {
    const prisma = new PrismaService();
    const id = randomUUID();
    const rollback = new Error('ROLLBACK_DISPATCH_FIXTURE');
    const expiresAt = new Date(Date.now() + 600_000);
    try {
      await expect(prisma.$transaction(async tx => {
        await tx.learningOperatorTask.create({ data: { id, ownerId: randomUUID(), requestId: randomUUID(), requestHash: 'fixture',
          kind: 'CREATE', consentVersion: 'fixture', profileVersion: 'fixture', manifestVersion: 'fixture', policyVersion: 'fixture',
          backgroundRevision: 1, expiresAt, workingExpiresAt: expiresAt, metadataExpiresAt: expiresAt } });
        const input = { kind: 'RUN_OPERATOR' as const, targetId: id, targetRevision: 1, writerGeneration: 1,
          profileVersion: 'fixture', expiresAt: expiresAt.toISOString(), traceId: 'dispatch-fixture' };
        const locator = await enqueueBackgroundJob(tx, input);
        const store = fixtureStore(tx, locator.jobId);
        const broken = new BackgroundJobDispatcherService(store, async () => { throw new Error('private broker details'); });
        await broken.dispatchDue(new Date());
        const failed = await tx.aiAgentJobOutbox.findUniqueOrThrow({ where: { id: locator.jobId } });
        expect(failed).toMatchObject({ deliveryState: 'PENDING', publishAttempts: 1, executionAttempts: 0,
          lastErrorCode: 'KAFKA_PUBLISH_FAILED', claimToken: null });
        let published: any;
        const advanced = new BackgroundJobDispatcherService(store, async (envelope: unknown) => {
          published = envelope;
          await tx.aiAgentJobOutbox.update({ where: { id: locator.jobId }, data: {
            deliveryState: 'CLAIMED', boundLeaseToken: 5, boundWriterGeneration: 1 } });
        });
        await advanced.dispatchDue(new Date(failed.nextAttemptAt.getTime() + 1));
        expect(published).toMatchObject({ event_id: `${locator.jobId}:1`, event_type: 'ai.background.jobs.v2',
          data: { jobId: locator.jobId, targetId: id, deliveryRevision: 1 } });
        expect(await tx.aiAgentJobOutbox.findUniqueOrThrow({ where: { id: locator.jobId } })).toMatchObject({
          deliveryState: 'CLAIMED', boundLeaseToken: 5, publishAttempts: 2, executionAttempts: 0, claimToken: null });
        throw rollback;
      }, { timeout: 15_000 })).rejects.toBe(rollback);
      expect(await prisma.learningOperatorTask.count({ where: { id } })).toBe(0);
    } finally { await prisma.$disconnect(); }
  });

  it('fences duplicate publishers, repairs lost ACK delivery, publishes retries and retains DLQ intent', async () => {
    const prisma = new PrismaService();
    const id = randomUUID();
    const rollback = new Error('ROLLBACK_PUBLISH_FIXTURE');
    const expiresAt = new Date(Date.now() + 600_000);
    try {
      await expect(prisma.$transaction(async tx => {
        await tx.learningOperatorTask.create({ data: { id, ownerId: randomUUID(), requestId: randomUUID(), requestHash: 'fixture',
          kind: 'CREATE', consentVersion: 'fixture', profileVersion: 'fixture', manifestVersion: 'fixture', policyVersion: 'fixture',
          backgroundRevision: 1, expiresAt, workingExpiresAt: expiresAt, metadataExpiresAt: expiresAt } });
        const locator = await enqueueBackgroundJob(tx, { kind: 'RUN_OPERATOR', targetId: id, targetRevision: 1, writerGeneration: 1,
          profileVersion: 'fixture', expiresAt: expiresAt.toISOString(), traceId: 'publish-fixture' });
        const events: Array<{ event_id: string; event_type: string }> = [];
        const store = fixtureStore(tx, locator.jobId);
        const first = new BackgroundJobDispatcherService(store, async envelope => { events.push(envelope); });
        const second = new BackgroundJobDispatcherService(store, async envelope => { events.push(envelope); });
        await Promise.all([first.dispatchDue(), second.dispatchDue()]);
        expect(events).toHaveLength(1);
        const delivered = await tx.aiAgentJobOutbox.findUniqueOrThrow({ where: { id: locator.jobId } });
        expect(delivered).toMatchObject({ deliveryState: 'DELIVERED', publishAttempts: 1, executionAttempts: 0 });
        await first.dispatchDue(new Date(delivered.nextAttemptAt.getTime() + 1));
        expect(events).toHaveLength(2);
        expect(events[0].event_id).toBe(events[1].event_id);
        const retryAt = new Date();
        await tx.aiAgentJobOutbox.update({ where: { id: locator.jobId }, data: {
          deliveryState: 'RETRY_WAIT', executionAttempts: 1, deliveryRevision: 2, nextAttemptAt: retryAt } });
        await first.dispatchDue(new Date(retryAt.getTime() + 1));
        expect(events[2]).toMatchObject({ event_id: `${locator.jobId}:2`, event_type: 'ai.background.jobs.v2.retry-30s' });
        await tx.aiAgentJobOutbox.update({ where: { id: locator.jobId }, data: {
          deliveryState: 'DEAD_LETTER', executionAttempts: 3, nextAttemptAt: retryAt } });
        const unavailable = new BackgroundJobDispatcherService(store, async () => { throw new Error('broker unavailable'); });
        await unavailable.dispatchDue(new Date(retryAt.getTime() + 1));
        const retained = await tx.aiAgentJobOutbox.findUniqueOrThrow({ where: { id: locator.jobId } });
        expect(retained).toMatchObject({ deliveryState: 'DEAD_LETTER', deadLetteredAt: null, executionAttempts: 3 });
        await first.dispatchDue(new Date(retained.nextAttemptAt.getTime() + 1));
        expect(events[3].event_type).toBe('ai.background.jobs.v2.dlq');
        expect((await tx.aiAgentJobOutbox.findUniqueOrThrow({ where: { id: locator.jobId } })).deadLetteredAt).not.toBeNull();
        throw rollback;
      }, { timeout: 20_000 })).rejects.toBe(rollback);
    } finally { await prisma.$disconnect(); }
  }, 30_000);

  it.each([
    { kind: 'RUN_OPERATOR' as const, expired: false }, { kind: 'RUN_OPERATOR' as const, expired: true },
    { kind: 'RUN_COMPANION' as const, expired: false }, { kind: 'RUN_COMPANION' as const, expired: true },
  ])('does not publish canceled/expired targets ($kind, expired=$expired)', async ({ kind, expired }) => {
    const prisma = new PrismaService();
    const id = randomUUID();
    const rollback = new Error('ROLLBACK_CANCELED_FIXTURE');
    const expiresAt = new Date(Date.now() + (expired ? -60_000 : 600_000));
    try {
      await expect(prisma.$transaction(async tx => {
        if (kind === 'RUN_OPERATOR') {
          await tx.learningOperatorTask.create({ data: { id, ownerId: randomUUID(), requestId: randomUUID(), requestHash: 'fixture',
            kind: 'CREATE', status: 'CANCELLED', consentVersion: 'fixture', profileVersion: 'fixture', manifestVersion: 'fixture',
            policyVersion: 'fixture', backgroundRevision: 1, expiresAt, workingExpiresAt: expiresAt, metadataExpiresAt: expiresAt } });
        } else {
          const conversation = await tx.learningCompanionConversation.create({ data: { ownerId: randomUUID(), requestId: randomUUID(),
            requestHash: 'fixture', termsVersion: 'fixture', profileVersion: 'fixture', payloadExpiresAt: expiresAt, metadataExpiresAt: expiresAt } });
          await tx.learningCompanionTurn.create({ data: { id, conversationId: conversation.id, ownerId: conversation.ownerId,
            requestId: randomUUID(), requestHash: 'fixture', sequence: 1, conversationRevision: 1, status: 'CANCELLED',
            backgroundRevision: 1, payloadExpiresAt: expiresAt, metadataExpiresAt: expiresAt } });
        }
        const locator = await enqueueBackgroundJob(tx, { kind, targetId: id, targetRevision: 1, writerGeneration: 1,
          profileVersion: 'fixture', expiresAt: expiresAt.toISOString(), traceId: 'canceled-fixture' });
        let sends = 0;
        const dispatcher = new BackgroundJobDispatcherService(fixtureStore(tx, locator.jobId), async () => { sends++; });
        await dispatcher.dispatchDue();
        expect(sends).toBe(0);
        expect(await tx.aiAgentJobOutbox.findUniqueOrThrow({ where: { id: locator.jobId } })).toMatchObject({
          deliveryState: 'COMPLETE', executionAttempts: 0, publishAttempts: 0,
          lastErrorCode: expired ? 'TARGET_EXPIRED' : 'TARGET_NOT_RUNNABLE' });
        throw rollback;
      }, { timeout: 15_000 })).rejects.toBe(rollback);
    } finally { await prisma.$disconnect(); }
  }, 30_000);

  it('keeps v2 rows untouched by v1 completion, failure, retry, publisher and consumer', async () => {
    const prisma = new PrismaService();
    const key = { taskId: randomUUID(), operationId: randomUUID(), recoveryRevision: 1 };
    const id = randomUUID();
    const rollback = new Error('ROLLBACK_MIXED_VERSION_FIXTURE');
    const legacyJob = { kind: 'RECONCILE_OWNER', ...key, ownerRequest: { taskId: key.taskId, operationId: key.operationId,
      commandId: randomUUID(), proposalRevision: 1, recipeHash: 'a'.repeat(64), effectiveHash: 'b'.repeat(64), controlEpoch: 1,
      writerPermit: { taskId: key.taskId, writerGeneration: 1, leaseToken: 1, permitId: randomUUID(),
        expiresAt: new Date(Date.now() + 60_000).toISOString() } } };
    try {
      await expect(prisma.$transaction(async tx => {
        const row = await tx.aiAgentJobOutbox.create({ data: { id, dedupeKey: ownerReconcileDedupeKey(key.taskId, key.operationId, 1),
          schemaVersion: 2, status: 'V2', deliveryState: 'PENDING', job: legacyJob } });
        await completeOwnerReconcile(tx, key);
        await failOwnerReconcile(tx, key, 'FIXTURE');
        await retryOwnerReconcile(tx, key, 'FIXTURE');
        await retryOwnerReconcile(tx, key, 'FIXTURE', true);
        const service = new AgentJobOutboxService(tx as never, {} as never, {} as never) as any;
        await service.handleJob(legacyJob, 'mixed-version-fixture');
        await service.publishOne(row);
        expect(await tx.aiAgentJobOutbox.findUnique({ where: { id } })).toEqual(row);
        throw rollback;
      })).rejects.toBe(rollback);
      expect(await prisma.aiAgentJobOutbox.count({ where: { id } })).toBe(0);
    } finally { await prisma.$disconnect(); }
  });
});
