import { randomUUID } from 'node:crypto';
import { describe, expect, it, vi } from 'vitest';
import { aiBackgroundJobSchema } from '@lms/types';
import { assertDevelopmentTargetUrl } from '../../../../../scripts/lib/development-targets.mjs';
import { PrismaService } from '../../../src/infrastructure/prisma/prisma.service.js';
import { CompanionService } from '../../../src/learning-companion/companion.service.js';
import { enqueueBackgroundJob } from '../../../src/learning-operator/jobs/background-job-outbox.js';
import { BackgroundJobWorkerService } from '../../../src/learning-operator/jobs/background-job-worker.service.js';
import { OperatorTaskService, type TaskPolicy } from '../../../src/learning-operator/operator-task.service.js';
import { deriveCompanionCapabilityRequestId } from '../../../src/learning-companion/providers/ai-companion.provider.js';
import { deriveOperatorCapabilityRequestId } from '../../../src/learning-operator/providers/ai-decision.provider.js';
import { QualificationCallBudget } from '../../../src/capabilities/qualification-call-budget.js';
import { parseQualificationManifest, type AiQualificationRuntimeConfig } from '../../../src/qualification/qualification-runtime.js';
import { Prisma } from '../../../src/generated/prisma/index.js';

const rollback = new Error('ROLLBACK_BACKGROUND_CLAIM_FIXTURE');
const fixtureAcceptedAt = new Date('2001-01-01T00:00:00.000Z');

function transactionClient(prisma: PrismaService, tx: Prisma.TransactionClient): PrismaService {
  return new Proxy(prisma, { get(target, property) {
    if (property === '$transaction') return (work: (client: Prisma.TransactionClient) => Promise<unknown>) => work(tx);
    return Reflect.get(tx, property, tx) ?? Reflect.get(target, property, target);
  } });
}

