import { randomUUID } from 'node:crypto';
import { describe, expect, it, vi } from 'vitest';
import { aiBackgroundJobSchema } from '@lms/types';
import { PrismaService } from '../../../src/infrastructure/prisma/prisma.service.js';
import { CompanionService } from '../../../src/learning-companion/companion.service.js';
import { enqueueBackgroundJob } from '../../../src/learning-operator/jobs/background-job-outbox.js';
import { BackgroundJobWorkerService } from '../../../src/learning-operator/jobs/background-job-worker.service.js';
import { OperatorTaskService, type TaskPolicy } from '../../../src/learning-operator/operator-task.service.js';
import type { Prisma } from '../../../src/generated/prisma/index.js';

const rollback = new Error('ROLLBACK_BACKGROUND_CLAIM_FIXTURE');
const fixtureAcceptedAt = new Date('2001-01-01T00:00:00.000Z');

function transactionClient(prisma: PrismaService, tx: Prisma.TransactionClient): PrismaService {
  return new Proxy(prisma, { get(target, property) {
    if (property === '$transaction') return (work: (client: Prisma.TransactionClient) => Promise<unknown>) => work(tx);
    return Reflect.get(tx, property, tx) ?? Reflect.get(target, property, target);
  } });
}

function services(prisma: PrismaService, allowedActors: readonly string[] = []) {
  const tasks = new OperatorTaskService(prisma, {
    enabled: true, allowApply: true, version: 'claim-fixture', manifestVersion: 'claim-fixture', profileVersion: 'claim-fixture',
    allowedActors: [], maxLiveTasks: 20, maxActorTasks: 1, maxSlots: 2, taskTtlMs: 3_600_000,
    workingTtlMs: 3_600_000, metadataTtlMs: 3_600_000, maxActiveMs: 120_000, maxCalls: 3, maxTools: 12, leaseMs: 30_000,
  } satisfies TaskPolicy);
  const companion = new CompanionService(prisma, {
    enabled: true, mode: 'SCRIPTED', reason: 'READY', policyVersion: 'claim-fixture', profileVersion: 'claim-fixture',
    termsVersion: 'claim-fixture', allowedActors, maxSlots: 2, maxLiveJobs: 20, turnsPerActorDay: null,
    turnsPerProfileDay: null, payloadRetentionMs: 3_600_000, metadataRetentionMs: 3_600_000,
    leaseMs: 30_000, turnTimeoutMs: 120_000, retrievalTimeoutMs: 10_000,
  } as never, {} as never, {} as never, undefined, tasks);
  return { tasks, companion };
}

async function createTask(tx: Prisma.TransactionClient, ownerId: string, generation: number, profileVersion: string,
  acceptedAt = fixtureAcceptedAt, targetRevision = 1) {
  const id = randomUUID();
  const expiresAt = new Date(Date.now() + 3_600_000);
  await tx.learningOperatorTask.create({ data: { id, ownerId, requestId: randomUUID(), requestHash: 'claim-fixture', kind: 'CREATE',
    status: 'QUEUED', consentVersion: 'fixture', profileVersion, manifestVersion: 'fixture', policyVersion: 'fixture',
    backgroundRevision: targetRevision, writerGeneration: generation, acceptedAt, expiresAt,
    workingExpiresAt: expiresAt, metadataExpiresAt: expiresAt } });
  const locator = await enqueueBackgroundJob(tx, { kind: 'RUN_OPERATOR', targetId: id, targetRevision, writerGeneration: generation,
    profileVersion, expiresAt: expiresAt.toISOString(), traceId: 'claim-fixture' });
  const row = await tx.aiAgentJobOutbox.findUniqueOrThrow({ where: { id: locator.jobId } });
  return { id, ownerId, expiresAt, job: aiBackgroundJobSchema.parse(row.job) };
}

async function createTurn(tx: Prisma.TransactionClient, ownerId: string, generation: number, profileVersion: string,
  acceptedAt = fixtureAcceptedAt) {
  const expiresAt = new Date(Date.now() + 3_600_000);
  const conversation = await tx.learningCompanionConversation.create({ data: { ownerId, requestId: randomUUID(), requestHash: 'claim-fixture',
    status: 'ACTIVE', termsVersion: 'claim-fixture', profileVersion, acceptedAt, payloadExpiresAt: expiresAt,
    metadataExpiresAt: expiresAt } });
  const id = randomUUID();
  await tx.learningCompanionTurn.create({ data: { id, conversationId: conversation.id, ownerId, requestId: randomUUID(),
    requestHash: 'claim-fixture', sequence: 1, conversationRevision: 1, backgroundRevision: 1, writerGeneration: generation,
    status: 'QUEUED', dispatchState: 'NOT_SENT', acceptedAt, payloadExpiresAt: expiresAt, metadataExpiresAt: expiresAt } });
  const locator = await enqueueBackgroundJob(tx, { kind: 'RUN_COMPANION', targetId: id, targetRevision: 1, writerGeneration: generation,
    profileVersion, expiresAt: expiresAt.toISOString(), traceId: 'claim-fixture' });
  const row = await tx.aiAgentJobOutbox.findUniqueOrThrow({ where: { id: locator.jobId } });
  return { id, ownerId, expiresAt, job: aiBackgroundJobSchema.parse(row.job) };
}

async function generationOrSkip(prisma: PrismaService, skip: (reason?: string) => never): Promise<number> {
  const authority = await prisma.aiRuntimeAuthority.findUnique({ where: { id: 'ai' }, select: { generation: true, state: true } });
  if (authority?.state !== 'ACTIVE') return skip('AI runtime authority is not ACTIVE');
  const now = new Date();
  const [occupiedTasks, occupiedTurns, expiredTasks, staleTasks, expiredConversations, staleTurns, olderTasks] = await Promise.all([
    prisma.learningOperatorTask.count({ where: { workerSlot: { not: null } } }),
    prisma.learningCompanionTurn.count({ where: { workerSlot: { not: null } } }),
    prisma.learningOperatorTask.count({ where: { writerGeneration: authority.generation, status: { in: ['QUEUED', 'RUNNING', 'WAITING_INPUT', 'WAITING_CONFIRMATION', 'APPLY_QUEUED', 'VERIFYING'] }, expiresAt: { lte: now } } }),
    prisma.learningOperatorTask.count({ where: { writerGeneration: authority.generation, workerSlot: { not: null }, leaseUntil: { lte: now } } }),
    prisma.learningCompanionConversation.count({ where: { status: 'ACTIVE', payloadExpiresAt: { lte: now } } }),
    prisma.learningCompanionTurn.count({ where: { writerGeneration: authority.generation, status: 'RUNNING', workerSlot: { not: null }, leaseUntil: { lte: now } } }),
    prisma.learningOperatorTask.count({ where: { writerGeneration: authority.generation, workerSlot: null, status: { in: ['QUEUED', 'APPLY_QUEUED', 'VERIFYING'] }, expiresAt: { gt: now }, acceptedAt: { lte: fixtureAcceptedAt } } }),
  ]);
  if (occupiedTasks + occupiedTurns > 0 || expiredTasks + staleTasks + expiredConversations + staleTurns + olderTasks > 0) {
    return skip('AI claim would interact with existing work or occupied slots');
  }
  return authority.generation;
}

async function setBackgroundLane(tx: Prisma.TransactionClient, lane: 'DATABASE' | 'KAFKA') {
  await tx.aiRuntimeAuthority.update({ where: { id: 'ai' }, data: { backgroundTransportLane: lane } });
}