function services(prisma: PrismaService, allowedActors: readonly string[] = [], allowApply = true) {
  const tasks = new OperatorTaskService(prisma, {
    enabled: true, allowApply, version: 'claim-fixture', manifestVersion: 'claim-fixture', profileVersion: 'claim-fixture',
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
  acceptedAt = fixtureAcceptedAt, targetRevision = 1, kind = 'CREATE') {
  const id = randomUUID();
  const requestId = randomUUID();
  const expiresAt = new Date(Date.now() + 3_600_000);
  await tx.learningOperatorTask.create({ data: { id, ownerId, requestId, requestHash: 'claim-fixture', kind,
    status: 'QUEUED', ...(kind === 'GOAL_TO_SKILLS' ? { payload: { goal: 'Learn SQL', messages: [] } } : {}),
    checkpoint: Prisma.DbNull, consentVersion: 'fixture', profileVersion, manifestVersion: 'fixture', policyVersion: 'fixture',
    backgroundRevision: targetRevision, writerGeneration: generation, acceptedAt, expiresAt,
    workingExpiresAt: expiresAt, metadataExpiresAt: expiresAt } });
  const locator = await enqueueBackgroundJob(tx, { kind: 'RUN_OPERATOR', targetId: id, targetRevision, writerGeneration: generation,
    profileVersion, expiresAt: expiresAt.toISOString(), traceId: 'claim-fixture' });
  const row = await tx.aiAgentJobOutbox.findUniqueOrThrow({ where: { id: locator.jobId } });
  return { id, ownerId, requestId, expiresAt, job: aiBackgroundJobSchema.parse(row.job) };
}

async function createTurn(tx: Prisma.TransactionClient, ownerId: string, generation: number, profileVersion: string,
  acceptedAt = fixtureAcceptedAt, inputText?: string) {
  const expiresAt = new Date(Date.now() + 3_600_000);
  const conversationRequestId = randomUUID();
  const conversation = await tx.learningCompanionConversation.create({ data: { ownerId, requestId: conversationRequestId, requestHash: 'claim-fixture',
    status: 'ACTIVE', termsVersion: 'claim-fixture', profileVersion, acceptedAt, payloadExpiresAt: expiresAt,
    metadataExpiresAt: expiresAt } });
  const id = randomUUID();
  const requestId = randomUUID();
  await tx.learningCompanionTurn.create({ data: { id, conversationId: conversation.id, ownerId, requestId,
    requestHash: 'claim-fixture', sequence: 1, conversationRevision: 1, backgroundRevision: 1, writerGeneration: generation,
    status: 'QUEUED', dispatchState: 'NOT_SENT', ...(inputText === undefined ? {} : { input: { text: inputText } }),
    acceptedAt, payloadExpiresAt: expiresAt, metadataExpiresAt: expiresAt } });
  const locator = await enqueueBackgroundJob(tx, { kind: 'RUN_COMPANION', targetId: id, targetRevision: 1, writerGeneration: generation,
    profileVersion, expiresAt: expiresAt.toISOString(), traceId: 'claim-fixture' });
  const row = await tx.aiAgentJobOutbox.findUniqueOrThrow({ where: { id: locator.jobId } });
  return { id, conversationId: conversation.id, conversationRequestId, requestId, ownerId, expiresAt,
    job: aiBackgroundJobSchema.parse(row.job) };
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

async function claimTableHashes(prisma: PrismaService, excluded: Record<string, string[]> = {}) {
  return Object.fromEntries(await Promise.all([
    ['learning_companion_conversations', 'id'], ['learning_companion_turns', 'id'],
    ['learning_operator_tasks', 'id'], ['ai_agent_job_outbox', 'id'],
  ].map(async ([table, key]) => {
    const ids = excluded[table] ?? [];
    const where = ids.length ? `WHERE ${key} NOT IN (${ids.map((_, index) => `$${index + 1}`).join(', ')})` : '';
    const [row] = await prisma.$queryRawUnsafe<Array<{ hash: string }>>(
      `SELECT md5(COALESCE(string_agg(to_jsonb(t)::text, E'\\n' ORDER BY ${key}), '')) AS hash FROM ${table} t ${where}`, ...ids);
    return [table, row!.hash];
  })));
}

async function qualificationBoundaryHashes(prisma: PrismaService, excluded: Record<string, string[]> = {}) {
  return Object.fromEntries(await Promise.all([
    ['learning_companion_conversations', 'id'], ['learning_companion_turns', 'id'],
    ['learning_operator_tasks', 'id'], ['learning_operator_usage_attempts', 'id'],
    ['ai_agent_job_outbox', 'id'], ['ai_provider_requests', 'id'], ['ai_provider_attempts', 'id'],
  ].map(async ([table, key]) => {
    const ids = excluded[table] ?? [];
    const where = ids.length ? `WHERE ${key} NOT IN (${ids.map((_, index) => `$${index + 1}`).join(', ')})` : '';
    const [row] = await prisma.$queryRawUnsafe<Array<{ hash: string }>>(
      `SELECT md5(COALESCE(string_agg(to_jsonb(t)::text, E'\\n' ORDER BY ${key}), '')) AS hash FROM ${table} t ${where}`, ...ids);
    return [table, row!.hash];
  })));
}

function liveQualificationRuntime(actorId: string, requestIds: { conversationCreate: string; companion: [string, string]; operator: string },
  resources: { conversationId?: string; turnIds?: string[]; taskId?: string },
  scope: 'OPERATOR_ONLY' | 'COMPANION_ONLY',
  admissions: NonNullable<AiQualificationRuntimeConfig['manifest']['admissions']>): AiQualificationRuntimeConfig {
  const manifest = parseQualificationManifest(JSON.stringify({ version: 1, runId: randomUUID(), actorId, mode: 'LIVE', scope, requestIds,
    resources, admissions, limits: { maxPhysicalCalls: 1, maxOperatorCalls: 1, maxOperatorTools: 1, maxCompanionGenerationsPerTurn: 1 },
    allowance: { id: randomUUID(), maxPhysicalCalls: 1 } }));
  return { manifest, mode: 'LIVE', budget: new QualificationCallBudget(manifest.limits) };
}

async function isolationGenerationOrSkip(prisma: PrismaService, skip: (reason?: string) => never) {
  const authority = await prisma.aiRuntimeAuthority.findUnique({ where: { id: 'ai' }, select: { generation: true, state: true } });
  if (authority?.state !== 'ACTIVE') return skip('AI runtime authority is not ACTIVE');
  const [tasks, turns] = await Promise.all([
    prisma.learningOperatorTask.findMany({ where: { writerGeneration: authority.generation, workerSlot: { not: null } }, select: { workerSlot: true } }),
    prisma.learningCompanionTurn.findMany({ where: { writerGeneration: authority.generation, workerSlot: { not: null } }, select: { workerSlot: true } }),
  ]);
  const occupied = new Set([...tasks, ...turns].map(row => row.workerSlot));
  if ([1, 2].some(slot => occupied.has(slot))) return skip('AI claim slots are occupied');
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
  }, 30_000);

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
  }, 30_000);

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
  }, 30_000);

  it('leaves a queued target and outbox unclaimed for a stale writer generation', async ({ skip }) => {
    await assertStaleJobDoesNotClaim(1, 1, skip);
  }, 30_000);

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
  }, 30_000);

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
  }, 30_000);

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
  }, 30_000);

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
  }, 30_000);

  it('declines legacy Companion claims on KAFKA and accepts only a supplied canonical job', async ({ skip }) => {
    const prisma = new PrismaService();
    try {
      const generation = await generationOrSkip(prisma, skip);
      await expect(prisma.$transaction(async tx => {
        await setBackgroundLane(tx, 'KAFKA');
        const proxied = transactionClient(prisma, tx);
        const turn = await createTurn(tx, randomUUID(), generation, 'claim-fixture');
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
  }, 30_000);

  it('keeps exact Task and Companion claims inside their target while foreign expiry and lease recovery remain untouched', async ({ skip }) => {
    const prisma = new PrismaService();
    try {
      expect(assertDevelopmentTargetUrl('ai', process.env.DATABASE_URL_AI!).endpointId).toBe('ep-red-resonance-a1s78pyx');
      const [identity] = await prisma.$queryRaw<Array<{ database: string; schema: string }>>`
        SELECT current_database()::text AS database, current_schema()::text AS schema`;
      expect(identity).toMatchObject({ database: 'neondb', schema: 'public' });

      const generation = await isolationGenerationOrSkip(prisma, skip);
      const hashesBefore = await claimTableHashes(prisma);
      await expect(prisma.$transaction(async tx => {
        await setBackgroundLane(tx, 'KAFKA');
        const now = new Date();
        const expiredConversation = await tx.learningCompanionConversation.create({ data: { ownerId: randomUUID(),
          requestId: randomUUID(), requestHash: 'exact-claim-fixture', status: 'ACTIVE', termsVersion: 'claim-fixture',
          profileVersion: 'claim-fixture', acceptedAt: fixtureAcceptedAt, payloadExpiresAt: new Date(now.getTime() - 60_000),
          metadataExpiresAt: new Date(now.getTime() + 3_600_000) } });
        const expiredTurnId = randomUUID();
        await tx.learningCompanionTurn.create({ data: { id: expiredTurnId, conversationId: expiredConversation.id,
          ownerId: expiredConversation.ownerId, requestId: randomUUID(), requestHash: 'exact-claim-fixture', sequence: 1,
          conversationRevision: expiredConversation.revision, backgroundRevision: 1, writerGeneration: generation,
          status: 'QUEUED', dispatchState: 'NOT_SENT', acceptedAt: fixtureAcceptedAt,
          payloadExpiresAt: new Date(now.getTime() - 60_000), metadataExpiresAt: new Date(now.getTime() + 3_600_000) } });
        const staleConversation = await tx.learningCompanionConversation.create({ data: { ownerId: randomUUID(),
          requestId: randomUUID(), requestHash: 'exact-claim-fixture', status: 'ACTIVE', termsVersion: 'claim-fixture',
          profileVersion: 'claim-fixture', acceptedAt: fixtureAcceptedAt, payloadExpiresAt: new Date(now.getTime() + 3_600_000),
          metadataExpiresAt: new Date(now.getTime() + 3_600_000) } });
        const staleTurnId = randomUUID();
        const staleTurnSlot = 1_000_000 + Math.floor(Math.random() * 1_000_000);
        await tx.learningCompanionTurn.create({ data: { id: staleTurnId, conversationId: staleConversation.id,
          ownerId: staleConversation.ownerId, requestId: randomUUID(), requestHash: 'exact-claim-fixture', sequence: 1,
          conversationRevision: staleConversation.revision, backgroundRevision: 1, writerGeneration: generation,
          status: 'RUNNING', dispatchState: 'NOT_SENT', workerSlot: staleTurnSlot, leaseToken: 4,
          leaseUntil: new Date(now.getTime() - 60_000), acceptedAt: fixtureAcceptedAt,
          payloadExpiresAt: staleConversation.payloadExpiresAt, metadataExpiresAt: staleConversation.metadataExpiresAt } });

        const expiredTask = await createTask(tx, randomUUID(), generation, 'claim-fixture',
          new Date(fixtureAcceptedAt.getTime() + 2_000));
        await tx.learningOperatorTask.update({ where: { id: expiredTask.id }, data: { expiresAt: new Date(now.getTime() - 60_000),
          workingExpiresAt: new Date(now.getTime() - 60_000) } });
        const staleTask = await createTask(tx, randomUUID(), generation, 'claim-fixture',
          new Date(fixtureAcceptedAt.getTime() + 3_000));
        const staleTaskSlot = staleTurnSlot + 1_000_000;
        await tx.learningOperatorTask.update({ where: { id: staleTask.id }, data: { status: 'RUNNING', workerSlot: staleTaskSlot,
          leaseToken: 4, leaseUntil: new Date(now.getTime() - 60_000) } });

        const targetTurn = await createTurn(tx, randomUUID(), generation, 'claim-fixture', fixtureAcceptedAt);
        const targetTask = await createTask(tx, randomUUID(), generation, 'claim-fixture',
          new Date(fixtureAcceptedAt.getTime() + 1_000));
        const excluded = {
          learning_companion_conversations: [expiredConversation.id, staleConversation.id, targetTurn.conversationId],
          learning_companion_turns: [expiredTurnId, staleTurnId, targetTurn.id],
          learning_operator_tasks: [expiredTask.id, staleTask.id, targetTask.id],
          ai_agent_job_outbox: [expiredTask.job.jobId, staleTask.job.jobId, targetTask.job.jobId, targetTurn.job.jobId],
        };
        const proxied = transactionClient(prisma, tx);
        const { tasks, companion } = services(proxied, [targetTurn.ownerId]);

        await expect(companion.claim(targetTurn.id, { ...targetTurn.job, targetRevision: 2 })).resolves.toBeNull();
        await expect(tasks.claim(targetTask.id, { ...targetTask.job, targetRevision: 2 })).resolves.toBeNull();
        expect(await claimTableHashes(proxied, excluded)).toEqual(hashesBefore);

        const companionLease = await companion.claim(targetTurn.id, targetTurn.job);
        expect(companionLease).toMatchObject({ turnId: targetTurn.id, writerGeneration: generation, workerSlot: 1, leaseToken: 1 });
        expect(await tx.learningCompanionConversation.findUniqueOrThrow({ where: { id: expiredConversation.id } }))
          .toMatchObject({ status: 'ACTIVE' });
        expect(await tx.learningCompanionTurn.findUniqueOrThrow({ where: { id: expiredTurnId } }))
          .toMatchObject({ status: 'QUEUED', leaseToken: 0, workerSlot: null });
        expect(await tx.learningCompanionTurn.findUniqueOrThrow({ where: { id: staleTurnId } }))
          .toMatchObject({ status: 'RUNNING', leaseToken: 4, workerSlot: staleTurnSlot });
        expect(await tx.learningOperatorTask.findUniqueOrThrow({ where: { id: expiredTask.id } }))
          .toMatchObject({ status: 'QUEUED', workerSlot: null, leaseToken: 0 });
        expect(await tx.learningOperatorTask.findUniqueOrThrow({ where: { id: staleTask.id } }))
          .toMatchObject({ status: 'RUNNING', workerSlot: staleTaskSlot, leaseToken: 4 });

        const taskLease = await tasks.claim(targetTask.id, targetTask.job);
        expect(taskLease).toMatchObject({ taskId: targetTask.id, writerGeneration: generation, workerSlot: 2, leaseToken: 1 });
        expect(await tx.learningCompanionTurn.findUniqueOrThrow({ where: { id: staleTurnId } }))
          .toMatchObject({ status: 'RUNNING', leaseToken: 4, workerSlot: staleTurnSlot });
        expect(await tx.learningOperatorTask.findUniqueOrThrow({ where: { id: expiredTask.id } }))
          .toMatchObject({ status: 'QUEUED', workerSlot: null, leaseToken: 0 });
        expect(await tx.learningOperatorTask.findUniqueOrThrow({ where: { id: staleTask.id } }))
          .toMatchObject({ status: 'RUNNING', workerSlot: staleTaskSlot, leaseToken: 4 });
        expect(await claimTableHashes(proxied, excluded)).toEqual(hashesBefore);
        throw rollback;
      }, { timeout: 30_000 })).rejects.toBe(rollback);
      expect(await claimTableHashes(prisma)).toEqual(hashesBefore);
    } finally { await prisma.$disconnect(); }
  }, 30_000);

  it('terminalizes a qualification run aborted immediately after its exact claim without dispatch or foreign mutations', async ({ skip }) => {
    const prisma = new PrismaService();
    try {
      expect(assertDevelopmentTargetUrl('ai', process.env.DATABASE_URL_AI!).endpointId).toBe('ep-red-resonance-a1s78pyx');
      const [identity] = await prisma.$queryRaw<Array<{ database: string; schema: string }>>`
        SELECT current_database()::text AS database, current_schema()::text AS schema`;
      expect(identity).toMatchObject({ database: 'neondb', schema: 'public' });
      const generation = await isolationGenerationOrSkip(prisma, skip);
      const hashesBefore = await qualificationBoundaryHashes(prisma);
      await expect(prisma.$transaction(async tx => {
        await setBackgroundLane(tx, 'KAFKA');
        const proxied = transactionClient(prisma, tx);
        const operatorOwner = randomUUID();
        const companionOwner = randomUUID();
        const task = await createTask(tx, operatorOwner, generation, 'claim-fixture',
          fixtureAcceptedAt, 1, 'GOAL_TO_SKILLS');
        const turn = await createTurn(tx, companionOwner, generation, 'claim-fixture', new Date(fixtureAcceptedAt.getTime() + 1_000),
          'Explain SQL INNER JOIN and LEFT JOIN with a small example.');
        const pendingTurnId = randomUUID();
        const pendingTurnRequestId = randomUUID();
        const pendingTurnExpiry = new Date(Date.now() + 3_600_000);
        await tx.learningCompanionTurn.create({ data: { id: pendingTurnId, conversationId: turn.conversationId,
          ownerId: companionOwner, requestId: pendingTurnRequestId, requestHash: 'claim-fixture', sequence: 2,
          conversationRevision: 1, backgroundRevision: 1, writerGeneration: generation, status: 'QUEUED',
          dispatchState: 'NOT_SENT', input: { text: 'Give one more short SQL join example.' },
          acceptedAt: new Date(fixtureAcceptedAt.getTime() + 2_000), payloadExpiresAt: pendingTurnExpiry,
          metadataExpiresAt: pendingTurnExpiry } });
        const pendingTurnLocator = await enqueueBackgroundJob(tx, { kind: 'RUN_COMPANION', targetId: pendingTurnId,
          targetRevision: 1, writerGeneration: generation, profileVersion: 'claim-fixture',
          expiresAt: pendingTurnExpiry.toISOString(), traceId: 'claim-fixture' });
        const pendingTurnOutbox = await tx.aiAgentJobOutbox.findUniqueOrThrow({ where: { id: pendingTurnLocator.jobId } });
        const pendingTurnJob = aiBackgroundJobSchema.parse(pendingTurnOutbox.job);
        const excluded = {
          learning_companion_conversations: [turn.conversationId],
          learning_companion_turns: [turn.id, pendingTurnId],
          learning_operator_tasks: [task.id],
          ai_agent_job_outbox: [task.job.jobId, turn.job.jobId, pendingTurnJob.jobId],
        };
        const foreignHashes = await qualificationBoundaryHashes(proxied, excluded);

        const abortAfterClaim = async (kind: 'RUN_OPERATOR' | 'RUN_COMPANION') => {
          const ownerId = kind === 'RUN_OPERATOR' ? operatorOwner : companionOwner;
          const { tasks, companion } = services(proxied, kind === 'RUN_COMPANION' ? [ownerId] : [], false);
          const controller = new AbortController();
          const providerPath = vi.fn(async () => { throw new Error('QUALIFICATION_PROVIDER_PATH_MUST_NOT_RUN'); });
          const permits = {
            reserve: vi.fn(async () => { throw new Error('QUALIFICATION_PERMIT_PATH_MUST_NOT_RUN'); }),
            renew: vi.fn(async () => true), release: vi.fn(async () => undefined),
          };
          const operatorRunner = { runClaimed: providerPath } as never;
          Object.defineProperty(companion, 'runClaimed', { value: providerPath });
          const worker = new BackgroundJobWorkerService(proxied, tasks, companion, operatorRunner, permits as never,
            undefined, 'api', undefined,
            kind === 'RUN_OPERATOR'
              ? liveQualificationRuntime(operatorOwner, { conversationCreate: randomUUID(), companion: [randomUUID(), randomUUID()], operator: task.requestId },
                { taskId: task.id }, 'OPERATOR_ONLY', { operator: { requestId: task.requestId, kind: 'GOAL_TO_SKILLS', goal: 'Learn SQL',
                  consent: { accepted: true, termsVersion: 'fixture', profileVersion: 'fixture' } } })
              : liveQualificationRuntime(companionOwner, { conversationCreate: turn.conversationRequestId,
                companion: [turn.requestId, pendingTurnRequestId], operator: randomUUID() },
                { conversationId: turn.conversationId, turnIds: [turn.id] }, 'COMPANION_ONLY', {
                  conversation: { requestId: turn.conversationRequestId,
                    consent: { accepted: true, termsVersion: 'claim-fixture', profileVersion: 'claim-fixture' } },
                  companion: [
                    { requestId: turn.requestId, expectedRevision: 1, text: 'Explain SQL INNER JOIN and LEFT JOIN with a small example.' },
                    { requestId: pendingTurnRequestId, expectedRevision: 2, text: 'Give one more short SQL join example.' },
                  ],
                }));
          const job = kind === 'RUN_OPERATOR' ? task.job : turn.job;

          if (kind === 'RUN_OPERATOR') {
            const claim = tasks.claim.bind(tasks);
            vi.spyOn(tasks, 'claim').mockImplementation(async (targetId, backgroundJob) => {
              const lease = await claim(targetId, backgroundJob);
              if (lease) controller.abort(new DOMException('Qualification run stopped after claim', 'AbortError'));
              return lease;
            });
          } else {
            const claim = companion.claim.bind(companion);
            vi.spyOn(companion, 'claim').mockImplementation(async (turnId, backgroundJob) => {
              const lease = await claim(turnId, backgroundJob);
              if (lease) controller.abort(new DOMException('Qualification run stopped after claim', 'AbortError'));
              return lease;
            });
          }

          await expect(worker.executeExactQualificationJob(job, controller.signal)).rejects.toThrow('QUALIFICATION_ABORTED');
          const stopped = await worker.stopQualificationRun();
          expect(stopped.stopped).toBe(kind === 'RUN_COMPANION' ? 1 : 0);
          await expect(worker.executeExactQualificationJob(job, new AbortController().signal)).rejects.toThrow('QUALIFICATION_RUN_STOPPED');
          expect(permits.reserve).not.toHaveBeenCalled();
          expect(permits.renew).not.toHaveBeenCalled();
          expect(permits.release).not.toHaveBeenCalled();
          expect(providerPath).not.toHaveBeenCalled();

          const capabilityRequestId = kind === 'RUN_OPERATOR'
            ? deriveOperatorCapabilityRequestId(task.id, 1)
            : deriveCompanionCapabilityRequestId(companionOwner, turn.id);
          expect(await tx.aiProviderRequest.findMany({ where: { callerService: 'ai-service', requestId: capabilityRequestId } })).toEqual([]);
          if (kind === 'RUN_OPERATOR') {
            expect(await tx.learningOperatorUsageAttempt.count({ where: { taskId: task.id } })).toBe(0);
            expect(await tx.learningOperatorTask.findUniqueOrThrow({ where: { id: task.id } })).toMatchObject({
              status: 'CANCELLED', workerSlot: null, currentOperationId: null, checkpoint: null, decisionCount: 0, toolCount: 0,
            });
            expect(await tx.aiAgentJobOutbox.findUniqueOrThrow({ where: { id: task.job.jobId } }))
              .toMatchObject({ deliveryState: 'COMPLETE' });
          } else {
            expect(await tx.learningCompanionTurn.findUniqueOrThrow({ where: { id: turn.id } })).toMatchObject({
              status: 'CANCELLED', dispatchState: 'NOT_SENT', workerSlot: null, usageJournal: null,
            });
            expect(await tx.aiAgentJobOutbox.findUniqueOrThrow({ where: { id: turn.job.jobId } }))
              .toMatchObject({ deliveryState: 'COMPLETE' });
            expect(await tx.learningCompanionTurn.findUniqueOrThrow({ where: { id: pendingTurnId } })).toMatchObject({
              status: 'CANCELLED', dispatchState: 'NOT_SENT', workerSlot: null, usageJournal: null,
            });
            expect(await tx.aiAgentJobOutbox.findUniqueOrThrow({ where: { id: pendingTurnJob.jobId } }))
              .toMatchObject({ deliveryState: 'COMPLETE' });
          }
        };

        await abortAfterClaim('RUN_OPERATOR');
        await abortAfterClaim('RUN_COMPANION');
        expect(await qualificationBoundaryHashes(proxied, excluded)).toEqual(foreignHashes);
        throw rollback;
      }, { timeout: 45_000 })).rejects.toBe(rollback);
      expect(await qualificationBoundaryHashes(prisma)).toEqual(hashesBefore);
    } finally { await prisma.$disconnect(); }
  }, 55_000);
});