describe.skipIf(process.env.RUN_DATABASE_TESTS !== 'true')('AI background targeted claims on the Development database', () => {
  it('compares the globally oldest Task before the requested Turn and binds only the winning Task lease', async ({ skip }) => {
    const prisma = new PrismaService();
    try {
      const generation = await generationOrSkip(prisma, skip);
      await expect(prisma.$transaction(async tx => {
        await setBackgroundLane(tx, 'KAFKA');
        const proxied = transactionClient(prisma, tx);
        const task = await createTask(tx, randomUUID(), generation, 'claim-fixture');
        const turn = await createTurn(tx, randomUUID(), generation, 'claim-fixture', new Date(fixtureAcceptedAt.getTime() + 1_000));
        const { tasks, companion } = services(proxied, [turn.ownerId]);

        await expect(companion.claim(turn.id, turn.job)).resolves.toBeNull();
        const lease = await tasks.claim(task.id, task.job);
        expect(lease).toMatchObject({ taskId: task.id, ownerId: task.ownerId, writerGeneration: generation, workerSlot: 1, leaseToken: 1 });
        expect(await tx.learningCompanionTurn.findUniqueOrThrow({ where: { id: turn.id } })).toMatchObject({ status: 'QUEUED', workerSlot: null, leaseToken: 0 });
        expect(await tx.aiAgentJobOutbox.findUniqueOrThrow({ where: { id: turn.job.jobId } })).toMatchObject({ deliveryState: 'PENDING', boundLeaseToken: null });
        expect(await tx.aiAgentJobOutbox.findUniqueOrThrow({ where: { id: task.job.jobId } })).toMatchObject({
          deliveryState: 'CLAIMED', boundLeaseToken: lease!.leaseToken, boundWriterGeneration: generation,
        });
        throw rollback;
      }, { timeout: 20_000 })).rejects.toBe(rollback);
    } finally { await prisma.$disconnect(); }
  });

  it('compares the globally oldest Turn before the requested Task and binds only the winning Turn lease', async ({ skip }) => {
    const prisma = new PrismaService();
    try {
      const generation = await generationOrSkip(prisma, skip);
      await expect(prisma.$transaction(async tx => {
        await setBackgroundLane(tx, 'KAFKA');
        const proxied = transactionClient(prisma, tx);
        const turn = await createTurn(tx, randomUUID(), generation, 'claim-fixture');
        const task = await createTask(tx, randomUUID(), generation, 'claim-fixture', new Date(fixtureAcceptedAt.getTime() + 1_000));
        const { tasks, companion } = services(proxied, [turn.ownerId]);

        await expect(tasks.claim(task.id, task.job)).resolves.toBeNull();
        const lease = await companion.claim(turn.id, turn.job);
        expect(lease).toMatchObject({ turnId: turn.id, ownerId: turn.ownerId, writerGeneration: generation, workerSlot: 1, leaseToken: 1 });
        expect(await tx.learningOperatorTask.findUniqueOrThrow({ where: { id: task.id } })).toMatchObject({ status: 'QUEUED', workerSlot: null, leaseToken: 0 });
        expect(await tx.aiAgentJobOutbox.findUniqueOrThrow({ where: { id: task.job.jobId } })).toMatchObject({ deliveryState: 'PENDING', boundLeaseToken: null });
        expect(await tx.aiAgentJobOutbox.findUniqueOrThrow({ where: { id: turn.job.jobId } })).toMatchObject({
          deliveryState: 'CLAIMED', boundLeaseToken: lease!.leaseToken, boundWriterGeneration: generation,
        });
        throw rollback;
      }, { timeout: 20_000 })).rejects.toBe(rollback);
    } finally { await prisma.$disconnect(); }
  });

  async function assertStaleJobDoesNotClaim(revision: number, jobGenerationOffset: number,
    skip: (reason?: string) => never) {
    const prisma = new PrismaService();
    try {
      const generation = await generationOrSkip(prisma, skip);
      await expect(prisma.$transaction(async tx => {
        await setBackgroundLane(tx, 'KAFKA');
        const proxied = transactionClient(prisma, tx);
        const { tasks } = services(proxied);
        const target = await createTask(tx, randomUUID(), generation, 'claim-fixture');
        const staleJob = { ...target.job, targetRevision: revision, writerGeneration: generation + jobGenerationOffset };
        await tx.aiAgentJobOutbox.update({ where: { id: staleJob.jobId }, data: { job: staleJob } });

        await expect(tasks.claim(target.id, staleJob)).resolves.toBeNull();
        expect(await tx.learningOperatorTask.findUniqueOrThrow({ where: { id: target.id } })).toMatchObject({ status: 'QUEUED', workerSlot: null, leaseToken: 0 });
        expect(await tx.aiAgentJobOutbox.findUniqueOrThrow({ where: { id: staleJob.jobId } })).toMatchObject({
          deliveryState: 'PENDING', executionAttempts: 0, boundLeaseToken: null, boundWriterGeneration: null,
        });
        throw rollback;
      }, { timeout: 20_000 })).rejects.toBe(rollback);
    } finally { await prisma.$disconnect(); }
  }

  it('leaves a queued target and outbox unclaimed for a stale target revision', async ({ skip }) => {
    await assertStaleJobDoesNotClaim(2, 0, skip);
  });

  it('leaves a queued target and outbox unclaimed for a stale writer generation', async ({ skip }) => {
    await assertStaleJobDoesNotClaim(1, 1, skip);
  });

  it('keeps a valid queued Companion job recoverable while authority is paused and claims it after reactivation', async ({ skip }) => {
    const prisma = new PrismaService();
    try {
      const generation = await generationOrSkip(prisma, skip);
      await expect(prisma.$transaction(async tx => {
        await setBackgroundLane(tx, 'KAFKA');
        const proxied = transactionClient(prisma, tx);
        const turn = await createTurn(tx, randomUUID(), generation, 'claim-fixture');
        const { tasks, companion } = services(proxied, [turn.ownerId]);
        const claim = vi.spyOn(companion, 'claim');
        const runClaimed = vi.fn(async () => undefined);
        Object.defineProperty(companion, 'runClaimed', { value: runClaimed });
        const permits = { reserve: vi.fn(async () => true), renew: vi.fn(async () => true), release: vi.fn(async () => undefined) };
        const worker = new BackgroundJobWorkerService(proxied, tasks, companion, { runClaimed: vi.fn() } as never, permits as never);
        const encoded = JSON.stringify({ event_id: `${turn.job.jobId}:1`, event_type: 'ai.background.jobs.v2',
          schema_version: 1, timestamp: new Date().toISOString(), trace_id: 'paused-claim-fixture', data: turn.job });
        const source = { topic: 'ai.background.jobs.v2', partition: 0, offset: '42' };

        await tx.aiRuntimeAuthority.update({ where: { id: 'ai' }, data: { state: 'FROZEN' } });
        await expect(worker.handle(encoded, source)).resolves.toBe('ACK');
        expect(claim).toHaveBeenCalledOnce();
        expect(runClaimed).not.toHaveBeenCalled();
        expect(await tx.aiAgentJobOutbox.findUniqueOrThrow({ where: { id: turn.job.jobId } })).toMatchObject({
          deliveryState: 'RETRY_WAIT', executionAttempts: 0, boundLeaseToken: null, boundWriterGeneration: null,
        });
        expect(await tx.learningCompanionTurn.findUniqueOrThrow({ where: { id: turn.id } })).toMatchObject({
          status: 'QUEUED', workerSlot: null, leaseToken: 0,
        });

        await tx.aiRuntimeAuthority.update({ where: { id: 'ai' }, data: { state: 'ACTIVE' } });
        await tx.aiAgentJobOutbox.update({ where: { id: turn.job.jobId }, data: {
          deliveryState: 'DELIVERED', nextAttemptAt: new Date(Date.now() - 1_000),
        } });
        await expect(worker.handle(encoded, { ...source, offset: '43' })).resolves.toBe('ACK');
        expect(claim).toHaveBeenCalledTimes(2);
        expect(runClaimed).toHaveBeenCalledOnce();
        expect(await tx.aiAgentJobOutbox.findUniqueOrThrow({ where: { id: turn.job.jobId } })).toMatchObject({
          deliveryState: 'CLAIMED', executionAttempts: 1, boundWriterGeneration: generation,
        });
        expect(await tx.learningCompanionTurn.findUniqueOrThrow({ where: { id: turn.id } })).toMatchObject({
          status: 'RUNNING', workerSlot: 1, writerGeneration: generation,
        });
        throw rollback;
      }, { timeout: 30_000 })).rejects.toBe(rollback);
    } finally { await prisma.$disconnect(); }
  });

  it('holds an old-generation Companion intent until its exact expiry without changing the target', async ({ skip }) => {
    const prisma = new PrismaService();
    try {
      const generation = await generationOrSkip(prisma, skip);
      await expect(prisma.$transaction(async tx => {
        await setBackgroundLane(tx, 'KAFKA');
        const proxied = transactionClient(prisma, tx);
        const turn = await createTurn(tx, randomUUID(), generation, 'claim-fixture');
        const { tasks, companion } = services(proxied, [turn.ownerId]);
        const claim = vi.spyOn(companion, 'claim');
        const runClaimed = vi.fn(async () => undefined);
        Object.defineProperty(companion, 'runClaimed', { value: runClaimed });
        const permits = { reserve: vi.fn(async () => true), renew: vi.fn(async () => true), release: vi.fn(async () => undefined) };
        const worker = new BackgroundJobWorkerService(proxied, tasks, companion, { runClaimed: vi.fn() } as never, permits as never);
        const encoded = JSON.stringify({ event_id: `${turn.job.jobId}:1`, event_type: 'ai.background.jobs.v2',
          schema_version: 1, timestamp: new Date().toISOString(), trace_id: 'generation-hold-fixture', data: turn.job });

        await tx.aiRuntimeAuthority.update({ where: { id: 'ai' }, data: { generation: generation + 1, state: 'ACTIVE' } });
        await expect(worker.handle(encoded, { topic: 'ai.background.jobs.v2', partition: 0, offset: '44' })).resolves.toBe('ACK');

        const held = await tx.aiAgentJobOutbox.findUniqueOrThrow({ where: { id: turn.job.jobId } });
        expect(held).toMatchObject({ deliveryState: 'RETRY_WAIT', lastErrorCode: 'GENERATION_RECOVERY_REQUIRED',
          nextAttemptAt: new Date(turn.job.expiresAt), executionAttempts: 0, boundLeaseToken: null, boundWriterGeneration: null });
        expect(claim).toHaveBeenCalledOnce();
        expect(runClaimed).not.toHaveBeenCalled();
        expect(permits.reserve).not.toHaveBeenCalled();
        expect(await tx.learningCompanionTurn.findUniqueOrThrow({ where: { id: turn.id } })).toMatchObject({
          status: 'QUEUED', workerSlot: null, leaseToken: 0, writerGeneration: generation, backgroundRevision: 1,
        });
        throw rollback;
      }, { timeout: 30_000 })).rejects.toBe(rollback);
    } finally { await prisma.$disconnect(); }
  });

  it('keeps the default DATABASE lane on the legacy Task claim path without consuming its durable intent', async ({ skip }) => {
    const prisma = new PrismaService();
    try {
      const generation = await generationOrSkip(prisma, skip);
      const authority = await prisma.aiRuntimeAuthority.findUnique({ where: { id: 'ai' }, select: { backgroundTransportLane: true } });
      if (authority?.backgroundTransportLane !== 'DATABASE') return skip('AI authority is not on the default DATABASE lane');
      await expect(prisma.$transaction(async tx => {
        const proxied = transactionClient(prisma, tx);
        const task = await createTask(tx, randomUUID(), generation, 'database-compat-fixture');
        const { tasks } = services(proxied);

        const lease = await tasks.claim();
        expect(lease).toMatchObject({ taskId: task.id, writerGeneration: generation, workerSlot: 1, leaseToken: 1 });
        expect(await tx.learningOperatorTask.findUniqueOrThrow({ where: { id: task.id } })).toMatchObject({ status: 'RUNNING', workerSlot: 1 });
        expect(await tx.aiAgentJobOutbox.findUniqueOrThrow({ where: { id: task.job.jobId } })).toMatchObject({
          deliveryState: 'PENDING', boundLeaseToken: null, executionAttempts: 0,
        });
        throw rollback;
      }, { timeout: 20_000 })).rejects.toBe(rollback);
    } finally { await prisma.$disconnect(); }
  });

  it('keeps the default DATABASE lane on the legacy Companion claim path without consuming its durable intent', async ({ skip }) => {
    const prisma = new PrismaService();
    try {
      const generation = await generationOrSkip(prisma, skip);
      const authority = await prisma.aiRuntimeAuthority.findUnique({ where: { id: 'ai' }, select: { backgroundTransportLane: true } });
      if (authority?.backgroundTransportLane !== 'DATABASE') return skip('AI authority is not on the default DATABASE lane');
      await expect(prisma.$transaction(async tx => {
        const proxied = transactionClient(prisma, tx);
        const turn = await createTurn(tx, randomUUID(), generation, 'database-compat-fixture');
        const { tasks, companion } = services(proxied, [turn.ownerId]);

        const lease = await companion.claim();
        expect(lease).toMatchObject({ turnId: turn.id, writerGeneration: generation, workerSlot: 1, leaseToken: 1 });
        expect(await tx.learningCompanionTurn.findUniqueOrThrow({ where: { id: turn.id } })).toMatchObject({ status: 'RUNNING', workerSlot: 1 });
        expect(await tx.aiAgentJobOutbox.findUniqueOrThrow({ where: { id: turn.job.jobId } })).toMatchObject({
          deliveryState: 'PENDING', boundLeaseToken: null, executionAttempts: 0,
        });
        throw rollback;
      }, { timeout: 30_000 })).rejects.toBe(rollback);
    } finally { await prisma.$disconnect(); }
  });

  it('declines legacy Task claims on KAFKA and accepts only a supplied canonical job', async ({ skip }) => {
    const prisma = new PrismaService();
    try {
      const generation = await generationOrSkip(prisma, skip);
      await expect(prisma.$transaction(async tx => {
        await setBackgroundLane(tx, 'KAFKA');
        const proxied = transactionClient(prisma, tx);
        const task = await createTask(tx, randomUUID(), generation, 'kafka-lane-fixture');
        const { tasks } = services(proxied);

        await expect(tasks.claim()).resolves.toBeNull();
        const lease = await tasks.claim(task.id, task.job);
        expect(lease).toMatchObject({ taskId: task.id, writerGeneration: generation, workerSlot: 1, leaseToken: 1 });
        expect(await tx.aiAgentJobOutbox.findUniqueOrThrow({ where: { id: task.job.jobId } })).toMatchObject({
          deliveryState: 'CLAIMED', boundLeaseToken: lease!.leaseToken, boundWriterGeneration: generation,
        });
        throw rollback;
      }, { timeout: 20_000 })).rejects.toBe(rollback);
    } finally { await prisma.$disconnect(); }
  });

  it('declines legacy Companion claims on KAFKA and accepts only a supplied canonical job', async ({ skip }) => {
    const prisma = new PrismaService();
    try {
      const generation = await generationOrSkip(prisma, skip);
      await expect(prisma.$transaction(async tx => {
        await setBackgroundLane(tx, 'KAFKA');
        const proxied = transactionClient(prisma, tx);
        const turn = await createTurn(tx, randomUUID(), generation, 'kafka-lane-fixture');
        const { tasks, companion } = services(proxied, [turn.ownerId]);

        await expect(companion.claim()).resolves.toBeNull();
        const lease = await companion.claim(turn.id, turn.job);
        expect(lease).toMatchObject({ turnId: turn.id, writerGeneration: generation, workerSlot: 1, leaseToken: 1 });
        expect(await tx.aiAgentJobOutbox.findUniqueOrThrow({ where: { id: turn.job.jobId } })).toMatchObject({
          deliveryState: 'CLAIMED', boundLeaseToken: lease!.leaseToken, boundWriterGeneration: generation,
        });
        throw rollback;
      }, { timeout: 30_000 })).rejects.toBe(rollback);
    } finally { await prisma.$disconnect(); }
  });
});
